/* レシピの出し入れと、最初の画面の一覧 */
/* ---------- 保存 ---------- */
const str = (v, n = 2000) => (v == null ? '' : String(v).slice(0, n));
const clean = (r) => ({
  id: str(r.id, 60),
  title: str(r.title, 200),
  serv: str(r.serv, 60),
  cat: str(r.cat, 12).trim() || 'その他',
  ing: (r.ing || []).map(row),
  sea: (r.sea || []).map(row),
  steps: (r.steps || []).map((s) => str(s)),
  memo: str(r.memo, 4000),
  warn: (r.warn || []).map((s) => str(s, 300)),
  check: !!r.check,
  demo: !!r.demo,
  photo: str(r.photo, 200),
  wait: str(r.wait, 40), // AIの返事を待っている組の印
  raw: str(r.raw, 20000),
  at: Number(r.at) || Date.now(),
});
const row = (x) => ({ n: str(x?.n, 200), a: str(x?.a, 100), u: !!x?.u });
const newId = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function put(r) {
  r = clean(r);
  try {
    await Store.put('recipes', r);
  } catch (e) {
    toast('保存できませんでした。スマホの空き容量を確かめてください。');
    throw e;
  }
  all = [r, ...all.filter((x) => x.id !== r.id)];
  order();
  return r;
}
async function drop(id) {
  all = all.filter((x) => x.id !== id);
  sel = sel.filter((x) => x !== id);
  await Store.del('recipes', id).catch(() => toast('消せませんでした。'));
}
const order = () => all.sort((a, b) => b.at - a.at);
const byId = (id) => all.find((r) => r.id === id);

/* ---------- 画面 ---------- */
function show(v) {
  view = v;
  for (const s of ['list', 'prep', 'read', 'edit', 'share', 'print', 'design', 'kinds', 'ask']) $(s).hidden = s !== v;
  $('selbar').hidden = v !== 'list' || !sel.length;
  scrollTo(0, 0);
  if (typeof peekFor === 'function') peekFor(v);
}
let tt, undoFn;
function toast(m, undo, end) {
  clearTimeout(tt);
  $('toasttext').textContent = m;
  $('undo').hidden = !undo;
  undoFn = undo;
  $('toast').hidden = false;
  tt = setTimeout(
    () => {
      $('toast').hidden = true;
      end?.();
    },
    undo ? 8000 : 5000,
  );
}
$('undo').onclick = () => {
  clearTimeout(tt);
  $('toast').hidden = true;
  undoFn?.();
};

const kana = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));
/* ---------- 並べ方 ---------- */
const saveSetting = (k, v) => {
  try {
    localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  } catch {}
};
const loadSetting = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v == null ? d : typeof d === 'string' ? v : JSON.parse(v);
  } catch {
    return d;
  }
};
let sortBy = loadSetting('recipe-sort', 'used');
let seen = loadSetting('recipe-seen', {});
// 開いたときを覚えておく。「最近見た順」で上に来る
function markSeen(id) {
  seen[id] = Date.now();
  const ids = Object.keys(seen);
  if (ids.length > 2000) for (const k of ids.filter((k) => !byId(k))) delete seen[k];
  saveSetting('recipe-seen', seen);
}
// レシピのidには、入れたときの時刻が入っている
const born = (r) => {
  const t = parseInt(r.id.slice(1, 9), 36);
  return t > 1.5e12 && t < 4e12 ? t : r.at;
};
const yomi = new Intl.Collator('ja');
const SORTS = {
  used: (a, b) => Math.max(seen[b.id] || 0, b.at) - Math.max(seen[a.id] || 0, a.at),
  born: (a, b) => born(b) - born(a),
  old: (a, b) => born(a) - born(b),
  // 名前のないものは最後。漢字は読みがわからないので、かなのあとに並ぶ
  name: (a, b) => !a.title - !b.title || yomi.compare(kana(a.title), kana(b.title)),
};
$('sort').value = SORTS[sortBy] ? sortBy : (sortBy = 'used');
let listAnim = false;
$('sort').onchange = () => {
  sortBy = $('sort').value;
  saveSetting('recipe-sort', sortBy);
  listAnim = true;
  list();
};

