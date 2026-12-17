/* 印刷の画面 */
/* ---------- 印刷 ---------- */
const press = (b, v) => (b.setAttribute('aria-pressed', !!v), b);
const opts = () => ({ lines: $('olines').checked, cut: $('ocut').checked });
const keep = () => {
  try {
    localStorage.setItem(
      'recipe-print',
      JSON.stringify({ paper, per, look, lines: $('olines').checked, cut: $('ocut').checked }),
    );
  } catch {}
};
const apply = (d) => {
  if (!d) return;
  if (PAPER[d.paper]) paper = d.paper;
  if ([1, 2, 4, 'hg'].includes(d.per)) per = d.per;
  if (d.hg && per === 4) per = 'hg';
  look = str(d.look) || 'auto';
  $('olines').checked = d.lines !== false;
  $('ocut').checked = d.cut !== false;
};
try {
  apply(JSON.parse(localStorage.getItem('recipe-print')));
} catch {}
function again() {
  $('done').hidden = true;
  picked = -1;
  reslot();
  keep();
  preview();
}
function controls() {
  const g = geo();
  $('paper').replaceChildren(
    ...Object.entries(PAPER).map(([k, p]) =>
      press(
        h('button', {
          textContent: p.n,
          onclick() {
            paper = k;
            again();
          },
        }),
        k === paper,
      ),
    ),
  );
  $('perset').hidden = paper === 'hg';
  $('per').replaceChildren(
    ...[1, 2, 4, 'hg'].map((v) => {
      const b5 = paper === 'b5',
        n = v === 'hg' ? (b5 ? 2 : 4) : v,
        wide = n === 2,
        [W, H] = wide ? [62, 44] : [44, 62],
        cs = n === 1 ? 1 : 2,
        rw = n === 4 ? 2 : 1;
      const gap = 2.5,
        my = v === 'hg' && b5 ? 8 : 4,
        mx = v === 'hg' && b5 ? 10 : 4,
        cw = (W - mx * 2 - gap * (cs - 1)) / cs,
        ch = (H - my * 2 - gap * (rw - 1)) / rw;
      const b = press(
        h('button', {
          onclick() {
            per = v;
            again();
          },
        }),
        v === per,
      );
      b.innerHTML = `<svg viewBox="0 0 ${W} ${H}" style="height:${H}px" aria-hidden="true"><path d="M1 1h${W - 2}v${H - 2}H1z" fill="${T.paper}" stroke="${T.ink}" stroke-width="2"/>${[...Array(n)].map((_, i) => `<rect x="${mx + (i % cs) * (cw + gap)}" y="${my + Math.floor(i / cs) * (ch + gap)}" width="${cw}" height="${ch}" fill="${v === 'hg' ? T.acc : T.sec}" ${v === 'hg' ? 'stroke="' + T.light + '" stroke-width="1.2" stroke-dasharray="3 2"' : ''}/>`).join('')}</svg>`;
      b.append(h('span', {}, ...(v === 'hg' ? ['はがき大', h('br'), n + 'つ'] : [v + 'つ'])));
      return b;
    }),
  );
  $('llines').hidden = !!design();
  $('lcut').hidden = g.n === 1;
  $('hgnote').hidden = !g.hg;
  const own = mine.some((d) => d.id === look);
  chips($('designs'), again, byId(slots.find(Boolean)), [g.W, g.H]);
  $('toedit').textContent = own ? 'このデザインを編集する' : 'これをもとに自分で作る';
}
function reslot() {
  const n = geo().n;
  slots = slots.filter((i) => i && sel.includes(i) && byId(i));
  slots.push(...sel.filter((i) => byId(i) && !slots.includes(i)));
  while (slots.length % n) slots.push(null);
}
$('toprint').onclick = () => {
  $('done').hidden = true;
  picked = -1;
  slots = [...sel];
  reslot();
  show('print');
  preview();
};
$('pback').onclick = () => {
  show('list');
  list();
};
$('olines').onchange = $('ocut').onchange = () => {
  $('done').hidden = true;
  keep();
  preview();
};
const sheets = {};
const sheet = (f) =>
  FAM[f][4]
    ? (sheets[f] ??= new Promise((r) => {
        const l = h('link', {
          rel: 'stylesheet',
          href: `https://fonts.googleapis.com/css2?family=${FAM[f][4]}&display=swap`,
        });
        l.onload = l.onerror = r;
        document.head.append(l);
      }))
    : null;
