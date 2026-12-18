/* レシピを見る・直す画面 */
/* ---------- 確認と編集 ---------- */
const NEW_CAT = '+';
function catOptions() {
  $('cat').replaceChildren(
    ...CATS.map((c) => h('option', { value: c, textContent: c })),
    h('option', { value: NEW_CAT, textContent: '＋ 新しい種類を作る' }),
  );
  $('cat').value = draft.cat;
  $('catnew').hidden = true;
}
$('catok').onclick = () => {
  const v = $('catname').value.trim();
  if (!v) return $('catname').focus();
  if (!CATS.includes(v) && !addCat(v)) return;
  draft.cat = CATS.find((c) => c === v.slice(0, 12));
  catOptions();
};
$('catname').onkeydown = (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  $('catok').click();
};
const grow = (t) => {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 4 + 'px';
};
function open(r) {
  draft = structuredClone(r);
  form();
  show('edit');
  grows();
  fits();
}
// 長い名前や分量は、欄に入りきるように少しだけ字を小さくする。書いているあいだは元の大きさ
const fit = (e) => {
  e.style.fontSize = '';
  for (let s = 16; s >= 13 && e.scrollWidth > e.clientWidth; s--) e.style.fontSize = s + 'px';
};
// 材料・調味料の行の外を触ったら、編集中のカードをとじる
addEventListener('focusin', (e) => {
  if (view === 'edit' && !e.target.closest('.ing') && !e.target.closest('#pick'))
    document.querySelectorAll('.ing.on').forEach((z) => z.classList.remove('on'));
});
const fits = () => document.querySelectorAll('.ing input').forEach(fit);
const grows = () => document.querySelectorAll('#form textarea').forEach(grow);
function form() {
  const d = draft,
    src = d.photo;
  $('ehead').textContent = !byId(d.id) ? '新しいレシピ' : d.check ? '内容の確認' : d.title;
  $('eguide').textContent = d.check
    ? '紙と見くらべて、ちがうところを直してください。終わったら「保存する」を押します。'
    : byId(d.id)
      ? '見るだけでも、直しても大丈夫。直したところは、もどると自動で残ります。'
      : 'わかるところだけ書けば大丈夫です。書いたら「保存する」を押します。';
  $('pwrap').hidden = !src;
  $('pics').classList.toggle('one', !src);
  $('photo').removeAttribute('src');
  if (src)
    Store.photoUrl(src).then((u) => {
      if (draft === d && u) $('photo').src = u;
    });
  $('title').value = d.title;
  $('serv').value = d.serv;
  catOptions();
  servChips();
  closePick();
  $('memo').value = d.memo;
  $('warn').hidden = !d.check || !(d.warn.length || [...d.ing, ...d.sea].some((x) => x.u));
  $('warnlist').replaceChildren(...d.warn.map((w) => h('li', { textContent: w })));
  $('del').hidden = !byId(d.id);
  rows('ing');
  rows('sea');
  steps();
  shot = null;
  $('shot').removeAttribute('src');
  snapShot();
}
// 足した行・直した行を、少し光らせて知らせる
function popRow(x) {
  for (const k of ['ing', 'sea']) {
    const i = draft[k].indexOf(x);
    if (i >= 0) $(k).children[i]?.classList.add('pop');
  }
}
// 消すときは、すっとしぼんでから消す
function fold(el, done) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  const hgt = el.offsetHeight;
  el.style.overflow = 'hidden';
  el.animate(
    [
      { height: hgt + 'px', opacity: 1, transform: 'none' },
      { height: '0px', opacity: 0, transform: 'translateX(24px)', marginBottom: '0px' },
    ],
    { duration: 220, easing: 'cubic-bezier(.4,0,.2,1)' },
  ).onfinish = done;
}
function rows(k) {
  if (seaPick?.row && $(k).contains(pickBox)) closePick();
  const nm = k === 'ing' ? '材料' : '調味料';
  $(k).replaceChildren(
    ...draft[k].map((x, i) => {
      const f = (p, l, ph) => {
        const e = h('input', {
          value: x[p],
          placeholder: ph,
          className: x.u ? 'u' : '',
          autocomplete: 'off',
          oninput() {
            x[p] = e.value;
            if (x.u) {
              x.u = false;
              e.parentNode.querySelectorAll('.u').forEach((z) => z.classList.remove('u'));
            }
          },
        });
        e.setAttribute('aria-label', nm + (i + 1) + 'の' + l);
        e.onfocus = () => (e.style.fontSize = '');
        e.onblur = () => fit(e);
        return e;
      };
      const b = h('button', {
        type: 'button',
        className: 'x',
        textContent: '×',
        onclick() {
          b.disabled = true;
          fold(line, () => {
            draft[k].splice(draft[k].indexOf(x), 1);
            rows(k);
          });
        },
      });
      b.setAttribute('aria-label', nm + (i + 1) + 'を消す');
      // 押した行だけに出る、小さなボタン。材料と調味料を入れちがえたときに使う
      const to = k === 'ing' ? 'sea' : 'ing';
      const more = h(
        'div',
        { className: 'more' },
        h('button', {
          type: 'button',
          textContent: (to === 'sea' ? '調味料' : '材料') + 'にうつす',
          onclick() {
            draft[k].splice(i, 1);
            draft[to].push(x);
            closePick();
            rows('ing');
            rows('sea');
            popRow(x);
            toast(`「${x.n || 'この行'}」を${to === 'sea' ? '調味料' : '材料'}にうつしました。`);
          },
        }),
        h('button', { type: 'button', textContent: '分量をえらぶ', onclick: () => openPick(x, line) }),
      );
      const line = h('div', { className: 'ing' }, f('n', '名前', '名前'), f('a', '分量', '分量'), b, more);
      line.addEventListener('focusin', () => {
        document.querySelectorAll('.ing.on').forEach((z) => z !== line && z.classList.remove('on'));
        line.classList.add('on');
      });
      return line;
    }),
  );
  $(k).querySelectorAll('input').forEach(fit);
}
function steps() {
  $('stp').replaceChildren(
    ...draft.steps.map((s, i) => {
      const t = h('textarea', {
        value: s,
        rows: 1,
        oninput() {
          draft.steps[i] = t.value;
          grow(t);
        },
      });
      t.setAttribute('aria-label', '手順' + (i + 1));
      const b = h('button', {
        type: 'button',
        className: 'x',
        textContent: '×',
        onclick() {
          b.disabled = true;
          fold(b.parentNode, () => {
            draft.steps.splice(i, 1);
            steps();
            grows();
          });
        },
      });
      b.setAttribute('aria-label', '手順' + (i + 1) + 'を消す');
      return h('div', { className: 'stp' }, h('span', { textContent: i + 1 }), t, b);
    }),
  );
}
const add = (k, v, f) => () => {
  draft[k].push(v());
  f();
  const last = $(k === 'steps' ? 'stp' : k).lastElementChild;
  last.classList.add('pop');
  last.querySelector('input,textarea').focus();
};
$('addi').onclick = add(
  'ing',
  () => row({}),
  () => rows('ing'),
);
$('adds').onclick = () => openPick();
$('addp').onclick = add(
  'steps',
  () => '',
  () => {
    steps();
    grows();
  },
);
for (const [i, k] of [
  ['title', 'title'],
  ['serv', 'serv'],
  ['cat', 'cat'],
  ['memo', 'memo'],
])
  $(i).oninput = () => {
    if (k === 'cat' && $(i).value === NEW_CAT) {
      $(i).value = draft.cat;
      $('catname').value = '';
      $('catnew').hidden = false;
      $('catname').focus();
      return;
    }
    draft[k] = $(i).value;
    if (k === 'cat') $('catnew').hidden = true;
    if (k === 'serv') servChips();
    if (i === 'memo') grow($(i));
  };
