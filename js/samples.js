// Synthetic sample pages written for this project. No real school, student or LMS content.
const shell = (title, body) => `<!doctype html><html lang="en"><head><title>${title}</title><style>
body{font:15px/1.45 system-ui;margin:0;color:#222;background:#fff}header,footer{background:#eef0f4;padding:8px 14px}
nav a,footer a{margin-right:12px;display:inline-block}main{padding:8px 18px}fieldset{margin:12px 0;border:1px solid #bbb;border-radius:8px}
label{display:block;padding:2px 0}legend{font-weight:600}button,select{font:inherit;margin:3px 4px 3px 0}
.skip{position:absolute;left:-999px}.skip:focus{left:8px;top:8px;background:#fff;padding:6px}
li[draggable]{border:1px solid #888;border-radius:6px;padding:8px;margin:5px 0;cursor:grab}</style></head><body>${body}</body></html>`;

const header = `<a class="skip" href="#q">Skip to questions</a>
<header><nav aria-label="Site"><a href="#">Home</a><a href="#">Courses</a><a href="#">Calendar</a><a href="#">Grades</a><a href="#">Messages</a><a href="#">Library</a><a href="#">Help</a><a href="#">Account</a></nav></header>`;
const footer = `<footer><a href="#">Privacy</a><a href="#">Terms</a><a href="#">Accessibility</a><a href="#">Contact</a></footer>`;
const extras = '<button type="button">Flag question</button><button type="button">Clear my choice</button>';
const radios = (name, opts, correct) => opts.map((o, i) => `<label><input type="radio" name="${name}"${i === correct ? ' data-correct' : ''}> ${o}</label>`).join('');

export const SAMPLES = {
  biology: {
    name: 'Biology quiz page',
    note: '5 questions inside a typical course page with menus and per-question buttons.',
    html: shell('Photosynthesis check', `${header}<main id="q"><nav aria-label="Breadcrumb"><a href="#">Biology 1</a><a href="#">Unit 3</a><a href="#">Quiz</a></nav>
<h1>Photosynthesis check</h1><button type="button">Text size</button><button type="button">Read aloud</button><form>
<fieldset><legend>Where in a plant cell does photosynthesis happen?</legend>${radios('q1', ['Mitochondrion', 'Nucleus', 'Chloroplast', 'Ribosome'], 2)}${extras}</fieldset>
<fieldset><legend>Which gas do plants take in for photosynthesis?</legend><select aria-label="Which gas do plants take in for photosynthesis?"><option value="">Choose…</option><option value="o">Oxygen</option><option value="c" data-correct>Carbon dioxide</option><option value="n">Nitrogen</option><option value="h">Hydrogen</option></select>${extras}</fieldset>
<fieldset><legend>Plants release oxygen during photosynthesis.</legend>${radios('q3', ['True', 'False'], 0)}${extras}</fieldset>
<fieldset><legend>Which of these does photosynthesis need? Choose all that apply.</legend><label><input type="checkbox" data-correct> Light</label><label><input type="checkbox"> Soil</label><label><input type="checkbox" data-correct> Water</label><label><input type="checkbox"> Darkness</label>${extras}</fieldset>
<fieldset><legend>What sugar is mainly produced?</legend>${radios('q5', ['Lactose', 'Glucose', 'Maltose', 'Galactose'], 1)}${extras}</fieldset>
<button type="submit" data-submit>Submit quiz</button><button type="button">Save for later</button></form></main>${footer}`),
  },
  butterfly: {
    name: 'Drag-to-order activity',
    note: 'An ordering task that only works by dragging with a mouse or finger.',
    html: shell('Butterfly life cycle', `${header}<main id="q"><h1>Butterfly life cycle</h1><form>
<fieldset><legend>Drag the stages into order, starting with the egg.</legend><ul>
<li draggable="true">Chrysalis</li><li draggable="true">Egg</li><li draggable="true">Adult butterfly</li><li draggable="true">Caterpillar</li></ul></fieldset>
<fieldset><legend>Which stage does most of the eating?</legend>${radios('b2', ['Egg', 'Caterpillar', 'Chrysalis'], 1)}</fieldset>
<button type="submit" data-submit>Submit</button></form></main>${footer}`),
  },
};
