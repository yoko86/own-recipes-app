/*
 * 答え合わせと並べ直し
 * ocr.js が出した「行の位置」と「いくつかの読み方」から、1つのレシピの文字にまとめる。
 * 読み方が割れたところは unsure に入れて、あとで人に確かめてもらう。
 */
const nodeSide = typeof module !== 'undefined';
const GW = nodeSide ? { ...require('./words.js'), ...require('./parse.js') } : null;
const gw = (k) =>
  GW
    ? GW[k]
    : {
        FOOD_WORDS,
        DISH_WORDS,
        GROUP_WORDS,
        LIQUID,
        parseRecipe,
        joinSplit,
        isSeasoning,
        RE_AMOUNT_ONLY,
        RE_TAIL,
        RE_HEAD,
        RE_SERV,
        SENTENCE_END,
      }[k];

const distance = (a, b) => {
  const A = [...a];
  const B = [...b];
  let p = B.map((_, j) => j + 1);
  let prev = [0, ...p];
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[B.length];
};
const alike = (a, b) => 1 - distance(a, b) / Math.max(1, [...a].length, [...b].length);
const tight = (s) => s.replace(/\s+/g, '');
const digits = (s) => (s.match(/\d+(?:[./]\d+)?/g) || []).join(' ');

// 読みまちがいの決まりもの
const cleanRead = (s) =>
  gw('joinSplit')(s.normalize('NFKC').replace(/\u2044/g, '/'))
    // 分量の「1」は、かっこや「し」に見えやすい（「1+1/2」「大1+1/2」「小1」）
    .replace(/^[(lI|]\s*(?=\+\s*\d\/\d)/, '1')
    .replace(/^([大小])\s*[しlI|](?=\s*\+\s*\d\/\d)/, '$11')
    .replace(/^([大小])\s*[)lI|]$/, '$11')
    .replace(/(\d)\s*\+\s*(?=\d\/\d)/g, '$1と')
    .replace(/^\/(?=\d\s*(?:カップ|杯|個|本|枚))/, '1/')
    .replace(/(^|\s)([大小])\s*(?=\d+(?:と\d\/\d|\/\d)?[.。]?$)/, '$1$2さじ')
    .replace(/(\d\s*(?:ml|g|cc|本|個|枚|カップ))\s*[.。]$/i, '$1')
    .replace(/(\d\s*切)[札礼ね九]$/, '$1れ')
    .replace(/(\d)\s*(カップ)[ロ口p]$/, '$1$2')
    .replace(/[ー—―-](?=[ァ-ヶ])|(?<=[ァ-ヶ])[—―-]/g, 'ー')
    .replace(/(\d)\s*m[e2lL1ℓ](?![\dA-Za-z])/g, '$1ml')
    .replace(/(\d)\s*[~〜]\s*(\d)/g, '$1〜$2')
    .replace(/[~〜]/g, '〜')
    .replace(/(\d)\s*[gq]\s*[/|)\]]+$/g, '$1g')
    .replace(/^[|/(\[]+|[|/\]]+$/g, '')
    // 「4〜5分」の波線は、点や縦線に見えやすい。となりどうしの数字なら、幅とみなす
    .replace(/(\d)\s*[.,]\s*(\d)\s*(?:分|%)/g, (m, a, b) => (+b === +a + 1 ? `${a}〜${b}分` : m))
    .replace(/(^|[^\d〜])(\d)〜(\d)[\dbん]$/g, (m, p, a, b) => (+b === +a + 1 ? `${p}${a}〜${b}分` : m))
    .replace(/((?:トースター|オーブン|予熱)[^\d]{0,4}[12]\d0)\s*[°℃゜o]?\s*(?=[\d\s]|$)(?!\s*(?:度|w|W))/g, '$1度 ')
    .replace(/\s+/g, ' ')
    .trim();

// 料理の文ではまず出てこない読み方を、よく出る言い方にもどす。直したら確かめてもらう
const COOK = [
  [/(弱め|強め)の中[央夫大](?=で|に|の|$)/g, '$1の中火'],
  [/中[央夫大](?=にして|にかけ|で\s*\d|で(?:煮|焼|いた|炒|熱|温|ゆで))/g, '中火'],
  [/([弱強])[大央人](?=で|に|の|$)/g, '$1火'],
  [/冷却(?=[。.]?$)/g, '冷ます'],
  [/^[3ろる]\s*[.・い,]?\s*た(?=を|して)/g, 'ふた'],
  [/沸た(?=ら|とき|つ)/g, '沸いた'],
  [/てり出(?=す|し)/g, 'てとり出'],
  [/[きさ]ぜ(?=る|て|合)/g, 'まぜ'],
  [/(?<=まぜ|混ぜ|入れ|煮|いため|炒め)[子ろ](?=[。.]?$)/g, 'る'],
];
function fixCook(text) {
  const out = COOK.reduce((t, [re, to]) => t.replace(re, to), text);
  return { text: out, fixed: out !== text };
}

// カタカナの言葉が1文字だけちがうときに直す（フライバン→フライパン）
function fixKana(text) {
  const words = [...gw('DISH_WORDS'), ...gw('FOOD_WORDS')].filter((w) => /^[ァ-ヶー]{4,}$/.test(w));
  let fixed = false;
  const out = text.replace(/[ァ-ヶー]{4,}/g, (run) => {
    if (words.includes(run)) return run;
    const near = words.filter((w) => Math.abs(w.length - run.length) <= 1 && distance(w, run) === 1);
    const same = near.filter((w) => w.length === run.length);
    const pick = same.length === 1 ? same[0] : near.length === 1 ? near[0] : null;
    if (!pick) return run;
    fixed = true;
    return pick;
  });
  return { text: out, fixed };
}

// いくつかの読み方から、いちばん確からしいものを選ぶ
function settle(line) {
  const foods = gw('FOOD_WORDS');
  const c = line.cands
    .map((x) => ({ ...x, text: cleanRead(x.text) }))
    .filter((x) => x.text && !/(.)\1{4,}/.test(x.text) && x.conf > 0.3);
  if (!c.length) return null;
  // 「酒」「水」など1文字だけの行は、3つ目の読み手がいちばん得意
  const solo =
    line.w < line.h * 1.3 && c.find((x) => x.by === 'recpp' && x.conf > 0.5 && foods.includes(tight(x.text)));
  if (solo) return { ...line, text: tight(solo.text), all: c.map((x) => x.text), best: 1, unsure: solo.conf < 0.7 };
  const score = (x) => {
    const near =
      c.reduce((s, y) => s + (y === x ? 0 : alike(tight(x.text), tight(y.text)) * y.conf), 0) /
      Math.max(1, c.length - 1);
    const word = foods.some((w) => w.length >= 2 && tight(x.text).startsWith(w)) ? 0.2 : 0;
    const sane =
      /[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\dA-Za-z〜~.,、。・\/()ー%°℃×+\-:： ☆★◎●①-⑳]/u.test(x.text)
        ? -0.3
        : 0;
    return x.conf * (x.by === 'recpp' ? 0.6 : 1) + near * 1.2 + word + sane;
  };
  const ranked = [...c].sort((a, b) => score(b) - score(a));
  let text = ranked[0].text;
  const agree = c.filter((x) => tight(x.text) === tight(text)).length / c.length;
  const strong = c.filter((x) => x.conf > 0.75);
  const numOk = strong.filter((x) => digits(x.text) === digits(text)).length / Math.max(1, strong.length);
  const cook = fixCook(text);
  const kana = fixKana(cook.text);
  return {
    ...line,
    text: kana.text,
    all: c.map((x) => x.text),
    best: Math.max(0, ...c.filter((x) => x.by !== 'recpp').map((x) => x.conf)),
    unsure: agree < 0.35 || (/\d/.test(text) && numOk < 0.55) || kana.fixed || cook.fixed,
  };
}

// 読み手3つの「この字の形なら、どの材料がありえるか」（ocr.js の name）を足し合わせて選ぶ。
// 量り方も手がかりにする。「50ml」なら水もの、「大さじ」なら調味料のほうがありえる
function fromShape(readers, amount = '') {
  if (!readers) return null;
  const all = {};
  for (const [i, r] of readers.entries())
    for (const [w, p] of r.rank || []) {
      // 3つ目の読み手は、長い言葉にあまい点をつけるくせがある
      const v = i === 2 && p < -3.5 ? -6 : Math.max(-6, p);
      (all[w] ??= [-6, -6, -6])[i] = v;
    }
  const rank = Object.entries(all)
    .map(([w, v]) => {
      const hint =
        (/ml|cc|カップ/i.test(amount) && gw('LIQUID').test(w) ? 0.8 : 0) +
        (/[大小]さじ/.test(amount) && gw('isSeasoning')(w) ? 0.6 : 0);
      return { w, s: (v[0] + v[1] + v[2]) / 3 + hint };
    })
    .sort((a, b) => b.s - a.s);
  const [top, second] = rank;
  if (!top || top.s < -4.5 || (second && top.s - second.s < 0.5)) return null;
  return { word: top.w, sure: top.s > -1.6 };
}

// 材料の名前を、料理の言葉に近づける。全部の読み方を見くらべて決める
function settleName(name, others, readers, amount) {
  const foods = gw('FOOD_WORDS');
  const mark = name.match(/^\(?[A-D☆★◎●]\)?\s*(?=[^A-Za-z])/)?.[0] || '';
  const bare = tight(name.slice(mark.length));
  if (foods.includes(bare)) return { name, fixed: false };
  const shape = fromShape(readers, amount);
  if (shape && foods.includes(shape.word)) return { name: mark + shape.word, fixed: !shape.sure };
  if (!bare) return { name, fixed: false };
  const reads = [bare, ...others.map(tight)].filter(Boolean);
  const exact = reads.find((r) => foods.includes(r));
  if (exact) return { name: mark + exact, fixed: exact !== bare };
  const rank = foods
    .filter((w) => Math.abs(w.length - bare.length) <= 1)
    .map((w) => ({ w, s: reads.reduce((s, r) => s + alike(w, r), 0) / reads.length }))
    .sort((a, b) => b.s - a.s);
  const [top, second] = rank;
  if (top && top.w.length >= 3 && top.s >= 0.45 && (!second || top.s - second.s >= 0.08))
    return { name: mark + top.w, fixed: true };
  return { name, fixed: false };
}

function gatherRecipe(lines) {
  const foods = gw('FOOD_WORDS');
  const ONLY = gw('RE_AMOUNT_ONLY');
  const TAIL = gw('RE_TAIL');
  const END = gw('SENTENCE_END');
  const boxes = [];
  // 同じ高さで、すぐ右にある切れはしは、1行にもどす（「いため」と「る」など）
  for (const b of lines
    .map(settle)
    .filter(Boolean)
    .sort((p, q) => p.cx - p.w / 2 - (q.cx - q.w / 2))) {
    const left = boxes.find((a) => {
      const gap = b.cx - b.w / 2 - (a.cx + a.w / 2);
      const dy = Math.abs(a.cy + Math.tan(a.a) * (b.cx - a.cx) - b.cy);
      return (
        gap > -a.h * 0.6 &&
        gap < Math.min(a.h, b.h) * 0.55 &&
        dy < Math.min(a.h, b.h) * 0.45 &&
        b.h < a.h * 1.8 &&
        a.h < b.h * 1.8
      );
    });
    if (!left) {
      boxes.push(b);
      continue;
    }
    const x0 = left.cx - left.w / 2;
    const x1 = b.cx + b.w / 2;
    left.all = left.all.map((t) => t + b.text);
    Object.assign(left, {
      text: left.text + b.text,
      cx: (x0 + x1) / 2,
      w: x1 - x0,
      cy: (left.cy + b.cy) / 2,
      unsure: left.unsure || b.unsure,
    });
  }
  boxes.sort((p, q) => p.cy - q.cy);
  // 行の終わりで切れて次の行に落ちた「る」「ます」は、上の行にもどす
  for (const b of [...boxes].filter((x) => /^[ぁ-ん]{1,2}[。.]?$/.test(x.text) && !foods.includes(x.text))) {
    const up = boxes
      .filter(
        (a) =>
          a !== b &&
          a.cy < b.cy &&
          b.cy - a.cy < Math.max(a.h, b.h) * 3.5 &&
          Math.abs(a.cx - a.w / 2 - (b.cx - b.w / 2)) < a.h * 1.5,
      )
      .at(-1);
    if (!up) continue;
    up.text += b.text;
    up.all = up.all.map((t) => t + b.text);
    boxes.splice(boxes.indexOf(b), 1);
  }
  // 会社の名前など、メモ用紙にはじめから印刷してある字は、レシピに入れない
  const printed = [];
  const typical = [...boxes].map((b) => b.h).sort((p, q) => p - q)[boxes.length >> 1] || 1;
  const PRINT =
    /(保険|生命|銀行|信用金庫|株式会社|有限会社|\(株\)|薬局|クリニック|医院|病院|不動産|証券|ホームページ|https?:|www\.|TEL|FAX|電話|〒|\d{2,4}-\d{2,4}-\d{4})/i;
  for (const side of [1, -1]) {
    // いちばん下（上）から見ていって、大きく間があくまでを1つのかたまりとみる
    const seq = side === 1 ? [...boxes].reverse() : [...boxes];
    const group = [];
    for (const b of seq) {
      const last = group.at(-1);
      if (last && Math.abs(last.cy - b.cy) > Math.max(typical * 4, (last.h + b.h) * 1.1)) break;
      group.push(b);
    }
    if (group.length < boxes.length && group.length <= 5 && group.some((b) => PRINT.test(b.text))) {
      printed.push(...group.sort((p, q) => p.cy - q.cy).map((b) => b.text));
      for (const b of group) boxes.splice(boxes.indexOf(b), 1);
    }
  }

  const unsure = [];
  const splitTail = (t) => {
    const m = tight(t).match(TAIL) || t.match(TAIL);
    // 「ごぼう」「こんにゃく」も「う」「く」で終わるので、短い言葉は動詞とみなさない
    return m && (!END.test(m[1]) || [...m[1]].length <= 6) && [...m[1]].length <= 16 ? m : null;
  };
  const GROUP = new RegExp(`^\\(?(?:${gw('GROUP_WORDS').join('|')})\\)?$`);
  for (const b of boxes) {
    const head = b.text.match(gw('RE_HEAD'));
    const m = splitTail(b.text);
    // 「(煮汁)」のような小さな見出しは、形からもさがす
    const shape = /^[(（]|[)）]$/.test(b.text) || b.all.some((t) => /^\(/.test(t)) ? fromShape(b.name)?.word : '';
    const group = /^\(.*\)$/.test(shape || '') ? shape.slice(1, -1) : GROUP.test(tight(b.text)) ? b.text : '';
    b.readers = b.name;
    b.name = undefined;
    if (group) Object.assign(b, { kind: 'group', text: group.replace(/[()]/g, '') });
    else if (head && !ONLY.test(head[3]) && tight(head[3]).length === 0) b.kind = 'head';
    else if (ONLY.test(tight(b.text)) && !/^\d+人/.test(tight(b.text))) b.kind = 'amount';
    else if (/^\d{1,3}(?:\/\d)?$/.test(tight(b.text))) b.kind = 'number';
    else if (m) {
      b.kind = 'item';
      b.name = m[1];
      b.amount = m[2];
    } else b.kind = 'text';
  }
  // 「酒」の1文字だけ、のような短い行は数字に読まれやすい。自信のない数字は、材料の形と見くらべる
  for (const b of boxes.filter((x) => /^(number|amount|text)$/.test(x.kind) && x.best < 0.6)) {
    const word = fromShape(b.readers)?.word;
    if (foods.includes(word)) Object.assign(b, { kind: 'text', text: word, unsure: true });
  }
  // 単位のない「1」は、分量の列に並んでいるときだけ分量とみなす
  for (const b of boxes.filter((x) => x.kind === 'number'))
    b.kind = boxes.some((a) => a.kind === 'amount' && Math.abs(a.cx - b.cx) < Math.max(a.w, a.h * 2))
      ? 'amount'
      : 'text';

  // 離れて書かれた「塩」と「1.5g」を、同じ高さどうしで組み合わせる
  const left = (b) => b.cx - b.w / 2;
  const right = (b) => b.cx + b.w / 2;
  const level = (p, q) => Math.abs(p.cy + Math.tan((p.a + q.a) / 2) * (q.cx - p.cx) - q.cy);
  const pairs = boxes
    .filter((a) => a.kind === 'amount')
    .flatMap((a) =>
      boxes
        .filter((b) => b.kind === 'text' && b.cx < a.cx && [...tight(b.text)].length <= (END.test(b.text) ? 5 : 14))
        .map((b) => ({ a, b, dy: level(b, a), dx: left(a) - right(b) })),
    )
    .filter((x) => x.dy < Math.max(x.a.h, Math.min(x.b.h, x.a.h * 1.6)) * 0.9)
    .sort((x, y) => x.dx + x.dy * 3 - (y.dx + y.dy * 3));
  for (const { a, b } of pairs) {
    if (a.kind !== 'amount' || b.kind !== 'text') continue;
    a.kind = 'used';
    Object.assign(b, { kind: 'item', name: b.text, amount: a.text, badAmount: a.unsure, end: right(a) });
  }

  // 材料が書いてある範囲。その右どなりに作り方を書く人が多いので、左と右を分けて考える
  const rows0 = boxes.filter((b) => b.kind === 'item' || b.kind === 'amount');
  const mid = (list) => list.sort((p, q) => p - q)[list.length >> 1];
  const edge = rows0.length >= 2 ? mid(rows0.map((b) => b.end ?? right(b))) : Infinity;
  const start = rows0.length >= 2 ? mid(rows0.map(left)) : 0;
  const from = Math.min(...rows0.map((b) => b.cy), Infinity);
  const to = Math.max(...rows0.map((b) => b.cy), -Infinity);
  const beside = (b) => left(b) > edge - b.h * 0.5;
  // 右どなりのうち、下へ続いているものは作り方のかたまり
  const column = boxes.filter((b) => b.kind === 'text' && beside(b) && b.cy > from - b.h * 3 && b.cy < to + b.h * 3);
  const flow = new Set();
  for (const b of column) {
    const near = column.some((c) => c !== b && Math.abs(c.cy - b.cy) < (c.h + b.h) * 2.4);
    if (
      column.length >= 2 &&
      near &&
      (b.cy > from || column.some((c) => c.cy > from && c.cy - b.cy < (c.h + b.h) * 2.4))
    )
      flow.add(b);
  }

  // 「生姜 30g　うす切り」の切り方は、その材料の分量にそえる
  const PREP =
    /^\(?((?:うす|薄|みじん|千|せん|乱|くし形?|ざく|輪|半月|いちょう|角|細|小口|斜め|ぶつ|一口大に?|乱)切り?|すりおろ(?:し|す)|おろし|種をとる|水切り|あらみじん|ゆでて?|つぶす)\)?$/;
  for (const b of boxes.filter((x) => x.kind === 'text' && PREP.test(tight(x.text)))) {
    const host = rows0
      .filter((x) => x.kind === 'item' && x.cx < b.cx && level(x, b) < Math.max(x.h, b.h) * 0.8)
      .sort((x, y) => right(y) - right(x))[0];
    if (!host || /\(/.test(host.amount)) continue;
    const how = tight(b.text).replace(/[()]/g, '').replace(/切$/, '切り');
    Object.assign(host, { amount: `${host.amount}(${how})` });
    b.kind = 'used';
    flow.delete(b);
  }

  // 分量のない材料（「塩」「こしょう」だけの行や、「(うめぼし)」）と、名前が読めなかった分量
  for (const b of boxes) {
    const inside = b.cy > from - b.h && b.cy < to + b.h * 3.2 && !beside(b);
    if (b.kind === 'amount') {
      if (inside) Object.assign(b, { kind: 'item', name: '?', amount: b.text, unsure: true });
      else b.kind = 'text';
    } else if (b.kind === 'text' && inside && b.cy > from) {
      const bare = tight(b.text).replace(/[()。.]/g, '');
      const shape = [...bare].length <= 8 && !foods.includes(bare) ? fromShape(b.readers) : null;
      const word = foods.includes(bare) ? bare : foods.includes(shape?.word) ? shape.word : '';
      const paren = /^\(|\)/.test(b.text);
      const aligned = Math.abs(left(b) - start) < b.h * 2.5;
      if (word && (b.cy < to + b.h * 2 || paren) && (aligned || foods.includes(bare)))
        Object.assign(b, {
          kind: 'item',
          name: paren ? `(${word})` : word,
          amount: '',
          loose: paren,
        });
    }
  }
  const items = boxes.filter((b) => b.kind === 'item');
  for (const b of items) {
    const names = b.all.map(
      (t) => splitTail(t)?.[1] ?? (ONLY.test(tight(t)) ? '' : t.replace(/[\d.〜]+\s*[a-zA-Z]*$/, '')),
    );
    b.amount = tight(b.amount);
    const r = b.loose ? { name: b.name, fixed: false } : settleName(b.name, names, b.readers, b.amount);
    b.name = r.name.trim();
    if (r.fixed || b.badAmount || (b.unsure && !foods.includes(tight(b.name).replace(/[()]/g, ''))))
      unsure.push(b.name);
    else if (b.unsure && new Set(b.all.map(digits)).size > 2) unsure.push(b.name);
  }
  // 小さな見出しの下に続く材料は、ひとまとまりの調味料
  for (const g of boxes.filter((b) => b.kind === 'group')) {
    const next = boxes.filter((b) => b.kind === 'group' && b.cy > g.cy).sort((p, q) => p.cy - q.cy)[0];
    const under = items
      .filter((b) => b.cy > g.cy - g.h * 0.5 && b.cy < (next?.cy ?? Infinity))
      .sort((p, q) => p.cy - q.cy);
    let last = g;
    for (const b of under) {
      if (b.loose || b.cy - last.cy > typical * 4) break;
      b.group = g.text;
      last = b;
    }
  }
  const top = Math.min(...items.map((b) => b.cy), Infinity);
  const texts = boxes.filter((b) => b.kind === 'text');

  // 料理名：材料より上にある、いちばん大きな字
  const isStep = (t) => END.test(t) || /[。]/.test(t) || [...t].length > 22;
  // 「なすの揚げびたし(2人分)」の人数は、別に取り出す
  const servs = [];
  for (const b of texts) {
    const m = b.text.match(gw('RE_SERV'));
    if (!m || b.cy > top) continue;
    const others = b.text.replace(m[0], '').replace(/[()\s]|材料/g, '');
    servs.push(tight(m[0]));
    if (others) b.text = others;
    else b.kind = 'used';
  }
  const titles = texts.filter((b) => b.kind === 'text' && b.cy < top && !isStep(b.text) && !flow.has(b));
  const title = (
    titles.length ? titles : texts.filter((b) => !isStep(b.text) && !flow.has(b) && !items.length && b === texts[0])
  ).sort((a, b) => b.h - b.cy * 0.02 - (a.h - a.cy * 0.02))[0];
  if (title?.unsure) unsure.push('title');

  // 残りは、上から下・左から右へ。材料の右どなりのかたまりは、まとめて先に読む
  const rest = boxes.filter((b) => b.kind === 'text' && b !== title && !flow.has(b));
  const rows = [];
  for (const b of [...rest].sort((p, q) => p.cy - q.cy)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].cy + Math.tan(b.a) * (b.cx - row[0].cx) - b.cy) < Math.min(row[0].h, b.h) * 0.5)
      row.push(b);
    else rows.push([b]);
  }
  const others = rows.flatMap((r) => r.sort((p, q) => p.cx - q.cx));
  const block = [...flow].sort((p, q) => p.cy - q.cy);
  const cut = block.length ? block[0].cy : 0;
  const ordered = [...others.filter((b) => b.cy < cut), ...block, ...others.filter((b) => b.cy >= cut)];
  const serv = [...servs];
  const memo = [];
  const steps = [];
  for (const b of ordered) {
    if (/^\(?\s*\d+(?:\s*〜\s*\d+)?\s*(人分|人前|個分|枚分)\s*\)?$/.test(b.text)) serv.push(b.text);
    else if (b.cy < top && !isStep(b.text) && !flow.has(b)) memo.push(b.text);
    else steps.push(b);
  }
  // 丸数字は、ただの数字に読まれやすい。1から順に並んでいたら番号とみなして外す
  const nums = steps.map((b) => Number(b.text.match(/^[(\[]?(\d{1,2})(?=[^\d〜/.%度分]|[.、)\]])/)?.[1]));
  const order = nums.filter((n) => n);
  if (order.length >= 2 && order.every((n, i) => n === i + 1))
    steps.forEach((b, i) => {
      if (nums[i]) Object.assign(b, { text: b.text.replace(/^[(\[]?\d{1,2}[.、)\]\s]*/, ''), first: true });
    });
  // 「〜ながら」「〜して」で切れている行は、次の行とつなぐ
  const startsMid = (t) => /^[にをへ]/.test(t) && !foods.some((w) => w.length > 1 && t.startsWith(w));
  const joined = [];
  for (const b of steps) {
    const last = joined.at(-1);
    const goesOn =
      last &&
      !b.first &&
      !/^[①-⑳\d]+[.)]/.test(b.text) &&
      !/[。.]$/.test(last.text) &&
      // 「〜を入れ」「湯／にさっと」のように、文の途中で行がかわったもの
      (/(ながら|て|で|に|を|と|は|が|の|も|、|,)$/.test(last.text) ||
        (flow.has(b) && (/(れ|け|せ|め|げ|べ|ぜ|え)$/.test(last.text) || startsMid(b.text))));
    if (goesOn) {
      const comma = /(れ|け|せ|め|げ|べ|ぜ|え)$/.test(last.text) && !startsMid(b.text) ? '、' : '';
      last.text = last.text.replace(/,$/, '、') + comma + b.text;
    } else joined.push({ text: b.text });
  }
  const memoUnsure = ordered.some((b) => b.unsure && memo.includes(b.text));
  if (memoUnsure) unsure.push('memo');
  const list = items.sort((a, b) => a.cy - b.cy);
  const groups = [...new Set(list.map((b) => b.group).filter(Boolean))];
  const notes = steps.filter((b) => b.unsure).map((b) => b.text);
  const text = [
    title?.text,
    ...serv,
    list.length && '材料',
    ...list.filter((b) => !b.group).map((b) => `${b.name} ${b.amount}`.trim()),
    ...groups.flatMap((g) => [g, ...list.filter((b) => b.group === g).map((b) => `${b.name} ${b.amount}`.trim())]),
    joined.length && '作り方',
    ...joined.map((s) => s.text.replace(/(分|秒) (?=[^\d])/g, '$1').replace(/[。.]*$/, '。')),
    memo.length && 'メモ',
    ...memo,
  ]
    .filter(Boolean)
    .join('\n');
  return { text, unsure, notes, printed };
}

