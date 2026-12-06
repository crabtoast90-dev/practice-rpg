// In-game feedback notes. A small button (or the N key) pauses the game, grabs a screenshot
// and the game's state, and offers quick-pick reasons plus an optional note. Notes are saved
// on this device only (localStorage); "Copy all notes" turns them into text to paste into a
// Claude session. No server, no network. Styles: src/feedback.css (uses src/theme.css).
//
// Each game fills in getFeedbackState() in src/main.js (see HOW-TO-START.md).
import { loadNotes, saveNotes, newId, notesToText, notesToHtml } from './feedback-store.js';

export const REASONS = ['Something broke', 'Unclear what to do', 'Too hard', 'Too easy', 'Controls feel off', 'Performance issue', 'Idea'];

// Remember the last 10 console errors from the very start of the page.
const errors = [];
const keep = (text) => { errors.push(String(text).slice(0, 300)); if (errors.length > 10) errors.shift(); };
const origError = console.error.bind(console);
console.error = (...args) => { keep(args.map((a) => (a instanceof Error ? a.message : typeof a === 'object' ? JSON.stringify(a) : a)).join(' ')); origError(...args); };
addEventListener('error', (e) => keep(`${e.message} (${(e.filename ?? '').split('/').pop()}:${e.lineno})`));
addEventListener('unhandledrejection', (e) => keep(`unhandled promise: ${e.reason?.message ?? e.reason}`));

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4z"/></svg>';

