// Browser storage (IndexedDB) + automatic backup file in a folder the user picks (iCloud Drive).
const FILE = 'ledger-backup.json';

function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('ledger', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kv(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const tx = d.transaction('kv', mode); const q = fn(tx.objectStore('kv')); tx.oncomplete = () => res(q?.result); tx.onerror = () => rej(tx.error); });
}
const get = (k) => kv('readonly', (s) => s.get(k));
const put = (k, v) => kv('readwrite', (s) => s.put(v, k));

export const store = {
  folder: null, lastBackup: null, error: null,
  async init() {
    if (navigator.storage?.persist) navigator.storage.persist(); // ask Chrome not to evict our data
    this.folder = (await get('dir')) || null;
    return (await get('state')) || null;
  },
  async canWrite() { return !!this.folder && (await this.folder.queryPermission({ mode: 'readwrite' })) === 'granted'; },
  async reconnect() { return this.folder && (await this.folder.requestPermission({ mode: 'readwrite' })) === 'granted'; },
  async pickFolder() {
    this.folder = await window.showDirectoryPicker({ id: 'ledger', mode: 'readwrite', startIn: 'documents' });
    await put('dir', this.folder);
  },
  async readBackup() {
    try { return JSON.parse(await (await (await this.folder.getFileHandle(FILE)).getFile()).text()); }
    catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
  },
  async save(state) {
    await put('state', state);
    clearTimeout(this.t);
    this.t = setTimeout(() => this.backup(state), 800);
  },
  async backup(state) {
    if (!(await this.canWrite())) return false;
    try {
      const text = JSON.stringify(state);
      await write(this.folder, FILE, text);
      // Monthly snapshot so one bad save can never wipe everything.
      const snap = `ledger-backup-${new Date().toISOString().slice(0, 7)}.json`;
      try { await this.folder.getFileHandle(snap); } catch { await write(this.folder, snap, text); }
      this.lastBackup = new Date(); this.error = null;
    } catch (e) { this.error = e.message; }
    document.dispatchEvent(new Event('backup'));
    return !this.error;
  },
};
async function write(dir, name, text) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(text); await w.close();
}
