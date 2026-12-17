/* カードの見た目を自分で作る画面 */
/* ---------- デザインの編集 ---------- */
const INKS = [
  '#2a1a10',
  '#6a5646',
  '#c92f18',
  '#f08a1d',
  '#ffd02e',
  '#fff3c4',
  '#4d8b31',
  '#2d6fb3',
  '#6d4a8f',
  '#f4a6b8',
  '#ffffff',
];
let ed = null,
  at = -1,
  past = [],
  next = [],
  first = '',
  fitS = [],
  drag = null,
  modelId = '';
const edJson = () => JSON.stringify(ed);
const mark = () => {
  past.push(edJson());
  if (past.length > 80) past.shift();
  next = [];
};
const model = () =>
  byId(modelId) ||
  byId(slots.find(Boolean)) ||
  all[0] ||
  clean({
    id: 'x',
    title: '料理名',
    serv: '2人分',
    ing: [{ n: '材料', a: '1個' }],
    sea: [{ n: 'しょうゆ', a: '大さじ1' }],
    steps: ['作り方'],
    memo: 'メモ',
  });
async function openEd(d) {
  $('toast').hidden = true;
  $('done').hidden = true;
  ed = structuredClone(d);
  at = -1;
  past = [];
  next = [];
  first = edJson();
  $('dname').value = ed.name;
  show('design');
  stageSize();
  panel();
  await fonts([ed]);
  drawEd();
}
$('toedit').onclick = () => {
  const o = mine.find((d) => d.id === look),
    b = design();
  let n = 1;
  while (mine.some((d) => d.name === '自分のデザイン' + n)) n++;
  openEd(o || tidy({ ...(b || { els: BASEF() }), id: 'd' + newId(), name: '自分のデザイン' + n, at: Date.now() }));
};
function stageSize() {
  const g = geo(),
    a = $('area'),
    w = Math.min(a.clientWidth - 40, ((a.clientHeight - 40) * g.W) / g.H);
  if (w <= 0) return;
  $('stage').style.width = w + 'px';
  $('stage').style.height = (w * g.H) / g.W + 'px';
  drawEd();
}
const roEd = new ResizeObserver(() => {
  if (view === 'design') stageSize();
});
roEd.observe($('area'));
function drawEd() {
  if (!ed) return;
  const g = geo(),
    cv = $('dcv'),
    w = $('stage').clientWidth * Math.min(3, devicePixelRatio || 1);
  if (!w) return;
  cv.width = w;
  cv.height = (w * g.H) / g.W;
  const c = cv.getContext('2d'),
    z = w / g.W;
  c.setTransform(z, 0, 0, z, 0, 0);
  fitS = paint(c, model(), g.W, g.H, ed);
  const e = ed.els[at],
    f = $('frame');
  f.hidden = !e;
  if (e) {
    f.style.cssText = `left:${e.x * 100}%;top:${e.y * 100}%;width:${e.w * 100}%;height:${e.h * 100}%`;
    const pw = e.w * $('stage').clientWidth,
      ph = e.h * $('stage').clientHeight;
    f.querySelector('[data-h=br]').hidden = pw < 34 || ph < 34;
    f.querySelector('[data-h=r]').hidden = pw < 34 && ph >= 34;
    f.querySelector('[data-h=b]').hidden = ph < 34 && pw >= 34;
  }
  $('dundo').disabled = !past.length;
  $('dredo').disabled = !next.length;
  const n = $('fitnote');
  if (n) n.hidden = !(fitS[at] && fitS[at].s < fitS[at].want * 0.97);
}
const change = (f, re) => {
  mark();
  f();
  drawEd();
  if (re !== false) panel();
};
const go = (a, b) => {
  if (!a.length) return;
  b.push(edJson());
  ed = JSON.parse(a.pop());
  $('dname').value = ed.name;
  if (at >= ed.els.length) at = -1;
  drawEd();
  panel();
};
$('dundo').onclick = () => go(past, next);
$('dredo').onclick = () => go(next, past);
$('dname').oninput = () => {
  ed.name = $('dname').value;
};
$('dpick').onchange = () => {
  at = +$('dpick').value;
  drawEd();
  panel();
};
const pick = (i) => {
  if (i === at) return;
  at = i;
  drawEd();
  panel();
};
// 指での操作
const pt = (e) => {
  const b = $('stage').getBoundingClientRect();
  return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height };
};
const inside = (e, p) => {
  const mx = Math.max(0, 12 / $('stage').clientWidth - e.w / 2),
    my = Math.max(0, 12 / $('stage').clientHeight - e.h / 2);
  return p.x >= e.x - mx && p.x <= e.x + e.w + mx && p.y >= e.y - my && p.y <= e.y + e.h + my;
};
const under = (p) =>
  ed.els
    .map((e, i) => (inside(e, p) ? i : -1))
    .filter((i) => i >= 0)
    .reverse();
