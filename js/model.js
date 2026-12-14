// Pure cost model: how many switch/key presses, and how long, a task takes.
// A task is a list of screens. Each screen = {items:[{group}], stops:[...], actions:[...]}.
//   items   = what a switch scanner visits (every radio button separately)
//   actions = {type:'activate', item} | {type:'select', item, k} | {type:'type', item, chars}
//             | {type:'blocked', reason}
export const METHODS = {
  keyboard: { name: 'Keyboard only', hint: 'Tab, arrow keys, Space', headline: 'presses' },
  step2: { name: 'Two switches', hint: 'one moves, one selects', headline: 'presses' },
  auto1: { name: 'One switch, auto scan', hint: 'highlight moves by itself', headline: 'seconds' },
  group1: { name: 'One switch, group scan', hint: 'pick a region, then an item', headline: 'seconds' },
};

// Keyboard: a radio group is one Tab stop; arrows move (and select) inside it.
export function toStops(items) {
  const stops = [], map = [];
  const seen = new Map();
  items.forEach((it, i) => {
    if (it.radio != null) {
      if (!seen.has(it.radio)) { seen.set(it.radio, { stop: stops.length, first: i }); stops.push(it); }
      const s = seen.get(it.radio);
      map[i] = { stop: s.stop, offset: i - s.first };
    } else {
      map[i] = { stop: stops.length, offset: 0 };
      stops.push(it);
    }
  });
  return { stops, map };
}

const forward = (from, to, n) => (from < 0 ? to - from : (to - from + n) % n);

function groupPosition(items, index) {
  const groups = [];
  for (const it of items) if (!groups.includes(it.group)) groups.push(it.group);
  const g = items[index].group;
  const within = items.slice(0, index).filter((it) => it.group === g).length;
  return { g: groups.indexOf(g), i: within };
}

export function simulate(screens, method, { secondsPerPress = 1, scanInterval = 1 } = {}) {
  let presses = 0, seconds = 0, uncountedChars = 0;
  const blocked = [], perScreen = [];
  for (const screen of screens) {
    const before = { presses, seconds };
    const { stops, map } = toStops(screen.items);
    let pos = -1;
    // Be fair to the original page: use its "skip to content" link whenever that is cheaper.
    const skip = screen.skip;
    const first = screen.actions.find((a) => a.type !== 'blocked');
    if (skip && first && method !== 'group1' && first.item >= skip.to) {
      const at = method === 'keyboard' ? map[skip.item].stop : skip.item;
      const to = method === 'keyboard' ? map[skip.to].stop : skip.to;
      const goal = method === 'keyboard' ? map[first.item].stop : first.item;
      const viaSkip = (at + 1) + 1 + (goal - to + 1);
      if (viaSkip < goal + 1) {
        const move = at + 1;
        if (method === 'auto1') { presses += 1; seconds += move * scanInterval; }
        else { presses += move + 1; seconds += (move + 1) * secondsPerPress; }
        pos = to - 1;
      }
    }
    for (const a of screen.actions) {
      if (a.type === 'blocked') { blocked.push(a.reason); continue; }
      if (method === 'keyboard') {
        const { stop, offset } = map[a.item];
        const same = stop === pos;
        let p = same ? 0 : forward(pos, stop, stops.length);
        if (a.type === 'activate') {
          if (screen.items[a.item].radio != null) p += offset === 0 ? 1 : offset;
          else p += 1;
        } else if (a.type === 'select') p += a.k;
        else p += a.chars;
        presses += p;
        seconds += p * secondsPerPress;
        pos = stop;
        continue;
      }
      // switch methods
      if (a.type === 'type') uncountedChars += a.chars; // on-screen keyboard not modelled
      if (method === 'group1') {
        const { g, i } = groupPosition(screen.items, a.item);
        let p = 2, steps = g + 1 + i + 1;
        if (a.type === 'select') { p += 1; steps += a.k; }
        presses += p;
        seconds += steps * scanInterval;
      } else {
        const d = forward(pos, a.item, screen.items.length);
        const menuMoves = a.type === 'select' ? a.k : 0;
        const selects = a.type === 'select' ? 2 : 1;
        if (method === 'step2') {
          const p = d + menuMoves + selects;
          presses += p;
          seconds += p * secondsPerPress;
        } else {
          presses += selects;
          seconds += (d + menuMoves) * scanInterval;
        }
      }
      pos = a.item;
    }
    perScreen.push({ presses: presses - before.presses, seconds: seconds - before.seconds });
  }
  return { presses, seconds: Math.round(seconds * 10) / 10, blocked, uncountedChars, perScreen };
}
