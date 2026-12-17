/* カードを写真にして保存・送る */
/* ---------- 写真にする ---------- */
const tidyR = (r) => ({
  ...r,
  ing: r.ing.filter((x) => x.n || x.a),
  sea: r.sea.filter((x) => x.n || x.a),
  steps: r.steps.filter((s) => s.trim()),
});
const tall = (c, r) => Math.max(640, Math.ceil(card(c, r, 1000, 99999, 39, {}, false) + padOf(1000) * 0.85));
const fileName = (s) =>
  (s || 'レシピ')
    .replace(/[\\/:*?"<>|\s]+/g, ' ')
    .trim()
    .slice(0, 60) + '.jpg';
// rs が1件ならカード1枚、複数なら2列に並べた1枚の写真
async function shoot(rs) {
  rs = rs.map(tidyR);
  const d = design();
  await fonts(d ? [d] : [], rs);
  const cv = h('canvas'),
    c = cv.getContext('2d'),
    one = rs.length === 1,
    hs = rs.map((r) => (d ? 1414 : tall(c, r))),
    g = one ? 0 : 36,
    z = one ? 1.4 : 1.1,
    row = [];
  let over = false,
    y = 0;
  for (let i = 0; i < rs.length; i += 2) {
    const H = one ? hs[0] : Math.max(hs[i], hs[i + 1] || 0);
    y += g;
    row.push([y, H]);
    y += H;
  }
  cv.width = Math.round((one ? 1000 : 2000 + g * 3) * z);
  cv.height = Math.round((y + g) * z);
  c.fillStyle = one ? T.paper : T.light;
  c.fillRect(0, 0, cv.width, cv.height);
  rs.forEach((r, i) => {
    const [y0, H] = row[i >> 1];
    c.setTransform(z, 0, 0, z, (g + (i % 2) * (1000 + g)) * z, y0 * z);
    c.fillStyle = T.paper;
    c.fillRect(0, 0, 1000, H);
    c.save();
    c.beginPath();
    c.rect(0, 0, 1000, H);
    c.clip();
    if (d) over = paint(c, r, 1000, H, d).some((x) => x.over) || over;
    else {
      frame(c, 1000, H);
      card(c, r, 1000, 99999, 39, {}, true);
    }
    c.restore();
  });
  const blob = await new Promise((q) => cv.toBlob(q, 'image/jpeg', 0.93));
  cv.width = cv.height = 0;
  return {
    blob,
    over,
    url: URL.createObjectURL(blob),
    alt: rs.map((r) => (r.title || 'レシピ') + 'のカード').join('、'),
  };
}
// 外に出す。スマホでは共有の画面（LINE・写真に保存・プリントなど）、パソコンではダウンロード
const canGive = (files) => (isIOS || isAndroid) && !!navigator.canShare?.({ files });
async function give(files) {
  if (canGive(files))
    try {
      await navigator.share({ files });
      return true;
    } catch (e) {
      if (e?.name !== 'AbortError') toast('うまく開けませんでした。もう一度押してください。');
      return false;
    }
  for (const f of files) {
    const u = URL.createObjectURL(f),
      a = h('a', { href: u, download: f.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    await new Promise((r) => setTimeout(r, 250));
  }
  return true;
}
const jpg = (blob, file) => new File([blob], file, { type: 'image/jpeg' });
const LOOKS = () => [
  { id: 'auto', name: 'シンプル' },
  { id: 'auto-round', name: '角丸わく' },
  { id: 'auto-deco', name: '飾りわく' },
  ...BUILT,
  ...mine,
];
const nowLook = () => (LOOKS().some((d) => d.id === look) ? look : 'auto');
// force を付けたときだけ小さな見本を描き直す（入力のたびには描かない）
function chips(box, f, r, g = [1000, 1414]) {
  const L = box.scrollLeft,
    key = [r?.id, THEMES.indexOf(T), g, mine.map((d) => d.id + d.at + d.els.length)].join(),
    old = box._k === key;
  box._k = key;
  const keepLook = look,
    list = LOOKS();
  if (!old)
    box.replaceChildren(
      ...list.map((d) => {
        const cv = h('canvas', { width: 200, height: Math.round((200 * g[1]) / g[0]) }),
          b = h('button', { type: 'button' }, cv, h('span', { textContent: d.name }));
        return b;
      }),
    );
  list.forEach((d, i) => {
    const b = box.children[i],
      cv = b.firstChild;
    b.onclick = () => {
      look = d.id;
      keep();
      f();
    };
    press(b, d.id === nowLook());
    if (r && (!old || box._f)) {
      const c = cv.getContext('2d'),
        z = 200 / g[0];
      c.setTransform(z, 0, 0, z, 0, 0);
      c.fillStyle = T.paper;
      c.fillRect(0, 0, g[0], g[1]);
      look = d.id;
      d.els ? paint(c, r, g[0], g[1], d) : auto(c, r, g[0], g[1], {});
      look = keepLook;
    }
  });
  box._f = false;
  box.scrollLeft = L;
}
// 大きく見る
let zf = null;
function zoom(src, alt, f) {
  $('zimg').src = src;
  $('zimg').alt = alt;
  zf = f;
  $('zshare').hidden = !f;
  $('zoom').hidden = false;
  $('zscroll').scrollTo(0, 0);
  $('zclose').focus();
}
const unzoom = () => {
  $('zoom').hidden = true;
};
$('zclose').onclick = unzoom;
$('zshare').onclick = () => zf?.();
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') unzoom();
});
for (const i of ['photo', 'shot'])
  $(i).onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      $(i).click();
    }
  };
