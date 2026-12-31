// Real programs: Calculator, Notepad and a page in your browser. Without an AI.   node windows/test/apps-test.js
// It uses the real mouse and keyboard for about 30 seconds. It writes only into a new tab of Notepad, and closes what it has opened.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), pipe = require('../pipe.js'), { helper } = require('../compile.js'), { load } = require('../server.js');
let ok = 0, bad = 0; const check = (name, good, what) => { if (good) { ok++; console.log('ok    ' + name); } else { bad++; console.log('FAIL  ' + name + (what === undefined ? '' : '\n        ' + String(what).replace(/\n/g, ' / ').slice(0, 500))); } };
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'offhand-apps-')).replace(/\\/g, '/'), run = D + '/run'; fs.mkdirSync(run); fs.writeFileSync(run + '/asked', 'open calculator and notepad, delete the text, close them\n');
const h = pipe.start(helper(process.env.OFFHAND_STATE)), ask = pipe.connect(h.name); ask({ do: 'stop_file', path: run + '/STOP' }); const before = ask({ do: 'front' });
for (let i = 0; ask({ do: 'state' }).idle < 6; i++) { if (i > 150) { console.log('SKIPPED: somebody is using this computer'); h.child.kill(); process.exit(2); } pipe.sleep(300); }
const inside = load(ask, { HOME: os.homedir().replace(/\\/g, '/'), OFFHAND_ELEMENTS: 'windows', OFFHAND_STOP_FILE: run + '/STOP', OFFHAND_LOG: run + '/log', OFFHAND_ASKED_FILE: run + '/asked', OFFHAND_STATE: D, OFFHAND_NO_VOICE: '1', OFFHAND_LOOK_FIRST: '1' });
const mineToo = /^(Calculator|Notepad|Google Chrome|Microsoft Edge|Firefox)$/; const call = (name, args) => { if (/^(type_text|press_key|click|do_plan)/.test(name) && !mineToo.test(ask({ do: 'front' }).app)) throw new Error('Another window is in front, so somebody is back at the computer. Nothing more is clicked or typed.'); const t = Date.now(), r = inside.callTool({ name, arguments: args || {} }); return (r.isError ? 'ERROR ' : '') + r.content[0].text.split('\nScreenshot is')[0] + ' [' + (Date.now() - t) + ' ms]'; }, had = n => ask({ do: 'find_app', name: n }).running, open = n => ask({ do: 'names', args: ['apps'] }).apps.map(a => a.name).filter(a => a === n).length;
try {
  if (had('Calculator')) console.log('--    Calculator is open already, so it is left alone'); else {
    let r = call('open_app', { name: 'Calculator' }); check('it opens Calculator: ' + r, /^Done/.test(r) && ask({ do: 'front' }).app === 'Calculator', r + JSON.stringify(ask({ do: 'front' })).slice(0, 150));
    r = call('do_plan', { steps: [{ type: '12*12=' }] }); const t = call('read_text'); check('12*12 is 144', /144/.test(t), r + ' ' + t);
    r = call('click_element', { name: 'Seven' }); check('a button by its name', /^Done/.test(r), r); r = call('list_elements', { find: 'plus' }); check('and its other names', /Plus/.test(r), r);
    r = call('quit_app', { names: ['Calculator'] }); check('it closes it', /^Done/.test(r) && !open('Calculator'), r);
  }
  if (had('Notepad')) console.log('--    Notepad is open already, so it is left alone'); else {
    let r = call('open_app', { name: 'Notepad' }); check('it opens Notepad: ' + r, /^Done/.test(r) && ask({ do: 'front' }).app === 'Notepad', r);
    r = call('press_key', { keys: 'ctrl+n' }); pipe.sleep(500); const title = ask({ do: 'front' }).title; check('a new, empty note', /untitled/i.test(title), title);
    if (/untitled/i.test(title)) {
      r = call('type_text', { text: 'hello from Offhand \u{1F44B}\nsecond line' }); const t = call('read_text'); check('it writes into it', /hello from Offhand/.test(t) && /second line/.test(t), r + ' ' + t);
      r = call('do_plan', { steps: [{ keys: 'ctrl+a' }, { keys: 'delete' }] }); r = call('press_key', { keys: 'delete' }); const e = call('read_text'); check('and takes it away again', !/hello from Offhand/.test(e), r + ' ' + e); if (!/hello from Offhand/.test(e)) call('press_key', { keys: 'ctrl+w' });
    }
    pipe.sleep(300); if (open('Notepad')) { r = call('quit_app', { names: ['Notepad'] }); check('it closes it', /^Done/.test(r), r); }
  }
  let r = call('open_url', { url: 'https://example.com', wait_for: 'Example Domain' }); check('it opens a page and waits for its words: ' + r, /is there/.test(r), r);
  r = call('read_text'); check('it reads the page', /Example Domain/.test(r) && /example\.com/.test(r), r); r = call('click_element', { name: 'Learn more' }); check('it clicks a link', /^Done/.test(r), r);
  r = call('close_tabs', {}); check('it knows the tabs', /tab|open/i.test(r), r); const pid = ask({ do: 'front' }).pid, sel = ask({ do: 'names', args: ['tabs', String(pid)] }).selected; if (sel) { const c = ask({ do: 'names', args: ['closetabs', String(pid), sel] }); check('and closes the one it has opened', c.closed && c.closed.length === 1, JSON.stringify(c).slice(0, 300)); }
} catch (e) { check('no error', false, e.stack); }
const yours = (() => { try { return (fs.readFileSync(run + '/log', 'utf8').match(/HOLD the user is using/g) || []).length; } catch (e) { return 0; } })(); if (yours) console.log('Somebody used the mouse or the keyboard ' + yours + ' times meanwhile, so a failure may not mean anything.');
if (before.id) ask({ do: 'names', args: ['front', String(before.pid)] }); h.child.kill(); pipe.sleep(200); try { fs.rmSync(D, { recursive: true, force: true }); } catch (e) {}
console.log((bad ? 'FAIL: ' : 'PASS: ') + ok + ' checks' + (bad ? ', ' + bad + ' failed' : '')); process.exit(bad ? 1 : 0);
