/* レシピを見る・直す画面 */
/* ---------- 確認と編集 ---------- */
$('cat').append(...CATS.map((c) => h('option', { value: c, textContent: c })));
const grow = (t) => {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 4 + 'px';
};
function open(r) {
  draft = structuredClone(r);
  form();
  show('edit');
  grows();
}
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
  $('cat').value = d.cat;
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
function rows(k) {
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
        return e;
      };
      const b = h('button', {
        type: 'button',
        className: 'x',
        textContent: '×',
        onclick() {
          draft[k].splice(i, 1);
          rows(k);
        },
      });
      b.setAttribute('aria-label', nm + (i + 1) + 'を消す');
      return h('div', { className: 'ing' }, f('n', '名前', '名前'), f('a', '分量', '分量'), b);
    }),
  );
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
          draft.steps.splice(i, 1);
          steps();
          grows();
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
  $(k === 'steps' ? 'stp' : k)
    .lastElementChild.querySelector('input,textarea')
    .focus();
};
$('addi').onclick = add(
  'ing',
  () => row({}),
  () => rows('ing'),
);
$('adds').onclick = add(
  'sea',
  () => row({}),
  () => rows('sea'),
);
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
    draft[k] = $(i).value;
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
