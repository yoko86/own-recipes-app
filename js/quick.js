/*
 * 押すだけで入れる（何人分・調味料）
 * これまでのレシピでよく使ったものほど、前に出す。まだ少ないうちは、ふつうの順で出す。
 */
const mineOnly = () => all.filter((r) => !r.demo && r.id !== draft?.id);
const countUp = (list) => {
  const n = new Map();
  for (const x of list) if (x) n.set(x, (n.get(x) || 0) + 1);
  return n;
};
// よく使う順。同じ回数なら、もとの並びのまま
const oftenFirst = (used, usual) => {
  const n = countUp(used);
  const base = [...usual, ...[...n.keys()].filter((x) => !usual.includes(x))];
  return base.map((x, i) => [x, n.get(x) || 0, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]);
};

/* ---------- 何人分 ---------- */
function servChips() {
  const used = mineOnly()
    .map((r) => r.serv)
    .filter((s) => s && s.length <= 8);
  const last = used[0]; // all は新しい順に並んでいる
  const rest = oftenFirst(used, ['2人分', '4人分', '3人分', '1人分', '5人分', '6人分'])
    .map((x) => x[0])
    .filter((s) => s !== last);
  $('servpick').replaceChildren(
    ...[last, ...rest]
      .filter(Boolean)
      .slice(0, 6)
      .map((s) => {
        const b = h('button', {
          type: 'button',
          onclick() {
            draft.serv = $('serv').value = s;
            servChips();
          },
        });
        if (s === last) b.append(h('span', { className: 'small', textContent: '前と同じ ' }));
        b.append(s);
        b.setAttribute('aria-pressed', $('serv').value.trim() === s);
        return b;
      }),
  );
}
// 「4」とだけ打ったら「4人分」にする
$('serv').onblur = () => {
  const v = $('serv').value.normalize('NFKC').trim();
  if (!/^\d+(?:\s*[~〜-]\s*\d+)?$/.test(v)) return;
  draft.serv = $('serv').value = v.replace(/\s*[~-]\s*/, '〜') + '人分';
  servChips();
};

/* ---------- 調味料：名前 → はかり方 → 数 ---------- */
const SEA_USUAL =
  'しょうゆ みりん 酒 砂糖 塩 酢 みそ だし汁 こしょう ごま油 サラダ油 水 オリーブ油 めんつゆ 片栗粉 バター マヨネーズ ケチャップ ソース コンソメ 鶏ガラスープの素 はちみつ 豆板醤 オイスターソース 白だし ポン酢 カレー粉 赤唐辛子 にんにく しょうが'.split(
    ' ',
  );
