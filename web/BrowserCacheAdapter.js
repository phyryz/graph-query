export const browserCache = {
  async load() {
    let seed = {};
    try {
      const res = await fetch('./block-cache.json');
      if (res.ok) {
        const parsed = await res.json();
        if (parsed && typeof parsed === 'object') seed = parsed;
      }
    } catch {
      // Keine statische block-cache.json vorhanden -> ignorieren
    }

    let local = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CACHE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') local = parsed;
      }
    } catch {
      // Defekter oder gesperrter localStorage -> leer weitermachen
    }

    return { ...seed, ...local };
  },

  async save(cache) {
    try {
      const sorted = Object.fromEntries(
        Object.entries(cache).sort(([a], [b]) => b.localeCompare(a))
      );
      localStorage.setItem(STORAGE_KEY_CACHE, JSON.stringify(sorted));
    } catch (error) {
      console.warn('Konnte Block-Cache nicht speichern:', error);
    }
  },
};