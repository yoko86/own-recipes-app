/* カードを描く・見た目の種類・用紙 */
/* ---------- カードを描く（単位は0.1mm） ---------- */
const FAM = {
  ud: ['見やすい', '"BIZ UDPGothic"', '"Hiragino Sans","Noto Sans CJK JP",sans-serif', [400, 700, 700]],
  maru: [
    'まる文字',
    '"Zen Maru Gothic"',
    '"Hiragino Maru Gothic ProN","Noto Sans CJK JP",sans-serif',
    [500, 700, 900],
    'Zen+Maru+Gothic:wght@500;700;900',
  ],
  mincho: [
    '明朝',
    '"Shippori Mincho"',
    '"Hiragino Mincho ProN","Noto Serif CJK JP",serif',
    [500, 700, 800],
    'Shippori+Mincho:wght@500;700;800',
  ],
  retro: [
    'レトロ',
    '"Kaisei Decol"',
    '"Hiragino Mincho ProN","Noto Serif CJK JP",serif',
    [500, 700, 700],
    'Kaisei+Decol:wght@500;700',
  ],
  pen: [
    'ペン字ふう',
    '"Klee One"',
    '"Hiragino Maru Gothic ProN","Noto Sans CJK JP",sans-serif',
    [400, 600, 600],
    'Klee+One:wght@400;600',
  ],
};
let ff = 'ud';
const font = (c, s, w = 0) => (c.font = `${FAM[ff][3][w]} ${s}px ${FAM[ff][1]},${FAM[ff][2]}`);
const NOHEAD = /^[、。，．・）)」』】〕ー～ぁぃぅぇぉっゃゅょァィゥェォッャュョ!?！？]/;
function wrap(c, t, w) {
  const out = [];
  for (const p of String(t).split('\n')) {
    let l = '';
    for (const k of p.match(/[A-Za-z0-9.,/%~〜]+|[\s\S]/gu) || []) {
      if (l && c.measureText(l + k).width > w && !(NOHEAD.test(k) && c.measureText(l).width <= w)) {
        out.push(l);
        l = k.trimStart();
      } else l += k;
    }
    out.push(l);
  }
  return out;
}
// 部品ごとの描き方。どれも「描き終わりの高さ」を返す
function pen(c, draw, q = {}) {
  const ink = q.c || T.ink,
    ac = q.ac || T.oa || T.acc,
    w0 = q.b ? 1 : 0,
    L = 1.5;
  const put = (t, x, y, col = ink) => {
    if (draw) {
      c.fillStyle = col;
      c.fillText(t, x, y);
    }
  };
  const para = (t, x, w, y, s, wt = w0, lh = L, al = q.al) => {
    font(c, s, wt);
    for (const l of wrap(c, t, w)) {
      const f = w - c.measureText(l).width;
      put(l, x + (al === 'c' ? f / 2 : al === 'r' ? f : 0), y + s * (lh / 2 + 0.37));
      y += s * lh;
    }
    return y;
  };
  const head = (t, x, y, s) => {
    font(c, s * 0.95, 2);
    put(t, x, y + s, ac);
    return y + s * 1.5;
  };
  const ings = (t, a, x, w, y, s) => {
    if (!a.length) return y;
    if (t) y = head(t, x, y, s);
    for (const i of a) {
      font(c, s, 1);
      const aw = i.a ? c.measureText(i.a).width : 0,
        long = aw > w * 0.6;
      font(c, s, w0);
      const av = long || !aw ? w : w - aw - s * 0.4,
        nw = c.measureText(i.n).width,
        sq = nw > av && nw <= av * 1.2,
        ls = sq ? [i.n] : wrap(c, i.n, av);
      ls.forEach((l, j) => {
        if (sq) {
          if (draw) {
            c.fillStyle = ink;
            c.fillText(l, x, y + s * 1.12, av);
          }
        } else put(l, x, y + s * 1.12);
        if (j === ls.length - 1 && aw && !long && draw) {
          const a0 = x + c.measureText(l).width + s * 0.3,
            a1 = x + w - aw - s * 0.3;
          if (a1 > a0) {
            c.globalAlpha = 0.35;
            c.strokeStyle = ink;
            c.lineWidth = 2;
            c.setLineDash([3, 9]);
            c.beginPath();
            c.moveTo(a0, y + s);
            c.lineTo(a1, y + s);
            c.stroke();
            c.setLineDash([]);
            c.globalAlpha = 1;
          }
        }
        y += s * L;
      });
      if (aw) {
        font(c, s, 1);
        if (long)
          for (const l of wrap(c, i.a, w)) {
            put(l, x + w - c.measureText(l).width, y + s * 1.12);
            y += s * L;
          }
        else put(i.a, x + w - aw, y - s * L + s * 1.12);
      }
    }
    return y;
  };
  const steps = (t, a, x, w, y, s) => {
    if (!a.length) return y;
    if (t) y = head(t, x, y, s);
    const n = s * 1.7;
    a.forEach((p, i) => {
      font(c, s, 2);
      put(String(i + 1), x + (s * 1.1 - c.measureText(String(i + 1)).width) / 2, y + s * 1.12, ac);
      y = para(p, x + n, w - n, y, s, w0, L, 'l') + s * 0.25;
    });
    return y - s * 0.25;
  };
  const rules = (x, w, top, bot, max = 99) => {
    const n = Math.min(max, Math.floor((bot - top) / 85));
    if (draw) {
      c.strokeStyle = ink;
      c.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        c.beginPath();
        c.moveTo(x, bot - 2 - i * 85);
        c.lineTo(x + w, bot - 2 - i * 85);
        c.stroke();
      }
    }
    return n;
  };
  return { put, para, head, ings, steps, rules };
}
// おまかせ（中身の量に合わせて並べる）
// シンプルなカードにつける枠
const frameOf = () => ({ 'auto-round': 'round', 'auto-deco': 'deco' })[look] || '';
const padOf = (W) => (frameOf() ? W * 0.1 : Math.min(80, W * 0.07));
function frame(c, W, H) {
  const f = frameOf(),
    a = W * 0.035;
  if (!f) return;
  const st = (k, m, col, sw) => {
    trace(c, k, m, m, W - m * 2, H - m * 2);
    c.strokeStyle = col;
    c.lineWidth = sw;
    c.stroke();
  };
  if (f === 'round') st('round', a, T.sec, W * 0.009);
  else {
    st('notch', a, T.ink, W * 0.006);
    st('notch', a + W * 0.016, T.acc, W * 0.0022);
  }
}
function card(c, r, W, H, s, o, draw) {
  ff = 'ud';
  const P = padOf(W),
    iw = W - P * 2,
    p = pen(c, draw);
  let y = P;
  font(c, s * 0.85, 1);
  const sv = r.serv ? c.measureText(r.serv).width + s : 0;
  let tz = s * 1.75;
  font(c, tz, 2);
  const tw = c.measureText(r.title).width / (iw - sv);
  if (tw > 1 && tw < 1.4) tz /= tw * 1.01;
  y = p.para(r.title || '名前のないレシピ', P, iw - sv, y, tz, 2, 1.25, 'l');
  if (r.serv) {
    font(c, s * 0.85, 1);
    p.put(r.serv, W - P - sv + s, y - tz * 0.3);
  }
  if (draw) {
    c.fillStyle = T.sec;
    c.fillRect(P, y, iw, s * 0.2);
  }
  y += s * 0.75;
  const g = s * 1.4,
    cw = (iw - g) / 2,
    x2 = P + cw + g;
  if (r.ing.length && r.sea.length)
    y = Math.max(p.ings('材料', r.ing, P, cw, y, s), p.ings('調味料', r.sea, x2, cw, y, s)) + s * 0.7;
  else {
    const a = r.ing.length ? r.ing : r.sea,
      t = r.ing.length ? '材料' : '調味料';
    if (a.length > 5) {
      y = p.head(t, P, y, s);
      const m = Math.ceil(a.length / 2);
      y = Math.max(p.ings('', a.slice(0, m), P, cw, y, s), p.ings('', a.slice(m), x2, cw, y, s)) + s * 0.7;
    } else if (a.length) y = p.ings(t, a, P, iw, y, s) + s * 0.7;
  }
  if (r.steps.length) y = p.steps('作り方', r.steps, P, iw, y, s) + s * 0.55;
  if (r.memo) {
    font(c, s * 0.95);
    const bh = wrap(c, r.memo, iw - s * 1.2).length * s * 1.43 + s * 2.1;
    if (draw) {
      c.fillStyle = T.light;
      c.fillRect(P, y, iw, bh);
    }
    font(c, s * 0.85, 2);
    p.put('メモ', P + s * 0.6, y + s * 1.15);
    p.para(r.memo, P + s * 0.6, iw - s * 1.2, y + s * 1.45, s * 0.95);
    y += bh + s * 0.5;
  }
  if (draw && o.lines) {
    const n = pen(c, true, { c: T.sec }).rules(P, iw, y + 35, H - P, 6);
    if (n) {
      font(c, 28, 1);
      p.put(r.memo ? '書き込み' : 'メモ', P, H - P - n * 85 - 8);
    }
  }
  return y + (o.lines ? 190 : 0);
}
function auto(c, r, W, H, o) {
  let s = 14.5 + W * 0.0225;
  while (s > 19 && card(c, r, W, H, s, o, false) > H - padOf(W) * 0.92) s *= 0.96;
  frame(c, W, H);
  card(c, r, W, H, s, o, true);
  return { s, over: s <= 19 };
}

