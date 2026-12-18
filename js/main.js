/* 起動。保存してあるものを読みこんで、最初の画面を出す */
(async () => {
  list();
  try {
    const [recipes, designs] = await Promise.all([Store.all('recipes'), Store.all('designs')]);
    all = recipes.map(clean);
    matchCats();
    mine = designs.map(tidy).sort((a, b) => a.at - b.at);
    order();
    loaded = true;
    list();
    // 「場所が足りなくても勝手に消さないで」とスマホにお願いする
    navigator.storage?.persist?.().catch(() => {});
  } catch {
    $('statetext').textContent = 'この画面ではレシピをしまえません。プライベートブラウズを切って、開き直してください。';
  }
})();

// 電話がかかってきたり、別のアプリに移ったりしても、書きかけを失わない
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return;
  if (reading) keepRaw();
  if (draft) {
    const now = fin(draft, draft.check);
    const old = byId(draft.id);
    if (hasText(now) && JSON.stringify(old ? fin(old, old.check) : '') !== JSON.stringify(now))
      put(now).catch(() => {});
  }
  if (ed && edJson() !== first) putD(structuredClone(ed)).catch(() => {});
});

// iPhone の Safari で開いているときは、先にホーム画面へ入れてもらう
// （Safari とホーム画面のアプリでは、しまう場所が別々になるため）
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let skipInstall = false;
try {
  skipInstall = localStorage.getItem('recipe-skip-install') === '1';
} catch {}
$('install').hidden = !isIOS || standalone || skipInstall;
$('iskip').onclick = () => {
  $('install').hidden = true;
  try {
    localStorage.setItem('recipe-skip-install', '1');
  } catch {}
};

// 電波がなくても開けるようにする
if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
  navigator.serviceWorker.register('sw.js').catch(() => {});
