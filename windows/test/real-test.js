// The real eyes and hands, in a window made for it (window.cs).   node windows/test/real-test.js
// It moves the real mouse and types for about 45 seconds, so only run it when nobody is working on this computer. It begins once the mouse and the keyboard have
// been quiet for 3 seconds, and holds still whenever somebody touches them. Hold Esc to stop it.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process'), pipe = require('../pipe.js'), { helper } = require('../compile.js'), { load } = require('../server.js');
let ok = 0, bad = 0; const check = (name, good, what) => { if (good) { ok++; console.log('ok    ' + name); } else { bad++; console.log('FAIL  ' + name + (what === undefined ? '' : '\n        ' + String(what).replace(/\n/g, ' / ').slice(0, 420))); } };
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'offhand-real-')).replace(/\\/g, '/'), run = D + '/run', NET = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319'); fs.mkdirSync(run); fs.writeFileSync(run + '/asked', 'practise in the test window\n');
const made = spawnSync(path.join(NET, 'csc.exe'), ['/nologo', '/target:winexe', '/out:' + path.join(D, 'window.exe'), path.join(__dirname, 'window.cs')], { encoding: 'utf8' }); if (made.status) { console.log(made.stdout); process.exit(1); }
const h = pipe.start(helper(process.env.OFFHAND_STATE)), ask = pipe.connect(h.name); ask({ do: 'stop_file', path: run + '/STOP' });
const before = ask({ do: 'front' }), clip = () => spawnSync('powershell', ['-NoProfile', '-Command', 'Get-Clipboard -Raw'], { encoding: 'utf8' }).stdout.trim();
for (let i = 0; ask({ do: 'state' }).idle < 8; i++) { if (i > 1500) { console.log('SKIPPED: somebody is using this computer'); h.child.kill(); process.exit(2); } pipe.sleep(300); }
const w = spawn(path.join(D, 'window.exe'), [D + '/log'], { stdio: 'ignore' }); let closed = false; w.on('exit', () => { closed = true; });
const log = () => { try { return fs.readFileSync(D + '/log', 'utf8'); } catch (e) { return ''; } }, state = () => { pipe.sleep(250); try { return fs.readFileSync(D + '/log.state', 'utf8').split('\n'); } catch (e) { return []; } };
for (let i = 0; !/ready/.test(log()) && i < 100; i++) pipe.sleep(50);
const inside = load(ask, { HOME: os.homedir().replace(/\\/g, '/'), OFFHAND_ELEMENTS: 'windows', OFFHAND_STOP_FILE: run + '/STOP', OFFHAND_LOG: run + '/log', OFFHAND_ASKED_FILE: run + '/asked', OFFHAND_STATE: D, OFFHAND_NO_VOICE: '1', OFFHAND_LOOK_FIRST: '1', OFFHAND_TIMES: D + '/times' });
// Whoever is back at the computer has another window in front. Then the rest must not be typed in there: on 29 December 2026 it was.
let ready = false; const call = (name, args) => { if (ready && ask({ do: 'front' }).pid !== w.pid) throw new Error('SOMEBODY'); const r = inside.callTool({ name, arguments: args || {} }); return (r.isError ? 'ERROR ' : '') + r.content[0].text; };
try {
  ask({ do: 'open_app', name: 'Offhand practice window' }); const pid = w.pid; ask({ do: 'names', args: ['front', String(pid)] }); pipe.sleep(200);
  check('the window is in front', ask({ do: 'front' }).pid === pid, JSON.stringify(ask({ do: 'front' })).slice(0, 200));
  ready = true; let r = call('screenshot'); check('it sees the screen', /1280x800/.test(r), r);
  r = call('list_elements'); check('it knows the names in the window', ['Your name', 'Count', 'Remember me', 'Letter', 'Show more'].every(n => r.includes(n)), r); check('and that one of them is a password field', /Password" \(password\)/.test(r), r);
  r = call('click_element', { name: 'Count' }); check('a click by name', /^Done/.test(r) && /count 1/.test(log()), r + log());
  const at = state()[4].split(',').map(Number); r = call('click', { x: at[0] * 1280 / 1920, y: at[1] * 800 / 1200, target: 'grey pad' });
  const hit = (/pad Left (\d+),(\d+)/.exec(log()) || []).slice(1).map(Number); check('a click by its place lands within a pixel, at ' + (process.env.SCALE || 'this') + ' scaling', Math.abs(hit[0] - at[0]) <= 1 && Math.abs(hit[1] - at[1]) <= 1, r + ' wanted ' + at + ', got ' + hit);
  r = call('click', { x: at[0] * 1280 / 1920, y: at[1] * 800 / 1200 + 20, target: 'grey pad', modifiers: ['ctrl'] }); check('with Ctrl', /pad Left \S+ Control/.test(log()), r + log()); r = call('click', { x: at[0] * 1280 / 1920, y: at[1] * 800 / 1200 + 40, target: 'grey pad', button: 'right' }); check('with the right button', /pad Right/.test(log()), r + log());
  r = call('click', { x: at[0] * 1280 / 1920, y: at[1] * 800 / 1200 - 20, target: 'grey pad', clicks: 2 }); check('a double-click', /pad Left \S+ None 2/.test(log()), r + log());
  spawnSync('powershell', ['-NoProfile', '-Command', "Set-Clipboard 'what the user had copied'"]); r = call('type_text', { field: 'Your name', text: 'Zo\u00EB \u5C0F\u660E \u{1F98A} otters' }); check('it types into a field by its name, any language and emoji', state()[0] === 'Zo\u00EB \u5C0F\u660E \u{1F98A} otters', r + ' ' + state()[0]); const c = clip(); check('and the clipboard is as before', c === 'what the user had copied', c);
  r = call('press_key', { keys: 'ctrl+a' }); r = call('type_text', { text: 'by keys', method: 'keys' }); check('key by key, over what was selected', state()[0] === 'by keys', r + state()[0]);
  r = call('type_text', { field: 'Password', text: 'never' }); check('it refuses to type into the password field', state()[1] === '0', r + state()[1]);
  r = call('click_element', { name: 'Remember me' }); check('a checkbox', /box True/.test(log()), r);
  r = call('click_element', { name: 'Letter' }); r = call('scroll', { x: (at[0] - 500) * 1280 / 1920, y: at[1] * 800 / 1200, direction: 'down', amount: 5 }); check('it scrolls', Number(state()[3]) < -50, r + state()[3]);
  r = call('press_key', { keys: 'ctrl+end' }); r = call('type_text', { text: 'The end.' }); check('it writes at the end of a text', /The end\.$/.test(state()[2]), r + state()[2].slice(-60));
  r = call('read_text'); check('it reads the words of a window, also those that are scrolled out of sight', /Line 3\b/.test(r) && /The end\./.test(r), r.length + ' characters, the end: ' + r.slice(-160));
  let t = Date.now(); r = call('wait', { seconds: 5, wait_for: 'Purple elephants' }); check('it reads words in the picture: ' + (Date.now() - t) + ' ms', /is there/.test(r), r);
  r = call('do_plan', { steps: [{ click: 'Your name' }, { keys: 'ctrl+a' }, { type: 'Plan' }, { click: 'Reject all', if_there: true }, { click: 'Show more' }, { click: 'Later button' }] }); check('a plan: an "if", and a button that only comes later', /^Done, all 6 steps/.test(r) && state()[0] === 'Plan' && /later/.test(log()), r + log().slice(-200));
  t = Date.now(); for (let i = 0; i < 3; i++) call('click_element', { name: 'Count' }); check('three clicks by name, with a look after each: ' + Math.round((Date.now() - t) / 3) + ' ms each', /count 4/.test(log()));
  // The instant click, on a traffic light in the window. What it says about the looks is the first measurement of what a look at a small piece of the real screen costs
  const l = state()[5].split(',').map(Number), light = { x: l[0] * 1280 / 1920, y: l[1] * 800 / 1200, target: 'start of the reaction test' }, watched = () => (fs.readFileSync(run + '/log', 'utf8').match(/WATCHED .*/g) || ['']).pop();
  r = call('click_when', Object.assign({ colour: 'green', times: 5, click_first: true, seconds: 25 }, light)); const ms = (log().match(/light \d+ ms/g) || []).map(s => parseInt(s.slice(6), 10));
  check('the instant click: ' + ms.join(', ') + ' ms after it had turned green', /^Done: clicked 5 times/.test(r) && ms.length === 5 && ms.every(m => m < 200) && !/too early/.test(log()), r + log().slice(-200)); console.log('        ' + watched());
  // What ends it. Somebody else plays you, over a pipe of their own, because this program is waiting
  const meanwhile = (...steps) => spawn(process.execPath, ['-e', 'const p = require(process.argv[1]), a = p.connect(process.argv[2]); for (const [ms, q] of JSON.parse(process.argv[3])) { p.sleep(ms); a(q); } require("fs").writeFileSync(process.argv[4], String(Date.now()));', path.join(__dirname, '..', 'pipe.js'), h.name, JSON.stringify(steps), D + '/began'], { stdio: 'ignore', windowsHide: true });
  for (const [name, words, ...steps] of [['your mouse', /using the computer/, [1500, { do: 'move', x: l[0] + 60, y: l[1] }]], ['the mouse in the corner', /EMERGENCY STOP/, [1500, { do: 'move', x: 0, y: 0 }]], ['Esc, held down', /EMERGENCY STOP|using the computer/, [1500, { do: 'key', vk: 27, down: true }]]]) {
    const own = load(ask, { HOME: os.homedir().replace(/\\/g, '/'), OFFHAND_ELEMENTS: 'windows', OFFHAND_STOP_FILE: run + '/STOP', OFFHAND_LOG: run + '/log', OFFHAND_ASKED_FILE: run + '/asked', OFFHAND_STATE: D, OFFHAND_NO_VOICE: '1' }); if (ask({ do: 'front' }).pid !== w.pid) throw new Error('SOMEBODY');
    meanwhile(...steps); const a = own.callTool({ name: 'click_when', arguments: Object.assign({ colour: 'purple', seconds: 6 }, light) }).content[0].text, over = Date.now(); ask({ do: 'key', vk: 27, down: false }); pipe.sleep(300); const took = over - Number(fs.readFileSync(D + '/began', 'utf8'));
    check(name + ' ends it, and all is over after ' + took + ' ms', words.test(a) && took < 1200, a); try { fs.unlinkSync(run + '/STOP'); } catch (e) {}
  }
  // the stop: Esc, really held down, by the helper itself
  setTimeout(() => {}, 0); ask({ do: 'key', vk: 27, down: true }); pipe.sleep(900); ask({ do: 'key', vk: 27, down: false }); r = call('click_element', { name: 'Count' }); check('holding Esc stops everything', /EMERGENCY STOP \(Esc held down\)/.test(r) && !/count 5/.test(log()), r);
} catch (e) { if (e.message === 'SOMEBODY') { bad++; console.log('ENDED: another window is in front, so somebody is back at the computer. Nothing more is clicked or typed.'); } else check('no error', false, e.stack); }
try { fs.unlinkSync(run + '/STOP'); } catch (e) {} w.kill(); if (before.id) { ask({ do: 'names', args: ['front', String(before.pid)] }); }
const yours = (() => { try { return (fs.readFileSync(run + '/log', 'utf8').match(/HOLD the user is using/g) || []).length; } catch (e) { return 0; } })(); if (yours) console.log('Somebody used the mouse or the keyboard ' + yours + ' times meanwhile, so a failure may not mean anything.');
const times = (() => { try { return fs.readFileSync(D + '/times', 'utf8').trim().split('\n').map(l => l.split(' ')); } catch (e) { return []; } })(), mid = (k, n) => { const v = times.filter(t => t[1] === k).map(t => Number(t[n])).sort((a, b) => a - b); return v[v.length >> 1]; };
if (times.length) console.log('one click by name: check ' + mid('click_element', 2) + ', do ' + mid('click_element', 3) + ', wait ' + mid('click_element', 4) + ', picture ' + mid('click_element', 5) + ' ms');
h.child.kill(); pipe.sleep(300); try { fs.rmSync(D, { recursive: true, force: true }); } catch (e) {}
console.log((bad ? 'FAIL: ' : 'PASS: ') + ok + ' checks' + (bad ? ', ' + bad + ' failed' : '')); process.exit(bad ? 1 : 0);
