/*
 * もとの紙の小窓
 * 下へ進んで「もとの紙」が見えなくなると、写真が丸い玉になって右下にとどまる。
 * 押すと広がって写真が見られ、2本指で大きくしたり、ずらしたりできる。もう一度押すと、玉にもどる。
 */
const PK = {
  ball: $('peekball'),
  win: $('peekwin'),
  view: $('peekview'),
  img: $('peekimg'),
  src: null, // いま見ている画面の、もとの写真
  watch: null,
  out: false, // もとの写真が、上へ見えなくなっているか
  // 写真の大きさと位置。閉じても、次に開いたときは同じところから
  z: { s: 1, x: 0, y: 0 },
  // 小窓の位置と大きさ
  box: null,
};
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const BOUNCE = 'cubic-bezier(.2,1.5,.4,1)';

function peekFor(v) {
  PK.watch?.disconnect();
  PK.watch = null;
  peekShut(true);
  PK.out = false;
  $('peek').hidden = true;
  PK.ball.hidden = true;
  const img = v === 'edit' ? $('photo') : v === 'read' ? $('rphoto') : null;
  PK.src = img;
  if (!img) return;
  // 写真ごとに、大きさと位置は最初にもどす
  PK.z = { s: 1, x: 0, y: 0 };
  PK.watch = new IntersectionObserver(([e]) => {
    const gone = !e.isIntersecting && e.boundingClientRect.bottom < 1;
    if (gone === PK.out) return;
    PK.out = gone;
    if (gone) ballIn(e.boundingClientRect);
    else if (PK.win.hidden) ballOut();
  });
  PK.watch.observe(img);
}

// 写真がぎゅっと縮んで、右下の玉になる
function ballIn(from) {
  if (!PK.src.currentSrc || PK.src.closest('[hidden]')) return;
  PK.ball.querySelector('img').src = PK.src.currentSrc;
  $('peek').hidden = false;
  if (!PK.win.hidden) return;
  PK.ball.hidden = false;
  if (still()) return;
  const b = PK.ball.getBoundingClientRect();
  const w = Math.min(from.width, 200);
  const x = from.left + from.width / 2 - (b.left + b.width / 2);
  const y = Math.max(-b.top + 30, from.bottom - w / 2 - (b.top + b.height / 2));
  PK.ball.animate(
    [
      { transform: `translate(${x}px,${y}px) scale(${w / b.width})`, borderRadius: '8px', opacity: 0.4 },
      { transform: 'none', borderRadius: '50%', opacity: 1 },
    ],
    { duration: 520, easing: BOUNCE },
  );
}
function ballOut() {
  if (PK.ball.hidden) return;
  const done = () => {
    PK.ball.hidden = true;
    $('peek').hidden = PK.win.hidden;
  };
  if (still()) return done();
  PK.ball.animate(
    [
      { transform: 'none', opacity: 1 },
      { transform: 'scale(0.2)', opacity: 0 },
    ],
    {
      duration: 200,
      easing: 'ease-in',
    },
  ).onfinish = done;
}

// 玉の中心から、丸く広がる
function ballCenter() {
  const b = PK.ball.getBoundingClientRect();
  const w = PK.win.getBoundingClientRect();
  return `${b.left + b.width / 2 - w.left}px ${b.top + b.height / 2 - w.top}px`;
}
function peekOpen() {
  PK.img.src = PK.src.currentSrc;
  PK.win.hidden = false;
  place();
  paint();
  const at = ballCenter();
  PK.ball.hidden = true;
  if (!still())
    PK.win.animate(
      [
        { clipPath: `circle(32px at ${at})`, opacity: 0.6 },
        { clipPath: `circle(150% at ${at})`, opacity: 1 },
      ],
      { duration: 420, easing: 'cubic-bezier(.3,1,.4,1)' },
    );
}
function peekShut(now) {
  if (PK.win.hidden) return;
  const done = () => {
    PK.win.hidden = true;
    PK.ball.hidden = !PK.out;
    $('peek').hidden = !PK.out;
    if (PK.out && !still())
      PK.ball.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: 300, easing: BOUNCE });
  };
  if (now || still()) return done();
  PK.ball.hidden = false;
  const at = ballCenter();
  PK.ball.hidden = true;
  PK.win.animate(
    [
      { clipPath: `circle(150% at ${at})`, opacity: 1 },
      { clipPath: `circle(28px at ${at})`, opacity: 0.7 },
    ],
    { duration: 300, easing: 'cubic-bezier(.6,0,.8,.4)' },
  ).onfinish = done;
}
PK.ball.onclick = peekOpen;
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') peekShut();
});