// まとめた文字を仕分けて、確かめてほしいところに印をつける
function recipeFromLines(lines) {
  const g = gatherRecipe(lines);
  const r = gw('parseRecipe')(g.text);
  const marked = [];
  for (const i of [...r.ing, ...r.sea])
    if (g.unsure.some((n) => tight(n) === tight(i.n.replace(/^\([^)]*\)\s*/, '')) || tight(n) === tight(i.n))) {
      i.u = true;
      marked.push(i.n);
    }
  const warn = [];
  if (g.unsure.includes('title')) warn.push('料理名は合っていますか？');
  if (marked.length) warn.push(`「${marked.join('」「')}」は、字が読みにくいところです。`);
  const short = (n) => [...n].slice(0, 18).join('') + ([...n].length > 18 ? '…' : '');
  if (g.notes.length)
    warn.push(`作り方の「${g.notes.slice(0, 5).map(short).join('」「')}」は、字が読みにくいところです。`);
  if (g.unsure.includes('memo')) warn.push('メモも、紙と見くらべてください。');
  if (g.printed.length) warn.push(`紙に印刷してあった「${g.printed.join('」「')}」は、入れていません。`);
  return { ...r, warn: [...warn, ...r.warn], raw: g.text };
}

if (nodeSide) module.exports = { recipeFromLines, gatherRecipe, settle };
