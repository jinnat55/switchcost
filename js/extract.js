// Reads a quiz page (a rendered document) into: scan items, the reference task,
// the quiz content, and barriers. Nothing is guessed silently: unsupported parts are listed.
import { referenceAnswer } from './quiz.js';

const INTERACTIVE = 'a[href],button,input,select,textarea,summary,[tabindex],[onclick],[draggable="true"],[role="button"],[role="radio"],[role="checkbox"]';
const NATIVE = 'a[href],button,input,select,textarea,summary';
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

export function isHidden(el) {
  const view = el.ownerDocument.defaultView;
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    if (n.hidden || n.getAttribute('type') === 'hidden') return true;
    const st = view && view.getComputedStyle ? view.getComputedStyle(n) : n.style;
    if (st && (st.display === 'none' || st.visibility === 'hidden')) return true;
  }
  return false;
}

export function labelText(el) {
  const doc = el.ownerDocument;
  const wrap = el.closest('label');
  if (wrap) {
    const copy = wrap.cloneNode(true);
    copy.querySelectorAll('select,input,textarea').forEach((n) => n.remove());
    return clean(copy.textContent);
  }
  if (el.id) {
    const l = [...doc.querySelectorAll('label')].find((x) => x.htmlFor === el.id);
    if (l) return clean(l.textContent);
  }
  return clean(el.getAttribute('aria-label') || el.textContent || el.value || el.name);
}

const regionOf = (el) => el.closest('nav,header,footer,aside,fieldset,[role="group"],[data-question],section,form,main') || el.ownerDocument.body;

