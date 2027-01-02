// One synchronous write per edit. The host can destroy the WebView as soon as
// the native Cloud button is tapped. Only opaque photo IDs belong in the journal.
export function notebook(storage, site) {
  const prefix = `tricia.capture.v1.${site}.`;
  function list() {
    const entries = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const entry = JSON.parse(storage.getItem(key));
      if (
        prefix + entry.id !== key ||
        typeof entry.text !== 'string' ||
        !Number.isFinite(entry.updated) ||
        (entry.photo !== null && typeof entry.photo !== 'string')
      )
        throw new Error('Invalid capture');
      entries.push(entry);
    }
    return entries.sort((a, b) => b.updated - a.updated);
  }
  function save(entry) {
    const value = { ...entry, updated: Date.now() };
    storage.setItem(prefix + entry.id, JSON.stringify(value));
    return value;
  }
  return { list, save, remove: (entry) => storage.removeItem(prefix + entry.id) };
}
