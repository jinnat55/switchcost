// The low-effort quiz player. Self-contained apart from the helpers passed in,
// so the downloaded quiz runs the very same code.
export function mountPlayer(root, quiz, opts) {
  const { buildScreen, reviewScreen, createScanner, mode = 'keyboard', interval = 1000, onPress, onDone, onScreen } = opts;
  const doc = root.ownerDocument;
  let q = 0, order = [], done = false, presses = 0, current = [], scanner = null;
  const answers = quiz.questions.map(() => null);
  const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text != null) { n.textContent = text; n.dir = 'auto'; } if (cls) n.className = cls; return n; };
  const count = () => { presses++; onPress?.(presses); };

  function render(keepFocus) {
    root.textContent = '';
    const review = q >= quiz.questions.length;
    const question = quiz.questions[q];
    const head = el('h2', review ? 'Check your answers' : question.prompt, 'pl-prompt');
    head.tabIndex = -1;
    if (!review) root.appendChild(el('p', `Question ${q + 1} of ${quiz.questions.length}`, 'pl-step'));
    root.appendChild(head);
    if (!review && question.image) {
      if (question.image.src) { const img = el('img', null, 'pl-img'); img.src = question.image.src; img.alt = question.image.alt; root.appendChild(img); }
      else if (question.image.alt) root.appendChild(el('p', `Picture: ${question.image.alt}`, 'pl-hint'));
    }
    if (!review && question.context) root.appendChild(el('p', question.context, 'pl-hint'));
    if (!review && question.type === 'order') root.appendChild(el('p', order.length ? `So far: ${order.map((i) => question.options[i].text).join(' → ')}` : 'Pick what comes first, then the next one.', 'pl-hint'));
    if (!review && question.type === 'multi') root.appendChild(el('p', 'Choose all that apply, then “Next question”.', 'pl-hint'));
    const items = review ? reviewScreen(quiz) : buildScreen(question, q, { order });
    const box = el('div', null, 'pl-items');
    current = items.map((item) => {
      let node;
      if (item.role === 'field') { node = el('input', null, 'pl-field'); node.type = 'text'; node.value = answers[q] || ''; node.setAttribute('aria-label', question.prompt); node.dir = 'auto'; node.oninput = () => { answers[q] = node.value; }; }
      else {
        node = el('button', item.label, `pl-btn pl-${item.role}`);
        node.type = 'button';
        if (item.role === 'option' && question.type !== 'order') node.setAttribute('aria-pressed', String((answers[q] || []).includes(item.value)));
        node.onclick = () => act(item, node);
      }
      box.appendChild(node);
      return { el: node, group: item.group };
    });
    root.appendChild(box);
    if (review) {
      const ul = el('ul', null, 'pl-review');
      quiz.questions.forEach((qq, i) => {
        const a = answers[i];
        const text = qq.type === 'text' ? a : (a || []).map((j) => qq.options[j].text).join(qq.type === 'order' ? ' → ' : ', ');
        ul.appendChild(el('li', `${i + 1}. ${qq.prompt} — ${text || 'not answered'}`));
      });
      root.appendChild(ul);
    }
    if (onScreen) {
      const labels = items.filter((i) => i.role === 'option').map((i) => i.label);
      onScreen(review ? 'Check your answers' : [`Question ${q + 1} of ${quiz.questions.length}`, question.prompt, question.context, labels.length ? `Options: ${labels.join('; ')}` : ''].filter(Boolean).join('. '));
    }
    if (!keepFocus) { if (mode === 'keyboard') head.focus({ preventScroll: true }); scanner?.reset(); }
  }

  function finish() {
    done = true; scanner?.stop();
    root.textContent = '';
    const h = el('h2', presses ? `Done in ${presses} presses` : 'Done', 'pl-prompt'); h.tabIndex = -1; root.appendChild(h);
    let right = 0, marked = 0;
    quiz.questions.forEach((qq, i) => {
      const key = qq.options.map((o, j) => (o.correct ? j : -1)).filter((j) => j >= 0);
      if (!key.length) return;
      marked++;
      const ok = JSON.stringify([...(answers[i] || [])].sort()) === JSON.stringify(key);
      if (ok) right++;
      root.appendChild(el('p', `${ok ? 'Correct' : 'Not yet'}: ${qq.prompt} Answer: ${key.map((j) => qq.options[j].text).join(', ')}`, ok ? 'pl-ok' : 'pl-no'));
    });
    if (marked) root.insertBefore(el('p', `${right} of ${marked} correct`, 'pl-step'), h.nextSibling);
    h.focus({ preventScroll: true });
    onScreen?.(h.textContent);
    onDone?.({ presses, answers });
  }

  function act(item, node) {
    if (done) return;
    const question = quiz.questions[q];
    if (item.role === 'submit') return finish();
    if (item.role === 'change') { q = item.value; order = []; return render(); }
    if (item.role === 'back') { q--; order = []; return render(); }
    if (item.role === 'next') { q++; order = []; return render(); }
    if (item.role === 'undo') { order.pop(); answers[q] = null; return render(); }
    if (question.type === 'multi') {
      const set = new Set(answers[q] || []);
      set.has(item.value) ? set.delete(item.value) : set.add(item.value);
      answers[q] = [...set].sort((a, b) => a - b);
      node.setAttribute('aria-pressed', String(set.has(item.value)));
      return;
    }
    if (question.type === 'order') {
      order.push(item.value);
      if (order.length === question.options.length) { answers[q] = [...order]; q++; order = []; }
      return render();
    }
    answers[q] = [item.value]; q++; render();
  }

  // Keyboard mode counts the keys a keyboard user actually presses.
  const onKey = (e) => {
    if (done || e.repeat) return;
    if ((e.key === 'Tab' && !e.shiftKey) || e.key === ' ' || e.key === 'Enter' || (e.key === 'Tab' && e.shiftKey)) count();
  };
  if (mode === 'keyboard') root.addEventListener('keydown', onKey);
  else scanner = createScanner(doc, { mode, interval, getItems: () => current, onPress: count, onActivate: (it) => it.el.click() });
  render(true);
  if (mode === 'keyboard') root.querySelector('.pl-prompt').focus({ preventScroll: true });
  scanner?.start();
  return { destroy() { done = true; scanner?.stop(); root.removeEventListener('keydown', onKey); root.textContent = ''; }, get presses() { return presses; }, get answers() { return answers; } };
}
