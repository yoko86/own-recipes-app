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
  async function readNdl(key, W, src) {
    const s = sessions[key];
    const o = Object.values(await s.run({ [s.inputNames[0]]: toTensor(src, W, 24) }))[0];
    const [, T, C] = o.dims;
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
    return { text, conf: k ? conf / k : 0 };
  }
  async function readPp(src) {
    const s = sessions.recpp;
    const W = Math.max(48, Math.min(960, Math.round((48 * src.width) / src.height)));
    const o = Object.values(await s.run({ [s.inputNames[0]]: toTensor(src, W, 48) }))[0];
    const [, T, C] = o.dims;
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
    return { text, conf: k ? conf / k : 0 };
  }

  // 1枚を最後まで読む
  async function read(img, onStep = () => {}, stopped = () => false) {
    const lines = await findLines(img);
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
      out.push({ ...b, cands });
    }
    return out;
  }
  return { supported, ready, boot, read };
})();