export function extract(doc) {
  const all = [...doc.body.querySelectorAll(INTERACTIVE)].filter((el) => !isHidden(el) && !el.disabled);
  const barriers = [];
  const reachable = [];
  for (const el of all) {
    const tab = el.getAttribute('tabindex');
    const native = el.matches(NATIVE);
    if (el.getAttribute('draggable') === 'true' && !native) continue; // handled as drag lists below
    if (tab !== null && Number(tab) < 0) {
      if (native || el.matches('[onclick],[role="button"]')) barriers.push({ kind: 'unreachable', text: `"${labelText(el)}" is removed from the Tab order` });
      continue;
    }
    if (!native && tab === null) {
      barriers.push({ kind: 'unreachable', text: `"${labelText(el).slice(0, 60)}" only responds to a mouse click` });
      continue;
    }
    reachable.push(el);
  }
  // Positive tabindex jumps the queue, as browsers do.
  const rank = (el) => { const t = Number(el.getAttribute('tabindex') || 0); return t > 0 ? t : Infinity; };
  reachable.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)));

  const regions = new Map();
  // Radios without a name: group them by their question box so each question stays whole.
  const boxes = new Map();
  const radioKey = (el) => {
    const form = el.form ? [...doc.forms].indexOf(el.form) : '';
    if (el.name) return `${form}:${el.name}`;
    const box = el.closest('fieldset,[data-question],[role="group"]');
    if (!box) return `#${reachable.indexOf(el)}`;
    if (!boxes.has(box)) boxes.set(box, boxes.size);
    return `${form}:#box${boxes.get(box)}`;
  };
  const items = reachable.map((el) => {
    const region = regionOf(el);
    if (!regions.has(region)) regions.set(region, `r${regions.size}`);
    const type = (el.getAttribute('type') || '').toLowerCase();
    return {
      el,
      group: regions.get(region),
      radio: el.tagName === 'INPUT' && type === 'radio' ? radioKey(el) : null,
      nav: !!el.closest('nav,header,footer,aside') || el.matches('a[href^="#"]'),
    };
  });
  const indexOf = new Map(items.map((it, i) => [it.el, i]));

  // ---- questions, in document order ----
  const found = [];
  const promptFor = (el) => {
    const box = el.closest('fieldset,[data-question],[role="group"]');
    if (!box) return '';
    const head = box.querySelector('legend,[data-prompt],h2,h3,h4,p');
    return head ? clean(head.textContent) : clean(box.getAttribute('aria-label'));
  };
  const doneRadio = new Set();
  const doneBox = new Set();
  for (const it of items) {
    const el = it.el;
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (it.radio && !doneRadio.has(it.radio)) {
      doneRadio.add(it.radio);
      const members = items.filter((x) => x.radio === it.radio);
      found.push({ type: 'single', anchor: el, prompt: promptFor(el), els: members.map((m) => m.el),
        options: members.map((m) => ({ text: labelText(m.el), correct: m.el.hasAttribute('data-correct') })) });
    } else if (el.tagName === 'INPUT' && type === 'checkbox' && el.closest('fieldset,[data-question],[role="group"]')) {
      const box = el.closest('fieldset,[data-question],[role="group"]');
      if (doneBox.has(box)) continue;
      doneBox.add(box);
      const members = items.filter((x) => x.el.type === 'checkbox' && box.contains(x.el));
      found.push({ type: 'multi', anchor: el, prompt: promptFor(el), els: members.map((m) => m.el),
        options: members.map((m) => ({ text: labelText(m.el), correct: m.el.hasAttribute('data-correct') })) });
    } else if (el.tagName === 'SELECT') {
      const opts = [...el.options];
      const skip = opts.length && opts[0].value === '' ? 1 : 0;
      found.push({ type: 'single', anchor: el, prompt: promptFor(el) || labelText(el), els: [el], isSelect: true, skip,
        options: opts.slice(skip).map((o) => ({ text: clean(o.textContent), correct: o.hasAttribute('data-correct') })) });
    } else if (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && ['', 'text', 'number'].includes(type))) {
      found.push({ type: 'text', anchor: el, prompt: promptFor(el) || labelText(el), els: [el], options: [] });
    }
  }
  const lists = new Set([...doc.body.querySelectorAll('[draggable="true"]')].filter((e) => !isHidden(e)).map((e) => e.parentElement));
  for (const list of lists) {
    const els = [...list.children].filter((c) => c.getAttribute('draggable') === 'true');
    const operable = els.every((c) => c.querySelector('button') || c.tabIndex >= 0 && c.getAttribute('tabindex') !== null);
    const prompt = promptFor(list) || clean(list.getAttribute('aria-label'));
    found.push({ type: 'order', anchor: list, prompt, els, dragOnly: !operable,
      options: els.map((c) => ({ text: clean(c.textContent) })) });
    if (!operable) barriers.push({ kind: 'blocked', text: `"${prompt.slice(0, 60)}" can only be answered by dragging` });
  }
  found.sort((a, b) => (a.anchor.compareDocumentPosition(b.anchor) & 4 ? -1 : 1));
  found.forEach((q) => {
    q.options.forEach((o) => { if (!o.correct) delete o.correct; });
    const media = q.anchor.closest('fieldset,[data-question]')?.querySelector('img');
    if (media) {
      q.image = { alt: media.getAttribute('alt') || '', src: /^data:image\//.test(media.getAttribute('src') || '') ? media.getAttribute('src') : '' };
      if (!q.image.alt) barriers.push({ kind: 'content', text: `Picture in "${q.prompt.slice(0, 50)}" has no description` });
    }
  });

  // ---- reference attempt on the original page ----
  const actions = [];
  for (const q of found) {
    const ans = referenceAnswer(q);
    if (q.type === 'order') {
      if (q.dragOnly) actions.push({ type: 'blocked', reason: `Drag-only: ${q.prompt}` });
      else q.els.forEach((c) => { const b = c.querySelector('button') || c; if (indexOf.has(b)) actions.push({ type: 'activate', item: indexOf.get(b) }); });
    } else if (q.isSelect) {
      actions.push({ type: 'select', item: indexOf.get(q.els[0]), k: ans[0] + q.skip });
    } else if (q.type === 'text') {
      actions.push({ type: 'type', item: indexOf.get(q.els[0]), chars: 8 });
    } else {
      ans.forEach((a) => actions.push({ type: 'activate', item: indexOf.get(q.els[a]) }));
    }
  }
  const buttons = items.filter((it) => it.el.matches('button,input[type="submit"]'));
  const submit = items.find((it) => it.el.matches('[data-submit]'))
    || buttons.find((it) => /submit|finish|turn in|hand in|done/i.test(it.el.textContent || it.el.value))
    // A <button> inside a form submits by default; the last one is usually "submit" in any language.
    || buttons.filter((it) => it.el.type === 'submit').pop();
  if (submit) actions.push({ type: 'activate', item: items.indexOf(submit) });
  else barriers.push({ kind: 'content', text: 'No submit button was found, so finishing is not counted' });

  const answerEls = new Set(found.flatMap((q) => q.els));
  items.forEach((it) => { it.extra = !it.nav && !answerEls.has(it.el) && it !== submit; });

  let skip = null;
  items.forEach((it, i) => {
    const href = it.el.tagName === 'A' ? it.el.getAttribute('href') || '' : '';
    if (skip || href.length < 2 || href[0] !== '#') return;
    const target = doc.getElementById(href.slice(1));
    const to = target ? items.findIndex((x, j) => j > i && target.contains(x.el)) : -1;
    if (to > i) skip = { item: i, to };
  });

  const unsupported = [];
  if (doc.querySelector('canvas,iframe,object,[contenteditable="true"],[role="radio"],[role="checkbox"],[role="slider"],[role="listbox"],input[type="range"],input[type="file"]')) {
    unsupported.push('The page has custom or embedded controls this version cannot read');
  }
  found.forEach((q, i) => {
    if (!q.prompt) unsupported.push(`Question ${i + 1} has no readable wording (no legend, heading or label)`);
    if (q.options.some((o) => !o.text)) unsupported.push(`Question ${i + 1} has an answer with no text`);
    if (q.type !== 'text' && !q.options.length) unsupported.push(`Question ${i + 1} has no answer options`);
  });
  if (!found.length) unsupported.push('No quiz questions were found');

  // Instructions travel with their question; anything else is reported, never dropped quietly.
  found.forEach((q) => {
    const box = q.anchor.closest('fieldset,[data-question],[role="group"]');
    if (!box) return;
    const extra = [...box.querySelectorAll('p')].map((p) => clean(p.textContent)).filter((t) => t && t !== q.prompt);
    if (extra.length) q.context = extra.join(' ');
  });
  // A passage placed before a question belongs to it.
  [...doc.body.querySelectorAll('p')].reverse().forEach((p) => {
    const t = clean(p.textContent);
    if (!t || p.closest('nav,header,footer,aside,fieldset,[data-question],[role="group"]') || isHidden(p)) return;
    const next = found.find((q) => p.compareDocumentPosition(q.anchor) & 4);
    if (next && t !== next.prompt) next.context = next.context ? `${t} ${next.context}` : t;
  });
  const ids = [...doc.querySelectorAll('input[id],select[id],textarea[id]')].map((e) => e.id);
  if (new Set(ids).size < ids.length) unsupported.push('Two answer controls share the same id, so their labels may be read wrongly');
  if (doc.querySelector('table,math,audio,video,svg[role="img"]')) unsupported.push('The page has a table, formula, figure or media that this version cannot carry over');

  const quiz = {
    title: clean(doc.querySelector('main h1, h1')?.textContent || doc.title) || 'Quiz',
    questions: found.map(({ type, prompt, options, image, context }) => ({ type, prompt, options, ...(image ? { image } : {}), ...(context ? { context } : {}) })),
  };
  return { items, screens: [{ items, actions, skip }], quiz, leftBehind: leftBehind(doc, quiz), barriers, unsupported, submitIndex: submit ? items.indexOf(submit) : -1 };
}

