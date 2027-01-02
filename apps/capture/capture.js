import { connectNativeDevice, createDeviceMedia } from '@happyvertical/smrt-android/media';
import { resolveShellCapabilities } from '@happyvertical/smrt-web';
import { notebook } from './notebook.js';

const byId = (id) => document.getElementById(id);
const status = byId('status');
const editor = byId('editor');
const note = byId('note');
const entries = byId('entries');
const preview = byId('preview');

async function start() {
  const response = await fetch('/smrt-shell.json');
  if (!response.ok || !window.smrtNative) throw new Error('Missing Android shell');
  const shell = resolveShellCapabilities({ preset: 'offline-capable' }, await response.json());
  if (shell.local || shell.paired) throw new Error('Unexpected execution target');

  const { request } = connectNativeDevice(window.smrtNative);
  const media = createDeviceMedia(request, { origin: location.origin });
  const book = notebook(localStorage, __TRICIA_NOTEBOOK__);
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  let current;
  let unsaved = false;
  let refreshTimer;

  function refresh() {
    clearTimeout(refreshTimer);
    const rows = book.list();
    entries.replaceChildren();
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.textContent = 'Your notes and photos will appear here.';
      entries.append(empty);
    }
    for (const row of rows) {
      const button = document.createElement('button');
      const title = document.createElement('span');
      title.dir = 'auto';
      title.textContent = row.text.trim() || (row.photo ? 'Photo' : 'Empty note');
      const time = document.createElement('time');
      time.dateTime = new Date(row.updated).toISOString();
      time.textContent = date.format(row.updated) + (row.photo ? ' · Photo' : '');
      button.append(title, time);
      button.onclick = () => {
        if (unsaved || editor.disabled) return;
        edit(row.id === current.id ? current : row);
        window.scrollTo(0, 0);
      };
      entries.append(button);
    }
  }

  function controls() {
    byId('remove').hidden = !current.updated;
    byId('done').disabled = !current.updated && !unsaved;
    byId('add').hidden = Boolean(current.photo);
  }

  async function showPhoto(id) {
    try {
      const stream = await media.open(id);
      const blob = await new Response(stream).blob();
      if (id !== current.photo) return;
      preview.src = URL.createObjectURL(blob);
      preview.hidden = false;
    } catch {
      if (id === current.photo)
        status.textContent = 'Could not open this photo. Its reference is still saved.';
    }
  }

  function edit(row) {
    if (preview.src) URL.revokeObjectURL(preview.src);
    preview.removeAttribute('src');
    preview.hidden = true;
    current = row ?? { id: crypto.randomUUID(), text: '', photo: null };
    unsaved = false;
    note.value = current.text;
    byId('heading').textContent = row ? 'Edit capture' : 'New capture';
    status.textContent = row ? 'Saved on this device' : 'Changes save automatically.';
    controls();
    refresh();
    if (current.photo) void showPhoto(current.photo);
  }

  function store(photo = current.photo) {
    try {
      current = book.save({ ...current, text: note.value, photo });
    } catch {
      unsaved = true;
      byId('done').disabled = false;
      status.textContent =
        'Not saved. Check device space and tap Done to retry the note before leaving.';
      return false;
    }
    unsaved = false;
    controls();
    // Delay only the list repaint. The edit is already durable.
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, 250);
    status.textContent = 'Saved on this device';
    return true;
  }

  async function attach(select) {
    editor.disabled = true;
    try {
      const file = await select();
      if (!file) return;
      if (!store(file.id)) {
        status.textContent = 'Photo not added. Check device space before trying again.';
        await media.delete(file.id);
        return;
      }
      void showPhoto(file.id);
    } catch (error) {
      if (error.code !== 'cancelled')
        status.textContent = 'Could not add the photo. Check permissions and storage.';
    } finally {
      editor.disabled = false;
    }
  }

  preview.onerror = () => {
    preview.hidden = true;
    status.textContent = 'Preview unavailable. The attachment is still saved.';
  };
  note.oninput = () => store();
  byId('camera').onclick = () => attach(() => media.capturePhoto());
  byId('gallery').onclick = () => attach(async () => (await media.pickPhotos())[0]);
  byId('done').onclick = () => {
    if (unsaved && !store()) return;
    edit();
    note.blur();
  };
  const dialog = byId('confirm');
  byId('remove').onclick = () => dialog.showModal();
  byId('cancel').onclick = () => dialog.close();
  byId('erase').onclick = async () => {
    dialog.close();
    editor.disabled = true;
    try {
      if (
        current.photo &&
        (await media.metadata(current.photo)) &&
        !(await media.delete(current.photo))
      ) {
        throw new Error('Photo removal failed');
      }
      book.remove(current);
      edit();
      status.textContent = 'Capture deleted.';
    } catch {
      status.textContent = 'Could not finish deleting this capture. Try again.';
    } finally {
      editor.disabled = false;
    }
  };
  edit();
  editor.disabled = false;
}

start().catch(() => {
  status.textContent =
    'Could not open offline capture. Reopen Tricia without clearing app storage.';
});
