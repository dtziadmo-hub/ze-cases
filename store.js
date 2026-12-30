// Small key/value store on this phone, shared by the page and its service worker.
const store = (() => {
  const open = () => new Promise((ok, no) => {
    const r = indexedDB.open('ze', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const run = async (mode, work) => {
    const db = await open();
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction('kv', mode);
        const r = work(t.objectStore('kv'));
        t.oncomplete = () => ok(r && r.result);
        t.onerror = t.onabort = () => no(t.error);
      });
    } finally {
      db.close();
    }
  };
  return {
    get: key => run('readonly', s => s.get(key)),
    set: (key, value) => run('readwrite', s => s.put(value, key)),
    // Reads and writes in one transaction, so two messages at once both stay.
    addMessage: m => run('readwrite', s => {
      const r = s.get('messages');
      r.onsuccess = () => s.put([m, ...(r.result || [])].slice(0, 100), 'messages');
    }),
  };
})();
