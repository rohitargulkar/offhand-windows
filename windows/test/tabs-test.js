// node windows/test/tabs-test.js    Closing tabs: does it say what really happened? In a made-up browser on a desktop that nobody sees (tabs.cs), and then what Claude hears about it. About 40 seconds.
'use strict';
require('./values.js');
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'); const D = fs.mkdtempSync(path.join(os.tmpdir(), 'offhand-tabs-')).replace(/\\/g, '/'), { load } = require('../server.js'); let ok = 0, bad = 0;
const check = (name, good, what) => { if (good) { ok++; console.log('ok    ' + name); } else { bad++; console.log('FAIL  ' + name + '\n        ' + (typeof what === 'string' ? what : JSON.stringify(what))); } };
const exe = require('../compile.js').helper(process.env.OFFHAND_STATE, path.join(__dirname, 'tabs.cs')), unit = spawnSync(exe, [D], { encoding: 'utf8', windowsHide: true, timeout: 60000 }), count = re => (unit.stdout.match(re) || []).length; process.stdout.write(unit.stdout.replace(/\r/g, '')); ok += count(/^ok /gm); bad += count(/^FAIL/gm); if (!count(/^ok /gm)) check('the checks run', false, unit.stderr || String(unit.status));

// What Claude hears, for each answer of the helper
const w = { app: 'Google Chrome', pid: 42, title: 'News', id: 7, at: [0, 0, 1920, 1200], min: false }; const say = (closed, titles) => {
  const run = fs.mkdtempSync(D + '/r').replace(/\\/g, '/'), look = { grid: [1], feed: true }; const ask = q => q.do === 'names' ? q.args[0] === 'tabs' ? { tabs: ['News', 'Chess', 'Otters'], selected: 'News' } : q.args[0] === 'closetabs' ? closed : { error: 'nothing' } : { screen: { w: 1920, h: 1200 }, state: { x: 500, y: 500, idle: 100, held: [] }, front: w, under: w, windows: { windows: [w] }, look: { error: 'no screen here' } }[q.do] || {};
  const r = load(ask, { HOME: D, OFFHAND_ELEMENTS: 'windows', OFFHAND_STOP_FILE: run + '/STOP', OFFHAND_LOG: run + '/log', OFFHAND_ASKED_FILE: run + '/asked', OFFHAND_STATE: D }).callTool({ name: 'close_tabs', arguments: { titles } }); return (r.isError ? 'ERROR ' : '') + r.content[0].text; };
let r = say({ closed: ['Chess'], left: [], noButton: [], tabs: ['News', 'Otters'] }, ['Chess']); check('Claude hears which one is closed, and what is open', /Done: closed "Chess"\./.test(r) && /Open now: "News", "Otters"\./.test(r), r);
r = say({ closed: [], left: ['Chess'], noButton: [], tabs: ['News', 'Chess', 'Otters'] }, ['Chess']); check('that one is still open, and why that may be', /No tab was closed\. Still open: "Chess"/.test(r) && !/Done/.test(r), r);
r = say({ error: 'whether "Chess" is closed can\'t be read' }, ['Chess']); check('and that it isn\'t certain, with the reason', /^ERROR.*isn't certain which tabs are closed \(whether "Chess" is closed can't be read\)/.test(r) && !/undefined/.test(r), r);
try { fs.rmSync(D, { recursive: true, force: true }); } catch (e) {} console.log(ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
