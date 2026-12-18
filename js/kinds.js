/*
 * 料理の種類（主菜・副菜・たれ…）
 * はじめの7つに、足す・名前をかえる・並べかえる・消す、ができる。
 * 「その他」だけは、行き先のなくなったレシピの受け皿なので、いつも残す。
 */
const FIRST_CATS = ['主菜', '副菜', '汁物', 'ごはん・麺', '漬物', 'お菓子', 'その他'];
const CAT_IDEAS = ['たれ・ソース', '常備菜', 'お弁当', 'パン', '鍋もの', '行事の料理'];
const OTHER = 'その他';
const neatCats = (list) => {
  const out = [
    ...new Set(
      (list || [])
        .map((c) =>
          String(c ?? '')
            .trim()
            .slice(0, 12),
        )
        .filter(Boolean),
    ),
  ];
  return out.includes(OTHER) ? out : [...out, OTHER];
};
let CATS = FIRST_CATS;
try {
  const kept = JSON.parse(localStorage.getItem('recipe-cats'));
  if (Array.isArray(kept)) CATS = neatCats(kept);
} catch {}
function keepCats(list) {
  CATS = neatCats(list);
  try {
    localStorage.setItem('recipe-cats', JSON.stringify(CATS));
  } catch {}
}
// 控えから戻したときなど、一覧にない種類のレシピがあれば、種類のほうを足す
function matchCats() {
  const lost = [...new Set(all.map((r) => r.cat))].filter((c) => !CATS.includes(c));
  if (!lost.length) return;
  const i = CATS.indexOf(OTHER);
  keepCats([...CATS.slice(0, i), ...lost, ...CATS.slice(i)]);
}
// 読み取ったときの種類。「焼肉のたれ」なら、自分で足した「たれ・ソース」に入れる
function catFor(title, guess) {
  const t = kana(title || '');
  const own = CATS.filter((c) => !FIRST_CATS.includes(c)).find((c) =>
    kana(c)
      .split(/[・、,\/\s]/)
      .some((w) => w.length > 1 && t.includes(w)),
  );
  return own || (CATS.includes(guess) ? guess : OTHER);
}
async function moveCat(from, to) {
  for (const r of all.filter((x) => x.cat === from)) await put({ ...r, cat: to }).catch(() => {});
}

/* ---------- 種類をなおす画面 ---------- */
function kinds() {
  const last = CATS.length - 1;
  const swap = (i, j) => {
    const next = [...CATS];
    [next[i], next[j]] = [next[j], next[i]];
    // 入れかわる2つの行が、もとの場所からすべって動くように見せる
    const rowsNow = $('kindlist').children;
    const dy = rowsNow[j].getBoundingClientRect().top - rowsNow[i].getBoundingClientRect().top;
    keepCats(next);
    kinds();
    const moved = $('kindlist').children;
    for (const [k, from] of [
      [j, -dy],
      [i, dy],
    ])
      moved[k].animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], {
        duration: 260,
        easing: 'cubic-bezier(.2,.9,.3,1.15)',
      });
    moved[j].classList.add('pop');
    // 続けて押せるように、動いた先の同じボタンに合わせておく
    const row = $('kindlist').children[j];
    const same = row.querySelector(j < i ? '.up' : '.down');
    (same.disabled ? row.querySelector(j < i ? '.down' : '.up') : same).focus();
  };
  $('kindlist').replaceChildren(
    ...CATS.map((c, i) => {
      const n = all.filter((r) => r.cat === c).length;
      const arrow = (cls, mark, label, j, off) => {
        const b = h('button', { className: cls, textContent: mark, disabled: off, onclick: () => swap(i, j) });
        b.setAttribute('aria-label', `${c}を${label}`);
        return b;
      };
      const name = h('input', { value: c, maxLength: 12, readOnly: c === OTHER, autocomplete: 'off' });
      name.setAttribute('aria-label', '種類の名前');
      name.onkeydown = (e) => e.key === 'Enter' && !e.isComposing && name.blur();
      name.onchange = async () => {
        const v = name.value.trim();
        if (!v || v === c) return kinds();
        if (CATS.includes(v)) {
          toast(`「${v}」は、もうあります。`);
          return kinds();
        }
        keepCats(CATS.map((x) => (x === c ? v : x)));
        if (cat === c) cat = v;
        await moveCat(c, v);
        kinds();
        toast(`「${c}」を「${v}」にかえました。`);
      };
      const del = h('button', { className: 'x', textContent: '×' });
      del.setAttribute('aria-label', `${c}を消す`);
      del.onclick = async () => {
        const before = [...CATS];
        const gone = all.filter((r) => r.cat === c);
        keepCats(CATS.filter((x) => x !== c));
        if (cat === c) cat = '';
        await moveCat(c, OTHER);
        kinds();
        toast(`「${c}」を消しました。${gone.length ? `${gone.length}件は「その他」に入れました。` : ''}`, async () => {
          keepCats(before);
          for (const r of gone) await put(r).catch(() => {});
          if (view === 'kinds') kinds();
          else list();
        });
      };
      return h(
        'li',
        {},
        arrow('up', '↑', '上へ', i - 1, i === 0),
        arrow('down', '↓', '下へ', i + 1, i === last),
        h('div', {}, name, h('span', { className: 'small', textContent: `レシピ ${n}件` })),
        c === OTHER ? h('span') : del,
      );
    }),
  );
  const ideas = CAT_IDEAS.filter((c) => !CATS.includes(c));
  $('kindideas').hidden = !ideas.length;
  $('ideachips').replaceChildren(
    ...ideas.map((c, i) => {
      const b = h('button', { textContent: '＋ ' + c, onclick: () => addCat(c) && (kinds(), fresh(c)) });
      b.style.setProperty('--i', i);
      return b;
    }),
  );
}
// 足したばかりの種類を光らせる
const fresh = (c) => $('kindlist').children[CATS.indexOf(c)]?.classList.add('pop');
// 新しい種類は「その他」のすぐ前に入れる
function addCat(name) {
  const v = name.trim().slice(0, 12);
  if (!v) return false;
  if (CATS.includes(v)) {
    toast(`「${v}」は、もうあります。`);
    return false;
  }
  const i = CATS.indexOf(OTHER);
  keepCats([...CATS.slice(0, i), v, ...CATS.slice(i)]);
  return true;
}
$('kindform').onsubmit = (e) => {
  e.preventDefault();
  const v = $('kindnew').value;
  if (!addCat(v)) return $('kindnew').focus();
  $('kindnew').value = '';
  kinds();
  fresh(v.trim().slice(0, 12));
  toast(`「${v.trim()}」を足しました。`);
};
$('tokinds').onclick = () => {
  kinds();
  show('kinds');
};
$('kback').onclick = () => {
  show('list');
  list();
};
