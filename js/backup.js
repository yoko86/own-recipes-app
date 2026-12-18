/*
 * 控え（バックアップ）。レシピ・見た目・写真を1つのファイルにして外に出す。
 * データはスマホの中だけにあるので、機種変更や故障のときはこのファイルで戻す。
 */
const toBase64 = (blob) =>
  new Promise((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result).split(',')[1] || '');
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });
const fromBase64 = (b64, type) => {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new Blob([bytes], { type });
};
const stamp = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// 写真が多くても止まらないよう、1枚ずつつないで1つのファイルにする
async function makeBackup() {
  const recipes = all.filter((r) => !r.demo);
  const ids = [...new Set(recipes.map((r) => r.photo).filter(Boolean))];
  const parts = [
    `{"app":"uchi-no-recipe","version":1,"savedAt":${JSON.stringify(new Date().toISOString())},\n"recipes":${JSON.stringify(recipes)},\n"designs":${JSON.stringify(mine)},\n"cats":${JSON.stringify(CATS)},\n"photos":[`,
  ];
  let n = 0;
  for (const id of ids) {
    const blob = await Store.photoBlob(id);
    if (!blob) continue;
    parts.push(
      `${n++ ? ',' : ''}\n{"id":${JSON.stringify(id)},"type":${JSON.stringify(blob.type)},"data":"${await toBase64(blob)}"}`,
    );
  }
  parts.push('\n]}\n');
  return new File(parts, `うちのレシピ帳の控え_${stamp()}.json`, { type: 'application/json' });
}

let backupFile = null;
const backupInfo = () => {
  let last = '';
  try {
    last = localStorage.getItem('recipe-backup') || '';
  } catch {}
  $('blast').textContent = last ? `最後に控えを取った日：${last}` : 'まだ控えを取っていません。';
};
$('bmake').onclick = async () => {
  if (!all.some((r) => !r.demo)) return toast('まだ控えるレシピがありません。');
  busy('控えを作っています');
  try {
    backupFile = await makeBackup();
    $('bsend').hidden = false;
    $('bmake').hidden = true;
    $('bsend').focus();
  } catch {
    toast('控えを作れませんでした。もう一度押してください。');
  }
  busy('');
};
$('bsend').onclick = async () => {
  if (!backupFile || !(await give([backupFile]))) return;
  try {
    localStorage.setItem('recipe-backup', stamp().replace(/-/g, '/'));
  } catch {}
  backupFile = null;
  $('bsend').hidden = true;
  $('bmake').hidden = false;
  backupInfo();
  toast('控えを外に出しました。なくさない場所に置いてください。');
};

$('bload').onclick = () => $('bfile').click();
$('bfile').onchange = async () => {
  const f = $('bfile').files[0];
  $('bfile').value = '';
  if (!f) return;
  busy('レシピを入れています');
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.recipes)) throw new Error('形がちがう');
    // すでにあるレシピは上書きしない。あとから直したところを守るため
    const fresh = d.recipes.filter((r) => !r.id || !byId(String(r.id)));
    const skipped = d.recipes.length - fresh.length;
    const wanted = new Set(fresh.map((r) => r.photo));
    for (const p of d.photos || [])
      if (wanted.has(p.id)) await Store.putPhoto(fromBase64(p.data, p.type), String(p.id));
    for (const r of fresh) await put({ ...r, id: r.id || newId() });
    // 種類は、今ある並びを変えずに、足りないものだけ足す
    if (Array.isArray(d.cats)) for (const c of neatCats(d.cats)) if (!CATS.includes(c)) addCat(c);
    matchCats();
    for (const x of d.designs || []) if (!mine.some((m) => m.id === x.id)) await putD(x);
    list();
    const kept = skipped ? `（もうある${skipped}件は、そのままです）` : '';
    toast(fresh.length ? `${fresh.length}件のレシピを入れました。${kept}` : `新しいレシピはありませんでした。${kept}`);
  } catch {
    toast('このファイルは入れられませんでした。「うちのレシピ帳」と名前のついたファイルをえらんでください。');
  }
  busy('');
};
backupInfo();
