// Local-only storage. Import stays usable if the browser disables file-origin IndexedDB.
let dbPromise;
function db() {
  if (!dbPromise)
    dbPromise = new Promise((resolve, reject) => {
      const op = indexedDB.open('LocalVsHangar-v1', 1);
      op.onupgradeneeded = () => op.result.createObjectStore('assets');
      op.onsuccess = () => resolve(op.result);
      op.onerror = () => reject(op.error);
      op.onblocked = () => reject(new Error('本地存档被占用'));
    });
  return dbPromise;
}
export async function storeSlot(id, data) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction('assets', 'readwrite'),
      st = tx.objectStore('assets');
    if (data) st.put(data, id);
    else st.delete(id);
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}
export async function readSlot(id) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const op = d.transaction('assets', 'readonly').objectStore('assets').get(id);
    op.onsuccess = () => resolve(op.result);
    op.onerror = () => reject(op.error);
  });
}
