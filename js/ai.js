/*
 * AIに読んでもらう
 * アプリからAIに直接は送れないので、スマホの「共有」で写真と頼み方をAIのアプリに渡し、
 * AIの返事（決まった形の文字）を貼り付けてもらって、レシピにする。
 * アプリ自身は、写真をどこにも送らない。送るかどうかは、使う人が共有画面で決める。
 */
const AIS = {
  chatgpt: { n: 'ChatGPT', url: 'https://chatgpt.com/' },
  claude: { n: 'Claude', url: 'https://claude.ai/new' },
  gemini: { n: 'Gemini', url: 'https://gemini.google.com/app' },
};
let aiPref = loadSetting('recipe-ai', { on: false, who: 'chatgpt' });
if (!AIS[aiPref.who]) aiPref.who = 'chatgpt';
const aiOn = () => !!aiPref.on;
const aiName = () => AIS[aiPref.who].n;

function aiPick() {
  $('aion').checked = aiPref.on;
  $('aiwho').value = aiPref.who;
  $('aiwho').disabled = !aiPref.on;
  $('aihint').hidden = !aiPref.on;
  $('aihint').textContent =
    `写真を、${aiName()}のアプリに渡して読んでもらいます。くずれた字もよく読めます。`;
}
$('aion').onchange = $('aiwho').onchange = () => {
  aiPref = { on: $('aion').checked, who: $('aiwho').value };
  saveSetting('recipe-ai', aiPref);
  aiPick();
};
aiPick();

// AIへの頼み方。返事は、このアプリがそのまま読める形（JSON）にしてもらう
const askText = (n) =>
  `添付した${n}枚の写真は、紙に書かれた料理のレシピです（手書きもあります）。書いてあることを読み取って、レシピ帳アプリに入れられる形にしてください。

決まりごと
・紙に書いてあることだけを書く。書いていないことは足さない。
・読めない字は推測で埋めず、その言葉を unsure に入れる。
・分量は紙の通りに。ただし「大2」は「大さじ2」、「小1」は「小さじ1」、「1+1/2」は「1と1/2」と書く。
・しょうゆ、みりん、酒、砂糖、塩、酢、みそ、油、だし、水など、味つけや煮汁に使うものは seasonings、それ以外の食材は ingredients に入れる。
・作り方は、ひとつの手順を1つずつ。
・メモ用紙に印刷してある広告や会社の名前は入れない。
・cat は「${CATS.join('」「')}」のどれか1つ。
・photo には、何枚目の写真か（1から）を入れる。1枚にいくつもレシピがあれば、別々に書く。

返事は、次の形のJSONを1つのコードブロックに入れたものだけにしてください。説明の文はいりません。
{"recipes":[{"photo":1,"title":"料理名","serv":"2人分","cat":"主菜","ingredients":[{"name":"","amount":""}],"seasonings":[{"name":"","amount":""}],"steps":[""],"memo":"","unsure":[""]}]}`;

/* ---------- 返事を読む ---------- */
const listOf = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
const itemOf = (x) => {
  if (typeof x === 'string') {
    const m = x.trim().match(/^(.*?)[\s　:：]+([^\s　]*\d[^\s　]*|少々|適量|ひとつまみ|お好みで)$/);
    return row(m ? { n: m[1], a: m[2] } : { n: x });
  }
  return row({ n: String(x?.name ?? x?.n ?? '').trim(), a: String(x?.amount ?? x?.a ?? '').trim() });
};
// AIの返事から、レシピの一覧を取り出す。読めなければ null
function readReply(text, n) {
  const t = String(text || '')
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/[“”]/g, '"');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  let data = null;
  if (a >= 0 && b > a)
    try {
      // 最後の「,」が残っていても読めるように
      data = JSON.parse(t.slice(a, b + 1).replace(/,\s*([}\]])/g, '$1'));
    } catch {}
  const items = data && (Array.isArray(data) ? data : listOf(data.recipes ?? data));
  if (items?.length)
    return items
      .filter((x) => x && typeof x === 'object')
      .map((x, i) => ({
        photo: Math.max(1, parseInt(listOf(x.photo)[0], 10) || Math.min(i + 1, n)),
        title: String(x.title ?? '').trim(),
        serv: String(x.serv ?? x.servings ?? '').trim(),
        cat: String(x.cat ?? x.category ?? '').trim(),
        ing: listOf(x.ingredients ?? x.ing).map(itemOf),
        sea: listOf(x.seasonings ?? x.sea).map(itemOf),
        steps: listOf(x.steps)
          .map((s) =>
            String(s)
              .replace(/^\s*\d+[.)．、]\s*/, '')
              .trim(),
          )
          .filter(Boolean),
        memo: String(x.memo ?? '').trim(),
        unsure: listOf(x.unsure)
          .map((s) => String(s).trim())
          .filter(Boolean),
      }))
      .filter((x) => x.title || x.ing.length || x.sea.length || x.steps.length);
  // 決まった形でなくても、写真が1枚なら、ふつうの文章として分けてみる
  if (n === 1) {
    const p = parseRecipe(text);
    if (!p.empty) return [{ photo: 1, ...p, unsure: [] }];
  }
  return null;
}
// 「文字をまとめて入れ直す」で見えるように、読める文章にもしておく
const asText = (x) =>
  [
    x.title,
    x.serv,
    '材料',
    ...x.ing.map((i) => `${i.n} ${i.a}`.trim()),
    '調味料',
    ...x.sea.map((i) => `${i.n} ${i.a}`.trim()),
    '作り方',
    ...x.steps.map((s, i) => `${i + 1}. ${s}`),
    x.memo && 'メモ',
    x.memo,
  ]
    .filter(Boolean)
    .join('\n');

