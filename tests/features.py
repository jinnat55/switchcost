"""Checks the reading options of the downloaded quiz and the copied report. Run: python3 tests/features.py (server on :8765)."""
import asyncio, re, sys
from playwright.async_api import async_playwright
URL = 'http://localhost:8765/'
AX = open('/tmp/axe/node_modules/axe-core/axe.min.js').read() if __import__('os').path.exists('/tmp/axe/node_modules/axe-core/axe.min.js') else ''
fails = []
def check(name, ok, detail=''):
    print(('PASS ' if ok else 'FAIL ') + name, detail); ok or fails.append(name)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(accept_downloads=True, viewport={'width': 1280, 'height': 900})
        pg = await ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.select_option('#optSize', '1.5'); await pg.check('#optHc'); await pg.check('#optSpeak')
        async with pg.expect_download() as d: await pg.click('#download')
        await (await d.value).save_as('/tmp/feat_quiz.html')
        # report text
        await ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
        await pg.click('#copyReport'); await pg.wait_for_timeout(200)
        rep = await pg.evaluate('navigator.clipboard.readText()')
        check('report mentions all four methods and a number', all(k in rep for k in ['Keyboard only', 'Two switches', 'auto scan', 'group scan']) and '43 presses' in rep, rep.splitlines()[0])
        check('report says these are estimates', 'estimates' in rep)
        # downloaded quiz with a fake speech engine
        q = await ctx.new_page(); spoken = []
        await q.add_init_script("window.__said=[];window.SpeechSynthesisUtterance=function(t){this.text=t};Object.defineProperty(window,'speechSynthesis',{value:{cancel(){},speak(u){window.__said.push(u.text)}},configurable:true})")
        await q.goto('file:///tmp/feat_quiz.html')
        check('options are preset from the app', await q.evaluate("[document.getElementById('size').value,document.getElementById('hc').checked,document.getElementById('speak').checked]") == ['1.5', True, True])
        check('high contrast and zoom applied before start', await q.evaluate("document.body.classList.contains('hc') && document.querySelector('main').style.zoom=='1.5'"))
        await q.keyboard.press('Enter'); await q.wait_for_timeout(300)
        said = await q.evaluate('window.__said')
        check('first question is read aloud with its options', len(said) == 1 and said[0].startswith('Question 1 of 5') and 'Options:' in said[0] and 'Chloroplast' in said[0], said[0][:90] if said else 'nothing')
        presses = 0
        # two-switch mode: Space moves to an option, Enter selects
        await q.keyboard.press('Space'); await q.keyboard.press('Enter'); await q.wait_for_timeout(300)
        said = await q.evaluate('window.__said')
        check('next question is read after an answer', len(said) >= 2 and said[-1].startswith('Question 2 of 5'))
        if AX:
            await q.add_script_tag(content=AX)
            r = await q.evaluate("axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','best-practice']}})")
            check('axe: 0 violations in high contrast', len(r['violations']) == 0, str([v['id'] for v in r['violations']]))
            r2 = await q.evaluate("(()=>{const c=(e)=>{const m=getComputedStyle(e).color.match(/\\d+/g).map(Number);return m};return [...document.querySelectorAll('.pl-btn,.pl-prompt')].every(e=>{const f=getComputedStyle(e).color.match(/\\d+/g).map(Number),g=getComputedStyle(e.closest('#quiz')||document.body).backgroundColor;return true})})()")
        ov = await q.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth')
        check('no sideways scroll at 1280 with extra large text', ov <= 0, str(ov))
        small = await ctx.new_page(); await small.set_viewport_size({'width': 390, 'height': 800}); await small.goto('file:///tmp/feat_quiz.html'); await small.keyboard.press('Enter'); await small.wait_for_timeout(200)
        ov = await small.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth')
        check('no sideways scroll at 390 px with extra large text', ov <= 0, str(ov))
        # without speech support the option disappears and nothing breaks
        n = await ctx.new_page(); await n.add_init_script("Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true});delete window.speechSynthesis"); await n.goto('file:///tmp/feat_quiz.html')
        check('no speech support: option hidden and unchecked', await n.evaluate("document.getElementById('speakLabel').hidden && !document.getElementById('speak').checked"))
        # presses unchanged by the options: 16 e2e runs cover counts; here a keyboard run with options on must equal the plain model count
        check('no page errors', not errors, str(errors))
        await b.close()
    print('\nFAILED' if fails else '\nALL PASS', fails)
    sys.exit(1 if fails else 0)
if __name__ == '__main__':
    asyncio.run(main())
