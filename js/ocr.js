/*
 * 撮るだけで読み取る（端末の中だけで動く。写真はどこにも送らない）
 *
 * 1. 行を見つける      … line.onnx（PaddleOCR, Apache-2.0）
 * 2. 3つの読み手で読む … rec30 / rec50（国立国会図書館 NDLOCR-Lite, CC BY 4.0）、recpp（PaddleOCR）
 * 3. 答え合わせ        … 3つの答えと料理の言葉（words.js）を比べて1つに決める。割れたら印をつける
 * 4. 並べ直し          … 紙の上の位置から、材料と作り方の順にそろえて parseRecipe に渡す
 */
const Ocr = (() => {
  const DIR = 'ocr/';
  const FILES = { line: 2.7, rec30: 10.5, rec50: 11.1, recpp: 5.6 }; // MB（進みぐあいの表示用）
  const STORE = 'uchi-no-ocr-1'; // 中身を変えたら番号を上げる
  let chars = null;
  let sessions = {};

  const supported = () => location.protocol.startsWith('http') && typeof WebAssembly === 'object';

  // ---- 道具を用意する（初回だけ読みこみ、あとは手元のものを使う）
  async function load(url, onBytes) {
    const cache = await caches.open(STORE).catch(() => null);
    const had = await cache?.match(url);
    if (had) return had.arrayBuffer();
    const res = await fetch(url);
    if (!res.ok) throw new Error('download');
    const reader = res.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      onBytes?.(got);
    }
    const blob = new Blob(parts);
    await cache?.put(url, new Response(blob)).catch(() => {});
    return blob.arrayBuffer();
  }
  const ready = async () => {
    try {
      const cache = await caches.open(STORE);
      const hit = await Promise.all(Object.keys(FILES).map((k) => cache.match(DIR + k + '.onnx')));
      return hit.every(Boolean);
    } catch {
      return false;
    }
  };
  let booting = null;
  function boot(onStep = () => {}) {
    return (booting ??= (async () => {
      if (!window.ort)
        await new Promise((ok, no) => {
          const s = h('script', { src: DIR + 'ort.wasm.min.js', onload: ok, onerror: () => no(new Error('download')) });
          document.head.append(s);
        });
      ort.env.wasm.wasmPaths = new URL(DIR, location.href).href;
      ort.env.wasm.numThreads = 1; // 多くの置き場所では、複数での分担が使えないため
      ort.env.wasm.proxy = true; // 画面が固まらないように、裏で動かす
      chars = JSON.parse(new TextDecoder().decode(await load(DIR + 'chars.json')));
      chars.ndl = [...chars.ndl];
      chars.pp = ['', ...chars.pp, ' '];
      const index = (list) => Object.fromEntries(list.map((c, i) => [c, i]));
      chars.at = index(chars.ndl);
      chars.ppAt = index(chars.pp);
      const total = Object.values(FILES).reduce((a, b) => a + b);
      let before = 0;
      for (const [k, mb] of Object.entries(FILES)) {
        const data = await load(`${DIR}${k}.onnx`, (n) => onStep(Math.min(1, (before + n / 1e6) / total)));
        before += mb;
        onStep(before / total);
        sessions[k] = await ort.InferenceSession.create(new Uint8Array(data), { executionProviders: ['wasm'] });
      }
    })().catch((e) => {
      booting = null;
      throw e;
    }));
  }

  // ---- 1. 行を見つける
  const canvas = (w, hh) => {
    const c = h('canvas', { width: w, height: hh });
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    return [c, x];
  };
  async function findLines(img) {
    const W0 = img.width;
    const H0 = img.height;
    const k = 960 / Math.max(W0, H0);
    const W = Math.max(32, Math.round((W0 * k) / 32) * 32);
    const H = Math.max(32, Math.round((H0 * k) / 32) * 32);
    const [c, x] = canvas(W, H);
    x.drawImage(img, 0, 0, W, H);
    const px = x.getImageData(0, 0, W, H).data;
    c.width = 0;
    const n = W * H;
    const t = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      t[i] = (px[i * 4 + 2] / 255 - 0.485) / 0.229;
      t[i + n] = (px[i * 4 + 1] / 255 - 0.456) / 0.224;
      t[i + 2 * n] = (px[i * 4] / 255 - 0.406) / 0.225;
    }
    const s = sessions.line;
    const p = Object.values(await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, H, W]) }))[0].data;

    // 濃いところをつなげて、ひとかたまりを1行とみなす
    const seen = new Uint8Array(n);
    const out = [];
    const stack = new Int32Array(n);
    for (let i0 = 0; i0 < n; i0++) {
      if (seen[i0] || p[i0] <= 0.3) continue;
      let top = 0;
      let cnt = 0;
      let sum = 0;
      let sx = 0;
      let sy = 0;
      let sxx = 0;
      let syy = 0;
      let sxy = 0;
      const pts = [];
      stack[top++] = i0;
      seen[i0] = 1;
      while (top) {
        const i = stack[--top];
        const X = i % W;
        const Y = (i / W) | 0;
        cnt++;
        sum += p[i];
        sx += X;
        sy += Y;
        sxx += X * X;
        syy += Y * Y;
        sxy += X * Y;
        pts.push(X, Y);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const a = X + dx;
            const b = Y + dy;
            if (a < 0 || b < 0 || a >= W || b >= H) continue;
            const j = b * W + a;
            if (!seen[j] && p[j] > 0.3) {
              seen[j] = 1;
              stack[top++] = j;
            }
          }
      }
      if (cnt < 12 || sum / cnt < 0.5) continue;
      // 行のかたむき（横長のときだけ。大きくかたむいた写真は想定しない）
      const mx = sx / cnt;
      const my = sy / cnt;
      let a = 0.5 * Math.atan2(2 * (sxy / cnt - mx * my), sxx / cnt - mx * mx - (syy / cnt - my * my));
      if (Math.abs(a) > 0.45) a = 0;
      const span = (ang) => {
        const co = Math.cos(ang);
        const si = Math.sin(ang);
        let u0 = 1e9;
        let u1 = -1e9;
        let v0 = 1e9;
        let v1 = -1e9;
        for (let q = 0; q < pts.length; q += 2) {
          const dx = pts[q] - mx;
          const dy = pts[q + 1] - my;
          const u = dx * co + dy * si;
          const v = -dx * si + dy * co;
          if (u < u0) u0 = u;
          if (u > u1) u1 = u;
          if (v < v0) v0 = v;
          if (v > v1) v1 = v;
        }
        return { u0, u1, v0, v1 };
      };
      let b = span(a);
      if (b.u1 - b.u0 < 2.2 * (b.v1 - b.v0)) b = span((a = 0));
      const w = b.u1 - b.u0 + 1;
      const hh = b.v1 - b.v0 + 1;
      if (hh < 4) continue;
      const co = Math.cos(a);
      const si = Math.sin(a);
      const uc = (b.u0 + b.u1) / 2;
      const vc = (b.v0 + b.v1) / 2;
      const sxk = W0 / W;
      const syk = H0 / H;
      out.push({
        cx: (mx + uc * co - vc * si) * sxk,
        cy: (my + uc * si + vc * co) * syk,
        w: w * sxk,
        h: hh * syk,
        a,
        score: sum / cnt,
      });
    }
    return out.sort((q, r) => q.cy - r.cy);
  }

  // 1行を切り出す。pad は、まわりに残すすき間の広さ
  function crop(img, b, pad) {
    const d = (b.w * b.h * pad) / (2 * (b.w + b.h));
    const w = Math.max(8, Math.round(b.w + d * 2));
    const hh = Math.max(8, Math.round(b.h + d * 2));
    const [c, x] = canvas(w, hh);
    x.fillStyle = '#ddd';
    x.fillRect(0, 0, w, hh);
    x.translate(w / 2, hh / 2);
    x.rotate(-b.a);
    x.drawImage(img, -b.cx, -b.cy);
    return c;
  }

  // ---- 2. 読む
  function toTensor(src, W, H) {
    const [c, x] = canvas(W, H);
    x.drawImage(src, 0, 0, W, H);
    const px = x.getImageData(0, 0, W, H).data;
    c.width = 0;
    const n = W * H;
    const t = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      t[i] = px[i * 4 + 2] / 127.5 - 1;
      t[i + n] = px[i * 4 + 1] / 127.5 - 1;
      t[i + 2 * n] = px[i * 4] / 127.5 - 1;
    }
    return new ort.Tensor('float32', t, [1, 3, H, W]);
  }
  const best = (d, off, n) => {
    let m = off;
    for (let i = off + 1; i < off + n; i++) if (d[i] > d[m]) m = i;
    return m;
  };
  // 料理の言葉それぞれについて「この字の形なら、どれくらいありえるか」を、読み手の中の確率から求める。
  // いちばん上の答えだけを見ると「みりん」が「stwh」になるような崩し字でも、一覧の中でなら選べる
  const LEXICON = [
    ...FOOD_WORDS.map((w) => [w, w]),
    ...Object.entries(SLOPPY),
    ...GROUP_WORDS.map((w) => [`(${w})`, `(${w})`]),
  ];
  const wordRank = (score) => {
    const top = {};
    for (const [seen, word] of LEXICON) {
      const p = score([...seen]);
      if (p > -8 && !(top[word] > p)) top[word] = Math.round(p * 100) / 100;
    }
    return Object.entries(top)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25);
  };
  async function readNdl(key, W, src, words = false) {
    const s = sessions[key];
    const o = Object.values(await s.run({ [s.inputNames[0]]: toTensor(src, W, 24) }))[0];
    const [, T, C] = o.dims;
    let rank;
    if (words) {
      const lz = new Float64Array(Math.min(T, 14));
      const mx = new Float64Array(lz.length);
      for (let t = 0; t < lz.length; t++) {
        const m = o.data[best(o.data, t * C, C)];
        let z = 0;
        for (let i = t * C; i < (t + 1) * C; i++) z += Math.exp(o.data[i] - m);
        mx[t] = m;
        lz[t] = Math.log(z);
      }
      const lp = (t, i) => Math.max(-12, o.data[t * C + i] - mx[t] - lz[t]);
      rank = wordRank((w) => {
        if (w.length >= lz.length) return -99;
        let sum = lp(w.length, 0);
        for (const [t, ch] of w.entries()) sum += lp(t, (chars.at[ch] ?? -1) + 1 || 0);
        return sum / (w.length + 1);
      });
    }
    let text = '';
    let conf = 0;
    let k = 0;
    for (let t = 0; t < T; t++) {
      const m = best(o.data, t * C, C);
      let z = 0;
      for (let i = t * C; i < (t + 1) * C; i++) z += Math.exp(o.data[i] - o.data[m]);
      if (m === t * C) break;
      conf += 1 / z;
      k++;
      text += chars.ndl[m - t * C - 1] ?? '';
    }
    return { text, conf: k ? conf / k : 0, rank };
  }
  async function readPp(src, words = false) {
    const s = sessions.recpp;
    const W = Math.max(48, Math.min(960, Math.round((48 * src.width) / src.height)));
    const o = Object.values(await s.run({ [s.inputNames[0]]: toTensor(src, W, 48) }))[0];
    const [, T, C] = o.dims;
    let rank;
    if (words)
      // こちらの読み手は「同じ字の続き」と「空白」をはさんで答えるので、ありえる並べ方を全部足す
      rank = wordRank((w) => {
        const ids = w.map((ch) => chars.ppAt[ch] ?? chars.ppAt[{ '(': '（', ')': '）' }[ch]] ?? -1);
        if (ids.includes(-1) || T < w.length) return -99;
        const L = ids.flatMap((i) => [0, i]).concat(0);
        let p = L.map((_, i) => (i < 2 ? o.data[L[i]] + 1e-6 : 0));
        let log = 0;
        for (let t = 1; t < T; t++) {
          const q = L.map(
            (id, i) =>
              (p[i] + (p[i - 1] || 0) + (id && i > 1 && L[i - 2] !== id ? p[i - 2] : 0)) * (o.data[t * C + id] + 1e-6),
          );
          const z = q.reduce((a, b) => a + b);
          log += Math.log(z);
          p = q.map((x) => x / z);
        }
        return (log + Math.log(p.at(-1) + p.at(-2) + 1e-12)) / (w.length + 1);
      });
    let text = '';
    let conf = 0;
    let k = 0;
    let prev = -1;
    for (let t = 0; t < T; t++) {
      const m = best(o.data, t * C, C) - t * C;
      if (m && m !== prev) {
        text += chars.pp[m] ?? '';
        conf += o.data[t * C + m];
        k++;
      }
      prev = m;
    }
    return { text, conf: k ? conf / k : 0, rank };
  }

  // 濃い線のあるところを数えて、字と字のあいだの広いすき間をさがす。across=true なら左右、false なら上下
  function gaps(src, across) {
    const { width: w, height: hh } = src;
    const px = src.getContext('2d').getImageData(0, 0, w, hh).data;
    const lum = new Uint8Array(w * hh);
    for (let i = 0; i < lum.length; i++) lum[i] = Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    const paper = [...lum].sort((a, b) => a - b)[(lum.length * 0.6) | 0];
    const n = across ? w : hh;
    const m = across ? hh : w;
    const ink = new Float32Array(n);
    // ふちは、となりの行や影が入りやすいので見ない
    const e = Math.round(m * 0.14);
    for (let i = 0; i < n; i++)
      for (let j = e; j < m - e; j++) if (lum[across ? j * w + i : i * w + j] < paper * 0.78) ink[i]++;
    const runs = [];
    let from = -1;
    for (let i = 0; i <= n; i++) {
      const empty = i < n && ink[i] < Math.max(1, m * 0.02);
      if (empty && from < 0) from = i;
      if (!empty && from >= 0) {
        if (from > 0 && i < n) runs.push({ from, to: i, size: i - from });
        from = -1;
      }
    }
    return runs;
  }
  const piece = (src, x, y, w, hh) => {
    const [c, cx] = canvas(Math.max(8, Math.round(w)), Math.max(8, Math.round(hh)));
    cx.drawImage(src, x, y, w, hh, 0, 0, c.width, c.height);
    return c;
  };

  // 「酒」と「酢」のように上下に並んだ字が1つにくっついたら、間のすき間で切り分ける
  function untangle(img, b) {
    if (b.h < b.w * 2) return [b];
    const c = crop(img, b, 1);
    const cuts = gaps(c, false).filter((g) => g.size > b.w * 0.25);
    const edge = [0, ...cuts.map((g) => g.from + g.size / 2), c.height];
    const top = b.cy - c.height / 2;
    c.width = 0;
    if (!cuts.length) return [b];
    return edge
      .slice(1)
      .map((y, i) => ({ ...b, cy: top + (edge[i] + y) / 2, h: y - edge[i] }))
      .filter((x) => x.h > b.w * 0.5);
  }
  // 材料の名前らしい行なら、名前のところだけを切り出す。分量と離して読むと、英字と取りちがえにくい
  function nameOnly(img, b, texts) {
    const t = texts.map((x) => x.normalize('NFKC').replace(/\s+/g, ''));
    if (t.some((x) => [...x].length > 16 || /[。、]/.test(x)) || t.every((x) => /^[\d(+/]*\d/.test(x))) return null;
    const c = crop(img, b, 1.3);
    if (!t.some((x) => /\d/.test(x)) || b.w < b.h * 2) return t.every((x) => [...x].length <= 9) ? c : null;
    const g = gaps(c, true).sort((p, q) => q.size - p.size)[0];
    if (!g || g.size < c.height * 0.22) return null;
    const name = piece(c, 0, 0, g.from + g.size / 2, c.height);
    c.width = 0;
    return name;
  }

  // 1枚を最後まで読む
  async function read(img, onStep = () => {}, stopped = () => false) {
    const lines = (await findLines(img)).flatMap((b) => untangle(img, b));
    const out = [];
    for (const [i, b] of lines.entries()) {
      if (stopped()) throw new Error('stopped');
      onStep(i, lines.length);
      const wide = crop(img, b, 1.6);
      const tight = crop(img, b, 1.0);
      const cands = [
        { by: 'rec50', ...(await readNdl('rec50', 384, tight)) },
        { by: 'rec30', ...(await readNdl('rec30', 256, tight)) },
      ];
      // 2つの答えが同じで自信もあれば、それで決まり。割れたときだけ、さらに3回読む
      const [p, q] = cands.map((c) => c.text.replace(/\s/g, ''));
      if (p !== q || Math.min(cands[0].conf, cands[1].conf) < 0.93 || !p) {
        cands.push({ by: 'recpp', ...(await readPp(wide)) });
        cands.push({ by: 'rec50', ...(await readNdl('rec50', 384, wide)) });
        cands.push({ by: 'rec30', ...(await readNdl('rec30', 256, wide)) });
      }
      wide.width = tight.width = 0;
      // よく知っている材料ではじまっていなければ、名前だけをもう一度、料理の言葉と見くらべる
      const known = (x) =>
        FOOD_WORDS.some((w) => w === x.normalize('NFKC').replace(/[\s\d〜~./+]*[a-zA-Z\d]*[.]?$/, ''));
      let name;
      if (!(p === q && known(p))) {
        const c = nameOnly(
          img,
          b,
          cands.slice(0, 2).map((x) => x.text),
        );
        if (c) {
          name = [await readNdl('rec30', 256, c, true), await readNdl('rec50', 384, c, true), await readPp(c, true)];
          c.width = 0;
        }
      }
      out.push({ ...b, cands, ...(name && { name }) });
    }
    return out;
  }
  return { supported, ready, boot, read };
})();