// 数を聞かなくてよい言い方
const ROUGH = ['少々', '適量', 'ひとつまみ', 'お好みで'];
const UNITS = ['大さじ', '小さじ', 'ml', 'カップ', 'g', '個', '本', '枚', 'かけ', 'パック', '切れ'];
// 材料（肉や野菜）のはかり方
const FOOD_UNITS = ['g', '個', '本', '枚', 'パック', '切れ', 'カップ', '適量', '少々'];
const NUMS = {
  大さじ: ['1/2', '1', '1と1/2', '2', '3', '4', '5', '6'],
  小さじ: ['1/4', '1/2', '1', '1と1/2', '2', '3'],
  カップ: ['1/4', '1/3', '1/2', '3/4', '1', '1と1/2', '2', '3'],
  ml: ['30', '50', '100', '150', '200', '300', '400', '500'],
  g: ['5', '10', '15', '20', '30', '50', '100', '200'],
  個: ['1/2', '1', '2', '3', '4'],
  本: ['1/2', '1', '2', '3', '4'],
  枚: ['1', '2', '3', '4', '5'],
  かけ: ['1/2', '1', '2', '3'],
  パック: ['1/2', '1', '2', '3'],
  切れ: ['1', '2', '3', '4', '6'],
};
const writeAmount = (n, u) => (/さじ$/.test(u) ? u + n : n + u);
const readAmount = (a) => {
  const t = String(a).normalize('NFKC').replace(/\s/g, '').replace(/\+/, 'と');
  if (ROUGH.includes(t)) return { u: t, n: '' };
  const m =
    t.match(/^(大さじ|小さじ|カップ)([\d./と]+)/) ||
    t.match(/^([\d./と]+)(ml|cc|g|カップ|個|コ|本|枚|かけ|パック|切れ)/i);
  if (!m) return null;
  const [n, u] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
  return { n, u: { cc: 'ml', コ: '個' }[u] || u };
};
// その調味料でよく使うはかり方。使ったことがなければ、ものの性質から考える
function usualUnits(name) {
  if (/^(塩|こしょう|塩こしょう|黒こしょう)$/.test(name))
    return ['少々', '小さじ', 'ひとつまみ', '適量', 'g', '大さじ'];
  if (/(唐辛子|鷹の爪)$/.test(name) && !/[一七]味/.test(name)) return ['本', '少々', '適量'];
  if (/^(水|だし汁|お湯|牛乳|豆乳|めんつゆ)$/.test(name)) return ['ml', 'カップ', '大さじ', '適量'];
  if (/^(バター|マーガリン)$/.test(name)) return ['g', '大さじ', '適量'];
  if (/^(にんにく|しょうが|生姜)$/.test(name)) return ['かけ', 'g', '小さじ', '枚', '少々'];
  if (/^(コンソメ|固形コンソメ)$/.test(name)) return ['個', '小さじ', '大さじ', 'g'];
  return ['大さじ', '小さじ', 'ml', 'g', 'カップ', '少々', '適量', 'お好みで'];
}