// "What if the author changed only this?" Returns presses saved by one edit to the original page.
export function fixes(page) {
  const { items, actions } = page.screens[0];
  const without = (drop) => {
    const keep = items.map((it, i) => ({ it, i })).filter(({ it }) => !drop(it));
    const map = new Map(keep.map(({ i }, n) => [i, n]));
    return [{ items: keep.map((k) => k.it), actions: actions.map((a) => (a.type === 'blocked' ? a : { ...a, item: map.get(a.item) })) }];
  };
  const list = [];
  if (items.some((it) => it.nav)) list.push({ id: 'nav', text: 'Show the quiz without site menus and footer links', screens: without((it) => it.nav) });
  if (items.some((it) => it.extra)) list.push({ id: 'extra', text: 'Move per-question extras (flag, clear, hint) behind one menu or remove them', screens: without((it) => it.extra) });
  if (actions.some((a) => a.type === 'select')) {
    const open = [], idx = [];
    items.forEach((it, i) => {
      idx[i] = open.length;
      if (it.el?.tagName === 'SELECT') {
        const n = it.el.options.length - (it.el.options[0]?.value === '' ? 1 : 0);
        for (let k = 0; k < n; k++) open.push({ ...it, radio: `sel${i}` });
      } else open.push(it);
    });
    list.push({ id: 'select', text: 'Show drop-down answers as visible choices', screens: [{ items: open,
      actions: actions.map((a) => {
        if (a.type === 'blocked') return a;
        if (a.type !== 'select') return { ...a, item: idx[a.item] };
        const el = items[a.item].el;
        return { type: 'activate', item: idx[a.item] + a.k - (el.options[0]?.value === '' ? 1 : 0) };
      }) }] });
  }
  return list;
}

// Every visible piece of wording outside menus and buttons that did not make it into the quiz.
export function leftBehind(doc, quiz) {
  const carried = [quiz.title, ...quiz.questions.flatMap((q) => [q.prompt, q.context, q.image?.alt, ...q.options.map((o) => o.text)])].filter(Boolean).join(' \u0001 ');
  const out = [];
  const walker = doc.createTreeWalker(doc.body, 4);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    const t = clean(n.textContent);
    if (!t || el.closest('nav,header,footer,aside,button,script,style,noscript,a.skip,a[href^="#"]') || isHidden(el)) continue;
    if (el.tagName === 'OPTION' && el.value === '') continue;
    if (!carried.includes(t)) out.push(t);
  }
  doc.querySelectorAll('img').forEach((img) => {
    if (img.closest('nav,header,footer,aside') || isHidden(img)) return;
    if (!img.closest('fieldset,[data-question]')) out.push(`Picture: ${img.alt || '(no description)'}`);
  });
  return [...new Set(out)];
}
