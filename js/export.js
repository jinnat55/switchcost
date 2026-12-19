// Writes the rebuilt quiz as one HTML file that works offline.
import { createScanner } from './scanner.js';
import { mountPlayer } from './player.js';
import { buildScreen, reviewScreen } from './quiz.js';

export const PLAYER_CSS = `
*{box-sizing:border-box}.pl{font:20px/1.5 system-ui,sans-serif;color:#14162b}
.pl-step{margin:0 0 4px;color:#4b4f6b;font-size:16px}.pl-prompt{font-size:26px;line-height:1.3;margin:0 0 16px}
.pl-prompt:focus{outline:none}.pl-hint{color:#4b4f6b}.pl-img{max-width:100%;border-radius:12px}
.pl-items{display:grid;gap:14px}.pl-btn,.pl-field{font:inherit;min-height:60px;padding:12px 20px;border-radius:14px;border:2px solid #14162b;background:#fff;color:#14162b;text-align:start;cursor:pointer;box-shadow:0 5px 0 #14162b}
.pl-btn:active{transform:translateY(3px);box-shadow:0 2px 0 #14162b}.pl-btn[aria-pressed="true"]{background:#14162b;color:#fff}
.pl-btn[aria-pressed="true"]::before{content:"✓ "}.pl-next,.pl-submit{background:#ffd9c7;font-weight:700}
.pl-back,.pl-undo,.pl-change{min-height:48px;font-size:16px;box-shadow:0 3px 0 #14162b}
.pl :focus-visible{outline:4px solid #b3400f;outline-offset:3px}.pl-review{padding-left:18px;font-size:16px}
.pl-ok{color:#17603a}.pl-no{color:#8a2b0b}
body.hc{background:#000;color:#fff}body.hc fieldset,body.hc #quiz:not(:empty){background:#000;border-color:#fff;color:#fff;box-shadow:none}
body.hc select{background:#000;color:#fff;border-color:#fff}body.hc .pl{color:#fff}body.hc .pl-step,body.hc .pl-hint{color:#e6e6e6}
body.hc .pl-btn,body.hc .pl-field{background:#000;color:#fff;border-color:#fff;box-shadow:0 5px 0 #fff}
body.hc .pl-btn[aria-pressed="true"]{background:#ffeb3b;color:#000;border-color:#ffeb3b}body.hc .pl-next,body.hc .pl-submit{background:#1a1a1a}
body.hc .pl :focus-visible,body.hc :focus-visible{outline-color:#ffeb3b}body.hc .pl-ok{color:#7dffb2}body.hc .pl-no{color:#ffb59e}`;

const safeJSON = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function exportQuiz(quiz, { mode = 'keyboard', interval = 1200, textSize = 1, contrast = false, speak = false } = {}) {
  const speeds = [...new Set([800, 1200, 2000, Math.round(interval)])].sort((a, b) => a - b);
  const option = (value, label, chosen) => `<option value="${value}"${value === chosen ? ' selected' : ''}>${label}</option>`;
  const methods = [['keyboard', 'Keyboard, mouse or touch'], ['step2', 'Two switches (Space moves, Enter selects)'],
    ['auto1', 'One switch, auto scan (Space or Enter)'], ['group1', 'One switch, group scan']];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(quiz.title)} (SwitchCost)</title>
<style>body{margin:0;min-height:100vh;background:radial-gradient(900px 420px at 80% -60px,#ffe0cd,transparent 70%),#f6f3ee;color:#14162b}main{max-width:680px;margin:0 auto;padding:32px 20px}
main>h1{display:flex;gap:12px;align-items:center}main>h1::before{content:"";flex:none;width:30px;height:25px;border-radius:8px;background:#ff6a2b;box-shadow:0 5px 0 #b3400f}
fieldset{border:1px solid #e2ddd4;border-radius:22px;background:#fff;padding:22px;margin:0 0 20px;font:18px system-ui;box-shadow:0 24px 40px -24px rgba(20,22,43,.35)}
legend{float:left;width:100%;font-weight:700;font-size:22px}p{clear:both}label{display:inline-block;margin:0 16px 8px 0}
select{font:inherit;min-height:46px;border:2px solid #14162b;border-radius:12px;padding:6px 10px;background:#fff;max-width:100%}
#quiz:not(:empty){background:#fff;border:1px solid #e2ddd4;border-radius:22px;padding:26px;box-shadow:0 24px 40px -24px rgba(20,22,43,.35)}${PLAYER_CSS}</style></head>
<body><main><h1 dir="auto" style="font:800 24px system-ui">${esc(quiz.title)}</h1>
<fieldset id="setup"><legend>How do you want to answer?</legend>
<p><label>Method <select id="mode">${methods.map(([v, l]) => option(v, l, mode)).join('')}</select></label>
<label>Scan interval <select id="speed">${speeds.map((ms) => option(ms, `${ms / 1000} seconds`, Math.round(interval))).join('')}</select></label></p>
<p><label>Text size <select id="size">${[['1', 'Normal'], ['1.25', 'Large'], ['1.5', 'Extra large']].map(([v, l]) => option(v, l, String(textSize))).join('')}</select></label>
<label><input type="checkbox" id="hc"${contrast ? ' checked' : ''}> High contrast</label>
<label id="speakLabel"><input type="checkbox" id="speak"${speak ? ' checked' : ''}> Read each question aloud (uses your browser's voice)</label></p>
<p>Already set up for you. Press Space, Enter or your switch to start.</p>
<button type="button" id="go" class="pl-btn" style="font:700 20px system-ui;width:100%;text-align:center;background:#ff6a2b">Start</button></fieldset>
<div id="quiz" class="pl"></div></main>
<script>
const QUIZ = ${safeJSON(quiz)};
${createScanner.toString()}
${mountPlayer.toString()}
${buildScreen.toString()}
${reviewScreen.toString()}
const $ = (id) => document.getElementById(id);
if (!('speechSynthesis' in window)) { $('speak').checked = false; $('speakLabel').hidden = true; }
const look = () => { document.body.classList.toggle('hc', $('hc').checked); document.querySelector('main').style.zoom = $('size').value; };
$('hc').addEventListener('change', look); $('size').addEventListener('change', look); look();
const say = (text) => { if (!$('speak').checked) return; speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); };
$('go').focus();
document.getElementById('go').addEventListener('click', (e) => {
  const mode = document.getElementById('mode').value;
  const interval = Number(document.getElementById('speed').value);
  document.getElementById('setup').hidden = true;
  e.target.blur();
  mountPlayer(document.getElementById('quiz'), QUIZ, { mode, interval, buildScreen, reviewScreen, createScanner, onScreen: say });
});
</script></body></html>`;
}
