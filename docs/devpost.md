# Devpost text

**Name:** SwitchCost
**Tagline:** Accessible is not the same as easy: count the presses a quiz asks for, then ask for fewer.

## Inspiration
A learner wants to finish a short quiz, but every menu, button and drop-down gets in the way when you move through a page with a keyboard or a switch. Checkers say whether something can be operated. We wanted to know what it costs.

## Who it is for
Students who answer with a keyboard or one or two switches (for example because of a motor disability), and the teachers and accessibility staff who build their quizzes. The barrier it removes: the extra effort and time a quiz page costs these students, which accessibility checkers do not measure.

## What it does
SwitchCost measures a quiz page for keyboard, two-switch, one-switch auto-scan and one-switch group-scan use. It shows the presses and time, flags tasks that cannot be done without a mouse, ranks page edits by presses saved, and downloads a one-file version of the same quiz that needs far less. On our invented five-question sample, two switches go from 43 presses to 21.

## Before and after
Invented five-question biology quiz page, two switches: **43 presses** on the original page, **21 presses** in the SwitchCost version (same questions, same answer options). With one switch on auto scan: 41 s of waiting becomes 16 s. The drag-to-order sample cannot be finished at all without a mouse; its SwitchCost version can (16 presses with two switches).

## How we built it
Plain HTML, CSS and JavaScript, fully in the browser, with no server and no AI calls. A pure cost model, a page reader, a small switch scanner and a player that renders exactly the screens the model counts.

## Challenges
Making the comparison fair. The original page gets credit for its skip link and scanning continues from the last selection. Group scan turned out one press worse in the new version, and we show that.

## What we are proud of
Sixteen end-to-end runs where real key presses match the predicted count exactly. Wording that cannot be carried over is listed, never silently dropped.

## What we learned
Fewer presses and less waiting are different goals. With one-switch auto scan the press count barely moves while waiting falls from 41 s to 16 s.

## What is next
Testing with switch users and their teachers, their real scan settings, and support for more question types.

## Built with
HTML, CSS, JavaScript (ES modules, no framework, no dependencies), Node.js test runner, Playwright + Chromium (end-to-end tests), ffmpeg and Kokoro TTS (demo video only).

## Limitations
- Press and time figures are model estimates checked against real key presses in automated tests; they are not timings from switch users yet.
- Reads ordinary HTML forms: radio groups, checkbox groups, drop-downs, text boxes and draggable lists. Custom widgets, tables, formulas and media are reported as unsupported and no new version is offered.
- A pasted page is read without its external stylesheets and scripts.
- Typing on an on-screen keyboard is not counted.
- The downloaded quiz keeps answers on the device; it is for practice and self-checks, not graded exams.

## Try it
No install: open https://jinnat55.github.io/switchcost/ , or run `python3 -m http.server 8765` in the repo and open http://localhost:8765. Tests: `node --test` (9 unit tests) and `python3 tests/e2e.py` (16 end-to-end runs).

## Screenshots
`docs/screens/1-before-after.png`, `2-costs-and-fixes.png`, `3-switch-player.png`, `4-blocked-task.png`.

## Judge walkthrough
1. Open the app. The biology sample is already measured.
2. Press **Try the SwitchCost version** and answer with Space (move) and Enter (select).
3. Choose **Drag-to-order activity** to see a task that cannot be done without dragging.

## Credits and disclosure
New project built during the hackathon. AI assistance (Claude) was used for research, code, tests and video. Narration is a synthetic voice (Kokoro). Sample data is invented.
