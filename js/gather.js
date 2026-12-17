/*
 * 答え合わせと並べ直し
 * ocr.js が出した「行の位置」と「いくつかの読み方」から、1つのレシピの文字にまとめる。
 * 読み方が割れたところは unsure に入れて、あとで人に確かめてもらう。
 */
const nodeSide = typeof module !== 'undefined';
const GW = nodeSide ? { ...require('./words.js'), ...require('./parse.js') } : null;
const gw = (k) =>
  GW ? GW[k] : { FOOD_WORDS, DISH_WORDS, parseRecipe, RE_AMOUNT_ONLY, RE_TAIL, RE_HEAD, RE_SERV, SENTENCE_END }[k];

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
  s
    .normalize('NFKC')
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
  const kana = fixKana(text);
  return {
    ...line,
    text: kana.text,
    all: c.map((x) => x.text),
    unsure: agree < 0.35 || (/\d/.test(text) && numOk < 0.55) || kana.fixed,
  };
}

// 材料の名前を、料理の言葉に近づける。全部の読み方を見くらべて決める
function settleName(name, others) {
  const foods = gw('FOOD_WORDS');
  const mark = name.match(/^\(?[A-D☆★◎●]\)?\s*(?=[^A-Za-z])/)?.[0] || '';
  const bare = tight(name.slice(mark.length));
  if (!bare || foods.includes(bare)) return { name, fixed: false };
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
  const unsure = [];
  const splitTail = (t) => {
    const m = tight(t).match(TAIL) || t.match(TAIL);
    // 「ごぼう」「こんにゃく」も「う」「く」で終わるので、短い言葉は動詞とみなさない
    return m && (!END.test(m[1]) || [...m[1]].length <= 6) && [...m[1]].length <= 16 ? m : null;
  };
  for (const b of boxes) {
    const head = b.text.match(gw('RE_HEAD'));
    const m = splitTail(b.text);
    if (head && !ONLY.test(head[3]) && tight(head[3]).length === 0) b.kind = 'head';
    else if (ONLY.test(tight(b.text)) && !/^\d+人/.test(tight(b.text))) b.kind = 'amount';
    else if (m) {
      b.kind = 'item';
      b.name = m[1];
      b.amount = m[2];
    } else b.kind = 'text';
  }
  // 離れて書かれた「塩」と「1.5g」を、同じ高さどうしで組み合わせる
  for (const a of boxes.filter((b) => b.kind === 'amount')) {
    const left = boxes
      .filter(
        (b) =>
          b.kind === 'text' && !b.amount && b.cx < a.cx && [...tight(b.text)].length <= (END.test(b.text) ? 5 : 14),
      )
      .map((b) => ({
        b,
        dy: Math.abs(b.cy + Math.tan((a.a + b.a) / 2) * (a.cx - b.cx) - a.cy),
        dx: a.cx - a.w / 2 - (b.cx + b.w / 2),
      }))
      .filter((x) => x.dy < Math.max(a.h, x.b.h) * 0.9)
      .sort((x, y) => x.dx - y.dx)[0]?.b;
    a.kind = 'used';
    if (!left) {
      a.kind = 'text';
      continue;
    }
    Object.assign(left, { kind: 'item', name: left.text, amount: a.text, unsure: left.unsure, badAmount: a.unsure });
  }
  const items = boxes.filter((b) => b.kind === 'item');
  for (const b of items) {
    const names = b.all.map(
      (t) => splitTail(t)?.[1] ?? (ONLY.test(tight(t)) ? '' : t.replace(/[\d.〜]+\s*[a-zA-Z]*$/, '')),
    );
    const r = settleName(b.name, names);
    b.name = r.name.trim();
    b.amount = tight(b.amount);
    if (r.fixed || b.badAmount || (b.unsure && !foods.includes(tight(b.name)))) unsure.push(b.name);
    else if (b.unsure && new Set(b.all.map(digits)).size > 2) unsure.push(b.name);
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
  const titles = texts.filter((b) => b.kind === 'text' && b.cy < top && !isStep(b.text));
  const title = (titles.length ? titles : texts.filter((b) => !isStep(b.text) && b === texts[0])).sort(
    (a, b) => b.h - b.cy * 0.02 - (a.h - a.cy * 0.02),
  )[0];
  if (title?.unsure) unsure.push('title');

  // 分量のない材料（「塩」「こしょう」だけの行）
  const bottom = Math.max(...items.map((b) => b.cy), -Infinity);
  for (const b of texts)
    if (b !== title && b.cy > top && b.cy < bottom + b.h * 2 && foods.includes(tight(b.text)))
      Object.assign(b, { kind: 'item', name: b.text, amount: '' });

  // 残りは、上から下・左から右へ。同じ高さのものは横に並べる
  const rest = boxes.filter((b) => b.kind === 'text' && b !== title);
  const rows = [];
  for (const b of [...rest].sort((p, q) => p.cy - q.cy)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].cy + Math.tan(b.a) * (b.cx - row[0].cx) - b.cy) < Math.min(row[0].h, b.h) * 0.5)
      row.push(b);
    else rows.push([b]);
  }
  const ordered = rows.flatMap((r) => r.sort((p, q) => p.cx - q.cx));
  const serv = [...servs];
  const memo = [];
  const steps = [];
  for (const b of ordered) {
    if (/^\(?\s*\d+(?:\s*〜\s*\d+)?\s*(人分|人前|個分|枚分)\s*\)?$/.test(b.text)) serv.push(b.text);
    else if (b.cy < top && !isStep(b.text)) memo.push(b.text);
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
  const joined = [];
  for (const b of steps) {
    const last = joined.at(-1);
    const goesOn =
      last && /(ながら|て|で|に|を|と|は|が|の|も|、|,)$/.test(last.text) && !b.first && !/^[①-⑳\d]+[.)]/.test(b.text);
    if (goesOn) {
      last.text = last.text.replace(/,$/, '、') + b.text;
      last.unsure ||= b.unsure;
    } else joined.push({ text: b.text, unsure: b.unsure });
  }
  const memoUnsure = ordered.some((b) => b.unsure && memo.includes(b.text));
  if (memoUnsure) unsure.push('memo');
  const list = boxes.filter((b) => b.kind === 'item').sort((a, b) => a.cy - b.cy);
  const notes = joined.filter((s) => s.unsure).map((s) => s.text);
  const text = [
    title?.text,
    ...serv,
    list.length && '材料',
    ...list.map((b) => `${b.name} ${b.amount}`.trim()),
    joined.length && '作り方',
    ...joined.map((s) => s.text.replace(/[。.]*$/, '。')),
    memo.length && 'メモ',
    ...memo,
  ]
    .filter(Boolean)
    .join('\n');
  return { text, unsure, notes };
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
  for (const n of g.notes.slice(0, 4))
    warn.push(
      `作り方の「${[...n].slice(0, 18).join('')}${[...n].length > 18 ? '…' : ''}」は、字が読みにくいところです。`,
    );
  if (g.unsure.includes('memo')) warn.push('メモも、紙と見くらべてください。');
  return { ...r, warn: [...warn, ...r.warn], raw: g.text };
}

if (nodeSide) module.exports = { recipeFromLines, gatherRecipe, settle };
