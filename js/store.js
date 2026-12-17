/*
 * 保存場所（IndexedDB）。レシピも写真も、このスマホの中だけに入る。
 * 外のサーバーには何も送らない。
 *   recipes … レシピ  designs … 自分で作ったカードの見た目  photos … もとの紙の写真
 */
const Store = (() => {
  const NAMES = ['recipes', 'designs', 'photos'];
  let opening = null;
  const open = () =>
    (opening ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('uchi-no-recipe', 1);
      req.onupgradeneeded = () => NAMES.forEach((n) => req.result.createObjectStore(n, { keyPath: 'id' }));
      req.onsuccess = () => {
        // 別の画面で新しい版が開かれたら、古い方は手を離す
        req.result.onversionchange = () => req.result.close();
        resolve(req.result);
      };
      req.onerror = () => {
        opening = null;
        reject(req.error);
      };
    }));
  const run = async (name, mode, work) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const req = work(tx.objectStore(name));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  const all = (name) => run(name, 'readonly', (s) => s.getAll());
  const get = (name, id) => run(name, 'readonly', (s) => s.get(id));
  const put = (name, value) => run(name, 'readwrite', (s) => s.put(value));
  const del = (name, id) => run(name, 'readwrite', (s) => s.delete(id));

  // 写真。古い iPhone でも確実に残るよう、Blob ではなく中身のデータで入れる
  const urls = {};
  const putPhoto = async (blob, id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)) => {
    await put('photos', { id, type: blob.type || 'image/jpeg', data: await blob.arrayBuffer() });
    return id;
  };
  const photoBlob = async (id) => {
    const p = await get('photos', id);
    return p ? new Blob([p.data], { type: p.type }) : null;
  };
  const photoUrl = async (id) => {
    if (!urls[id]) {
      const blob = await photoBlob(id);
      if (blob) urls[id] = URL.createObjectURL(blob);
    }
    return urls[id] || '';
  };
  const delPhoto = async (id) => {
    if (urls[id]) URL.revokeObjectURL(urls[id]);
    delete urls[id];
    await del('photos', id);
  };
  return { all, get, put, del, putPhoto, photoBlob, photoUrl, delPhoto };
})();
