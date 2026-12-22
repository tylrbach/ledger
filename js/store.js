// Browser storage (IndexedDB) + automatic backup file in a folder the user picks (iCloud Drive).
import { isoDay, isState } from './core.js';
const FILE = 'ledger-backup.json', DAILY = /^ledger-backup-\d{4}-\d\d-\d\d\.json$/, KEEP_DAYS = 7;

function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('ledger', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kv(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const tx = d.transaction('kv', mode); const q = fn(tx.objectStore('kv')); tx.oncomplete = () => { d.close(); res(q?.result); }; tx.onerror = tx.onabort = () => { d.close(); rej(tx.error); }; });
}
const get = (k) => kv('readonly', (s) => s.get(k));
const put = (k, v) => kv('readwrite', (s) => s.put(v, k));
const channel = new BroadcastChannel('ledger');

export const store = {
  folder: null, lastBackup: null, error: null, rev: 0,
  async init(onOtherTab) {
    if (navigator.storage?.persist) navigator.storage.persist(); // ask Chrome not to evict our data
    this.folder = (await get('dir')) || null;
    // Another tab saved, or this one was asleep while it did: hand over the newer copy.
    const check = async () => { if (((await get('rev')) || 0) > this.rev) onOtherTab(await this.load()); };
    channel.onmessage = check; addEventListener('focus', check); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    return this.load();
  },
  async load() {
    let rev, state;
    await kv('readonly', (s) => { s.get('rev').onsuccess = (e) => { rev = e.target.result || 0; }; s.get('state').onsuccess = (e) => { state = e.target.result || null; }; });
    this.rev = rev; return state;
  },
  async canWrite() { return !!this.folder && (await this.folder.queryPermission({ mode: 'readwrite' })) === 'granted'; },
  async reconnect() { return this.folder && (await this.folder.requestPermission({ mode: 'readwrite' })) === 'granted'; },
  async pickFolder() {
    this.folder = await window.showDirectoryPicker({ id: 'ledger', mode: 'readwrite', startIn: 'documents' });
    await put('dir', this.folder);
  },
  // Backups in the folder, newest first.
  async listBackups() {
    const out = [];
    for await (const [name, h] of this.folder.entries())
      if (h.kind === 'file' && /^ledger-backup.*\.json$/.test(name)) out.push({ name, at: (await h.getFile()).lastModified });
    return out.sort((a, b) => b.at - a.at);
  },
  async readBackup(name = FILE) {
    let text, b = null;
    try { text = await (await (await this.folder.getFileHandle(name)).getFile()).text(); }
    catch (e) { if (e.name === 'NotFoundError') return null; throw e; }
    try { b = JSON.parse(text); } catch { /* reported below */ }
    if (!isState(b)) throw new Error(`${name} is damaged or is not a Ledger backup, so it was not loaded.`);
    return b;
  },
  // Checks and saves in one step, so two tabs can never overwrite each other. False: this tab was out of date and nothing was saved.
  async save(state) {
    let ok = true;
    await kv('readwrite', (s) => {
      s.get('rev').onsuccess = (e) => {
        const rev = e.target.result || 0;
        if (rev > this.rev) { ok = false; return; }
        this.rev = rev + 1; s.put(this.rev, 'rev'); s.put(state, 'state');
      };
    });
    if (!ok) return false;
    channel.postMessage(this.rev);
    const rev = this.rev;
    clearTimeout(this.t);
    this.t = setTimeout(() => { if (this.rev === rev) this.backup(state); }, 800); // a newer save writes its own backup
    return true;
  },
  async backup(state) {
    if (!(await this.canWrite())) return false;
    try {
      const text = JSON.stringify(state);
      await this.keepCopies(isoDay(), text);
      await write(this.folder, FILE, text);
      this.lastBackup = new Date(); this.error = null;
    } catch (e) { this.error = e.message; }
    document.dispatchEvent(new Event('backup'));
    return !this.error;
  },
  // Before the first save of a day, keep the file as it was; one copy a month stays for good.
  async keepCopies(today, text) {
    const read = async (n) => { try { return await (await (await this.folder.getFileHandle(n)).getFile()).text(); } catch (e) { if (e.name !== 'NotFoundError') throw e; return null; } };
    const daily = `ledger-backup-${today}.json`, monthly = `ledger-backup-${today.slice(0, 7)}.json`;
    if ((await read(daily)) === null) {
      await write(this.folder, daily, (await read(FILE)) || text);
      const old = []; for await (const n of this.folder.keys()) if (DAILY.test(n)) old.push(n);
      for (const n of old.sort().slice(0, -KEEP_DAYS)) await this.folder.removeEntry(n);
    }
    if ((await read(monthly)) === null) await write(this.folder, monthly, text);
  },
};
async function write(dir, name, text) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(text); await w.close();
}