$('form').onsubmit = (e) => e.preventDefault();
const fin = (d, check) =>
  clean({
    ...d,
    title: d.title.trim(),
    check,
    warn: check ? d.warn : [],
    ing: d.ing.filter((x) => x.n.trim() || x.a.trim()).map((x) => ({ ...x, u: check && x.u })),
    sea: d.sea.filter((x) => x.n.trim() || x.a.trim()).map((x) => ({ ...x, u: check && x.u })),
    steps: d.steps.map((s) => s.trim()).filter(Boolean),
  });
$('eback').onclick = async () => {
  const o = byId(draft.id),
    d = fin(draft, draft.check),
    blank = !d.title && !d.memo && !d.ing.length && !d.sea.length && !d.steps.length,
    ch = o ? JSON.stringify(fin(o, o.check)) !== JSON.stringify(d) : !blank;
  draft = null;
  show('list');
  list();
  if (!ch) return;
  try {
    await put(d);
    list();
    toast('直したところを保存しました。', async () => {
      if (o) await put(o).catch(() => {});
      else await drop(d.id);
      list();
    });
  } catch {}
};
$('save').onclick = async () => {
  if (!draft.title.trim()) {
    $('title').focus();
    toast('料理名を入れてください。');
    return;
  }
  const d = fin(draft, false);
  $('save').disabled = true;
  try {
    await put(d);
    draft = null;
    show('list');
    list();
    toast(`「${d.title}」を保存しました。`);
  } catch {}
  $('save').disabled = false;
};
$('del').onclick = async () => {
  const r = byId(draft.id);
  draft = null;
  await drop(r.id);
  show('list');
  list();
  toast(
    `「${r.title || '名前のないレシピ'}」を消しました。`,
    async () => {
      await put(r).catch(() => {});
      list();
    },
    async () => {
      if (r.photo && !all.some((x) => x.photo === r.photo)) await Store.delPhoto(r.photo).catch(() => {});
    },
  );
};
