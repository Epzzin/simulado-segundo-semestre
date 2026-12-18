/* Storage Wrapper - localStorage + IndexedDB */

const DB_NAME = 'SimuladoDB';
const DB_VERSION = 1;
const STORES = {
  sessions: { keyPath: 'id' },
  settings: { keyPath: 'key' },
  statsCache: { keyPath: 'key' }
};

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      Object.entries(STORES).forEach(([name, config]) => {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, config);
        }
      });
    };
  });
  return dbPromise;
}

// Generic IDB helpers
async function idbGet(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(storeName, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(storeName, key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbClear(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

// Settings (localStorage for simplicity, synced to IDB)
const SETTINGS_KEY = 'simulado_settings_v1';
const HISTORY_KEY = 'simulado_history_v1';
const SUBJECTS_KEY = 'simulado_subjects_v2';

export const storage = {
  // Settings
  async getSettings() {
    try {
      const data = localStorage.getItem(SETTINGS_KEY);
      return data ? JSON.parse(data) : {};
    } catch { return {}; }
  },

  async saveSettings(settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      await idbSet('settings', { key: 'main', value: settings, updatedAt: Date.now() });
    } catch (e) {
      console.error('Save settings failed:', e);
    }
  },

  // History (localStorage primary, IDB backup for large data)
  async getHistory() {
    try {
      const data = localStorage.getItem(HISTORY_KEY);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    try {
      const backup = await idbGet('sessions', 'history_backup');
      if (Array.isArray(backup?.value)) return backup.value;
    } catch {}
    return [];
  },

  async saveHistory(history) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
      // Backup to IDB
      await idbSet('sessions', { id: 'history_backup', value: history, updatedAt: Date.now() });
    } catch (e) {
      console.error('Save history failed:', e);
      // Try IDB only if localStorage fails (quota)
      try {
        await idbSet('sessions', { id: 'history_backup', value: history, updatedAt: Date.now() });
      } catch {}
    }
  },

  async clearHistory() {
    try {
      localStorage.removeItem(HISTORY_KEY);
      await idbDelete('sessions', 'history_backup');
    } catch {}
  },

  // Subjects/Questions cache
  async getSubjects() {
    try {
      const data = localStorage.getItem(SUBJECTS_KEY);
      return data ? JSON.parse(data) : null;
    } catch { return null; }
  },

  async saveSubjects(subjects) {
    try {
      localStorage.setItem(SUBJECTS_KEY, JSON.stringify(subjects));
    } catch {}
  },

  // Export/Import
  async exportAll() {
    const [history, settings, subjects] = await Promise.all([
      this.getHistory(),
      this.getSettings(),
      this.getSubjects()
    ]);
    return JSON.stringify({ history, settings, subjects, exportedAt: new Date().toISOString(), version: 1 }, null, 2);
  },

  async importAll(json) {
    try {
      const data = JSON.parse(json);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return false;

      let applied = false;

      if (data.history !== undefined) {
        if (!Array.isArray(data.history)) return false;
        const valid = data.history.filter(h =>
          h && typeof h === 'object' &&
          typeof h.id === 'string' && h.id &&
          typeof h.date === 'string' && !Number.isNaN(new Date(h.date).getTime()) &&
          Array.isArray(h.subjects) &&
          typeof h.score === 'number'
        );
        if (data.history.length && !valid.length) return false;
        await this.saveHistory(valid);
        applied = true;
      }

      if (data.settings !== undefined) {
        if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) return false;
        await this.saveSettings(data.settings);
        applied = true;
      }

      if (data.subjects !== undefined) {
        const subjects = data.subjects;
        const usable = subjects && typeof subjects === 'object' &&
          Object.values(subjects).every(s => s && Array.isArray(s.questions));
        if (!usable) return false;
        await this.saveSubjects(subjects);
        applied = true;
      }

      return applied;
    } catch {
      return false;
    }
  },

  // Install prompt dismissed
  async getInstallDismissed() {
    return localStorage.getItem('simulado_install_dismissed') === 'true';
  },

  async setInstallDismissed(v) {
    localStorage.setItem('simulado_install_dismissed', v ? 'true' : 'false');
  }
};

// Initialize DB on load
openDB().catch(console.error);