/* ---------- 画面 ---------- */
let asking = null; // { batch: [レシピ], files: [写真のファイル] }
async function openAsk(recipes) {
  const wait = recipes[0]?.wait || 'w' + Date.now().toString(36);
  const batch = [];
  for (const r of recipes) batch.push(r.wait === wait ? r : await put({ ...r, wait }));
  asking = { batch, files: null };
  $('askhead').textContent = `${aiName()}に読んでもらう`;
  $('asksend').lastChild.textContent = `${aiName()}に写真を送る`;
  const share = !!navigator.canShare;
  $('askhow').textContent = share
    ? `出てきた一覧から「${aiName()}」を選んで、そのまま送ってください。一覧にないときは「その他」の中にあります。`
    : `頼み方をコピーして、${aiName()}のページを開きます。ページに貼り付けてから、写真を入れて送ってください。`;
  $('asktext').value = '';
  $('askmore').open = false;
  $('askpics').replaceChildren(
    ...batch.map((r, i) => {
      const im = h('img', { alt: `${i + 1}枚目の写真` });
      Store.photoUrl(r.photo).then((u) => u && (im.src = u));
      return h('figure', {}, im, h('b', { textContent: i + 1 }));
    }),
  );
  show('ask');
  // 共有は、押した瞬間に呼ばないと断られるので、写真は先に用意しておく
  asking.files = await Promise.all(
    batch.map(
      async (r, i) => new File([await Store.photoBlob(r.photo)], `recipe-${i + 1}.jpg`, { type: 'image/jpeg' }),
    ),
  ).catch(() => []);
}
const copyAsk = () => navigator.clipboard?.writeText(askText(asking.batch.length)).catch(() => {});
$('asksend').onclick = () => {
  if (!asking) return;
  const files = asking.files || [];
  const text = askText(asking.batch.length);
  if (files.length && navigator.canShare?.({ files, text })) {
    navigator.share({ files, text }).catch((e) => {
      if (e?.name !== 'AbortError') toast('うまく送れませんでした。もう一度押してください。');
    });
    return;
  }
  // 共有できない機械（パソコンなど）：頼み方をコピーして、AIのページを開く
  copyAsk();
  // window.open は、このアプリでは「レシピを開く」open に上書きされているので、リンクを押す形で開く
  h('a', { href: AIS[aiPref.who].url, target: '_blank', rel: 'noopener' }).click();
  toast('頼み方をコピーしました。開いたページに貼り付けて、写真を入れてください。');
};
$('askcopy').onclick = () => {
  if (!asking) return;
  copyAsk();
  toast(`頼み方をコピーしました。${aiName()}の入力欄に貼り付けてください。`);
};
async function takeReply(text) {
  const { batch } = asking;
  const got = readReply(text, batch.length);
  if (!got?.length) {
    toast(
      text.trim()
        ? '返事の形が読めませんでした。AIに「決まった形でもう一度」と頼んで、コピーし直してください。'
        : '先に、AIの返事をコピーしてください。',
    );
    return;
  }
  const made = [];
  const used = new Set();
  for (const x of got) {
    const base = batch[Math.min(x.photo, batch.length) - 1];
    // 1枚に2つ目のレシピがあったときは、同じ写真で新しいレシピを作る
    const target = used.has(base.id) ? { ...base, id: newId(), at: Date.now() } : byId(base.id) || base;
    used.add(base.id);
    const odd = (i) => x.unsure.some((u) => u && (i.n.includes(u) || u.includes(i.n) || (i.a && u.includes(i.a))));
    made.push(
      await put({
        ...target,
        title: x.title,
        serv: x.serv,
        cat: catFor(x.title, CATS.includes(x.cat) ? x.cat : OTHER),
        ing: x.ing.map((i) => ({ ...i, u: odd(i) })),
        sea: x.sea.map((i) => ({ ...i, u: odd(i) })),
        steps: x.steps,
        memo: x.memo,
        warn: [
          `${aiName()}が読み取りました。分量は、紙と見くらべてください。`,
          ...(x.unsure.length ? [`「${x.unsure.slice(0, 6).join('」「')}」は、AIが読みにくかったところです。`] : []),
        ],
        raw: asText(x),
        check: true,
        wait: '',
      }),
    );
  }
  // 返事に出てこなかった写真は、写真のまま残す
  for (const r of batch) if (!used.has(r.id) && byId(r.id)?.wait) await put({ ...byId(r.id), wait: '' });
  asking = null;
  if (made.length === 1) return open(made[0]);
  show('list');
  list();
  for (const r of made) popRowId(r.id);
  toast(`${made.length}件のレシピができました。1つずつ押して、確かめてください。`);
}
$('askpaste').onclick = async () => {
  if (!asking) return;
  try {
    const t = await navigator.clipboard.readText();
    if (!t.trim()) throw 0;
    await takeReply(t);
  } catch {
    $('askmore').open = true;
    $('asktext').focus();
    toast('下の箱を長押しして「ペースト」を選び、「この文字でレシピにする」を押してください。');
  }
};
$('askgo').onclick = () => asking && takeReply($('asktext').value);
// やっぱりスマホの中で読む
$('asklocal').onclick = async () => {
  if (!asking) return;
  const batch = [];
  for (const r of asking.batch) batch.push(await put({ ...(byId(r.id) || r), wait: '' }));
  asking = null;
  show('list');
  list();
  startOcr(batch);
};
$('aback').onclick = () => {
  asking = null;
  show('list');
  list();
};