/* ---------- 小窓の位置と大きさ ---------- */
function place() {
  const vw = innerWidth;
  const vh = innerHeight;
  const b = (PK.box ??= { x: 8, y: 8, w: Math.min(vw - 16, 560), h: Math.round(Math.min(vh * 0.42, 420)) });
  b.w = Math.max(180, Math.min(b.w, vw - 16));
  b.h = Math.max(150, Math.min(b.h, vh - 90));
  b.x = Math.max(4, Math.min(b.x, vw - b.w - 4));
  b.y = Math.max(4, Math.min(b.y, vh - b.h - 4));
  Object.assign(PK.win.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
}
addEventListener('resize', () => !PK.win.hidden && (place(), paint()));
const dragger = (el, move) => {
  el.onpointerdown = (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const start = { ...PK.box, px: e.clientX, py: e.clientY };
    el.onpointermove = (m) => {
      move(start, m.clientX - start.px, m.clientY - start.py);
      place();
      paint();
    };
    el.onpointerup = el.onpointercancel = () => (el.onpointermove = null);
  };
};
dragger($('peekgrip'), (s, dx, dy) => Object.assign(PK.box, { x: s.x + dx, y: s.y + dy }));
dragger($('peeksize'), (s, dx, dy) => Object.assign(PK.box, { w: s.w + dx, h: s.h + dy }));

/* ---------- 写真を、指で大きく・ずらす ---------- */
function paint() {
  const z = PK.z;
  const vw = PK.view.clientWidth;
  const vh = PK.view.clientHeight;
  // 写真が小窓から全部はみ出さないように
  const lim = (v, size, room) => Math.max(Math.min(v, size * 0.5), room - size * 1.5);
  const iw = vw * z.s;
  const ih = (PK.img.naturalHeight / (PK.img.naturalWidth || 1)) * vw * z.s;
  z.x = lim(z.x, iw, vw);
  z.y = lim(z.y, ih, vh);
  PK.img.style.width = vw + 'px';
  PK.img.style.transform = `translate(${z.x}px,${z.y}px) scale(${z.s})`;
}
PK.img.onload = () => !PK.win.hidden && paint();
const fingers = new Map();
let gesture = null;
PK.view.onpointerdown = (e) => {
  PK.view.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const p = [...fingers.values()];
  const r = PK.view.getBoundingClientRect();
  const mid = { x: (p[0].x + (p[1] ?? p[0]).x) / 2 - r.left, y: (p[0].y + (p[1] ?? p[0]).y) / 2 - r.top };
  gesture = {
    moved: gesture?.moved || p.length > 1,
    t: gesture?.t ?? Date.now(),
    z: { ...PK.z },
    mid,
    d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0,
  };
};
PK.view.onpointermove = (e) => {
  if (!fingers.has(e.pointerId) || !gesture) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const p = [...fingers.values()];
  const r = PK.view.getBoundingClientRect();
  const mid = { x: (p[0].x + (p[1] ?? p[0]).x) / 2 - r.left, y: (p[0].y + (p[1] ?? p[0]).y) / 2 - r.top };
  const g = gesture;
  if (Math.hypot(mid.x - g.mid.x, mid.y - g.mid.y) > 6) g.moved = true;
  // 2本指のときは、指の間を中心に大きさをかえる
  const s =
    p.length > 1 && g.d
      ? Math.max(1, Math.min(6, (g.z.s * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)) / g.d))
      : g.z.s;
  const k = s / g.z.s;
  PK.z = { s, x: mid.x - (g.mid.x - g.z.x) * k, y: mid.y - (g.mid.y - g.z.y) * k };
  paint();
};
PK.view.onpointerup = PK.view.onpointercancel = (e) => {
  fingers.delete(e.pointerId);
  const g = gesture;
  if (fingers.size) {
    // 1本はなれたら、残った指からまた始める
    const [q] = fingers.values();
    const r = PK.view.getBoundingClientRect();
    gesture = { ...g, z: { ...PK.z }, mid: { x: q.x - r.left, y: q.y - r.top }, d: 0 };
    return;
  }
  gesture = null;
  // 動かさずに、さっと押しただけなら閉じる
  if (e.type === 'pointerup' && g && !g.moved && Date.now() - g.t < 400) peekShut();
};
// パソコンでは、ホイールで大きさをかえる
PK.view.onwheel = (e) => {
  e.preventDefault();
  const r = PK.view.getBoundingClientRect();
  const at = { x: e.clientX - r.left, y: e.clientY - r.top };
  const z = PK.z;
  const s = Math.max(1, Math.min(6, z.s * Math.exp(-e.deltaY / 400)));
  PK.z = { s, x: at.x - (at.x - z.x) * (s / z.s), y: at.y - (at.y - z.y) * (s / z.s) };
  paint();
};
PK.view.onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && peekShut();

// 小窓の下にかくれた欄に書きはじめたら、その欄が小窓の下に見えるところまで動かす
addEventListener('focusin', (e) => {
  if (PK.win.hidden || !e.target.matches('input,textarea,select')) return;
  setTimeout(() => {
    const w = PK.win.getBoundingClientRect();
    const t = e.target.getBoundingClientRect();
    if (t.bottom < w.top || t.top > w.bottom) return;
    const room = (visualViewport?.height ?? innerHeight) - w.bottom;
    // 下が狭いときは、小窓を上へよけるだけにする
    if (w.top > 60 || room > t.height + 24) scrollBy({ top: t.top - w.bottom - 12, behavior: 'smooth' });
  }, 350);
});
