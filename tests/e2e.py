"""Drives the real app with real key presses and checks every counter against the model.

Run:  python3 -m http.server 8765  (from the repo root)  then  python3 tests/e2e.py
"""
import asyncio
import json
import sys
from playwright.async_api import async_playwright

URL = 'http://localhost:8765/'
SAMPLES = {'biology': 'Biology quiz page', 'butterfly': 'Drag-to-order activity'}
INTERVAL = 0.4

PLAN = """async ([which, method]) => {
  const { extract } = await import('/js/extract.js');
  const { simulate } = await import('/js/model.js');
  const { rebuiltTask } = await import('/js/quiz.js');
  const page = extract(document.getElementById('frame').contentDocument);
  const screens = which === 'new' ? rebuiltTask(page.quiz) : page.screens;
  const skip = screens[0].skip;
  return {
    predicted: simulate(screens, method).presses,
    screens: screens.map((s) => ({ actions: s.actions.filter((a) => a.type !== 'blocked'), skip: s.skip || null,
      radio: s.items.map((i) => i.radio != null) })),
  };
}"""

# Is scan item / focusable number i the current one?
AT = """([which, i, how, opt]) => {
  const doc = which === 'new' ? document : document.getElementById('frame').contentDocument;
  const els = which === 'new' ? [...document.querySelectorAll('#player .pl-items > *')]
    : window.__items;
  const el = els[i];
  if (how === 'focus') return doc.activeElement === el;
  if (how === 'menu') return doc.querySelectorAll('.sc-menu div')[opt]?.hasAttribute('data-scan');
  return (el.closest('label') || el).hasAttribute('data-scan');
}"""

GROUP_AT = """([which, i]) => {
  const doc = which === 'new' ? document : document.getElementById('frame').contentDocument;
  const els = which === 'new' ? [...document.querySelectorAll('#player .pl-items > *')] : window.__items;
  return (els[i].closest('label') || els[i]).hasAttribute('data-scan');
}"""


async def press_until(page, check, key):
    for _ in range(200):
        if await check():
            return
        await page.keyboard.press(key)
    raise AssertionError('never reached the target')


async def wait_for(check, what):
    for _ in range(1500):
        if await check():
            return
        await asyncio.sleep(0.02)
    raise AssertionError('timed out waiting for ' + what)


async def run(page, sample, which, method):
    await page.goto(URL)
    await page.click(f'.sample:has-text("{SAMPLES[sample]}")')
    await page.fill('#scan', str(INTERVAL))
    await page.click(f'label.method:has(input[value="{method}"])')
    plan = await page.evaluate(PLAN, [which, method])
    await page.click('#tryNew' if which == 'new' else '#tryOld')
    await page.wait_for_timeout(150)
    if which == 'old':
        await page.evaluate("""async () => {
          const { extract } = await import('/js/extract.js');
          window.__items = extract(document.getElementById('frame').contentDocument).items.map((i) => i.el);
        }""")

    for screen in plan['screens']:
        await page.wait_for_timeout(30)
        actions = list(screen['actions'])
        skip = screen['skip']
        if skip and method != 'group1':
            actions.insert(0, {'type': 'activate', 'item': skip['item']})
        for a in actions:
            i = a['item']
            at = lambda i=i, how='focus', opt=0: page.evaluate(AT, [which, i, how, opt])
            if method == 'keyboard':
                if screen['radio'][i]:
                    # Tab to the group, then arrows.
                    first = i
                    while first > 0 and screen['radio'][first - 1] and await page.evaluate(
                            "([a, b]) => window.__items[a].name === window.__items[b].name", [first - 1, i]):
                        first -= 1
                    await press_until(page, lambda: at(first, 'focus'), 'Tab')
                    if i == first:
                        await page.keyboard.press(' ')
                    else:
                        for _ in range(i - first):
                            await page.keyboard.press('ArrowDown')
                else:
                    await press_until(page, lambda: at(i, 'focus'), 'Tab')
                    if a['type'] == 'select':
                        for _ in range(a['k']):
                            await page.keyboard.press('ArrowDown')
                    else:
                        is_link = which == 'old' and await page.evaluate('(i) => window.__items[i].tagName === "A"', i)
                        await page.keyboard.press('Enter' if is_link else ' ')
            elif method == 'step2':
                await press_until(page, lambda: at(i, 'scan'), ' ')
                await page.keyboard.press('Enter')
                if a['type'] == 'select':
                    await press_until(page, lambda: at(i, 'menu', a['k']), ' ')
                    await page.keyboard.press('Enter')
            elif method == 'auto1':
                await wait_for(lambda: at(i, 'scan'), f'item {i}')
                await page.keyboard.press(' ')
                if a['type'] == 'select':
                    await wait_for(lambda: at(i, 'menu', a['k']), 'menu option')
                    await page.keyboard.press(' ')
            else:  # group1: first the region that holds the item, then the item
                await wait_for(lambda: page.evaluate(GROUP_AT, [which, i]), 'region')
                await page.keyboard.press(' ')
                await wait_for(lambda: at(i, 'scan'), f'item {i} in region')
                await page.keyboard.press(' ')
                if a['type'] == 'select':
                    await wait_for(lambda: at(i, 'menu', a['k']), 'menu option')
                    await page.keyboard.press(' ')
            await page.wait_for_timeout(10)

    await page.wait_for_timeout(250)
    counted = int((await page.inner_text('#counter')).split()[0])
    status = await page.inner_text('#tryStatus')
    return plan['predicted'], counted, status


async def main():
    failures = 0
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width': 1280, 'height': 900})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        only = sys.argv[1:]
        cases = [(s, w, m) for s in SAMPLES for w in ('old', 'new') for m in ('keyboard', 'step2', 'auto1', 'group1')]
        for sample, which, method in cases:
            name = f'{sample:9} {which:3} {method:8}'
            if only and not all(o in name for o in only):
                continue
            try:
                predicted, counted, status = await asyncio.wait_for(run(page, sample, which, method), 150)
                finished = 'Submitted' in status or 'Finished' in status
                ok = predicted == counted and finished
                print(f'{"PASS" if ok else "FAIL"} {name} model={predicted} real={counted} | {status}', flush=True)
                failures += not ok
            except Exception as e:  # report and carry on
                print(f'FAIL {name} {type(e).__name__}: {e}'[:300], flush=True)
                failures += 1
        if errors:
            print('page errors:', json.dumps(errors[:5]))
            failures += 1
        await browser.close()
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    asyncio.run(main())