async function fonts(ds, rs) {
  const t = [
    ...new Set(
      '材料調味料作り方メモ書き込み名前のないレシピ0123456789' +
        JSON.stringify(rs || slots.map(byId)) +
        ds.flatMap((d) => d.els.map((e) => e.t)).join(''),
    ),
  ].join('');
  await Promise.race([
    Promise.all(
      [...new Set(['ud', ...ds.map((d) => d.f)])].map(async (f) => {
        await sheet(f);
        await Promise.all([...new Set(FAM[f][3])].map((w) => document.fonts.load(`${w} 30px ${FAM[f][1]}`, t)));
      }),
    ).catch(() => {}),
    new Promise((r) => setTimeout(r, 6000)),
  ]);
}
let pv = 0;
async function preview() {
  const me = ++pv,
    g = geo(),
    n = slots.length / g.n;
  $('phead').textContent = `${slots.filter(Boolean).length}件を、${PAPER[paper].n} ${n}枚に`;
  $('swap').hidden = slots.length < 2 || (g.n === 1 && slots.length < 2);
  controls();
  await fonts([...BUILT, ...mine]);
  if (me !== pv) return;
  $('designs')._f = true;
  controls();
  const small = [],
    over = [];
  $('pages').replaceChildren(
    ...[...Array(n)].map((_, p) => {
      const cv = h('canvas'),
        d = h('div', { className: 'page' }, cv),
        ids = slots.slice(p * g.n, p * g.n + g.n);
      for (const x of page(cv, paper === 'hg' ? 7 : 4, ids.map(byId), opts()))
        if (x.over) over.push(x.r.title);
        else if (x.s < 25) small.push(x.r.title);
      ids.forEach((id, i) => {
        const a = p * g.n + i,
          b = h('button', {
            className: a === picked ? 'on' : '',
            onclick() {
              if (picked < 0) picked = a;
              else {
                [slots[a], slots[picked]] = [slots[picked], slots[a]];
                picked = -1;
              }
              preview();
            },
          });
        b.setAttribute('aria-label', id ? byId(id).title + 'の場所を変える' : '空いている場所');
        b.style.cssText = `left:${((g.ox + (i % g.cs) * g.W) / g.PW) * 100}%;top:${((g.oy + Math.floor(i / g.cs) * g.H) / g.PH) * 100}%;width:${(g.W / g.PW) * 100}%;height:${(g.H / g.PH) * 100}%`;
        if (slots.length > 1) d.append(b);
      });
      return d;
    }),
  );
  const un = slots.filter((i) => i && byId(i).check).map((i) => byId(i).title || '名前のないレシピ'),
    tip = g.n > 1 ? '1枚にのせる数を減らす' : '用紙を大きくする';
  const note = (a, m) =>
    a.length ? [h('p', { className: 'note', textContent: `「${[...new Set(a)].join('」「')}」${m}` })] : [];
  $('pnotes').replaceChildren(
    ...note(un, 'は、まだ内容を確認していません。'),
    ...note(
      over,
      `は、長くて入りきりません。${tip}か、${design() ? 'デザインの枠を広げてください。' : '文章を短くしてください。'}`,
    ),
    ...note(small, `は、字が小さくなります。${tip}と読みやすくなります。`),
  );
}

async function makePdf() {
  const cv = h('canvas'),
    parts = [],
    off = [],
    g = geo();
  let len = 0;
  const enc = new TextEncoder(),
    pw = ((g.PW * 72) / 254).toFixed(2),
    ph = ((g.PH * 72) / 254).toFixed(2);
  const w = (d) => {
      const b = typeof d === 'string' ? enc.encode(d) : d;
      parts.push(b);
      len += b.length;
    },
    obj = (n, f) => {
      off[n] = len;
      w(n + ' 0 obj\n');
      f();
      w('\nendobj\n');
    };
  const N = slots.length / g.n;
  w('%PDF-1.4\n');
  obj(1, () => w('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2, () => w(`<</Type/Pages/Count ${N}/Kids[${[...Array(N)].map((_, i) => 3 + i * 3 + ' 0 R').join(' ')}]>>`));
  for (let p = 0; p < N; p++) {
    sheetCol = '#ffffff';
    page(cv, paper === 'hg' ? 14 : 9, slots.slice(p * g.n, p * g.n + g.n).map(byId), opts());
    sheetCol = null;
    const j = new Uint8Array(await (await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9))).arrayBuffer()),
      n = 3 + p * 3,
      s = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`;
    obj(n, () =>
      w(
        `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`,
      ),
    );
    obj(n + 1, () => w(`<</Length ${s.length}>>stream\n${s}\nendstream`));
    obj(n + 2, () => {
      w(
        `<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>stream\n`,
      );
      w(j);
      w('\nendstream');
    });
  }
  const x = len,
    m = 3 + N * 3;
  w(
    `xref\n0 ${m}\n0000000000 65535 f \n` +
      [...Array(m - 1)].map((_, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') +
      `trailer<</Size ${m}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`,
  );
  cv.width = cv.height = 0;
  return new Blob(parts, { type: 'application/pdf' });
}
let pdfFile = null;
$('pdf').onclick = async () => {
  const b = $('pdf');
  b.disabled = true;
  $('pdft').textContent = '作っています…';
  try {
    await fonts(design() ? [design()] : []);
    const g = geo();
    pdfFile = new File([await makePdf()], `レシピ_${PAPER[paper].n}_${stamp()}.pdf`, { type: 'application/pdf' });
    $('donesize').textContent =
      `用紙は${PAPER[paper].n}、${g.PW > g.PH ? '向きは横、' : ''}倍率は100%にしてください。` +
      (g.hg ? '「用紙に合わせる」を選ぶと大きさが変わってしまいます。' : '') +
      (paper === 'hg' ? 'コンビニでは、はがきに対応した機械を選んでください。' : '');
    $('popen').textContent = canGive([pdfFile]) ? '印刷する・送る' : '開いて印刷する';
    $('done').hidden = false;
    scrollTo(0, 0);
    $('done').focus({ preventScroll: true });
  } catch {
    toast('ファイルを作れませんでした。もう一度押してください。');
  }
  b.disabled = false;
  $('pdft').textContent = '印刷用のファイルを作る';
};
// スマホは共有の画面（「プリント」もここにある）、パソコンは新しいタブで開く
$('popen').onclick = () => {
  if (!pdfFile) return;
  if (canGive([pdfFile])) give([pdfFile]);
  else {
    const u = URL.createObjectURL(pdfFile);
    if (!window.open(u, '_blank')) give([pdfFile]);
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
};
