// Waiting after a step (still.js), with a window that changes as real ones do, on a desktop that nobody sees: does it wait as long as something is coming, and is the picture for Claude always the last one?
//   node windows/test/still-test.js      about 45 seconds. Nothing is looked at, moved or clicked
'use strict';
require('./values.js');
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), pipe = require('../pipe.js'), { helper } = require('../compile.js'), { load } = require('../server.js');
let ok = 0, bad = 0; const check = (name, good, what) => { if (good) { ok++; console.log('ok    ' + name); } else { bad++; console.log('FAIL  ' + name + (what === undefined ? '' : '\n        ' + String(what).replace(/\n/g, ' / ').slice(0, 400))); } };
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'offhand-still-')).replace(/\\/g, '/'), name = 'offhand-still-' + process.pid, child = spawn(helper(process.env.OFFHAND_STATE, path.join(__dirname, 'still.cs')), [name], { stdio: 'inherit', windowsHide: true }), raw = pipe.connect(name, 15000);
process.on('exit', () => { child.kill(); fs.rmSync(D, { recursive: true, force: true }); });
let last = null, did = {}, odd = null; const ask = q => { const own = odd && odd(q); if (own) return own; did[q.do] = (did[q.do] || 0) + 1; const r = raw(q); if (q.do === 'look') last = r; return r; };
function hands() { // a server of its own, as each task has one
  const run = fs.mkdtempSync(D + '/run-'); return Object.assign(load(ask, { HOME: D, OFFHAND_ELEMENTS: 'windows', OFFHAND_STOP_FILE: run + '/STOP', OFFHAND_LOG: run + '/log', OFFHAND_ASKED_FILE: run + '/asked', OFFHAND_STATE: D, OFFHAND_NO_VOICE: '1' },
    'CFG.test = { wait: function (kind, there) { settle(SETTLE[kind], there); }, page: function (url, was) { settlePage(url, was); }, begin: function (plan) { planning = plan || ""; justBefore = null; lastLook = glance(true); forget(); }, picture: function () { return capture(null, 1280, 800); } };').CFG.test, { stop: run + '/STOP' });
}
let h = hands();
// Things that come. at: ms after the step. A box is big enough to count (more than 4 squares of the look)
const box = (at, i, fade) => ['', at, 40 + i % 4 * 210, 40 + Math.floor(i / 4) * 230, 200, 200, ['#3366cc', '#cc3333', '#339944', '#aa7722'][i % 4], fade || 0].join(), turns = (at, size) => ['spin', at, 40, 500, size, size, '#3366cc', 0].join(), tab = at => ['spin', at, 60, 8, 16, 16, '#3366cc', 0].join(), says = (at, what) => [what, at, 0, 0, 1, 1, '#000000', 0].join(), caret = at => ['caret', at, 700, 600, 2, 20, '#000000', 0].join();
// Does the step, waits, takes the picture. all: had everything come when it stopped waiting? same: is it the picture of the last look, to the last dot? soon: was it made ahead?
function step(what, o) {
  o = Object.assign({ kind: 'click' }, o); raw({ do: 'play', what: '', look: 0, ask: 60, web: false, stop: '' }); pipe.sleep(40); odd = null; h.begin(o.plan); did = {}; odd = o.odd || null; raw({ do: 'play', what: what.join(';'), look: 35, ask: 60, web: !!(o.web || o.kind === 'page'), stop: h.stop });
  const t = Date.now(); if (o.kind === 'page') h.page('https://after.example/', 'https://before.example/'); else h.wait(o.kind, o.there); const ms = Date.now() - t, seen = last.seen, id = last.id, p0 = Date.now(), data = h.picture(), took = Date.now() - p0; odd = null;
  const again = raw({ do: 'picture', id: last.id, w: 1280, h: 800 }).data, n = what.filter(w => w[0] === ',').length, r = { ms, all: seen === n, same: data === again && last.id === id, soon: took < 25, took, ahead: did.ahead || 0, asked: raw({ do: 'asked' }).questions }; if (!r.same) wrong.push(what.join(';').slice(0, 80)); return r;
}
const wrong = [], show = r => JSON.stringify(r);
step([box(20, 0)]);                                       // the first one builds everything