/* ---------- デザイン ---------- */
const KIND = {
  title: '料理名',
  serv: '何人分',
  ing: '材料',
  sea: '調味料',
  steps: '作り方',
  memo: 'メモ',
  lines: '書き込み欄',
  text: '文字',
  rect: '四角',
  round: '角丸',
  oval: '丸',
  line: '線',
  star: '星',
  heart: 'ハート',
  notch: '飾りわく',
  ribbon: 'リボン',
};
const BLOCK = ['title', 'serv', 'ing', 'sea', 'steps', 'memo', 'lines'],
  SHAPE = ['rect', 'round', 'oval', 'line', 'star', 'heart', 'notch', 'ribbon'],
  HEADED = ['ing', 'sea', 'steps', 'memo'],
  ALIGN = ['title', 'serv', 'memo', 'text'];
const hex = (v, d = '') => (/^#[0-9a-f]{6}$/i.test(v) ? v : d),
  num = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
const el = (k, x, y, w, h, o = {}) => ({
  k,
  x,
  y,
  w,
  h,
  s: 36,
  c: '#2a1a10',
  ac: '#c92f18',
  bg: '',
  st: '',
  sw: 5,
  al: 'l',
  b: 0,
  hd: true,
  t: '',
  ...o,
});
const tidy = (d) => ({
  id: str(d.id, 60),
  name: str(d.name, 30) || '自分のデザイン',
  f: FAM[d.f] ? d.f : 'ud',
  paper: hex(d.paper, '#ffffff'),
  at: Number(d.at) || Date.now(),
  els: (Array.isArray(d.els) ? d.els : [])
    .filter((e) => KIND[e?.k])
    .slice(0, 80)
    .map((e) => ({
      k: e.k,
      x: num(e.x, -1, 1, 0),
      y: num(e.y, -1, 1, 0),
      w: num(e.w, 0.003, 2, 0.3),
      h: num(e.h, 0.002, 2, 0.1),
      s: num(e.s, 12, 220, 36),
      c: hex(e.c, '#2a1a10'),
      ac: hex(e.ac, '#c92f18'),
      bg: hex(e.bg),
      st: hex(e.st),
      sw: num(e.sw, 1, 60, 5),
      al: ['l', 'c', 'r'].includes(e.al) ? e.al : 'l',
      b: num(e.b, 0, 2, 0),
      hd: e.hd !== false,
      t: str(e.t, 500),
    })),
});
const retro = (id, nm, p, c1, c2) => ({
  id,
  name: nm,
  f: 'retro',
  paper: p,
  els: [
    el('rect', 0, 0, 1, 1, { bg: c1 }),
    el('notch', 0.03, 0.022, 0.94, 0.956, { bg: p, st: c2, sw: 6 }),
    el('notch', 0.05, 0.036, 0.9, 0.928, { st: c2, sw: 2 }),
    el('ribbon', 0.1, 0.068, 0.8, 0.085, { bg: c1 }),
    el('title', 0.17, 0.08, 0.66, 0.065, { s: 56, c: '#fff6e2', al: 'c', b: 2 }),
    el('serv', 0.1, 0.162, 0.8, 0.03, { s: 29, c: c1, al: 'c', b: 1 }),
    el('ing', 0.1, 0.2, 0.385, 0.235, { s: 34, ac: c1 }),
    el('sea', 0.515, 0.2, 0.385, 0.235, { s: 34, ac: c1 }),
    el('line', 0.1, 0.445, 0.8, 0.002, { bg: '#c8963e' }),
    el('steps', 0.1, 0.455, 0.8, 0.315, { s: 34, ac: c1 }),
    el('memo', 0.1, 0.78, 0.8, 0.085, { s: 32, bg: '#f3e2b8', ac: c1 }),
    el('lines', 0.14, 0.875, 0.72, 0.062, { c: '#cfb68b' }),
  ],
});
const BUILT = [
  retro('b-taisho', '大正レトロ', '#fffaec', '#9c2c1c', '#6f2020'),
  retro('b-kissa', '純喫茶', '#fbf3de', '#1f514c', '#c8963e'),
  {
    id: 'b-band',
    name: '赤い帯',
    els: [
      el('rect', 0, 0, 1, 0.125, { bg: '#c92f18' }),
      el('title', 0.06, 0.03, 0.66, 0.075, { s: 64, c: '#ffffff', b: 2 }),
      el('serv', 0.73, 0.058, 0.21, 0.04, { s: 30, c: '#ffffff', al: 'r', b: 1 }),
      el('ing', 0.06, 0.155, 0.42, 0.25),
      el('sea', 0.52, 0.155, 0.42, 0.25),
      el('steps', 0.06, 0.425, 0.88, 0.34),
      el('memo', 0.06, 0.78, 0.88, 0.09, { bg: '#fff3c4', s: 34 }),
      el('lines', 0.06, 0.885, 0.88, 0.075, { c: '#cbbca8' }),
    ],
  },
  {
    id: 'b-frame',
    name: '緑のわく',
    paper: '#fffdf2',
    els: [
      el('round', 0.035, 0.025, 0.93, 0.95, { st: '#4d8b31', sw: 9 }),
      el('title', 0.09, 0.055, 0.82, 0.08, { s: 62, c: '#2f5f1c', al: 'c', b: 2 }),
      el('serv', 0.09, 0.137, 0.82, 0.03, { s: 28, c: '#6a5646', al: 'c', b: 1 }),
      el('line', 0.35, 0.175, 0.3, 0.0035, { bg: '#4d8b31' }),
      el('ing', 0.09, 0.195, 0.39, 0.23, { s: 34, ac: '#4d8b31' }),
      el('sea', 0.52, 0.195, 0.39, 0.23, { s: 34, ac: '#4d8b31' }),
      el('steps', 0.09, 0.44, 0.82, 0.32, { s: 34, ac: '#4d8b31' }),
      el('memo', 0.09, 0.775, 0.82, 0.09, { s: 33, bg: '#e8f1d8', ac: '#4d8b31' }),
      el('lines', 0.09, 0.875, 0.82, 0.065, { c: '#b9cba6' }),
    ],
  },
  {
    id: 'b-mono',
    name: '白黒',
    els: [
      el('title', 0.07, 0.045, 0.64, 0.08, { s: 60, b: 2 }),
      el('serv', 0.72, 0.075, 0.21, 0.035, { s: 28, al: 'r', b: 1 }),
      el('line', 0.07, 0.13, 0.86, 0.003, { bg: '#2a1a10' }),
      el('ing', 0.07, 0.155, 0.4, 0.25, { ac: '#2a1a10' }),
      el('sea', 0.53, 0.155, 0.4, 0.25, { ac: '#2a1a10' }),
      el('steps', 0.07, 0.425, 0.86, 0.34, { ac: '#2a1a10' }),
      el('memo', 0.07, 0.78, 0.86, 0.09, { s: 34, ac: '#2a1a10', st: '#2a1a10', sw: 3 }),
      el('lines', 0.07, 0.885, 0.86, 0.07, { c: '#999999' }),
    ],
  },
].map(tidy);
const BASE = () =>
  [
    el('title', 0.07, 0.045, 0.64, 0.08, { s: 62, b: 2 }),
    el('serv', 0.72, 0.075, 0.21, 0.035, { s: 30, al: 'r', b: 1 }),
    el('line', 0.07, 0.13, 0.86, 0.006, { bg: T.sec }),
    el('ing', 0.07, 0.155, 0.4, 0.25),
    el('sea', 0.53, 0.155, 0.4, 0.25),
    el('steps', 0.07, 0.425, 0.86, 0.34),
    el('memo', 0.07, 0.78, 0.86, 0.09, { bg: T.light, s: 34 }),
    el('lines', 0.07, 0.885, 0.86, 0.07, { c: T.sec }),
  ].map((e) => (e.k === 'lines' ? e : { ...e, c: T.ink, ac: T.oa || T.acc }));
const BASEF = () => {
  const f = frameOf(),
    b = BASE();
  if (!f) return b;
  const i = b.map((e) => ({
    ...e,
    x: 0.07 + e.x * 0.86,
    y: 0.055 + e.y * 0.89,
    w: e.w * 0.86,
    h: e.h * 0.89,
    s: e.s * 0.9,
  }));
  return f === 'round'
    ? [el('round', 0.035, 0.025, 0.93, 0.95, { st: T.sec, sw: 9 }), ...i]
    : [
        el('notch', 0.035, 0.025, 0.93, 0.95, { st: T.ink, sw: 6 }),
        el('notch', 0.051, 0.036, 0.898, 0.928, { st: T.acc, sw: 2 }),
        ...i,
      ];
};
function trace(c, k, x, y, w, h) {
  c.beginPath();
  if (k === 'oval') c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7);
  else if (k === 'round') {
    const r = Math.min(60, w / 4, h / 4);
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  } else if (k === 'notch') {
    const r = Math.min(70, w / 5, h / 5);
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.arc(x + w, y, r, Math.PI, Math.PI / 2, true);
    c.lineTo(x + w, y + h - r);
    c.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true);
    c.lineTo(x + r, y + h);
    c.arc(x, y + h, r, 0, -Math.PI / 2, true);
    c.lineTo(x, y + r);
    c.arc(x, y, r, Math.PI / 2, 0, true);
    c.closePath();
  } else if (k === 'ribbon') {
    const t = Math.min(w * 0.07, h * 0.6);
    c.moveTo(x, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w - t, y + h / 2);
    c.lineTo(x + w, y + h);
    c.lineTo(x, y + h);
    c.lineTo(x + t, y + h / 2);
    c.closePath();
  } else if (k === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5,
        q = i % 2 ? 0.42 : 1;
      c.lineTo(x + w / 2 + ((Math.cos(a) * w) / 2) * q, y + h * 0.53 + Math.sin(a) * h * 0.53 * q);
    }
    c.closePath();
  } else if (k === 'heart') {
    c.moveTo(x + w / 2, y + h);
    c.bezierCurveTo(x - w * 0.32, y + h * 0.5, x + w * 0.08, y - h * 0.22, x + w / 2, y + h * 0.24);
    c.bezierCurveTo(x + w * 0.92, y - h * 0.22, x + w * 1.32, y + h * 0.5, x + w / 2, y + h);
    c.closePath();
  } else c.rect(x, y, w, h);
}
function drawEl(c, r, e, W, H) {
  const x = e.x * W,
    y = e.y * H,
    w = e.w * W,
    h = e.h * H;
  if (e.bg || e.st) {
    trace(c, e.k, x, y, w, h);
    if (e.bg) {
      c.fillStyle = e.bg;
      c.fill();
    }
    if (e.st && e.k !== 'line') {
      c.strokeStyle = e.st;
      c.lineWidth = e.sw;
      c.stroke();
    }
  }
  if (SHAPE.includes(e.k)) return { s: 99, want: 99, over: false };
  if (e.k === 'lines') {
    pen(c, true, e).rules(x, w, y, y + h);
    return { s: 99, want: 99, over: false };
  }
  const m = e.bg || e.st ? W * 0.018 : 0,
    X = x + m,
    Y = y + m * 0.6,
    IW = Math.max(20, w - m * 2),
    IH = h - m * 1.2,
    hd = (t) => (e.hd ? t : '');
  const flow = (s, d) => {
    const p = pen(c, d, e);
    if (e.k === 'title') return p.para(r.title || '名前のないレシピ', X, IW, Y, s, e.b, 1.25);
    if (e.k === 'serv') return r.serv ? p.para(r.serv, X, IW, Y, s, e.b, 1.25) : Y;
    if (e.k === 'text') return p.para(e.t, X, IW, Y, s, e.b, 1.4);
    if (e.k === 'ing') return p.ings(hd('材料'), r.ing, X, IW, Y, s);
    if (e.k === 'sea') return p.ings(hd('調味料'), r.sea, X, IW, Y, s);
    if (e.k === 'steps') return p.steps(hd('作り方'), r.steps, X, IW, Y, s);
    const y0 = e.hd ? p.head('メモ', X, Y, s * 0.9) : Y;
    return r.memo ? p.para(r.memo, X, IW, y0, s) : y0;
  };
  const want = (e.s * W) / 1000;
  let s = want;
  while (s > 17 && flow(s, false) > Y + IH + 1) s *= 0.96;
  const over = s <= 17;
  c.save();
  if (over) {
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
  }
  flow(s, true);
  c.restore();
  return { s, want, over };
}
let sheetCol = null;
const sheetBg = () => sheetCol || T.paper;
function paint(c, r, W, H, d) {
  ff = d.f;
  c.fillStyle = d.paper === '#ffffff' ? sheetBg() : d.paper;
  c.fillRect(0, 0, W, H);
  return d.els.map((e) => drawEl(c, r, e, W, H));
}