const pickBox = $('pick');
// seaPick = { name, unit, row }。row があるときは、その行の分量を入れ直す
let seaPick = null;
let pickMore = false;
let pickSaid = '';
// line を渡すと、その行のすぐ下に出す（材料の行で押したときに、調味料の下まで飛ばないように）
function openPick(row = null, line = null) {
  if (line) line.append(pickBox);
  else $('adds').before(pickBox);
  pickBox.classList.remove('in');
  void pickBox.offsetWidth;
  pickBox.classList.add('in');
  seaPick = { name: row?.n.trim() || '', unit: '', row, ing: !!row && draft.ing.includes(row) };
  pickMore = false;
  pickSaid = '';
  pickView();
}
function closePick() {
  seaPick = null;
  pickBox.hidden = true;
  $('adds').before(pickBox);
  $('adds').hidden = false;
}
function finishPick(amount) {
  const { name, row: old } = seaPick;
  if (old) {
    old.a = amount;
    old.u = false;
    closePick();
    rows('ing');
    rows('sea');
    popRow(old);
    toast(`${name || 'この行'}を「${amount || '分量なし'}」にしました。`);
    return;
  }
  const made = row({ n: name, a: amount });
  draft.sea.push(made);
  rows('sea');
  popRow(made);
  seaPick = { name: '', unit: '', row: null };
  pickSaid = `${name} ${amount} を足しました。`.replace(/ {2,}/, ' ');
  pickView();
}
function pickView(typing = false) {
  const box = pickBox;
  const { name, unit, row: old, ing } = seaPick;
  const past = [...all.flatMap((r) => (r.demo ? [] : [...r.sea, ...r.ing]))];
  const button = (text, onclick, className = '') =>
    h('button', { type: 'button', textContent: text, onclick, className });
  const chips = (...b) => h('div', { className: 'chips' }, ...b);
  const set = (p) => {
    Object.assign(seaPick, p);
    pickView();
  };
  // 自分で打つ欄。名前のときは文字、数のときは数字のキーボードを出す
  const typeIn = (label, numeric, done) => {
    const e = h('input', { placeholder: label, autocomplete: 'off', inputMode: numeric ? 'decimal' : 'text' });
    e.setAttribute('aria-label', label);
    const ok = () => (e.value.trim() ? done(e.value.normalize('NFKC').trim()) : e.focus());
    e.onkeydown = (ev) => {
      if (ev.key !== 'Enter' || ev.isComposing) return;
      ev.preventDefault();
      ok();
    };
    return h('div', { className: 'typein' }, e, button('決める', ok, 'dark'));
  };
  const trail = h('div', { className: 'trail' });
  if (name && !old) trail.append(button(`${name} ×`, () => set({ name: '', unit: '' }), 'dark'));
  if (name && old) trail.append(h('b', { textContent: name }));
  if (unit) trail.append(button(`${unit} ×`, () => set({ unit: '' }), 'dark'));
  const parts = [];
  let ask;
  if (!name && !old) {
    ask = draft.sea.length ? '次は、どれを足しますか？' : 'どれを足しますか？';
    const have = draft.sea.map((x) => x.n.trim());
    const names = oftenFirst(
      past.map((x) => x.n.trim()).filter((n) => SEA_USUAL.includes(n) || (isSeasoning(n) && n.length <= 9)),
      SEA_USUAL,
    )
      .map((x) => x[0])
      .filter((n) => !have.includes(n));
    parts.push(chips(...names.slice(0, pickMore ? 40 : 12).map((n) => button(n, () => set({ name: n })))));
    if (typing) parts.push(typeIn('調味料の名前', false, (v) => set({ name: v })));
    else
      parts.push(
        h(
          'div',
          { className: 'typein' },
          ...(pickMore || names.length <= 12
            ? []
            : [
                button('もっと見る', () => {
                  pickMore = true;
                  pickView();
                }),
              ]),
          button('ほかの名前を書く', () => pickView(true)),
        ),
      );
  } else if (!unit) {
    ask = 'どうやって、はかりますか？';
    const usual = ing && !isSeasoning(name) ? FOOD_UNITS : usualUnits(name);
    const used = past.filter((x) => x.n.trim() === name).map((x) => readAmount(x.a)?.u);
    const units = oftenFirst(used, usual).map((x) => x[0]);
    const more = [...UNITS, ...ROUGH].filter((u) => !units.includes(u));
    const unitButton = (u) => button(u, () => (ROUGH.includes(u) ? finishPick(u) : set({ unit: u })));
    parts.push(chips(...units.map(unitButton)));
    if (typing) parts.push(chips(...more.map(unitButton)));
    parts.push(
      h(
        'div',
        { className: 'typein' },
        ...(typing || !more.length ? [] : [button('ほかのはかり方', () => pickView(true))]),
        button('分量は書かない', () => finishPick('')),
      ),
    );
  } else {
    ask = `${unit}の数は？`;
    const used = past
      .filter((x) => x.n.trim() === name)
      .map((x) => readAmount(x.a))
      .filter((x) => x?.u === unit)
      .map((x) => x.n);
    // 数は小さい順のほうがさがしやすいので、並びはかえずに、よく使う数を足すだけにする
    const value = (n) =>
      n.split('と').reduce((s, x) => s + (x.includes('/') ? x.split('/')[0] / x.split('/')[1] : +x), 0);
    const nums = [...new Set([...NUMS[unit], ...used])].sort((a, b) => value(a) - value(b)).slice(0, 12);
    parts.push(chips(...nums.map((n) => button(writeAmount(n, unit), () => finishPick(writeAmount(n, unit))))));
    parts.push(
      typing
        ? typeIn('数（例 2.5）', true, (v) => finishPick(writeAmount(v, unit)))
        : h(
            'div',
            { className: 'typein' },
            button('ほかの数を打つ', () => pickView(true)),
          ),
    );
  }
  box.replaceChildren(
    ...(pickSaid && !name ? [h('p', { className: 'said', textContent: pickSaid })] : []),
    ...(trail.childNodes.length ? [trail] : []),
    h('b', { className: 'ask', textContent: ask }),
    ...parts,
    button(old ? 'やめる' : 'おわる', closePick, 'txt'),
  );
  box.hidden = false;
  $('adds').hidden = !old;
  // 1つ進むごとに、中身をふわっと入れかえる
  box.querySelectorAll('.chips button').forEach((b, i) => b.style.setProperty('--i', Math.min(i, 14)));
  box.classList.remove('step');
  void box.offsetWidth;
  box.classList.add('step');
  if (typing) box.querySelector('.typein input')?.focus();
  box.scrollIntoView({ block: 'nearest' });
}
