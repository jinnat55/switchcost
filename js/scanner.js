// A small switch scanner for any document. Self-contained on purpose:
// the exported quiz embeds this function's source as it is.
export function createScanner(doc, opts) {
  const { mode, interval = 1000, getItems, onPress = () => {}, onActivate } = opts;
  let pos = -1, level = 'items', groupPos = -1, timer = null, menu = null, running = false;
  const view = doc.defaultView;
  // Timers must come from a window that runs scripts; a sandboxed frame does not.
  const clock = opts.clock || view;
  const style = doc.createElement('style');
  style.textContent = '[data-scan]{outline:4px solid #ff5a1f!important;outline-offset:3px!important;box-shadow:0 0 0 9px rgba(255,90,31,.28)!important;border-radius:8px}'
    + '.sc-menu{position:fixed;right:12px;top:12px;z-index:99;background:#fff;color:#14162b;border:2px solid #14162b;border-radius:12px;padding:8px;font:16px system-ui;box-shadow:0 12px 30px rgba(0,0,0,.25)}'
    + '.sc-menu div{padding:8px 14px;border-radius:8px}';
  const clear = () => doc.querySelectorAll('[data-scan]').forEach((e) => e.removeAttribute('data-scan'));
  const mark = (els) => {
    clear();
    els.forEach((e) => (e.closest('label') || e).setAttribute('data-scan', ''));
    els[0]?.scrollIntoView?.({ block: 'nearest' });
  };
  const groups = () => [...new Set(getItems().map((i) => i.group))];
  const groupItems = () => getItems().filter((i) => i.group === groups()[groupPos]);
  const list = () => (menu ? menu.nodes : level === 'groups' ? groups() : level === 'ingroup' ? groupItems() : getItems());

  function paint() {
    if (menu) { mark([menu.nodes[menu.pos]]); return; }
    if (level === 'groups') mark(getItems().filter((i) => i.group === groups()[groupPos]).map((i) => i.el));
    else if (level === 'ingroup') mark([groupItems()[pos].el]);
    else if (pos >= 0) mark([getItems()[pos].el]);
  }
  function advance() {
    const n = list().length;
    if (!n) return;
    if (menu) menu.pos = (menu.pos + 1) % n;
    else if (level === 'groups') groupPos = (groupPos + 1) % n;
    else pos = (pos + 1) % n;
    paint();
  }
  function restartTimer() {
    clock.clearInterval(timer);
    if (mode !== 'step2' && running) timer = clock.setInterval(advance, interval);
  }
  function reset() {
    menu?.box.remove(); menu = null;
    pos = -1; groupPos = -1; level = mode === 'group1' ? 'groups' : 'items';
    clear(); restartTimer();
  }
  function openMenu(select) {
    const box = doc.createElement('div');
    box.className = 'sc-menu';
    const nodes = [...select.options].map((o) => {
      const d = doc.createElement('div'); d.textContent = o.textContent; box.appendChild(d); return d;
    });
    doc.body.appendChild(box);
    menu = { select, box, nodes, pos: 0 };
    paint(); restartTimer();
  }
  function choose() {
    if (menu) {
      menu.select.selectedIndex = menu.pos;
      menu.select.dispatchEvent(new view.Event('change', { bubbles: true }));
      menu.box.remove(); menu = null;
      if (mode === 'group1') { level = 'groups'; groupPos = -1; }
      paint(); restartTimer(); return;
    }
    if (level === 'groups') { if (groupPos >= 0) { level = 'ingroup'; pos = -1; clear(); restartTimer(); } return; }
    if (pos < 0) return;
    const item = list()[pos];
    if (mode === 'group1') { level = 'groups'; groupPos = -1; clear(); }
    if (item.el.tagName === 'SELECT') { openMenu(item.el); return; }
    restartTimer();
    onActivate(item);
  }
  function onKey(e) {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault(); e.stopPropagation();
    if (e.repeat) return;
    onPress();
    if (mode === 'step2' && e.key === ' ') advance(); else choose();
  }
  const swallow = (e) => { if (e.key === ' ') e.preventDefault(); };
  return {
    start() { running = true; doc.head.appendChild(style); doc.addEventListener('keydown', onKey, true); doc.addEventListener('keyup', swallow, true); reset(); },
    stop() { running = false; clock.clearInterval(timer); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('keyup', swallow, true); menu?.box.remove(); menu = null; clear(); style.remove(); },
    reset,
    // Continue scanning from just before item i (used after a "skip to content" link).
    jump(i) { if (level === 'items') { pos = i - 1; clear(); restartTimer(); } },
  };
}