// options: canvas (the game's canvas), params (URLSearchParams), commit (build id), game (name),
// enabled (false: nothing is created), getFeedbackState() -> { gameTime, summary },
// pause() -> resume (stops the game; calling the returned function restores it exactly),
// beforeCapture() (draw a fresh frame so the screenshot is not blank).
export function createFeedback({ canvas, params, commit, game, enabled, getFeedbackState, pause, beforeCapture }) {
  if (!enabled) return null;
  const KEY = `feedback-notes:${location.pathname.replace(/index\.html$/, '')}`; // per game: Pages sites share one origin
  let notes = loadNotes(localStorage, KEY);
  let ctx = null; // what was captured when the window opened
  let resume = null;
  let reason = null;
  let backFocus = null;
  const meta = { game, commit };

  const button = el('button', { id: 'fb-button', className: 'fb-btn', type: 'button', title: 'Leave a note (N)' });
  button.setAttribute('aria-label', 'Leave feedback');
  button.innerHTML = ICON;
  const toast = el('div', { className: 'fb-toast panel', hidden: true });

  const chips = REASONS.map((r) => {
    const c = el('button', { type: 'button', className: 'btn fb-chip' }, r);
    c.dataset.reason = r;
    c.setAttribute('aria-pressed', 'false');
    c.onclick = () => {
      reason = reason === r ? null : r;
      for (const o of chips) o.setAttribute('aria-pressed', String(o.dataset.reason === reason));
    };
    return c;
  });
  const text = el('textarea', { id: 'fb-text', rows: 3, placeholder: 'Optional: what happened? (a few words is fine)' });
  const shot = el('img', { id: 'fb-shot', alt: 'Screenshot saved with the note' });
  const save = el('button', { id: 'fb-save', type: 'button', className: 'btn primary' }, 'Save note');
  const cancel = el('button', { id: 'fb-cancel', type: 'button', className: 'btn' }, 'Cancel');
  const count = el('span', { id: 'fb-count' });
  const copy = el('button', { id: 'fb-copy', type: 'button', className: 'btn' }, 'Copy all notes');
  const download = el('button', { id: 'fb-download', type: 'button', className: 'btn' }, 'Download notes');
  const clear = el('button', { id: 'fb-clear', type: 'button', className: 'btn' }, 'Clear notes');
  const confirmText = el('span', {}, '');
  const yes = el('button', { id: 'fb-clear-yes', type: 'button', className: 'btn' }, 'Yes, clear');
  const no = el('button', { id: 'fb-clear-no', type: 'button', className: 'btn' }, 'Keep them');
  const confirm = el('div', { className: 'fb-confirm', hidden: true }, confirmText, yes, no);
  const status = el('div', { id: 'fb-status', className: 'fb-status' });
  status.setAttribute('aria-live', 'polite');
  const manual = el('textarea', { id: 'fb-manual', className: 'fb-manual', readOnly: true, rows: 5, hidden: true });
  const x = el('button', { className: 'btn fb-x', type: 'button' }, '×');
  x.setAttribute('aria-label', 'Close');
  const win = el('div', { className: 'fb-window panel', tabIndex: -1 },
    el('div', { className: 'fb-head' }, el('b', {}, 'Leave a note'), el('span', { className: 'fb-paused' }, 'game paused'), x),
    el('div', { className: 'fb-reasons' }, ...chips),
    text,
    el('div', { className: 'fb-row' }, shot, el('div', { className: 'fb-actions' }, save, cancel)),
    el('div', { className: 'fb-tools' }, count, copy, download, clear),
    confirm, status, manual);
  const scrim = el('div', { id: 'fb-window', className: 'fb-scrim', hidden: true }, win);
  scrim.setAttribute('role', 'dialog');
  scrim.setAttribute('aria-label', 'Leave a note');
  for (const t of ['keydown', 'keyup', 'keypress']) scrim.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') close(); });
  scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
  document.body.append(button, scrim, toast);

  const say = (msg) => { status.textContent = msg; };
  const refresh = () => {
    count.textContent = `${notes.length} saved`;
    for (const b of [copy, download, clear]) b.disabled = !notes.length;
    button.title = `Leave a note (N), ${notes.length} saved`;
  };
  const isOpen = () => !scrim.hidden;

  function capture() {
    const state = getFeedbackState?.() ?? {};
    let img = null;
    try {
      beforeCapture?.();
      const w = Math.min(480, canvas.width);
      const small = el('canvas', { width: w, height: Math.max(1, Math.round((canvas.height * w) / canvas.width)) });
      small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
      img = small.toDataURL('image/jpeg', 0.6);
    } catch (e) {
      keep(`feedback screenshot failed: ${e.message}`);
    }
    return {
      at: new Date().toISOString(),
      gameTime: state.gameTime ?? '-',
      summary: state.summary ?? '-',
      seed: params.get('seed') ?? '-',
      mode: params.get('mode') ?? '-',
      tune: params.get('tune') ?? '-',
      commit,
      errors: [...errors],
      viewport: `${innerWidth}x${innerHeight} @${devicePixelRatio}x${matchMedia('(pointer: coarse)').matches ? ' touch' : ''}`,
      shot: img,
    };
  }

  function open() {
    if (isOpen()) return;
    ctx = capture(); // before the window appears
    resume = pause();
    reason = null;
    for (const c of chips) c.setAttribute('aria-pressed', 'false');
    text.value = '';
    shot.src = ctx.shot ?? '';
    shot.hidden = !ctx.shot;
    confirm.hidden = true;
    manual.hidden = true;
    say('');
    refresh();
    backFocus = document.activeElement;
    scrim.hidden = false;
    button.hidden = true;
    win.focus();
  }
  function close() {
    if (!isOpen()) return;
    scrim.hidden = true;
    button.hidden = false;
    resume?.();
    resume = null;
    backFocus?.focus?.();
    if (backFocus === document.body || backFocus?.id === 'game') document.activeElement?.blur?.();
  }
  function flash(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(flash.t);
    flash.t = setTimeout(() => { toast.hidden = true; }, 2200);
  }

  save.onclick = () => {
    const note = { id: newId(notes), reason: reason ?? '(no reason picked)', text: text.value.trim(), ...ctx };
    const out = saveNotes(localStorage, KEY, [...notes, note]);
    notes = out.notes;
    close();
    flash(out.ok ? `Note ${note.id} saved` : `Note ${note.id} kept for now but could not be stored on this device`);
  };
  cancel.onclick = x.onclick = close;

  const allText = () => notesToText(notes, meta);
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(allText());
      say(`Copied ${notes.length} note${notes.length === 1 ? '' : 's'}. Paste them into your Claude session.`);
    } catch {
      manual.value = allText(); // clipboard blocked: show the text, selected, to copy by hand
      manual.hidden = false;
      manual.focus();
      manual.select();
      say('Copy blocked here: the text is selected below, copy it by hand.');
    }
  };
  download.onclick = () => {
    const url = URL.createObjectURL(new Blob([notesToHtml(notes, meta)], { type: 'text/html' }));
    const a = el('a', { href: url, download: `${game.toLowerCase().replace(/\W+/g, '-')}-feedback-${new Date().toISOString().slice(0, 10)}.html` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    say(`Downloaded ${notes.length} note${notes.length === 1 ? '' : 's'} with screenshots.`);
  };
  clear.onclick = () => {
    confirmText.textContent = `Delete all ${notes.length} saved notes? `;
    confirm.hidden = false;
  };
  no.onclick = () => { confirm.hidden = true; };
  yes.onclick = () => {
    notes = saveNotes(localStorage, KEY, []).notes;
    confirm.hidden = true;
    manual.hidden = true;
    refresh();
    say('All notes cleared.');
  };
  button.onclick = open;
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isOpen()) return;
    if (/^(input|textarea|select)$/i.test(e.target?.tagName ?? '') || e.target?.isContentEditable) return;
    open();
  });
  refresh();
  return { open, close, isOpen, notes: () => notes.map((n) => ({ ...n })), key: KEY };
}