/* ---------- 用紙とページ ---------- */
const PAPER = {
  a4: { n: 'A4', s: [2100, 2970] },
  b5: { n: 'B5', s: [1820, 2570] },
  hg: { n: 'はがき', s: [1000, 1480] },
};
let paper = 'a4',
  look = 'auto',
  mine = [];
const design = () => [...BUILT, ...mine].find((d) => d.id === look) || null;
function geo() {
  const [w, h] = PAPER[paper].s,
    n = paper === 'hg' ? 1 : per;
  if (n === 'hg')
    return paper === 'b5'
      ? { n: 2, PW: h, PH: w, cs: 2, rw: 1, W: 1000, H: 1480, ox: 285, oy: 170, hg: true }
      : { n: 4, PW: w, PH: h, cs: 2, rw: 2, W: 1000, H: 1480, ox: 50, oy: 5, hg: true };
  if (n === 2) return { n, PW: h, PH: w, cs: 2, rw: 1, W: h / 2, H: w, ox: 0, oy: 0 };
  const cs = n === 4 ? 2 : 1;
  return { n, PW: w, PH: h, cs, rw: cs, W: w / cs, H: h / cs, ox: 0, oy: 0 };
}
function page(cv, k, rs, o) {
  // k = px/mm
  const g = geo(),
    d = design(),
    info = [],
    z = k / 10;
  cv.width = Math.round(g.PW * z);
  cv.height = Math.round(g.PH * z);
  const c = cv.getContext('2d');
  c.fillStyle = sheetBg();
  c.fillRect(0, 0, cv.width, cv.height);
  rs.forEach((r, i) => {
    if (!r) return;
    c.setTransform(z, 0, 0, z, (g.ox + (i % g.cs) * g.W) * z, (g.oy + Math.floor(i / g.cs) * g.H) * z);
    c.save();
    c.beginPath();
    c.rect(0, 0, g.W, g.H);
    c.clip();
    if (d) {
      const a = paint(c, r, g.W, g.H, d).filter((_, j) => ['ing', 'sea', 'steps', 'memo'].includes(d.els[j].k));
      info.push({ r, s: Math.min(99, ...a.map((x) => x.s)), over: a.some((x) => x.over) });
    } else info.push({ r, ...auto(c, r, g.W, g.H, o) });
    c.restore();
  });
  if (o.cut && g.n > 1) {
    c.setTransform(z, 0, 0, z, 0, 0);
    c.strokeStyle = '#a39482';
    c.lineWidth = 3;
    c.setLineDash([24, 18]);
    c.beginPath();
    for (let i = g.hg ? 0 : 1; i <= g.cs - (g.hg ? 0 : 1); i++) {
      c.moveTo(g.ox + i * g.W, 0);
      c.lineTo(g.ox + i * g.W, g.PH);
    }
    for (let i = g.hg ? 0 : 1; i <= g.rw - (g.hg ? 0 : 1); i++) {
      c.moveTo(0, g.oy + i * g.H);
      c.lineTo(g.PW, g.oy + i * g.H);
    }
    c.stroke();
    c.setLineDash([]);
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  return info;
}
