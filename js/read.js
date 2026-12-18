/*
 * 紙を撮る → 字を読む（ocr.js と gather.js）→ 確かめる
 * 読み取れなかったときや、紙がないときは、話して入れてもらい、parse.js で分ける。
 */
const hasText = (r) => !!(r.title || r.memo || r.ing.length || r.sea.length || r.steps.length);
// 待ってもらう画面。part（0〜1）がわかるときは、のびる棒で見せる
let stopAsked = false;
const busy = (t, part, canStop = false) => {
  $('busy').hidden = !t;
  if (!t) return;
  $('busytext').textContent = t;
  $('busybar').classList.toggle('known', part != null);
  if (part != null) $('busybar').style.setProperty('--p', part);
  $('busystop').hidden = !canStop;
};
$('busystop').onclick = () => {
  stopAsked = true;
  $('busytext').textContent = 'やめています…';
};

// 大きすぎる写真を、読める大きさのまま軽くする
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = h('canvas', { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) });
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(im, 0, 0, c.width, c.height);
    const blob = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.86));
    c.width = c.height = 0;
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

$('shoot').onclick = () => $('file').click();
$('file').onchange = async () => {
  const files = [...$('file').files];
  $('file').value = '';
  if (!files.length) return;
  const made = [];
  let failed = 0;
  for (const [i, f] of files.entries()) {
    busy(files.length > 1 ? `${files.length}枚中 ${i + 1}枚目をしまっています` : '写真をしまっています');
    try {
      const photo = await Store.putPhoto(await shrink(f));
      made.push(await put({ id: newId(), photo, check: true, at: Date.now() - i }));
    } catch {
      failed++;
    }
  }
  busy('');
  list();
  if (failed) toast(`${failed}枚の写真をしまえませんでした。もう一度撮ってみてください。`);
  if (!made.length) return;
  if (typeof aiOn === 'function' && aiOn()) openAsk(made);
  else startOcr(made);
};

// ---- 写真から読み取る
// 何枚でも、裏で1枚ずつ読み、読めたものから一覧に出す。読んでいるあいだも、ほかの画面を使える
let queue = []; // 読む順番を待っているレシピ
const reads = { on: false, boot: false, now: '', part: 0, done: 0 };
async function startOcr(recipes) {
  const fresh = recipes.filter((r) => r.id !== reads.now && !queue.some((q) => q.id === r.id));
  queue.push(...fresh);
  if (!Ocr.supported()) return handOver();
  // 読んでいる最中に足されたら、順番の最後に入れる
  if (reads.on) {
    show('list');
    list();
    pill();
    toast(`${fresh.length}枚を、読む順番に入れました。`);
    return;
  }
  if (await Ocr.ready()) return runOcr();
  show('prep');
}
// 読み取れないときは、話して入れる画面へ
function handOver(message) {
  const r = queue;
  queue = [];
  if (r.length === 1) openRead(byId(r[0].id) || r[0]);
  else {
    show('list');
    list();
  }
  if (message) toast(message);
}
// 一覧の行に出す、いまの様子
function rowState(r) {
  if (r.id === reads.now) return '読み取り中…';
  if (queue.some((q) => q.id === r.id)) return '読む順番を待っています';
  if (r.wait) return 'AIの返事待ち';
  return '';
}
function rowClick(r) {
  if (r.id === reads.now || queue.some((q) => q.id === r.id)) {
    toast('いま読み取っています。読み終わると開けます。');
    return true;
  }
  if (r.wait && typeof openAsk === 'function') {
    openAsk(all.filter((x) => x.wait === r.wait));
    return true;
  }
  return false;
}
// 読んでいるあいだ、画面の下に出す小さな知らせ
function pill() {
  $('ocrpill').hidden = !reads.on;
  if (!reads.on) return;
  const total = reads.done + queue.length + (reads.now ? 1 : 0);
  $('ocrtext').textContent = stopAsked
    ? 'やめています…'
    : reads.boot
      ? 'ダウンロード中...'
      : `${total}枚中 ${reads.done + 1}枚目を読んでいます`;
  $('ocrbar').style.setProperty('--p', reads.part);
}
$('ocrstop').onclick = () => {
  stopAsked = true;
  pill();
};
const popRowId = (id) => document.querySelector(`#rows li[data-id="${id}"]`)?.classList.add('pop');

