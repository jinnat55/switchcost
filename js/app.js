import { METHODS, simulate } from './model.js';
import { buildScreen, reviewScreen, rebuiltTask } from './quiz.js';
import { extract, fixes } from './extract.js';
import { createScanner } from './scanner.js';
import { mountPlayer } from './player.js';
import { exportQuiz, PLAYER_CSS } from './export.js';
import { sanitize } from './sanitize.js';
import { SAMPLES } from './samples.js';

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k === 'class' ? (n.className = v) : n.setAttribute(k, v);
  n.append(...kids.filter((k) => k != null));
  return n;
};
document.head.append(el('style', {}, PLAYER_CSS));

const state = { page: null, html: '', method: 'step2', key: null, live: null };
const opts = () => ({
  secondsPerPress: Math.min(10, Math.max(0.3, Number($('spp').value) || 1)),
  scanInterval: Math.min(5, Math.max(0.4, Number($('scan').value) || 1.2)),
});
const fmtTime = (x) => { const s = Math.round(x); return s < 90 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };

function load(html, key) {
  stopLive();
  state.html = sanitize(html);
  state.key = key;
  state.page = null;
  const frame = $('frame');
  return new Promise((resolve) => {
    frame.onload = () => {
      frame.onload = null;
      const doc = frame.contentDocument;
      doc.addEventListener('click', (e) => {
        if (e.target.closest('a,[type="submit"]')) e.preventDefault();
        const href = e.target.closest('a')?.getAttribute('href') || '';
        const target = href.length > 1 && href[0] === '#' ? doc.getElementById(href.slice(1)) : null;
        if (!target) return;
        const first = state.page.items.findIndex((it) => target.contains(it.el));
        if (state.scanner && first >= 0) state.scanner.jump(first);
        else { target.tabIndex = -1; target.focus(); }
      });
      doc.addEventListener('submit', (e) => e.preventDefault());
      state.page = extract(doc);
      render();
      resolve();
    };
    frame.srcdoc = state.html;
  });
}

function compute(method) {
  const before = simulate(state.page.screens, method, opts());
  const usable = !state.page.unsupported.length;
  const after = usable ? simulate(rebuiltTask(state.page.quiz), method, opts()) : null;
  return { before, after };
}

function keycaps(n, max, cls) {
  const box = el('div', { class: `caps ${cls}`, 'aria-hidden': 'true' });
  const per = Math.max(1, Math.ceil(max / 80));
  const count = Math.ceil(n / per);
  for (let i = 0; i < count; i++) box.append(el('i', { style: `--d:${Math.min(i * 8, 600)}ms` }));
  return { box, per };
}

