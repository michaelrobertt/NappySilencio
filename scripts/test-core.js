/* Testes do núcleo puro (classificação, planejador, timecode).
 *
 *   node scripts/test-core.js
 */
var path = require('path');
var fs = require('fs');
var vm = require('vm');

var file = path.join(__dirname, '..', 'js', 'core.js');
var sandbox = { window: {}, console: console, module: undefined };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
var core = sandbox.window.NappyCore;

var failures = 0;
function check(name, ok, extra) {
  if (ok) { console.log('  ok   ' + name); }
  else { failures++; console.log('  FAIL ' + name + (extra === undefined ? '' : ' -> ' + JSON.stringify(extra))); }
}

console.log('timecode e duração');
check('timecode 0 s', core.timecode(0, 30) === '00:00:00:00', core.timecode(0, 30));
check('timecode 12.5 s a 30 fps', core.timecode(12.5, 30) === '00:00:12:15', core.timecode(12.5, 30));
check('duração curta', core.duration(6.334) === '6.33 s', core.duration(6.334));

console.log('limiar efetivo');
check('-40 dB na sensibilidade 5', core.effectiveThreshold(-40, 5) === -40, core.effectiveThreshold(-40, 5));
check('sensibilidade 1 fica mais baixa', core.effectiveThreshold(-40, 1) < -40);
check('sensibilidade 10 fica mais alta', core.effectiveThreshold(-40, 10) > -40);

console.log('mergeIntervals');
var merged = core.mergeIntervals([{ start: 0, end: 1 }, { start: 0.9, end: 2 }, { start: 5, end: 6 }], 0);
check('intervalos que se tocam viram um só', merged.length === 2, merged);
var merged2 = core.mergeIntervals([{ start: 0, end: 1 }, { start: 1.5, end: 2 }], 0.6);
check('tolerância junta vizinhos', merged2.length === 1, merged2);

console.log('planejador');
function slice(start, label) { return { start: start, end: start + 0.5, label: label }; }
var rec = [];
var t = 0;
// 10 s de som, 2 s de silêncio, 10 s de som, com um único quadro de som no meio do silêncio.
for (t = 0; t < 10; t += 0.5) { rec.push(slice(t, 'fala')); }
for (t = 10; t < 12; t += 0.5) { rec.push(slice(t, 'silencio')); }
for (t = 12; t < 22; t += 0.5) { rec.push(slice(t, 'fala')); }
var out = core.plan({ duration: 22, fps: 30, minSilence: 1, padding: 0.15, recognition: rec, mode: 'auto' });
check('corta a pausa longa', out.stats.count === 1, out.stats);
check('remove os 2 s de silêncio', Math.abs(out.stats.removed - 2) < 0.6, out.stats.removed);
check('sobra o resto da sequência', Math.abs(out.stats.remaining - (22 - out.stats.removed)) < 0.01);

var quiet = [];
for (t = 0; t < 10; t += 0.5) { quiet.push(slice(t, 'silencio')); }
// 2 s totalmente silenciosos: abaixo do mínimo de 3 s, nada é cortado.
var short = quiet.slice(0, 4);
var none = core.plan({ duration: 2, fps: 30, minSilence: 3, padding: 0.15, recognition: short, mode: 'auto' });
check('silêncio menor que o mínimo não é cortado', none.stats.count === 0, none.stats);

// Um único trecho de som no meio do silêncio quebra a pausa em duas.
var broken = quiet.slice(0, 8);
broken[4] = { start: 2, end: 2.5, label: 'fala' };
var split = core.plan({ duration: 4, fps: 30, minSilence: 3, padding: 0.15, recognition: broken, mode: 'auto' });
check('som no meio impede o corte', split.stats.count === 0, split.stats);

console.log('');
if (failures) { console.log(failures + ' teste(s) falhando'); process.exit(1); }
console.log('todos os testes passaram');