$('stage').onpointerdown = (e) => {
  if (e.button) return;
  e.preventDefault();
  $('stage').focus({ preventScroll: true });
  $('stage').setPointerCapture(e.pointerId);
  const p = pt(e),
    m = e.target.dataset?.h,
    s = ed.els[at],
    was = !!s && (m || inside(s, p));
  if (!was) pick(under(p)[0] ?? -1);
  drag = { m: m || 'move', p, was: was && !m, o: at >= 0 ? { ...ed.els[at] } : null, moved: false };
};
$('stage').onpointermove = (e) => {
  if (!drag?.o) return;
  const p = pt(e),
    dx = p.x - drag.p.x,
    dy = p.y - drag.p.y,
    S = $('stage');
  if (!drag.moved) {
    if (Math.hypot(dx * S.clientWidth, dy * S.clientHeight) < 5) return;
    drag.moved = true;
    mark();
  }
  const el = ed.els[at],
    o = drag.o,
    ot = ed.els.filter((_, i) => i !== at),
    near = (v, c) => {
      let b = null;
      for (const [a, q] of v)
        for (const t of c) {
          const d = t - a;
          if (Math.abs(d) < 0.011 && (!b || Math.abs(d) < Math.abs(b.d))) b = { d, t, q };
        }
      return b;
    };
  const cx = [0.07, 0.5, 0.93, ...ot.flatMap((q) => [q.x, q.x + q.w])],
    cy = [0.045, 0.5, 0.955, ...ot.flatMap((q) => [q.y, q.y + q.h])];
  let sx = null,
    sy = null;
  if (drag.m === 'move') {
    let x = o.x + dx,
      y = o.y + dy;
    sx = near([[x], [x + o.w / 2], [x + o.w]], cx);
    sy = near([[y], [y + o.h / 2], [y + o.h]], cy);
    el.x = Math.min(1 - o.w / 2, Math.max(-o.w / 2, x + (sx?.d || 0)));
    el.y = Math.min(1 - o.h / 2, Math.max(-o.h / 2, y + (sy?.d || 0)));
  } else {
    const mw = SHAPE.includes(el.k) ? 0.004 : 0.08,
      mh = SHAPE.includes(el.k) ? 0.003 : 0.025;
    if (drag.m !== 'b') {
      const x = o.x + o.w + dx;
      sx = near([[x]], cx);
      el.w = Math.max(mw, x + (sx?.d || 0) - o.x);
    }
    if (drag.m !== 'r') {
      const y = o.y + o.h + dy;
      sy = near([[y]], cy);
      el.h = Math.max(mh, y + (sy?.d || 0) - o.y);
    }
  }
  $('gx').hidden = !sx;
  $('gy').hidden = !sy;
  if (sx) $('gx').style.left = sx.t * 100 + '%';
  if (sy) $('gy').style.top = sy.t * 100 + '%';
  if (!drag.f)
    drag.f = requestAnimationFrame(() => {
      if (drag) drag.f = 0;
      drawEd();
    });
};
const lift = () => {
  if (!drag) return;
  const d = drag;
  drag = null;
  $('gx').hidden = $('gy').hidden = true;
  if (!d.moved && d.was) {
    const u = under(d.p);
    if (u.length) pick(u[(u.indexOf(at) + 1) % u.length]);
  }
  drawEd();
};
$('stage').onpointerup = lift;
$('stage').onpointercancel = lift;
$('stage').onkeydown = (e) => {
  const el = ed.els[at],
    d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!el) return;
  if (d) {
    e.preventDefault();
    change(() => {
      el.x += d[0] * 0.005;
      el.y += d[1] * 0.005;
    }, false);
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    cut();
  }
};
const cut = () => {
  change(() => {
    ed.els.splice(at, 1);
    at = -1;
  });
};
function swatch(label, key, none, obj) {
  const o = obj || ed.els[at];
  const cp = h('input', {
    type: 'color',
    value: o[key] || '#ffffff',
    onfocus() {
      cp._m = false;
    },
    oninput() {
      if (!cp._m) {
        mark();
        cp._m = true;
      }
      o[key] = cp.value;
      drawEd();
    },
    onchange() {
      cp._m = false;
      panel();
    },
  });
  cp.setAttribute('aria-label', label + 'を自由にえらぶ');
  return h(
    'div',
    { className: 'r' },
    h('b', { textContent: label }),
    ...[...(none ? [''] : []), ...new Set([T.ink, T.acc, T.light, T.sec, ...INKS])].map((v) => {
      const b = press(
        h('button', {
          className: 'sw',
          textContent: v ? '' : 'なし',
          onclick() {
            change(() => (o[key] = v));
          },
        }),
        o[key] === v,
      );
      b.style.setProperty('--k', v || 'transparent');
      b.setAttribute('aria-label', label + ' ' + (v || 'なし'));
      return b;
    }),
    cp,
  );
}
const R = (t, ...c) => h('div', { className: 'r' }, ...(t ? [h('b', { textContent: t })] : []), ...c),
  B = (t, f, on) => {
    const b = h('button', { textContent: t, onclick: f });
    return on === undefined ? b : press(b, on);
  };