async function readOne(job, onPart) {
  const img = new Image();
  img.src = await Store.photoUrl(job.photo);
  await img.decode();
  const c = h('canvas', { width: img.naturalWidth, height: img.naturalHeight });
  c.getContext('2d').drawImage(img, 0, 0);
  try {
    return recipeFromLines(
      await Ocr.read(
        c,
        (n, all) => stopAsked || onPart(n / all),
        () => stopAsked,
      ),
    );
  } finally {
    c.width = c.height = 0;
  }
}
async function runOcr() {
  if (reads.on) return;
  stopAsked = false;
  Object.assign(reads, { on: true, boot: true, now: '', part: 0, done: 0 });
  const made = [];
  let blank = 0;
  let job = null;
  let failed = '';
  try {
    // 一覧にもどって、道具の用意から下の知らせで見せる
    show('list');
    list();
    pill();
    await Ocr.boot((p) => {
      reads.part = p;
      pill();
    });
    reads.boot = false;
    while (queue.length && !stopAsked) {
      job = queue.shift();
      Object.assign(reads, { now: job.id, part: 0 });
      pill();
      list();
      const got = await readOne(job, (p) => {
        reads.part = p;
        pill();
      });
      reads.done++;
      reads.now = '';
      if (got.empty && !got.title) {
        blank++;
        continue;
      }
      const now = byId(job.id) || job;
      const saved = await put({
        ...now,
        title: got.title,
        serv: got.serv,
        cat: catFor(got.title, got.cat),
        ing: got.ing,
        sea: got.sea,
        steps: got.steps,
        memo: got.memo,
        warn: got.warn,
        raw: got.raw,
        check: true,
      });
      made.push(saved);
      job = null;
      list();
      popRowId(saved.id);
    }
  } catch (e) {
    if (e?.message !== 'stopped')
      failed =
        e?.message === 'download'
          ? '道具を入れられませんでした。電波を確かめて、もう一度試してください。'
          : 'うまく読み取れませんでした。話して入れることもできます。';
  }
  const left = queue.length + (reads.now ? 1 : 0);
  Object.assign(reads, { on: false, boot: false, now: '', part: 0 });
  pill();
  // 画面は動かさず、知らせるだけ。読めなかった写真は「文字を入れてください」として残る
  queue = [];
  list();
  const more = [
    blank ? `${blank}枚は、字が見つかりませんでした。押すと、話して入れたり撮り直したりできます。` : '',
    left ? `残りの${left}枚は、写真のまま残しています。` : '',
  ].join('');
  const which = made.length === 1 ? '押して、確かめてください。' : '1つずつ押して、確かめてください。';
  toast(
    failed ? failed + more : made.length ? `${made.length}件を読み取りました。${which}${more}` : more || 'やめました。',
  );
}
$('pgo').onclick = runOcr;
$('pskip').onclick = () => handOver();
$('pbk').onclick = () => {
  queue = [];
  show('list');
  list();
};
$('rocr').onclick = async () => {
  await keepRaw();
  const r = reading;
  if (!r?.photo) return;
  if (!byId(r.id)) await put(r).catch(() => {});
  reading = null;
  startOcr([r]);
};

let reading = null; // いま文字を入れているレシピ
let readFrom = 'list';
async function openRead(r, from = 'list') {
  reading = structuredClone(r);
  readFrom = from;
  $('rtext').value = r.raw || '';
  $('rphotobox').hidden = !r.photo;
  $('rphoto').removeAttribute('src');
  $('rlater').textContent = from === 'edit' ? 'やめて、もどる' : r.photo ? '写真だけ残して、あとで入れる' : 'やめる';
  $('rhand').hidden = from === 'edit';
  $('rocr').hidden = !Ocr.supported();
  show('read');
  if (r.photo) $('rphoto').src = await Store.photoUrl(r.photo);
}
$('rphoto').onclick = () => zoom($('rphoto').src, 'もとの紙レシピの写真');
$('rphoto').onkeydown = (e) => {
  if (e.key === 'Enter') $('rphoto').click();
};

$('rpaste').onclick = async () => {
  const box = $('rtext');
  try {
    const t = await navigator.clipboard.readText();
    if (!t.trim()) throw 0;
    box.value = (box.value.trim() ? box.value.trimEnd() + '\n' : '') + t;
    box.scrollTop = box.scrollHeight;
  } catch {
    box.focus();
    toast('箱を長押しして、「ペースト」をえらんでください。');
  }
};
$('rclear').onclick = () => {
  const old = $('rtext').value;
  if (!old) return;
  $('rtext').value = '';
  toast('箱を空にしました。', () => ($('rtext').value = old));
};

// 入れかけの文字を失わないように、レシピにくっつけて残す
async function keepRaw() {
  const raw = $('rtext').value;
  if (reading && raw !== (reading.raw || '') && byId(reading.id))
    await put({ ...byId(reading.id), raw }).catch(() => {});
}
async function leaveRead() {
  await keepRaw();
  const r = reading;
  reading = null;
  if (readFrom === 'edit') open(r);
  else {
    show('list');
    list();
  }
}
$('rback').onclick = $('rlater').onclick = leaveRead;
$('rhand').onclick = async () => {
  await keepRaw();
  const r = reading;
  reading = null;
  open({
    ...r,
    ing: r.ing.length ? r.ing : [row({}), row({})],
    sea: r.sea.length ? r.sea : [row({}), row({})],
    steps: r.steps.length ? r.steps : [''],
  });
};

$('rgo').onclick = async () => {
  const raw = $('rtext').value;
  const p = parseRecipe(raw);
  if (p.empty) {
    $('rtext').focus();
    toast(
      raw.trim()
        ? '材料や作り方が見つかりませんでした。もう少し文字を入れてください。'
        : '先に、箱に文字を入れてください。',
    );
    return;
  }
  const old = reading;
  const next = {
    ...old,
    title: p.title || old.title,
    serv: p.serv || old.serv,
    cat: catFor(p.title, p.cat) === OTHER ? old.cat : catFor(p.title, p.cat),
    ing: p.ing,
    sea: p.sea,
    steps: p.steps,
    memo: p.memo || old.memo,
    warn: p.warn,
    check: true,
    raw,
  };
  try {
    const saved = await put(next);
    reading = null;
    open(saved);
    const undo = async () => {
      await put(old).catch(() => {});
      open(old);
    };
    toast('材料や作り方に分けました。', hasText(old) ? undo : null);
  } catch {}
};
$('reread').onclick = () => openRead(draft, 'edit');
$('blank').onclick = () => openRead(clean({ id: newId(), cat: CATS[0] }));

// 説明は、使っている機械に合わせて出す
$('howios').hidden = !isIOS;
$('howandroid').hidden = !isAndroid;
$('howpc').hidden = isIOS || isAndroid;
