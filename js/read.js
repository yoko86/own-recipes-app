/*
 * 紙を撮る → 文字を入れる → 仕分ける
 * 文字は、スマホの標準機能（写真の文字をコピー・キーボードのマイク）で入れてもらい、
 * 分ける作業だけを parse.js の parseRecipe がする。
 */
const hasText = (r) => !!(r.title || r.memo || r.ing.length || r.sea.length || r.steps.length);
const busy = (t) => {
  $('busy').hidden = !t;
  if (t) $('busytext').textContent = t;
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
  else if (made.length > 1) toast(`${made.length}枚をしまいました。1つずつ押して、文字を入れてください。`);
  if (made.length === 1) openRead(made[0]);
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
    cat: p.cat === 'その他' ? old.cat : p.cat,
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
$('blank').onclick = () => openRead(clean({ id: newId(), cat: '主菜' }));

// 説明は、使っている機械に合わせて出す
$('howios').hidden = !isIOS;
$('howandroid').hidden = !isAndroid;
$('howpc').hidden = isIOS || isAndroid;