function plus(k) {
  const g = geo(),
    q = g.W / g.H,
    base = BASE().find((e) => e.k === k);
  let n;
  if (base) n = base;
  else if (k === 'text') n = el('text', 0.3, 0.45, 0.4, 0.06, { t: '文字を入力', s: 44, al: 'c' });
  else if (k === 'line') n = el('line', 0.2, 0.5, 0.6, 0.005, { bg: '#c92f18' });
  else
    n =
      k === 'ribbon'
        ? el(k, 0.2, 0.45, 0.6, 0.07, { bg: '#aa3322' })
        : el(k, 0.36, 0.4, 0.28, 0.28 * q, {
            bg: { star: '#ffd02e', heart: '#f4a6b8', ribbon: '#aa3322', notch: '#fffaec' }[k] || '#fff3c4',
          });
  change(() => {
    ed.els.push(n);
    at = ed.els.length - 1;
  });
}
function panel() {
  if (!ed) return;
  const e = ed.els[at],
    P = $('panel');
  $('dpick').replaceChildren(
    h('option', { value: -1, textContent: '部品をえらぶ' }),
    ...ed.els.map((x, i) =>
      h('option', { value: i, textContent: KIND[x.k] + (x.k === 'text' ? '「' + x.t.slice(0, 8) + '」' : '') }),
    ),
  );
  $('dpick').value = at;
  if (!e) {
    const miss = BLOCK.filter((k) => !ed.els.some((x) => x.k === k)),
      rs = [...new Set(slots.filter(Boolean))].map(byId).filter(Boolean);
    const ms = h(
      'select',
      {
        onchange() {
          modelId = ms.value;
          fonts([ed]).then(drawEd);
        },
      },
      ...rs.map((r) => h('option', { value: r.id, textContent: r.title })),
    );
    if (rs.length) ms.value = model().id;
    ms.setAttribute('aria-label', '見ているレシピ');
    P.replaceChildren(
      h('p', { textContent: 'カードの部品を押すと、動かしたり色を変えたりできます。' }),
      R(
        '部品を足す',
        ...miss.map((k) => B(KIND[k], () => plus(k))),
        ...['text', ...SHAPE].map((k) => B(KIND[k], () => plus(k))),
      ),
      R(
        '書体',
        ...Object.entries(FAM).map(([k, f]) =>
          B(
            f[0],
            () => {
              change(() => (ed.f = k));
              fonts([ed]).then(drawEd);
            },
            ed.f === k,
          ),
        ),
      ),
      swatch('紙の色', 'paper', false, ed),
      ...(rs.length > 1 ? [R('見ているレシピ', ms)] : []),
      ...(mine.some((d) => d.id === ed.id) ? [B('このデザインを消す', delEd)] : []),
    );
    return;
  }
  const sh = SHAPE.includes(e.k),
    txt = !sh && e.k !== 'lines',
    out = [];
  if (e.k === 'text') {
    const t = h('textarea', {
      value: e.t,
      rows: 2,
      onfocus() {
        mark();
      },
      oninput() {
        e.t = t.value;
        drawEd();
      },
      onblur() {
        fonts([ed]).then(drawEd);
      },
    });
    t.setAttribute('aria-label', '文字');
    out.push(t);
  }
  if (txt) {
    const z = (m) => () => change(() => (e.s = num(e.s * m, 12, 220, 36)));
    out.push(
      R(
        '文字の大きさ',
        B('小さく', z(1 / 1.08)),
        B('大きく', z(1.08)),
        B('太字', () => change(() => (e.b = e.b ? 0 : e.k === 'title' ? 2 : 1)), !!e.b),
      ),
      h('p', {
        id: 'fitnote',
        className: 'small',
        hidden: true,
        textContent: '枠に入るように、自動で小さくしています。大きくするには枠を広げてください。',
      }),
    );
    if (ALIGN.includes(e.k))
      out.push(
        R(
          'そろえ方',
          ...[
            ['l', '左'],
            ['c', '中央'],
            ['r', '右'],
          ].map(([v, t]) => B(t, () => change(() => (e.al = v)), e.al === v)),
        ),
      );
    out.push(swatch('文字の色', 'c'));
    if (HEADED.includes(e.k))
      out.push(
        R(
          '',
          B('見出しをつける', () => change(() => (e.hd = !e.hd)), e.hd),
        ),
        swatch('見出しの色', 'ac'),
      );
  }
  if (e.k === 'lines') out.push(swatch('線の色', 'c'));
  if (e.k !== 'lines') out.push(swatch(sh ? '中の色' : '背景の色', 'bg', e.k !== 'line'));
  if (e.k !== 'line' && e.k !== 'lines') {
    out.push(swatch('わくの色', 'st', true));
    if (e.st)
      out.push(
        R(
          'わくの太さ',
          B('細く', () => change(() => (e.sw = num(e.sw / 1.4, 1, 60, 5)))),
          B('太く', () => change(() => (e.sw = num(e.sw * 1.4, 1, 60, 5)))),
        ),
      );
  }
  const mv = (d) => () => {
    const j = at + d;
    if (j < 0 || j >= ed.els.length) return;
    change(() => {
      [ed.els[at], ed.els[j]] = [ed.els[j], ed.els[at]];
      at = j;
    });
  };
  P.replaceChildren(
    R(
      '',
      B('前に出す', mv(1)),
      B('うしろへ', mv(-1)),
      ...(sh || e.k === 'text'
        ? [
            B('複製', () =>
              change(() => {
                ed.els.push({ ...e, x: e.x + 0.04, y: e.y + 0.03 });
                at = ed.els.length - 1;
              }),
            ),
          ]
        : []),
      B('消す', cut),
    ),
    ...out,
  );
  P.scrollTop = 0;
  drawEd();
}
async function putD(d) {
  d = tidy(d);
  await Store.put('designs', d);
  mine = [...mine.filter((x) => x.id !== d.id), d].sort((a, b) => a.at - b.at);
}
const leave = () => {
  ed = null;
  show('print');
  reslot();
  preview();
};
$('dsave').onclick = async () => {
  const d = ed;
  d.name = d.name.trim() || '自分のデザイン';
  $('dsave').disabled = true;
  try {
    await putD(d);
    look = d.id;
    keep();
    leave();
    toast(`「${d.name}」を保存しました。`);
  } catch {
    toast('保存できませんでした。スマホの空き容量を確かめてください。');
  }
  $('dsave').disabled = false;
};
$('dback').onclick = async () => {
  const d = ed,
    ch = edJson() !== first,
    o = mine.find((x) => x.id === d.id),
    l = look;
  d.name = d.name.trim() || '自分のデザイン';
  if (!ch) {
    leave();
    return;
  }
  try {
    await putD(d);
    look = d.id;
    keep();
    leave();
    toast('デザインを保存しました。', async () => {
      if (o) await putD(o).catch(() => {});
      else {
        mine = mine.filter((x) => x.id !== d.id);
        look = l;
        keep();
        await Store.del('designs', d.id).catch(() => {});
      }
      preview();
    });
  } catch {
    leave();
    toast('保存できませんでした。スマホの空き容量を確かめてください。');
  }
};
async function delEd() {
  const d = mine.find((x) => x.id === ed.id);
  mine = mine.filter((x) => x !== d);
  look = 'auto';
  keep();
  leave();
  await Store.del('designs', d.id).catch(() => {});
  toast(`「${d.name}」を消しました。`, async () => {
    await putD(d).catch(() => {});
    look = d.id;
    preview();
  });
}
