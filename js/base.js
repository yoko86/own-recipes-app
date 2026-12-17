/* 共通の道具と配色 */

const $ = (i) => document.getElementById(i);
const h = (t, p = {}, ...c) => {
  const e = Object.assign(document.createElement(t), p);
  e.append(...c);
  return e;
};
// 配色。ink=文字, acc=大事なボタン, light=背景, sec=見出しの帯。raw=見本に出す元の4色
const THEMES = [
  { n: 'テラコッタ', ink: '#6c5442', acc: '#c96a49', light: '#e6e2bd', sec: '#71b9a5' },
  { n: '夕ぐれ', ink: '#503d5a', acc: '#d46c4c', light: '#ecc89b', sec: '#577b8a', sh: '#faf0e3' },
  { n: '若草', ink: '#554743', acc: '#cb5a44', light: '#c1cfb0', sec: '#a4ac94', raw: '#76635d' },
  { n: 'くすみ青', ink: '#30464d', acc: '#a16b56', light: '#e2d7a7', sec: '#709f9d', raw: '#567d89' },
  { n: 'さんご', ink: '#473438', acc: '#dd826f', light: '#e1c1a5', sec: '#6d9891', raw: '#76575d', oa: '#473438' },
];
let T = THEMES[0];
const mix = (a, b, t) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
for (const t of THEMES) {
  const p = (t.paper = mix(t.light, '#ffffff', 0.72));
  t.tone = {
    paper: p,
    sunk: mix(t.light, p, 0.45),
    tab: mix(t.light, t.ink, 0.13),
    tint: mix(p, t.acc, 0.24),
    pick: mix(p, t.acc, 0.15),
    hair: mix(t.light, t.ink, 0.22),
    info: mix(p, t.sec, 0.32),
  };
}
function dress(i) {
  T = THEMES[i] || THEMES[0];
  const S = document.documentElement.style;
  for (const k in T.tone) S.setProperty('--' + k, T.tone[k]);
  for (const k of ['ink', 'acc', 'light', 'sec']) S.setProperty('--' + k, T[k]);
  S.setProperty('--onacc', T.oa || T.paper);
  S.setProperty('--onsec', T.sh || T.ink);
  $('themes').replaceChildren(
    ...THEMES.map((t, j) => {
      const b = h(
        'button',
        {
          onclick() {
            dress(j);
            try {
              localStorage.setItem('recipe-theme', j);
            } catch {}
          },
        },
        h(
          'span',
          {},
          ...[t.raw || t.ink, t.acc, t.light, t.sec].map((c) => {
            const e = h('i');
            e.style.background = c;
            return e;
          }),
        ),
        t.n,
      );
      b.setAttribute('aria-pressed', t === T);
      return b;
    }),
  );
}
{
  let i = 0;
  try {
    i = +localStorage.getItem('recipe-theme') || 0;
  } catch {}
  dress(i);
}
const CATS = ['主菜', '副菜', '汁物', 'ごはん・麺', '漬物', 'お菓子', 'その他'];
let all = [],
  loaded = false,
  sel = [],
  cat = '',
  view = 'list',
  draft = null,
  per = 4,
  picked = -1,
  slots = [];

// 使っている機械（共有のしかたと、説明文を変えるため）
const isIOS =
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(navigator.userAgent);