let r = step([box(20, 0)]); check('a click that shows its result at once: over after ' + r.ms + ' ms, and the picture is there in ' + r.took + ' ms', r.all && r.same && r.soon && r.ms > 300 && r.ms < 520, show(r));
for (const at of [100, 200, 300]) { r = step([box(20, 0), box(at, 1)]); check('something more comes after ' + at + ' ms: it is waited for (' + r.ms + ' ms)', r.all && r.same && r.ms >= at + 200, show(r)); }
for (const at of [100, 300, 600, 800]) { r = step([box(at, 0)]); check('nothing at all happens at first, and then after ' + at + ' ms (' + r.ms + ' ms)', r.all && r.same, show(r)); }
r = step([box(1100, 0)]); check('a click after which nothing happens is given 0.9 seconds, as before (' + r.ms + ' ms)', !r.all && r.ms >= 900 && r.ms < 1100, show(r));
r = step([box(0, 0), box(150, 1), box(300, 2), box(450, 3), box(600, 4), box(780, 5)]); check('in stages: until the last one is there (' + r.ms + ' ms)', r.all && r.same && r.ms >= 980, show(r));
r = step([box(20, 0, 250)]); check('a menu that fades in for 0.25 seconds: until it is all there (' + r.ms + ' ms)', r.all && r.same && r.ms >= 450, show(r));
r = step([box(150, 0, 300)]); check('the same, but late (' + r.ms + ' ms)', r.all && r.same && r.ms >= 630, show(r));
r = step([box(10, 1), turns(10, 260)]); check('what never holds still doesn\'t hold it up for ever: 1.5 seconds, as before (' + r.ms + ' ms)', r.all && r.same && r.ms >= 1450 && r.ms < 1800, show(r));
r = step([box(10, 1), turns(10, 16)]); check('something tiny that turns doesn\'t hold it up, and the picture is the newest one (' + r.ms + ' ms)', r.all && r.same && r.ms < 520, show(r));
r = step([box(20, 0), caret(-230)]); check('a cursor that blinks during the proof doesn\'t either, and is in the picture as it was at the end', r.all && r.same && r.ms < 520, show(r));
for (const at of [150, 250]) { r = step([box(20, 0), [box(at, 1).replace('200,200', '30,14')].join()]); check('a small thing that comes after ' + at + ' ms, when the picture is already being made, is in the picture', r.all && r.same, show(r)); }
r = step([box(20, 0), box(200, 1)], { kind: 'key' }); check('after a key', r.all && r.same && r.ms >= 400, show(r)); r = step([box(10, 0), box(100, 1)], { kind: 'type' }); check('after typing', r.all && r.same && r.ms >= 250, show(r));

// ---- a browser: is it still loading?
r = step([box(20, 0)], { web: true }); check('a click on a page that loads nothing: asked once, and at the end (' + r.ms + ' ms)', r.all && r.same && r.soon && r.asked === 1 && r.ms < 580, show(r));
for (const at of [30, 100, 200, 300]) { r = step([box(20, 0), says(at, 'loading'), tab(at), box(1000, 1), says(1050, 'loaded')], { web: true }); check('a page that begins to load after ' + at + ' ms, with only a tiny sign in its tab: until it is there (' + r.ms + ' ms)', r.all && r.same && r.ms >= 1050, show(r)); }
r = step([says(30, 'loading'), box(1000, 0), says(1400, 'loaded'), box(1500, 1)], { web: true }); check('one that comes in two parts, the first after 1 second (' + r.ms + ' ms)', r.all && r.same && r.ms >= 1500, show(r));
r = step([box(20, 0)]); check('in any other app, nobody asks for a page', r.asked === 0, show(r));
for (const at of [400, 1000, 1500]) { r = step([says(0, 'loading'), box(80, 0), box(at, 1), box(at + 100, 2), says(at + 120, 'loaded')], { kind: 'page' }); check('a new page that is empty at first and there after ' + (at + 120) + ' ms (' + r.ms + ' ms)', r.all && r.same && r.ms >= at + 120, show(r)); }

// ---- an app that is being opened, the steps of a plan, and what can go wrong
{ let t0 = 0; const there = () => Date.now() - t0 > 1000; there.active = 42; there.starts = true; t0 = Date.now(); r = step([box(1050, 0), box(1200, 1)], { kind: 'app', there }); check('an app whose window comes after a second (' + r.ms + ' ms)', r.all && r.same && r.ms >= 1400, show(r)); }
r = step([box(20, 0), box(100, 1)], { kind: 'open', plan: 'between' }); check('between the steps of a plan, no picture is made', r.all && r.ahead === 0 && r.ms >= 300, show(r));
r = step([box(20, 0), box(100, 1)], { odd: q => q.do === 'ahead' ? { error: 'unknown' } : null }); check('a helper that doesn\'t know this: as before', r.all && r.same && !r.soon, show(r));
{ let n = 0; r = step([box(20, 0), box(150, 1)], { odd: q => q.do === 'look' && (++n === 2 || n === 4) ? { error: 'no picture' } : null }); check('looks that fail are no proof (' + r.ms + ' ms)', r.all && r.same && r.ms >= 350, show(r)); }
r = step([says(150, 'stop'), turns(0, 260)]); check('a stop ends the waiting at once (' + (r.ms - 150) + ' ms)', r.ms < 300, show(r)); h = hands();
check('Claude\'s picture was always that of the last look, to the last dot', !wrong.length, wrong.join(' | '));
console.log('\n' + ok + ' of ' + (ok + bad) + ' checks passed'); process.exit(bad ? 1 : 0);