function render() {
  const { page, method } = state;
  if (!page) return;
  const m = METHODS[method];
  const { before, after } = compute(method);
  const metric = m.headline;
  const show = (r) => (metric === 'presses' ? `${r.presses}` : fmtTime(r.seconds));
  const sub = (r) => (metric === 'presses' ? `presses · about ${fmtTime(r.seconds)}` : `of scanning · ${r.presses} presses`);
  const blocked = before.blocked.length + page.barriers.filter((b) => b.kind !== 'content').length;

  const max = Math.max(before[metric], after?.[metric] || 0);
  const stack = (title, r, cls, cannot) => {
    const caps = keycaps(r[metric], max, cls);
    return el('div', { class: `stack ${cls}` },
      el('p', { class: 'who' }, title),
      el('p', { class: 'big' }, cannot ? 'Cannot finish' : show(r)),
      el('p', { class: 'sub' }, cannot ? `${show(r)} ${metric === 'presses' ? 'presses' : ''} for the parts that work` : sub(r)),
      caps.box,
      el('p', { class: 'per' }, metric === 'presses' ? `1 key = ${caps.per} press${caps.per > 1 ? 'es' : ''}` : `1 key = ${caps.per} second${caps.per > 1 ? 's' : ''} of waiting`));
  };
  const stacks = [stack('Original page', before, 'old', before.blocked.length > 0)];
  if (after) stacks.push(stack('SwitchCost version', after, 'new', false));
  $('heroStacks').replaceChildren(el('p', { class: 'heroLabel' }, `${page.quiz.title} · ${m.name.toLowerCase()}`), ...stacks);
  let headline = page.quiz.questions.length ? 'This page has parts SwitchCost cannot read, so no new version is offered.' : 'No quiz questions were found on this page.';
  if (after) {
    if (before.blocked.length) headline = 'The original cannot be finished without a mouse. The new version can.';
    else if (before[metric] > 0) {
      const saved = Math.round((1 - after[metric] / before[metric]) * 100);
      headline = saved > 0 ? `${saved}% ${metric === 'presses' ? 'fewer presses' : 'less scanning time'} for the same questions.` : saved === 0 ? 'This page is already lean. The new version saves nothing with this method.' : `This page is already lean. The new version costs ${-saved}% more ${metric === 'presses' ? 'presses' : 'scanning time'} with this method.`;
    }
  }
  $('result').replaceChildren(el('p', { class: 'headline' }, headline));

  const rows = Object.entries(METHODS).map(([id, info]) => {
    const r = compute(id);
    const cell = (x, cannot) => (x ? `${cannot ? 'cannot finish' : `${x.presses} presses, ${fmtTime(x.seconds)}`}` : '—');
    return el('tr', id === method ? { class: 'on' } : {}, el('th', { scope: 'row' }, info.name), el('td', {}, cell(r.before, r.before.blocked.length)), el('td', {}, cell(r.after)));
  });
  $('compare').replaceChildren(el('div', { class: 'scroll' }, el('table', {}, el('caption', {}, 'All four methods'),
    el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Method'), el('th', { scope: 'col' }, 'Original'), el('th', { scope: 'col' }, 'SwitchCost'))), el('tbody', {}, ...rows))));

  const problems = [...page.barriers.map((b) => b.text), ...page.unsupported];
  if (before.uncountedChars) problems.push(`${before.uncountedChars} typed characters are not included in the switch counts`);
  $('barriers').replaceChildren(...(problems.length ? [el('h3', {}, blocked ? 'Barriers found' : 'Worth checking'), el('ul', { class: 'problems' }, ...problems.map((t) => el('li', {}, t)))] : []));

  const list = fixes(page).map((f) => ({ ...f, saved: before[metric] - simulate(f.screens, method, opts())[metric] })).filter((f) => f.saved > 0).sort((a, b) => b.saved - a.saved);
  $('fixes').replaceChildren(...(list.length ? [el('h3', {}, 'If you can only edit your own page, start here'),
    el('ol', { class: 'fixes' }, ...list.map((f) => el('li', {}, el('span', {}, f.text), el('b', {}, `saves ${metric === 'presses' ? `${f.saved} presses` : fmtTime(f.saved)}`))))] : []));

  const q = page.quiz.questions;
  const answers = q.reduce((n, x) => n + x.options.length, 0);
  const check = [];
  if (after) {
    check.push(el('p', {}, `Carried over word for word: ${q.length} question${q.length === 1 ? '' : 's'} and ${answers} answer option${answers === 1 ? '' : 's'}.`));
    check.push(page.leftBehind.length
      ? el('div', { class: 'warn' }, el('p', {}, 'Not carried over. Read these before you hand out the new version:'), el('ul', {}, ...page.leftBehind.map((t) => el('li', {}, t))))
      : el('p', {}, 'No other wording was found outside menus and buttons.'));
    if (!q.some((x) => x.options.some((o) => o.correct))) check.push(el('p', { class: 'note' }, 'No answer key was found, so the new version records choices without marking them.'));
  }
  $('check').replaceChildren(...check);
  $('download').disabled = !after;
  $('tryNew').disabled = !after;
}

function setCounter(n) { $('counter').textContent = `${n} press${n === 1 ? '' : 'es'}`; }

function stopLive(message = '') {
  state.live?.();
  state.live = null;
  state.scanner = null;
  $('stop').hidden = true;
  $('player').hidden = true;
  $('frame').hidden = false;
  $('frame').inert = true;
  $('tryStatus').textContent = message;
}

async function tryOriginal() {
  await load(state.html, state.key); // fresh copy with nothing filled in
  const frame = $('frame');
  frame.inert = false; // only the live try puts the original page in the tab order
  const doc = frame.contentDocument;
  let presses = 0;
  setCounter(0);
  const count = () => setCounter(++presses);
  const onSubmit = (e) => {
    const submit = state.page.items[state.page.submitIndex]?.el;
    if (submit ? submit.contains(e.target) : e.target.closest('[data-submit],[type="submit"]')) {
      const n = presses;
      setTimeout(() => stopLive(`Submitted the original page in ${n} presses.`), 0);
    }
  };
  doc.addEventListener('click', onSubmit);
  const onKey = (e) => {
    if (e.key === 'Escape') return stopLive('Stopped.');
    if (state.method === 'keyboard' && !e.repeat && ['Tab', ' ', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) count();
  };
  doc.addEventListener('keydown', onKey, true);
  let scanner = null;
  if (state.method !== 'keyboard') {
    scanner = createScanner(doc, { mode: state.method, interval: opts().scanInterval * 1000, clock: window, getItems: () => state.page.items, onPress: count, onActivate: (it) => it.el.click() });
    scanner.start();
    state.scanner = scanner;
  }
  state.live = () => { scanner?.stop(); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('click', onSubmit); };
  $('stop').hidden = false;
  $('tryStatus').textContent = 'Running on the original page. Answer every question, then submit.';
  frame.focus();
  doc.body.tabIndex = -1;
  doc.body.focus();
}

function tryRebuilt() {
  stopLive();
  $('frame').hidden = true;
  $('frame').inert = true;
  const root = $('player');
  root.hidden = false;
  setCounter(0);
  const onEsc = (e) => { if (e.key === 'Escape') stopLive('Stopped.'); };
  document.addEventListener('keydown', onEsc);
  $('stop').hidden = false;
  document.activeElement?.blur();
  const player = mountPlayer(root, state.page.quiz, {
    mode: state.method, interval: opts().scanInterval * 1000, buildScreen, reviewScreen, createScanner,
    onPress: setCounter,
    onDone: ({ presses }) => { $('tryStatus').textContent = `Finished the new version in ${presses} presses.`; },
  });
  state.live = () => { player.destroy(); document.removeEventListener('keydown', onEsc); };
  $('tryStatus').textContent = 'Running the SwitchCost version.';
}

for (const [id, info] of Object.entries(METHODS)) {
  const input = el('input', { type: 'radio', name: 'method', value: id, ...(id === state.method ? { checked: '' } : {}) });
  input.addEventListener('change', () => { state.method = id; stopLive(); render(); });
  $('methods').append(el('label', { class: 'method' }, input, el('span', {}, el('b', {}, info.name), el('small', {}, info.hint))));
}
for (const [id, s] of Object.entries(SAMPLES)) {
  const b = el('button', { type: 'button', class: 'sample', 'aria-pressed': 'false' }, el('b', {}, s.name), el('small', {}, s.note));
  b.addEventListener('click', () => choose(s.html, id, b));
  $('samples').append(b);
}
function choose(html, key, button) {
  document.querySelectorAll('.sample').forEach((x) => x.setAttribute('aria-pressed', String(x === button)));
  return load(html, key).then(() => { $('status').textContent = state.page.quiz.questions.length ? `Measured: ${state.page.quiz.title}` : 'No quiz questions were found on that page.'; });
}
$('spp').addEventListener('input', render);
$('scan').addEventListener('input', render);
$('usePaste').addEventListener('click', () => { if ($('paste').value.trim()) choose($('paste').value, 'own'); else $('status').textContent = 'Paste some HTML first.'; });
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 3_000_000) { $('status').textContent = 'That file is over 3 MB. Save only the quiz page.'; return; }
  choose(await f.text(), 'own');
});
$('tryOld').addEventListener('click', tryOriginal);
$('tryNew').addEventListener('click', tryRebuilt);
$('stop').addEventListener('click', () => stopLive('Stopped.'));
$('download').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([exportQuiz(state.page.quiz, { mode: state.method, interval: opts().scanInterval * 1000, textSize: Number($('optSize').value), contrast: $('optHc').checked, speak: $('optSpeak').checked })], { type: 'text/html' }));
  const a = el('a', { href: url, download: 'switchcost-quiz.html' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('copyReport').addEventListener('click', async () => {
  const text = report();
  try { await navigator.clipboard.writeText(text); $('copyStatus').textContent = 'Report copied.'; }
  catch {
    const t = el('textarea', { 'aria-label': 'Report text' }); t.value = text; document.body.append(t); t.select();
    $('copyStatus').textContent = document.execCommand('copy') ? 'Report copied.' : 'Select and copy the text that appeared.';
    t.remove();
  }
});
function report() {
  const { page, method } = state; if (!page) return '';
  const metric = METHODS[method].headline;
  const lines = [`SwitchCost report: ${page.quiz.title}`, `Counted with: ${METHODS[method].name} (${opts().secondsPerPress} s per press, scan every ${opts().scanInterval} s). Model estimates for an invented or pasted page, not timings from students.`, ''];
  for (const [id, info] of Object.entries(METHODS)) {
    const r = compute(id);
    const cell = (x, cannot) => (x ? (cannot ? 'cannot finish' : `${x.presses} presses, ${fmtTime(x.seconds)}`) : 'no new version');
    lines.push(`${info.name}: original ${cell(r.before, r.before.blocked.length)}; SwitchCost ${cell(r.after)}`);
  }
  const problems = [...page.barriers.map((b) => b.text), ...page.unsupported];
  if (problems.length) lines.push('', 'Barriers and warnings:', ...problems.map((t) => `- ${t}`));
  const before = simulate(page.screens, method, opts());
  const list = fixes(page).map((f) => ({ ...f, saved: before[metric] - simulate(f.screens, method, opts())[metric] })).filter((f) => f.saved > 0).sort((a, b) => b.saved - a.saved);
  if (list.length) lines.push('', 'Edits to the original page, best first:', ...list.map((f) => `- ${f.text} (saves ${metric === 'presses' ? `${f.saved} presses` : fmtTime(f.saved)})`));
  if (page.leftBehind.length) lines.push('', 'Wording not carried over to the new version:', ...page.leftBehind.map((t) => `- ${t}`));
  return lines.join('\n');
}
document.querySelector('.sample').click();