$('photo').onclick = () => zoom($('photo').src, 'もとの紙レシピの写真');
$('shot').onclick = () => {
  if (shot) zoom(shot.url, shot.alt, send);
};
// 編集画面のカード（入力すると描き直す）
let shot = null,
  sn = 0,
  st = 0;
const later = () => {
  clearTimeout(st);
  st = setTimeout(snapShot, 450);
};
async function snapShot() {
  clearTimeout(st);
  st = 0;
  if (!draft) return;
  const me = ++sn,
    r = clean(draft);
  const tr = tidyR(r),
    first = $('looks')._r !== r.id + T.n;
  if (first) {
    $('looks')._r = r.id + T.n;
    fonts([...BUILT, ...mine], [tr]).then(() => {
      if (draft?.id === r.id) {
        $('looks')._f = true;
        chips($('looks'), snapShot, tr);
      }
    });
  }
  chips($('looks'), snapShot, tr);
  const s = await shoot([r]);
  if (me !== sn || !draft) {
    URL.revokeObjectURL(s.url);
    return;
  }
  if (shot) URL.revokeObjectURL(shot.url);
  shot = s;
  $('shot').src = s.url;
  $('shot').alt = s.alt;
  $('sover').hidden = !s.over;
}
async function send() {
  if (st || !shot) await snapShot();
  if (!shot || !draft) return;
  const b = $('ssave');
  b.disabled = true;
  if (await give([jpg(shot.blob, fileName(draft.title))])) toast('写真にしました。');
  b.disabled = false;
}
$('ssave').onclick = send;
$('sicon').onclick = send;
$('form').addEventListener('input', later);
$('form').addEventListener('click', (e) => {
  if (e.target.closest('.x,#addi,#adds,#addp')) later();
});

// まとめて写真にする
let four = false,
  shots = [],
  gn = 0;
$('toshare').onclick = () => {
  show('share');
  gather();
};
$('gback').onclick = () => {
  gn++;
  show('list');
  list();
};
async function gather() {
  const me = ++gn,
    rs = sel.map(byId).filter(Boolean);
  if (!rs.length) {
    show('list');
    list();
    return;
  }
  for (const s of shots) URL.revokeObjectURL(s.url);
  shots = [];
  $('toast').hidden = true;
  $('ghead').textContent = rs.length + '件を写真に';
  const tr = tidyR(rs[0]);
  chips($('glooks'), gather, tr);
  fonts([...BUILT, ...mine], [tr]).then(() => {
    if (me === gn) {
      $('glooks')._f = true;
      chips($('glooks'), gather, tr);
    }
  });
  $('gmode').hidden = rs.length < 2;
  $('gmode').replaceChildren(
    press(
      h('button', {
        textContent: '4件で1枚',
        onclick() {
          four = true;
          gather();
        },
      }),
      four,
    ),
    press(
      h('button', {
        textContent: '1件ずつ',
        onclick() {
          four = false;
          gather();
        },
      }),
      !four,
    ),
  );
  $('gall').replaceChildren();
  $('gsave').disabled = true;
  $('gtext').textContent = '写真を作っています…';
  const k = four ? 4 : 1,
    n = Math.ceil(rs.length / k),
    un = rs.filter((r) => r.check).map((r) => r.title || '名前のないレシピ');
  $('gnote').hidden = !un.length;
  $('gnote').textContent = `「${un.join('」「')}」は、まだ内容を確認していません。`;
  for (let i = 0; i < n; i++) {
    const part = rs.slice(i * k, i * k + k),
      s = await shoot(part);
    if (me !== gn) {
      URL.revokeObjectURL(s.url);
      return;
    }
    s.file =
      part.length === 1 ? fileName(part[0].title) : fileName(`レシピ${part.length}件${n > 1 ? ' ' + (i + 1) : ''}`);
    shots.push(s);
    const im = h('img', {
      src: s.url,
      alt: s.alt,
      tabIndex: 0,
      onclick() {
        zoom(s.url, s.alt, () => out([s]));
      },
      onkeydown(e) {
        if (e.key === 'Enter') im.click();
      },
    });
    im.setAttribute('role', 'button');
    const b = h('button', {
      className: 'share',
      onclick() {
        out([s]);
      },
    });
    b.setAttribute('aria-label', i + 1 + '枚目を保存・送る');
    b.append(icon());
    s.tag = h('span', { className: 'tag', textContent: '保存ずみ', hidden: true });
    $('gall').append(h('figure', {}, im, b, s.tag));
  }
  $('gover').hidden = !shots.some((s) => s.over);
  gbar();
}
const icon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#i-share');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.append(u);
  return s;
};
function gbar() {
  const n = shots.length;
  $('gsave').disabled = false;
  $('gtext').textContent = n > 1 ? `${n}枚まとめて保存・送る` : '写真で保存・送る';
}
async function out(list) {
  if ($('gsave').disabled) return;
  $('gsave').disabled = true;
  if (await give(list.map((s) => jpg(s.blob, s.file)))) {
    for (const s of list) s.tag.hidden = false;
    toast(list.length > 1 ? `${list.length}枚の写真を渡しました。` : '写真にしました。');
  }
  gbar();
}
$('gsave').onclick = () => out(shots);