function hits() {
  const q = kana($('q').value.trim());
  return all
    .filter(
      (r) =>
        (!cat || r.cat === cat) &&
        (!q || kana([r.title, r.memo, ...r.ing.map((x) => x.n), ...r.sea.map((x) => x.n)].join(' ')).includes(q)),
    )
    .sort(SORTS[sortBy]);
}
function list() {
  const none = !all.length;
  $('hello').hidden = !none;
  $('tools').hidden = none;
  $('state').hidden = !none;
  $('statetext').textContent = loaded ? 'まだレシピがありません。' : 'レシピを読み込んでいます…';
  $('demo').hidden = !loaded || !none;
  $('undemo').hidden = !all.some((r) => r.demo);
  $('count').textContent = `しまってあるレシピ ${all.length}件`;
  // 種類は、レシピがまだないものもふくめて、いつも全部並べる。押すとしぼり込める
  if (cat && !CATS.includes(cat)) cat = '';
  $('cats').replaceChildren(
    ...['', ...CATS].map((c) => {
      const b = h('button', {
        textContent: c || 'すべて',
        onclick() {
          if (cat === c) return;
          cat = c;
          listAnim = true;
          list();
        },
      });
      b.setAttribute('aria-pressed', c === cat);
      return b;
    }),
    $('tokinds'),
  );
  const hs = hits();
  const anim = listAnim;
  listAnim = false;
  $('sortwrap').hidden = hs.length < 2;
  $('nohit').hidden = none || !!hs.length;
  $('nohit').textContent =
    cat && !$('q').value.trim()
      ? `「${cat}」のレシピは、まだありません。`
      : '見つかりませんでした。ほかの言葉でさがしてください。';
  $('all').textContent = hs.length && hs.every((r) => sel.includes(r.id)) ? '全部はずす' : '全部えらぶ';
  $('rows').replaceChildren(
    ...hs.map((r) => {
      const c = h('input', {
          type: 'checkbox',
          checked: sel.includes(r.id),
          onchange() {
            sel = c.checked ? [...sel, r.id] : sel.filter((x) => x !== r.id);
            on.textContent = c.checked ? 'えらび中' : 'えらぶ';
            bar();
          },
        }),
        on = h('span', { textContent: c.checked ? 'えらび中' : 'えらぶ' });
      c.setAttribute('aria-label', (r.title || '名前のないレシピ') + 'をえらぶ');
      const b = h(
        'button',
        {
          onclick() {
            // 読み取り中や、AIの返事を待っているものは、それぞれの係にまかせる
            if (typeof rowClick === 'function' && rowClick(r)) return;
            markSeen(r.id);
            !hasText(r) && r.photo ? openRead(r) : open(r);
          },
        },
        h('b', { textContent: r.title || (hasText(r) ? '名前のないレシピ' : '撮った紙') }),
        h('span', {
          className: 'small',
          textContent:
            [...r.ing, ...r.sea].map((x) => x.n).join('、') ||
            (hasText(r)
              ? '材料はまだありません'
              : new Date(r.at).toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' }) + 'に撮りました'),
        }),
      );
      const state = typeof rowState === 'function' ? rowState(r) : '';
      if (state) b.append(h('span', { className: 'tag wait', textContent: state }));
      else if (r.check)
        b.append(
          h('span', { className: 'tag chk2', textContent: hasText(r) ? '確認してください' : '文字を入れてください' }),
        );
      if (r.demo) b.append(h('span', { className: 'tag', textContent: '見本' }));
      const li = h('li', {}, h('label', {}, c, on), b);
      li.dataset.id = r.id;
      return li;
    }),
  );
  // 種類や並べ方をかえたときだけ、上から順にふわっと出す
  if (anim)
    [...$('rows').children].forEach((li, i) => {
      li.style.setProperty('--i', Math.min(i, 10));
      li.classList.add('pop');
    });
  bar();
}
function bar() {
  $('selbar').hidden = view !== 'list' || !sel.length;
  $('selnum').textContent = sel.length + '件えらび中';
  const hs = hits();
  $('all').textContent = hs.length && hs.every((r) => sel.includes(r.id)) ? '全部はずす' : '全部えらぶ';
}
$('q').oninput = list;
$('all').onclick = () => {
  const ids = hits().map((r) => r.id);
  sel = ids.every((i) => sel.includes(i))
    ? sel.filter((i) => !ids.includes(i))
    : [...sel, ...ids.filter((i) => !sel.includes(i))];
  list();
};
$('clear').onclick = () => {
  sel = [];
  list();
};

/* ---------- 見本 ---------- */
const I = (s) =>
  s.split('|').map((x) => {
    const [n, a] = x.split(':');
    return { n, a };
  });
const DEMO = [
  {
    title: '肉じゃが',
    serv: '4人分',
    cat: '主菜',
    ing: I('牛こま切れ肉:200g|じゃがいも:4個|玉ねぎ:1個|にんじん:1本|しらたき:1袋'),
    sea: I('だし汁:400ml|しょうゆ:大さじ3|みりん:大さじ2|砂糖:大さじ2|酒:大さじ2'),
    steps: [
      'じゃがいもは4つに切り、水にさらす。玉ねぎはくし形、にんじんは乱切りにする。',
      '鍋に油を熱して肉をいため、色が変わったら野菜としらたきを加える。',
      'だし汁、酒、砂糖、みりんを入れ、落としぶたをして10分煮る。',
      'しょうゆを加え、汁が少なくなるまで10分ほど煮る。',
    ],
    memo: '一度冷ますと味がしみる。',
  },
  {
    title: 'きんぴらごぼう',
    serv: '4人分',
    cat: '副菜',
    ing: I('ごぼう:1本|にんじん:1/2本|白いりごま:大さじ1|ごま油:大さじ1'),
    sea: I('しょうゆ:大さじ2|みりん:大さじ1|酒:大さじ1|砂糖:大さじ1|赤とうがらし:1本'),
    steps: [
      'ごぼうとにんじんを細切りにし、ごぼうは水にさらして水気を切る。',
      'ごま油で赤とうがらしとごぼうをいため、にんじんを加える。',
      '調味料を入れて汁気がなくなるまでいため、ごまをふる。',
    ],
    memo: 'お弁当にも。',
  },
  {
    title: 'ほうれん草のごま和え',
    serv: '2人分',
    cat: '副菜',
    ing: I('ほうれん草:1束|すりごま:大さじ2'),
    sea: I('しょうゆ:小さじ2|砂糖:小さじ1'),
    steps: ['ほうれん草を塩ゆでして水にとり、しっかりしぼる。', '4cmの長さに切り、すりごまと調味料で和える。'],
    memo: '',
  },
  {
    title: 'だし巻き卵',
    serv: '2人分',
    cat: '副菜',
    ing: I('卵:3個|だし汁:大さじ3|油:適量'),
    sea: I('うす口しょうゆ:小さじ1|みりん:小さじ1|塩:ひとつまみ'),
    steps: [
      '卵を溶き、だし汁と調味料を混ぜる。',
      '卵焼き器に油をひき、卵液を3回に分けて流し、そのつど巻く。',
      '巻きすで形を整え、少し置いてから切る。',
    ],
    memo: '火は中火のまま、手早く。',
  },
];
$('demo').onclick = async () => {
  const t = Date.now();
  for (const [i, d] of DEMO.entries()) await put({ ...d, id: newId(), demo: true, at: t - i }).catch(() => {});
  sel = all.filter((r) => r.demo).map((r) => r.id);
  list();
};
$('undemo').onclick = async () => {
  const gone = all.filter((r) => r.demo);
  for (const r of gone) await drop(r.id);
  list();
  toast('見本を消しました。', async () => {
    for (const r of gone) await put(r).catch(() => {});
    list();
  });
};
