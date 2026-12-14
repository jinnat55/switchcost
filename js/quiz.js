// Turns quiz data into the step-by-step screens of the low-effort player.
// The player renders exactly these screens, so the model and the product cannot drift apart.
export function referenceAnswer(q) {
  const n = q.options.length;
  if (q.type === 'single') return [Math.floor((n - 1) / 2)];
  if (q.type === 'multi') return n > 1 ? [0, Math.floor(n / 2)] : [0];
  if (q.type === 'order') return q.options.map((_, i) => (i + 1) % n);
  return [];
}

export function buildScreen(q, index, state = {}) {
  const items = [];
  const push = (role, label, value) => items.push({ role, label, value, group: role === 'option' ? 'answers' : 'controls' });
  if (q.type === 'single' || q.type === 'multi') q.options.forEach((o, i) => push('option', o.text, i));
  if (q.type === 'order') {
    const chosen = state.order || [];
    q.options.forEach((o, i) => { if (!chosen.includes(i)) push('option', o.text, i); });
    if (chosen.length) push('undo', 'Undo last', null);
  }
  if (q.type === 'text') push('field', 'Your answer', null);
  if (q.type === 'multi' || q.type === 'text') push('next', 'Next question', null);
  if (index > 0) push('back', 'Back', null);
  return items;
}

export function reviewScreen(quiz) {
  return [
    { role: 'submit', label: 'Finish quiz', group: 'answers' },
    ...quiz.questions.map((q, i) => ({ role: 'change', label: `Change question ${i + 1}`, value: i, group: 'controls' })),
  ];
}

// Screens + actions for the reference attempt on the rebuilt quiz.
export function rebuiltTask(quiz, answers = quiz.questions.map(referenceAnswer)) {
  const screens = quiz.questions.map((q, qi) => {
    if (q.type === 'order') {
      // The list shrinks after each pick, so every pick is its own screen state.
      const picks = [];
      const order = [];
      for (const choice of answers[qi]) {
        const items = buildScreen(q, qi, { order: [...order] });
        picks.push({ items, actions: [{ type: 'activate', item: items.findIndex((it) => it.role === 'option' && it.value === choice) }] });
        order.push(choice);
      }
      return picks;
    }
    const items = buildScreen(q, qi);
    let actions;
    if (q.type === 'text') {
      actions = [{ type: 'type', item: 0, chars: q.expectedChars || 8 }, { type: 'activate', item: 1 }];
    } else {
      actions = answers[qi].map((v) => ({ type: 'activate', item: v }));
      if (q.type === 'multi') actions.push({ type: 'activate', item: items.findIndex((it) => it.role === 'next') });
    }
    return [{ items, actions }];
  }).flat();
  screens.push({ items: reviewScreen(quiz), actions: [{ type: 'activate', item: 0 }] });
  return screens;
}
