# SwitchCost

**Accessible is not the same as easy.** SwitchCost counts how many key or switch presses a quiz asks of a student, shows where the effort goes, and builds a version of the same quiz that asks for much less.

**Live demo:** https://jinnat55.github.io/switchcost/

![Original page 43 presses, SwitchCost version 21](docs/screens/1-before-after.png)

## The barrier
A learner wants to finish a short quiz, but every menu link, flag button and drop-down stands between them and the next answer. A mouse user jumps straight to the answer. A keyboard or switch user has to step through everything on the way. A page can pass an accessibility checker and still cost them far more effort.

## What it does
1. **Measure** a quiz page (two invented samples included, or your own saved HTML) for four access methods: keyboard, two switches, one switch with auto scan, one switch with group scan.
2. **Point out** what blocks or slows: drag-only tasks, controls that only respond to a mouse, and the page edits that would save the most.
3. **Try it**: answer the original or the new version with the chosen method and watch a live counter.
4. **Download** the new quiz as one offline HTML file, already set to the student's method, with no time limit.

## Results on the sample biology quiz
| Method | Original page | SwitchCost version |
| --- | --- | --- |
| Keyboard only | 34 presses | 21 presses |
| Two switches | 43 presses | 21 presses |
| One switch, auto scan (1.2 s) | 9 presses, 41 s | 8 presses, 16 s |
| One switch, group scan (1.2 s) | 15 presses, 79 s | 16 presses, 26 s |

Group scan costs one press *more* in the new version, while waiting drops by two thirds. The sample page is invented; your page will give different numbers.

## Run it
No build step and no dependencies.

```bash
python3 -m http.server 8765      # then open http://localhost:8765
```

## Test it
```bash
node --test                      # cost model and quiz screens
pip install playwright && playwright install chromium
python3 tests/e2e.py             # with the server above running
```
`tests/e2e.py` drives the real app with automated key presses (Playwright, not people), for both samples, both versions and all four methods (16 runs), and requires the on-screen counter to equal the model's prediction.

## How it works
| File | Job |
| --- | --- |
| `js/extract.js` | Reads a rendered page: focus order, scan items, questions, barriers, wording left behind |
| `js/model.js` | Pure cost model for the four access methods |
| `js/quiz.js` | Screens of the low-effort quiz; the player renders exactly what the model counts |
| `js/scanner.js`, `js/player.js` | Switch scanning and the quiz player, also embedded in the download |
| `js/export.js` | Writes the single-file quiz |
| `js/sanitize.js` | Pasted pages render with no scripts, network requests or navigation |

Assumptions behind the numbers are listed in the app under "How these numbers are worked out". Where there was a choice, the model favours the original page: it uses the page's skip link, and scanning carries on from the last selection instead of restarting.

## Limits
- The numbers are model estimates. They have **not** been validated with switch users yet, and are not timings from real people.
- It reads ordinary HTML forms (radio groups, checkbox groups, drop-downs, text boxes, draggable lists). Pages with custom widgets, tables, formulas or media are reported as unsupported, and no new version is offered.
- External stylesheets and scripts of a pasted page are not applied.
- Typing on an on-screen keyboard is not counted.
- The downloaded quiz records and marks answers on the device only. It suits practice and self-checks, not graded exams.

## Credits
Built for AccessED Hacks with AI assistance (Claude) for research, code, tests and the demo video. The video narration is a synthetic voice (Kokoro TTS). All sample content is invented. MIT licence.

## Reading options and report

Before downloading the new quiz you can set text size (normal, large, extra large), high contrast, and "read each question aloud". These are applied before the first press, so they add no presses. The same file also has them in its start screen. "Copy a short report" puts a plain-text summary (all four methods, barriers, best edits) on the clipboard for a teacher. Tests: `python3 tests/features.py` (server on port 8765).
