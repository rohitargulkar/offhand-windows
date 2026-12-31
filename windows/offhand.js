// Offhand on Windows: the window that you type into.
//   offhand                 type a task, and Claude does it on this computer with the mouse and the keyboard
//   offhand "open Notepad"  one task, and then it ends
//   offhand --app           without a terminal, for Offhand.exe, see app.js and app.cs
// It uses the official `claude` program and your own plan, never an API key. Stop at any time: hold Esc, push the mouse into the top-left corner, or press Ctrl+C.
// On the Mac, `offhand` (zsh) does this. Here it is written anew, and only what is needed: tasks, questions, stopping, and what you say while it works.
'use strict';
const app = require.main === module ? require('./app.js').begin() : null;   // before anything else: in the app, there is no terminal to read from and to write to
const fs = require('fs'), os = require('os'), path = require('path'), readline = require('readline'), { spawn, spawnSync } = require('child_process');
const { Instant } = require('./instant.js'), { helper, button } = require('./compile.js'), pipe = require('./pipe.js'), { translate } = require('./words.js'), settings = require('./settings.js');
const bubble = new (require('./bubble.js').Bubble)();                 // the hand on the screen. It only hears what happens here, see bubble.js

const STATE = process.env.OFFHAND_STATE || path.join(os.homedir(), '.offhand'), RUN = path.join(STATE, 'run-' + process.pid), HERE = __dirname;
const MODEL = process.env.OFFHAND_MODEL || 'claude-sonnet-5-6', EFFORT = process.env.OFFHAND_EFFORT || 'low';
const FRESH_ABOVE = Number(process.env.OFFHAND_FRESH) || 45000;   // tokens. A longer conversation starts afresh, with the words but without the old pictures
const file = name => path.join(RUN, name), put = (name, text) => { // whole or not at all. While the tools read a file, Windows refuses to replace it. That ended the whole window now and then (until 29 December 2026)
  const f = file(name), half = f + '.new'; for (let i = 0; i < 40; i++) try { fs.writeFileSync(half, String(text)); fs.renameSync(half, f); return; } catch (e) { if (!/^(EPERM|EACCES|EBUSY)$/.test(e.code)) throw e; pipe.sleep(i < 10 ? 1 : 5); } fs.writeFileSync(f, String(text));
};
const get = name => { try { return fs.readFileSync(file(name), 'utf8'); } catch (e) { return ''; } }, has = name => fs.existsSync(file(name)), drop = name => { try { fs.unlinkSync(file(name)); } catch (e) {} };
const tty = process.stdout.isTTY || process.env.OFFHAND_TTY === '1', C = tty ? { dim: '\x1b[2m', cyan: '\x1b[36m', green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m', off: '\x1b[0m' } : { dim: '', cyan: '', green: '', yellow: '', red: '', off: '' };
const clean = s => String(s === undefined || s === null ? '' : s).replace(/[\x00-\x08\x0B-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g, ' ');   // what comes from a page must not steer this window
const short = (s, n) => { s = clean(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '\u2026' : s; };

function findClaude() {
  if (process.env.OFFHAND_CLAUDE) return process.env.OFFHAND_CLAUDE;
  const places = (process.env.PATH || '').split(';').filter(Boolean).map(d => path.join(d, 'claude.exe'));
  places.push(path.join(os.homedir(), '.local', 'bin', 'claude.exe'), path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'claude.exe'));
  try { const w = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Packages'); fs.readdirSync(w).filter(d => /^Anthropic\.ClaudeCode_/.test(d)).forEach(d => places.push(path.join(w, d, 'claude.exe'))); } catch (e) {}
  return places.find(p => { try { return fs.statSync(p).size > 0; } catch (e) { return false; } }) || '';
}

// ---- what a step looks like in this window
function describe(name, a) {
  const at = (x, y) => '(' + Math.round(x) + ', ' + Math.round(y) + ')'; name = String(name).replace(/^mcp__mac__/, ''); a = a || {};
  switch (name) {
    case 'screenshot': return '\u{1F440} look at the screen'; case 'zoom': return '\u{1F50D} zoom in'; case 'list_elements': return '\u{1F440} read the names of the buttons';
    case 'click': return '\u{1F5B1}  ' + (a.clicks > 1 ? 'double-' : a.button && a.button !== 'left' ? a.button + '-' : '') + 'click ' + (a.target ? '"' + short(a.target, 60) + '"' : at(a.x, a.y));
    case 'click_when': return '\u26A1 click ' + (a.target ? '"' + short(a.target, 60) + '"' : at(a.x, a.y)) + ' the moment it ' + (a.colour === 'change' ? 'changes' : 'is ' + short(a.colour, 12)) + (Number(a.times) > 1 ? ', ' + Number(a.times) + ' times' : '');
    case 'click_targets': return '\u26A1 click each "' + short(a.target, 60) + '", up to ' + (Number(a.times) || 1) + ' times';
    case 'click_element': return '\u{1F5B1}  click "' + short(a.name, 60) + '"'; case 'move_mouse': return '\u{1F5B1}  move the mouse'; case 'drag': return '\u{1F5B1}  drag'; case 'scroll': return '\u{1F5B1}  scroll ' + short(a.direction, 8);
    case 'type_text': return '\u2328\uFE0F  type "' + short(a.text, 60) + '"' + (a.press_return ? ' and Enter' : ''); case 'press_key': return '\u2328\uFE0F  press ' + short(a.keys, 30);
    case 'open_app': return '\u{1F680} open ' + short(a.name, 40); case 'open_url': return '\u{1F310} open ' + short(a.url, 70); case 'quit_app': return '\u{1F6AA} close ' + short([].concat(a.names || 'everything except ' + [].concat(a.except || []).join(', ')).join(', '), 60);
    case 'keep_watch': return '\u{1F441}  keep watching' + (a.words ? ' for "' + short(a.words, 40) + '"' : { finished: ' until it is finished', download: ' for the download', time: ' the time' }[a.until] || '') + (a.then === 'click' ? ', and click it' : '');
    case 'close_tabs': return '\u{1F6AA} close tabs'; case 'wait': return '\u23F3 wait'; case 'read_text': return '\u{1F440} read the words'; case 'ask_user': return '\u2753 ask you'; case 'read_aloud': return '\u{1F50A} read it out';
    case 'find_files': return '\u{1F4C1} look for files'; case 'open_file': return '\u{1F4C1} open ' + short(a.path, 60); case 'move_files': return '\u{1F4C1} move files';
    case 'do_plan': return '\u{1F4CB} ' + (Array.isArray(a.steps) ? a.steps : []).map(s => { const k = Object.keys(s || {}).find(x => !/^(wait_for|enter|if_there)$/.test(x)) || 'wait_for'; return short(k.replace('_', ' '), 12) + ' "' + short(s[k], 24) + '"'; }).join(', ');
    default: return '\u2022 ' + short(name, 30);
  }
}

// ---- a new version. Each new commit in this folder is live in an open window within seconds, as on the Mac: the window begins again by itself, in the same place and in the same
// conversation. On 29 December 2026 it didn't: a window kept its old helper, while the tools for the next task were already the new ones, and those didn't understand each other.
// Without git (a copy from a zip), there is nothing to watch.
function version() {
  if (process.env.OFFHAND_VERSION_FILE) try { return fs.readFileSync(process.env.OFFHAND_VERSION_FILE, 'utf8').trim(); } catch (e) { return ''; }
  const text = f => fs.readFileSync(f, 'utf8').trim();
  try {
    let git = path.join(HERE, '..', '.git'); if (fs.statSync(git).isFile()) git = path.resolve(path.dirname(git), text(git).replace(/^gitdir: /, ''));
    const head = text(path.join(git, 'HEAD')); if (!/^ref: /.test(head)) return head; const ref = head.slice(5); let all = git; try { all = path.resolve(git, text(path.join(git, 'commondir'))); } catch (e) {}
    try { return text(path.join(all, ref)); } catch (e) { return (text(path.join(all, 'packed-refs')).split('\n').find(l => l.endsWith(' ' + ref)) || '').split(' ')[0]; }
  } catch (e) { return ''; }
}
let born = version(); const isNew = () => { const v = version(); return !!v && !!born && v !== born && works(v); };
// Does it load, and can its programs be built? If not, this window goes on as it is, and looks again after the next commit. Building them now also makes the restart shorter
function works(v) {
  const r = spawnSync(process.execPath, ['-e', 'require(process.argv[1]); const c = require(process.argv[2]), s = process.argv[3]; [c.helper, c.button, c.mic, c.voice].forEach(f => f(s));', __filename, path.join(HERE, 'compile.js'), STATE], { windowsHide: true, timeout: 60000, encoding: 'utf8' });
  if (r.status === 0) return true; born = v; show(C.dim + 'There is a new version of Offhand, but it doesn\u2019t start: ' + short(((r.stderr || '').split('\n').find(l => /Error/.test(l)) || 'unknown'), 120) + ' So this one goes on.' + C.off); return false;
}
let leaving = false, tidy = () => {};
// This process stays only to wait for the new one, or tells the one that already waits above it to start the next (exit code 75).
function beginAgain(queue) {
  const note = process.env.OFFHAND_AGAIN || path.join(STATE, 'again-' + process.pid); fs.writeFileSync(note, JSON.stringify({ session, history: history.slice(-12), size, queue, mic: !!ears, watching: watching.keep() }));
  leaving = true; tidy(); if (rl) rl.close(); if (process.env.OFFHAND_AGAIN) process.exit(75);
  process.stdin.pause(); process.removeAllListeners('SIGINT'); process.on('SIGINT', () => {});                       // Ctrl+C is for the new one
  (function go() { spawn(process.execPath, [__filename], { stdio: 'inherit', env: Object.assign({}, process.env, { OFFHAND_AGAIN: note }) }).on('exit', code => { if (code === 75) return go(); try { fs.unlinkSync(note); } catch (e) {} process.exit(code || 0); }); })();
}
function fromBefore() { const f = process.env.OFFHAND_AGAIN; if (!f) return null; try { const a = JSON.parse(fs.readFileSync(f, 'utf8')); fs.unlinkSync(f); return a; } catch (e) { return null; } }

// ---- one task needs one run of Claude's program. The next one is started right after the last, so that it is ready before you have finished typing
const claude = findClaude(); let ask, pipeName, ownApp = 0, session = '', history = [], size = 0, warm = null, now = null, turns = 0;
function start() {
  const env = {
    OFFHAND_PIPE: pipeName, OFFHAND_STOP_FILE: file('STOP'), OFFHAND_LOG: file('actions.log'), OFFHAND_ASKED_FILE: file('asked'), OFFHAND_LISTENING_FILE: file('typing'), OFFHAND_STATE: STATE, OFFHAND_TIMES: path.join(STATE, 'times'),
    OFFHAND_APP_RULES: path.join(STATE, 'apps'), OFFHAND_LOOK_FIRST: '1', OFFHAND_ASK_HERE: '1', OFFHAND_NO_VOICE: interactive ? '' : '1', OFFHAND_NO_WATCH: interactive ? '' : '1', OFFHAND_MAX_W: '1280', OFFHAND_MAX_H: '800'
  };
  if (ownApp) env.OFFHAND_OWN_APP = String(ownApp); if (process.env.OFFHAND_DRY_RUN) env.OFFHAND_DRY_RUN = '1';
  put('mcp.json', JSON.stringify({ mcpServers: { mac: { type: 'stdio', command: process.execPath, args: [path.join(HERE, 'server.js'), '--serve'], env } } }));
  const args = ['--print', '--system-prompt-file', file('prompt.md'), '--mcp-config', file('mcp.json'), '--strict-mcp-config', '--tools', '', '--allowedTools', 'mcp__mac', '--permission-mode', 'dontAsk', '--restricted', '--disable-slash-commands',
    '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--model', MODEL, '--effort', EFFORT, '--input-format', 'stream-json', '--replay-user-messages'];
  if (session) args.push('--resume', session);
  const clear = Object.assign({}, process.env, { MCP_TOOL_TIMEOUT: '900000' }); delete clear.ANTHROPIC_API_KEY; delete clear.ANTHROPIC_AUTH_TOKEN; delete clear.CLAUDECODE;   // your plan, never an API key
  const child = process.env.OFFHAND_CLAUDE_JS ? spawn(process.execPath, [process.env.OFFHAND_CLAUDE_JS].concat(args), { cwd: STATE, env: clear, windowsHide: true }) : spawn(claude, args, { cwd: STATE, env: clear, windowsHide: true });
  const b = { child, session, err: '', buffer: '', gone: false, held: [], on: e => b.held.push(e), ended: () => {} };   // held: what it has said before anybody listens, see thinkAhead()
  child.stdin.on('error', () => {}); child.stderr.on('data', d => { b.err = (b.err + d).slice(-3000); });
  child.stdout.setEncoding('utf8'); child.stdout.on('data', d => { b.buffer += d; for (let at; (at = b.buffer.indexOf('\n')) >= 0;) { const l = b.buffer.slice(0, at); b.buffer = b.buffer.slice(at + 1); if (l.trim()) { let e; try { e = JSON.parse(l); } catch (x) { continue; } b.on(e); } } });
  child.on('error', e => { b.err += e.message; }); child.on('close', code => { b.gone = true; b.code = code; b.ended(code); });
  return b;
}
function kill(b) { if (!b || b.gone) return; try { if (ask && ask({ do: 'end', pid: b.child.pid }).done) return; } catch (e) {} try { spawnSync('taskkill', ['/PID', String(b.child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch (e) {} }
function tell(b, text, picture) {
  const content = picture ? [{ type: 'text', text: text + '\n(The picture is my screen just now, 1280x800, the same as from `screenshot`.)' }, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: picture } }] : text;
  b.child.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n');
}
// The screen comes along with a task, so that Claude needn't ask for it first. Not if the task begins with opening something.
const OPENS = /^((okay|ok|so|and|um|uh|please|can you|could you|now|hey),? )*((open|play|search|google|quit|close|turn|find me|start|launch) |go to (the )?[a-z.]+[.!]?$)/i;
function firstLook(task) {
  drop('first-look.jpg'); if (OPENS.test(task) || process.env.OFFHAND_DRY_RUN || process.env.OFFHAND_FIRST_LOOK === '0' || settings.get(STATE, 'first_look') === 'off') return '';
  const l = ask({ do: 'look', pointer: false }); if (l.error) return ''; const p = ask({ do: 'picture', id: l.id, w: 1280, h: 800 }); if (p.error) return '';
  put('first-look.jpg', JSON.stringify(l.look)); return p.data;
}
function freshStart() { // all that was said, without the pictures: those are what makes a conversation long
  const said = history.slice(-12).map(h => 'I said: ' + h.you + '\nYou answered: ' + h.ai).join('\n\n'); session = ''; size = 0;
  return said ? '(Our conversation got long, so it starts afresh. You no longer see the old screenshots, but here is what was said last. Every rule and limit from the user still counts.)\n\n' + said + '\n\n(And this is my next message.)\n' : '';
}

function run(task, woke) { // woke: what it had been waiting for has happened, so it goes on by itself, and perhaps nobody is there (woken() in lib/mac-mcp.js)
  return new Promise(done => {
    let note = ''; if (size > FRESH_ABOVE) { note = freshStart(); quick = ''; kill(warm); warm = null; }
    let early = thinks; if (early && (early.b.gone || early.full !== note + noteFor() + (woke || '') + task)) { forget(); early = null; }                      // it only counts if it got exactly this, word for word
    note += noteFor() + (woke || ''); stoppedLast = half = false; quick = ''; if (early) { clearTimeout(early.late); clearInterval(early.look); thinks = null; }
    ['STOP', 'question', 'reply', 'yes', 'asked-done', 'coming', 'hold', 'woken'].forEach(drop); if (woke) put('woken', process.pid); put('asked', task + '\n'); put('busy', process.pid); bubble.task();   // busy: Alt + the Copilot key stops it then, see key.cs
    const b = early ? early.b : warm && !warm.gone && warm.session === session ? warm : start(), t0 = Date.now(); if (warm && warm !== b) kill(warm); warm = null; if (early) { put('sure', process.pid + '.' + thinkId); drop('unsure'); }
    let steps = 0, last = '', ended = false, ok = false, written = {}, shownHold = false, asks = 1, taken = 0, more = null;
    now = { task, b, say(text) { asks++; fs.appendFileSync(file('asked'), text + '\n'); tell(b, '(I say this while you are working.) ' + text); }, stop(why) { if (!has('STOP')) put('STOP', why); } };
    const look = setInterval(() => {
      if (has('STOP') && !ended) return finish('stopped');
      const q = get('question'); bubble.look(q, has('hold')); if (q && now && now.question !== q && now.answered !== q) { now.question = q; const words = q.split('\n').slice(1).join('\n').trim(); show(C.yellow + '\u2753 ' + clean(words) + C.off + C.dim + '  yes / no' + (q.split('\n')[0].split('\t')[1] ? ' / always' : '') + ', or say what to do instead' + C.off); if (!interactive && !process.stdin.isTTY) put('reply', 'no'); }
      if (!q && now) now.question = now.answered = '';
      if (has('hold') !== shownHold) { shownHold = !shownHold; if (shownHold) show(C.dim + '\u23F8  You are using the mouse or the keyboard, so it waits.' + C.off); }
    }, 60);
    function coming(name) { put('coming', Object.keys(written).length + ' ' + (String(name || '').replace(/^mcp__mac__/, '') || '-')); }
    function finish(how) {
      if (ended) return; ended = true; clearInterval(look); clearTimeout(more); drop('busy'); const why = get('STOP').trim(); now = null; bubble.over(how, last || b.err, why);
      if (how === 'stopped') { stoppedLast = true; stoppedAt = Date.now(); show(C.red + '\u25A0 Stopped' + (why ? ': ' + short(why, 80) : '') + C.off); kill(b); }
      else if (how === 'error') show(C.red + '\u2716 ' + short(last || b.err || 'Claude\'s program ended without an answer.', 300) + C.off);
      else show(C.green + '\u2705 Done' + C.off + C.dim + ' in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s' + (steps ? ' \u00b7 ' + steps + (steps === 1 ? ' step' : ' steps') : '') + C.off);
      if (last || how === 'stopped') history.push({ you: task, ai: how === 'stopped' ? '(stopped by the user' + (last ? ' after: ' + last : '') + ')' : last });
      try { b.child.stdin.end(); } catch (e) {} setTimeout(() => kill(b), 3000).unref(); ['question', 'reply', 'hold', 'first-look.jpg', 'woken'].forEach(drop);
      done({ ok, how, last, steps, seconds: (Date.now() - t0) / 1000 });
    }
    b.on = e => {
      if (ended) return; if (e.type === 'user' && e.isReplay) taken++; if (more && e.type !== 'result') { clearTimeout(more); more = null; }
      if (e.type === 'system' && e.subtype === 'init') { session = e.session_id || session; const m = (e.mcp_servers || []).find(s => s.name === 'mac'); if (m && /fail|error/i.test(m.status)) show(C.red + '\u2716 The tools for this computer did not start.' + C.off); }
      else if (e.type === 'stream_event') {
        const v = e.event || {}, k = v.type === 'content_block_start' && v.content_block;
        if (v.type === 'message_start') { put('turn', ++turns); written = {}; coming(''); } if (k && k.type === 'tool_use') { written[k.id] = true; coming(k.name); }
      } else if (e.type === 'assistant' && e.message) {
        const u = e.message.usage; if (u) size = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) || size;
        (e.message.content || []).forEach(c => { if (c.type === 'text' && c.text.trim()) { last = c.text.trim(); bubble.said(last); show(C.cyan + '\u{1F4AC} ' + C.off + clean(last)); voice.note(last); } else if (c.type === 'tool_use') { steps++; if (!/ask_user$/.test(c.name)) show('  ' + describe(c.name, c.input)); } });
      } else if (e.type === 'user' && !e.isReplay && e.message && Array.isArray(e.message.content)) e.message.content.forEach(c => {
        if (c.type !== 'tool_result') return; delete written[c.tool_use_id]; coming(Object.keys(written).length ? (get('coming').split(' ')[1] || '') : '');
        if (c.is_error) { const s = typeof c.content === 'string' ? c.content : (c.content || []).map(x => x.text || '').join(' '); if (!/EMERGENCY STOP/.test(s)) show('  ' + C.yellow + '\u26A0\uFE0F  ' + short(s, 160) + C.off); }
      });
      // If you have said something that Claude hasn't taken yet, its answer comes next, and can still be stopped. Should it never come, 8 seconds are enough.
      else if (e.type === 'result') { if (e.is_error) { last = String(e.result || e.subtype || 'Something went wrong'); if (/log ?in|authenticat|OAuth/i.test(last)) last = 'Claude isn\'t signed in on this computer. Run:  claude auth login'; finish('error'); } else { ok = true; if (!taken || taken >= asks) finish('done'); else more = setTimeout(() => finish('done'), 8000); } }
    };
    b.ended = () => { if (!ended) { if (has('STOP')) finish('stopped'); else { if (/log ?in|authenticat/i.test(b.err)) last = 'Claude isn\'t signed in on this computer. Run:  claude auth login'; finish('error'); } } };
    const said = b.held; b.held = []; said.forEach(e => b.on(e)); if (b.gone) return b.ended();
    if (!early) tell(b, note + task, firstLook(task));
  });
}
// ---- the ears, see ears.js and meant.js. They begin with the window, and end with it
let ears = null, micWanted = false, meant = null, heard = () => {};   // micWanted: it should listen, even if it doesn't just now
const NOT_ME = /^that wasn.t for me, i think\.?$/i;
function order(line) { if (ears) try { ears.stdin.write(line + '\n'); } catch (e) {} }
// Only one window listens, or each would do what you say, and one could take the voice of the other for yours. The file has the process of the window that does.
const LISTENS = path.join(STATE, 'listens');
function other() { let id = 0; try { id = Number(fs.readFileSync(LISTENS, 'utf8')); } catch (e) {} if (!id || id === process.pid || !fs.existsSync(path.join(STATE, 'run-' + id))) return false; try { process.kill(id, 0); return true; } catch (e) { return e.code === 'EPERM'; } }
function quits() { try { if (Number(fs.readFileSync(LISTENS, 'utf8')) === process.pid) fs.unlinkSync(LISTENS); } catch (e) {} }
function listen(on) {
  micWanted = on;
  if (!on) { if (ears) { const e = ears; ears = null; try { e.stdin.end(); } catch (x) {} setTimeout(() => { if (e.exitCode === null) e.kill(); }, 1500).unref(); } return; }
  if (ears) return; if (other()) return show(C.dim + '\u{1F507} Another Offhand window is listening already, so this one doesn\u2019t. Close that one, and then type /mic here.' + C.off); fs.writeFileSync(LISTENS, String(process.pid)); const e = spawn(process.execPath, [path.join(HERE, process.env.OFFHAND_EARS_JS || 'ears.js')], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, env: Object.assign({}, process.env, { OFFHAND_STATE: STATE }) }); ears = e; bubble.mic(e); let rest = '';
  e.stdin.on('error', () => {}); e.on('error', () => {}); e.on('exit', () => { if (ears === e) ears = null; if (!ears) { quits(); show(C.dim + '\u{1F507} The microphone is off. /mic switches it on.' + C.off); } });   // only now is it really off
  e.stdout.on('data', d => { rest += d; for (let i; (i = rest.indexOf('\n')) >= 0;) { const l = rest.slice(0, i); rest = rest.slice(i + 1); let v; try { v = JSON.parse(l); } catch (x) { continue; } if (ears === e) heard(v); } });
}
// What Claude is told. With "ask: more" also that it asks first: lib/prompt.md alone says that what somebody asks for is approved
function instructions() { const text = f => fs.readFileSync(path.join(HERE, '..', 'lib', f), 'utf8').replace(/\r\n/g, '\n'); put('prompt.md', translate(text('prompt.md') + (settings.get(STATE, 'ask') === 'more' ? text('careful.md') : ''), 'prompt')); }
// By hand, with the button, /mic, /settings or "stop listening": then it stays like that at the next start, too, see settings.js
function byHand(on) { settings.set(STATE, 'mic', on ? 'on' : 'off'); listen(on); }
const NO_EARS = 'The speech program isn\u2019t there yet. To get it, run in the folder of Offhand:  powershell -ExecutionPolicy Bypass -File windows\\install.ps1 -Voice';
const canHear = () => !!ears || require('./ears.js').there() || !!process.env.OFFHAND_EARS_JS;
// /settings, in the window and in the terminal. What is changed counts at once
function chosen(line) {
  const c = settings.command(line, STATE); if (!c) return false; if (c.name && !settings.set(STATE, c.name, c.value)) { show(C.yellow + '\u26A0\uFE0F  That couldn\u2019t be written down, so nothing has changed.' + C.off); return true; }
  show(C.dim + c.text + C.off); if (c.name) bubble.note(c.text); if (c.name === 'mic') { if (c.value === 'on' && !canHear()) show(C.yellow + NO_EARS + C.off); else listen(c.value === 'on'); }
  if (c.name === 'ask') { instructions(); if (warm && !now && !thinks) { kill(warm); warm = start(); } } return true;   // the one that waits already has been told the other thing
}
// ---- its own voice, see voice.js
const voice = new (require('./voice.js').Voice)({ state: STATE, order, show: text => show(C.dim + text + C.off), hint: text => bubble.hint(text), note: text => bubble.note(text), heardElsewhere: () => !ears && other(), listening: () => !!ears, working: () => !!now, stop: why => { if (now) now.stop(why); }, meant: () => meant, get, put, has, drop });
// ---- "tell me when ...": what goes on after a task, see watching.js
const watching = new (require('./watching.js').Watching)({ state: STATE, file, put, get, has, drop, bubble, voice, show: (text, colour) => show((C[colour] || '') + clean(text) + C.off), ask: q => ask(q), working: () => !!now, thinks: () => !!thinks,
  sign: on => { order('watching ' + (on ? 'on' : 'off')); if (rl) rl.setPrompt((on ? C.dim + '(watching) ' + C.off : '') + C.cyan + '\u203A ' + C.off); if (rl && tty && !now && !live && !leaving) { wipe(); rl.prompt(true); } } });
// ---- what needs no Claude, see instant.js. It goes through the same tools as Claude's steps, with the same stop. Returns false if it is none of these, or if it didn't work
let hands = null, quick = ''; const instants = new Instant(name => { try { return ask({ do: 'which_app', name }).app || ''; } catch (e) { return ''; } });
const STOPPED = '(stopped)', misheard = new (require('./heard.js').Heard)(() => now ? null : ask({ do: 'app_names' }).apps);   // "open cloud" is Claude: see heard.js. Not during a task: the helper may be busy, and until it answers, nobody here would hear a stop
function doNow(x) { // what it says about it, '' if Claude has to do it, or STOPPED
  const dry = process.env.OFFHAND_DRY_RUN, wrote = s => { try { fs.appendFileSync(file('actions.log'), new Date().toISOString() + ' ' + (dry ? 'DRY' : 'DO ') + ' ' + s + '\n'); } catch (e) {} };
  if (x.tool === 'fact') { if (x.args === 'time') return 'It is ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); if (x.args === 'date') return 'Today is ' + new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); if (x.args === 'again') return history.length ? history[history.length - 1].ai.replace(/\.$/, '') : ''; return ask({ do: 'fact', about: x.args }).said || ''; }
  if (x.tool === 'volume') { wrote('volume ' + x.args.join(' ')); if (dry) return 'Volume ' + x.args.join(' '); const r = ask({ do: 'volume', how: x.args[0], by: x.args[1] }); return r.error ? '' : r.muted ? 'Sound is off' : 'Volume ' + r.level + '%'; }
  if (x.tool === 'media') { wrote('media ' + x.args); return dry || ask({ do: 'media', what: x.args }).done ? x.done : ''; }
  if (!hands) hands = require('./server.js').load(ask, { HOME: os.homedir().replace(/\\/g, '/'), OFFHAND_ELEMENTS: 'windows', OFFHAND_STOP_FILE: file('STOP').replace(/\\/g, '/'), OFFHAND_LOG: file('actions.log'), OFFHAND_STATE: STATE, OFFHAND_APP_RULES: path.join(STATE, 'apps'), OFFHAND_DRY_RUN: dry || '', OFFHAND_OWN_APP: String(ownApp || '') });
  drop('STOP'); hands.CFG.instant = true; let r; try { r = hands.callTool({ name: x.tool, arguments: x.args }); } catch (e) { r = { isError: true }; } if (has('STOP')) { hands = null; return STOPPED; }   // the tools remember a stop, so the next time they begin afresh
  const said = r.content && r.content[0] && r.content[0].text || ''; if (r.isError) return ''; return x.tool === 'quit_app' && /^Nothing was|(?:still|stays?|isn.t|not) (?:open|running)|didn.t|asks|unsaved/i.test(said) ? '' : x.done;
}
// clear: it was as loud as you, or began with "Offhand". Closing something or pressing keys needs that: Claude can say "that wasn't for me", and this here can't.
function doInstantly(text, spoken, clear) { // true: that was all. If one of several didn't work, Claude gets the rest
  if (process.env.OFFHAND_INSTANT === '0') return false; const all = instants.line(text, spoken); if (!all || spoken && !clear && all.some(x => /^(?:quit_app|press_key)$/.test(x.tool))) return false; const done = []; let rest = null;
  for (const x of all) { const s = rest === null && doNow(x); if (s === STOPPED) { halted(get('STOP').trim()); return true; } if (s) { done.push(s); instants.did(x); } else rest = (rest ? rest + ' ' : '') + (x.text || text); } if (!done.length) return false;
  const s = done.join('. '); show(C.green + '\u26A1 ' + clean(s) + C.off); bubble.note(s); if (spoken && all.some(x => x.tool === 'fact')) voice.answer(s + '.');
  history.push({ you: text, ai: s + '.' }); quick += '"' + text + '" (' + s + ') '; return rest === null ? true : rest;
}

// ---- thinking while you pause. Your words count as finished after 1.5 seconds. After half of that they are known, so Claude gets them already and begins to think. Its tools do nothing
// until it is certain (untilSure() in lib/mac-mcp.js, with the files "unsure" and "sure"). If you go on talking, that Claude is ended, and the next one gets all your words.
let thinks = null, thinkId = 0, half = false, stoppedWords = '';   // stoppedWords: you have stopped this sentence before it was certain, so it isn't done any more
function halted(why) { watching.halted(why); drop('STOP'); stoppedLast = true; stoppedAt = Date.now(); show(C.red + '\u25A0 Stopped' + (why ? ': ' + short(why, 80) : '') + C.off); bubble.over('stopped', '', why); }
function noteFor() { return (stoppedLast ? '(I had stopped you. The stop is over now, and this is my next message.) ' : '') + (quick ? '(Since your last task, I also said ' + quick.trim() + ', and Offhand did that at once, without you.) ' : '') + (half ? '(You may have got the beginning of this message before. This is all of it.) ' : ''); }
function thinkAhead(text) {
  if (process.env.OFFHAND_EARLY === '0' || leaving || now || thinks || !warm || warm.gone || warm.session !== session || size > FRESH_ABOVE || isNew()) return;
  const full = noteFor() + text, b = warm; warm = null; drop('sure'); drop('STOP'); put('busy', process.pid);   // busy: Alt + the Copilot key and the voice know that there is something to stop
  put('unsure', process.pid + '.' + ++thinkId); thinks = { text, full, b, at: Date.now(), late: setTimeout(() => forget(), 6000), look: setInterval(() => { if (thinks && has('STOP')) { stoppedWords = thinks.text; const why = get('STOP').trim(); forget(); halted(why); } }, 60) }; thinks.late.unref(); thinks.look.unref(); tell(b, full, firstLook(text));
}
function forget() { // you have said something else, or nothing more: that Claude is ended before its tools could take anything for a yes
  if (!thinks) return; const b = thinks.b; clearTimeout(thinks.late); clearInterval(thinks.look); thinks = null; if (session) half = true; kill(b); if (!now) drop('busy'); drop('unsure'); drop('first-look.jpg'); if (!warm && !leaving) warm = start();
}
let stoppedLast = false, stoppedAt = 0, interactive = false, rl = null;
// A line for you. What you are typing just now moves below it. The prompt must not begin with a new line: readline goes up by as many lines as it has before it draws
// it again, and wipes from there. On 29 December 2026 that took away every line shown between two tasks: what you had said, "Listening", and that the microphone is muted.
let live = false;
function wipe() { if (rl.prevRows) readline.moveCursor(process.stdout, 0, -rl.prevRows); readline.cursorTo(process.stdout, 0); readline.clearScreenDown(process.stdout); rl.prevRows = 0; live = false; }
function show(line) { if (leaving) return; if (interactive && rl && tty) { wipe(); console.log(line); if (!now || now.question || rl.line) rl.prompt(true); } else console.log(line); }
// The words while you are still talking, in place of the prompt. Without words, the prompt comes back.
function showLive(text) { if (!interactive || !rl || !tty) return; if (text && !now && !rl.line) { wipe(); live = true; const s = clean(text).replace(/\s+/g, ' '), n = (process.stdout.columns || 80) - 6; process.stdout.write(C.dim + '\u{1F3A4} ' + (s.length > n ? '\u2026' + s.slice(1 - n) : s) + C.off); } else if (live) { wipe(); rl.prompt(true); } }

function setUp() {
  if (process.platform !== 'win32') { console.error('This is the Windows version. On a Mac, run ./offhand'); process.exit(1); }
  if (!claude && !process.env.OFFHAND_CLAUDE_JS) { console.error('Claude\'s program isn\'t here yet. In PowerShell:  winget install Anthropic.ClaudeCode   and then:  claude auth login'); process.exit(1); }
  fs.mkdirSync(RUN, { recursive: true });
  for (const d of fs.readdirSync(STATE)) { const m = /^run-(\d+)$/.exec(d); if (m && Number(m[1]) !== process.pid) { let there = true; try { process.kill(Number(m[1]), 0); } catch (e) { there = e.code === 'EPERM'; } if (!there) fs.rmSync(path.join(STATE, d), { recursive: true, force: true }); } }   // left over from a window that was closed
  instructions();
  const h = pipe.start(helper(STATE)); pipeName = h.name; ask = pipe.connect(pipeName); ask({ do: 'stop_file', path: file('STOP') });
  // Which window is this? By its title, because another one may be in front while this one opens.
  if (tty) { process.title = 'Offhand'; process.stdout.write('\x1b]0;Offhand\x07'); }
  const TERMINAL = /terminal|powershell|command prompt|visual studio code/i; let own = app && app.own;
  for (let i = 0; tty && !own && i < 25; i++) { own = (ask({ do: 'windows' }).windows || []).find(w => TERMINAL.test(w.app) && /^(Administrator: )?Offhand$/.test(w.title.trim())); if (!own) pipe.sleep(40); }
  if (!own) { const f = ask({ do: 'front' }); if (TERMINAL.test(f.app || '')) own = f; }
  if (own) { ownApp = own.pid; put('window', own.id); }
  tidy = () => { if (thinks) { kill(thinks.b); thinks = null; } quits(); watching.close(); voice.close(); bubble.close(); if (ears) try { ears.stdin.end(); ears.kill(); } catch (e) {} if (process.env.OFFHAND_KEEP_LOG) try { fs.appendFileSync(process.env.OFFHAND_KEEP_LOG, get('actions.log')); } catch (e) {} kill(warm); if (now) kill(now.b); try { h.child.kill(); } catch (e) {} try { fs.rmSync(RUN, { recursive: true, force: true }); } catch (e) {} };
  process.on('exit', tidy);
}
async function main() {
  const words = process.argv.slice(2);
  if (words[0] === '--help') { console.log('offhand                  type tasks, one after the other\noffhand "open Notepad"   one task\n\nWhile it works: hold Esc to stop, or type something to say it. /new starts a new conversation, /speak off: it only shows its answers, /watch: what it is waiting for, /settings: how it works for you, /quit ends.'); return; }
  setUp();
  // What you click or type on the screen takes the same way as what you type here. A click on Stop comes twice, as a file and as a message. If the file was quicker, the message comes after
  // the task, and it must not end what is waited for then: whoever sees the file has done it already.
  const hand = typed => bubble.start(RUN, { build: () => button(STATE), listen: byHand, noEars: NO_EARS, show: t => show(C.dim + t + C.off), stop: (why, file) => { if (now) return now.stop(why); voice.hush(); if (!file && Date.now() - stoppedAt > 1000) watching.stop(); }, answer: t => { if (now && now.question) { show(C.cyan + '\u203A ' + C.off + clean(t)); typed(t); } }, say: t => { show(C.cyan + '\u203A ' + C.off + clean(t)); typed(t); } });
  if (words.length) { process.on('SIGINT', () => { if (now) now.stop('you pressed Ctrl+C'); }); hand(t => { if (now && now.question) { put('reply', t); now.answered = now.question; now.question = ''; } else if (now) now.say(t); }); const r = await run(words.join(' ')); process.exit(r.ok ? 0 : r.how === 'stopped' ? 130 : 1); }
  const before = fromBefore(); if (before) { session = before.session || ''; history = before.history || []; size = before.size || 0; }
  interactive = true; warm = start(); const queue = []; let busy = false, talked = 0; const { STOP } = require('./ears.js'), { Meant } = require('./meant.js'); meant = new Meant(path.join(STATE, 'loudness')); voice.open();
  console.log(before ? C.dim + '\u2728 This is a new version of Offhand. Go on where you were.' + C.off : C.cyan + 'Offhand' + C.off + C.dim + ' for Windows. Tell me what to do. Hold Esc to stop, /quit to end.' + C.off);
  rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: C.cyan + '\u203A ' + C.off, terminal: !!tty }); rl.prompt();
  async function next() { if (busy || leaving) return; busy = true; while (queue.length) { if (isNew()) { forget(); return beginAgain(queue); } const job = queue.shift(), text = job.text || job; if (job.spoken) voice.said.add(text); order('working on'); voice.begins(text); watching.begins(job.order); const r = await run(text, job.note); order('working off'); watching.over(r); voice.finished(r); meant.over(NOT_ME.test(r.last || '') && !r.steps, Date.now()); warm = warm && !warm.gone && warm.session === session ? warm : start(); } busy = false; if (tty) { wipe(); console.log(''); } rl.prompt(); }
  // For "it doesn't hear me": what came from the ears, and what became of it. It goes with the window. Words only if they were meant for Offhand.
  const noted = (e, what) => { try { fs.appendFileSync(file('heard'), new Date().toISOString() + ' ' + e.on + ' loud ' + (e.bars || 0) + ' ' + what + '\n'); } catch (x) {} };
  // Something that it has watched for has happened, and Claude goes on with your words. Not into what you are just doing with Offhand.
  watching.quiet = () => !busy && !now && !thinks && !leaving && !queue.length && Date.now() - talked > 3000 && !has('typing') && (!rl.line || ask({ do: 'state' }).idle > 10); watching.go = job => { queue.push(job); next(); };
  heard = e => {
    const t = Date.now(), part = e.on === 'words' || e.on === 'early'; if (part) talked = e.text ? t : 0; else if (e.on === 'prompt') talked = e.soon ? t : 0; if (leaving) return; if (voice.hears(e, t)) { if (!part) noted(e, 'not counted: while it was speaking itself'); bubble.heard({ on: 'words', text: '' }); return showLive(''); }   // it heard itself, or that was only for the voice
    misheard.hear(e); bubble.heard(e, () => meant.is(e, t, !!now)); if (part) return showLive(e.text); if (e.on !== 'prompt') noted(e, e.why || '');
    if (e.on === 'ready' && watching.on) order('watching on'); if (e.on === 'ready') return show(C.dim + '\u{1F3A4} Listening. Just talk. /mic switches the microphone off.' + C.off); if (e.on === 'problem') return show(C.yellow + '\u26A0\uFE0F  ' + short(e.why, 200) + C.off); if (e.on === 'silent') return show(C.yellow + '\u26A0\uFE0F  I can\u2019t hear you: the microphone is muted in Windows. Press the key with the microphone on your keyboard.' + C.off); if (e.on === 'sound') return show(C.green + '\u{1F3A4} Now I can hear you.' + C.off);
    if (e.on === 'stop') { if (now) now.stop('you said "stop"'); else watching.hears(e, meant, t); return; } if (e.on !== 'prompt') return;
    // Money, security, dangerous commands ("careful"): a voice in the room must never allow that, not even a loud one. The same as on the Mac.
    if (now && /^careful/.test(now.question) && !/^(?:no|nope|no thanks?|don.t)[ .!]*$/i.test(e.text)) { noted(e, 'not taken: this question needs a click'); bubble.hint('Please click the answer for this one.'); show(C.dim + 'For this one, please click the answer or type it.' + C.off); return; }
    if (now && now.question) { if (meant.answers(e, t)) { show('\u{1F3A4} ' + clean(e.text)); put('reply', e.text); now.answered = now.question; now.question = ''; } else { bubble.hint('Was that you? Say it again, or click.'); show(C.dim + 'Was that you? Say it again, or type it.' + C.off); } return; }
    if (!meant.is(e, t, !!now)) { noted(e, 'left out'); if (meant.leftOut(e, t)) bubble.note('Was that for me? Say it again.'), show(C.dim + '\u201C' + short(e.text, 60) + '\u201D  Was that for me? Say it again.' + C.off); else showLive(''); return; }
    noted(e, 'taken: ' + short(e.text, 200) + (e.raw ? '   heard as: ' + short(e.raw, 200) : '')); meant.taken(e, t, !!now); show('\u{1F3A4} ' + clean(e.text) + (e.raw ? C.dim + '   (heard as \u201C' + short(e.raw, 80) + '\u201D)' + C.off : '')); if (voice.takes(e.text) || watching.typed(e.text)) return; if (/^(?:(?:okay|ok|please)[ ,]+)*(?:stop listening|(?:turn|switch) (?:off )?(?:the |your )?(?:mic|microphone)(?: off)?|microphone off)[ .!]*$/i.test(e.text)) return byHand(false);
    if (/^hello\?$/i.test(e.text)) return bubble.note('I\u2019m listening. What can I do?'), show(C.cyan + '\u{1F4AC} ' + C.off + 'I\u2019m listening. What can I do?'); if (now) return now.say(e.text); let rest = e.text; if (!busy) { const r = doInstantly(e.text, true, e.named || e.bars >= meant.near()); if (r === true) { meant.over(false, Date.now()); return; } if (r) rest = r; } queue.push(rest); next();
  };
  const listening = heard, own = require('./voice.js').command; let ahead = '', soon = null;
  heard = e => {
    if (!e.over && !voice.on && !voice.over) misheard.hear(e);   // while it speaks, voice.js first finds out whether that was you. Then it comes in the middle of listening()
    // The beginning of this sentence has been done already, see below: only what comes after it is still to do. Until 29 December 2026, "Next track. (0.8 s) And open YouTube." skipped two songs
    if (soon && !e.soon && e.text && /^(?:prompt|words|early)$/.test(e.on)) {
      const rest = e.from === soon.from ? Instant.after(soon.text, e.text) : Instant.polite(e.text) && Date.now() - soon.at < 5000 ? '' : null, done = e.on === 'prompt'; if (rest === null) { if (done || e.from !== soon.from) soon = null; else if (e.on === 'early') return; }   // in between, a word may be heard wrongly for a moment: only the end decides that it was something else
      else if (!rest) { if (done) { soon = null; listening({ on: 'words', text: '', named: false, bars: 0 }); } return; } else if (now && e.on !== 'words' && STOP.test(rest)) { stoppedWords = done ? '' : rest; if (done) soon = null; return now.stop('you said "stop"'); }
      else { e = Object.assign({}, e, { all: e.text, text: rest }); if (done) soon = null; }
    }
    if (thinks && has('STOP')) { stoppedWords = thinks.text; const why = get('STOP').trim(); forget(); halted(why); }
    if (stoppedWords && /^(?:prompt|words|early)$/.test(e.on)) { const was = stoppedWords; if (e.on === 'prompt') stoppedWords = ''; if (e.text === was) return; }
    if (thinks && (/^(?:prompt|words|early)$/.test(e.on) ? e.text !== thinks.text : e.on === 'stop' || e.on === 'dropped' || e.on === 'problem')) forget();
    listening(e); if (thinks && e.on === 'prompt') forget();                                                                   // it was for somebody else, or needs no Claude
    if (e.on === 'prompt' || e.on === 'stop' || e.on === 'words' && !e.text) ahead = ''; if (e.on !== 'words' && e.on !== 'early' || !e.text || e.over || busy || now || leaving || queue.length || voice.sounds || !meant.is(e, Date.now(), false)) return;
    // "Open Notepad and ...": it is needed in any case, so it starts while you are still talking. If it is already open, nothing happens yet
    if (!ahead && process.env.OFFHAND_AHEAD !== '0' && !fs.existsSync(path.join(STATE, 'apps'))) { const app = instants.opening(e.text); if (app) { ahead = app; noted(e, 'opens ahead: ' + app); if (!process.env.OFFHAND_DRY_RUN) ask({ do: 'open_app', name: app, behind: true }); } }
    // Clear at the first short pause already: it needn't wait for the long one. If you go on ("... and write hello"), that is the next thing you say
    if (e.on === 'early' && (e.named || e.bars >= meant.near()) && process.env.OFFHAND_EARLY !== '0') { const all = instants.line(e.text, true); if (all && Instant.soon(all) && !(voice.speaks() && all.some(x => x.tool === 'fact'))) { order('taken'); heard(Object.assign({}, e, { on: 'prompt', soon: true })); soon = { text: e.all || e.text, from: e.from, at: Date.now() }; return; } }   // no answer aloud while you may still be asking
    if (e.on === 'early' && / /.test(e.text) && !own(e.text) && !/^(?:hello|stop|cancel|stop listening|microphone off|(?:turn|switch) (?:off )?(?:the |your )?mic)/i.test(e.text) && !instants.line(e.text, true)) thinkAhead(e.text);
  };
  const typed = line => {
    line = line.trim(); if (!line) return now ? undefined : rl.prompt(); forget();
    if (now && now.question) { put('reply', line); now.answered = now.question; now.question = ''; return; }
    if (/^\/(quit|exit)$/i.test(line)) return process.exit(0); if (voice.typed(line) || watching.typed(line) || chosen(line)) return now ? undefined : rl.prompt();
    if (now) { if (/^(stop|cancel|halt|never ?mind)[ .!]*$/i.test(line)) now.stop('you typed "' + line + '"'); else now.say(line); return; }
    if (/^\/new$/i.test(line)) { session = ''; size = 0; history = []; kill(warm); warm = start(); console.log(C.dim + 'A new conversation.' + C.off); return rl.prompt(); }
    if (/^\/mic\b/i.test(line)) { if (!canHear()) show(C.yellow + NO_EARS + C.off); else byHand(/off$/i.test(line) ? false : /on$/i.test(line) ? true : !ears); return rl.prompt(); }
    if (/^\//.test(line)) { console.log(C.dim + 'There are /new, /mic, /speak, /watch, /settings and /quit.' + C.off); return rl.prompt(); }
    let rest = line; if (!busy) { const r = doInstantly(line, false); if (r === true) return rl.prompt(); if (r) rest = r; } queue.push(rest); next();
  };
  if (app) app.keeps(() => ({ session, history: history.slice(-12), size, mic: micWanted, watching: watching.on || watching.bell ? { all: watching.all, waits: watching.waits, clicks: watching.clicks, bell: watching.bell && watching.bell.list } : undefined }));   // should this crash
  rl.on('line', typed); hand(typed); if (before) watching.back(before.watching);
  // After a restart or a crash, the microphone is as it was. Otherwise the setting counts, and if that is off, it says once how to switch it on. Not to somebody who has switched it off: they know
  if (canHear() && process.env.OFFHAND_LISTEN !== '0') { if (before ? before.mic : settings.get(STATE, 'mic') === 'on') listen(true); else if (!before && !settings.chosen(STATE, 'mic') && settings.once(STATE, 'mic')) show(C.dim + 'The microphone is off until you switch it on: ' + (app ? 'click Turn On below, or type /mic.' : 'type /mic.') + C.off); }
  if (before && (before.queue || []).length) { queue.push(...before.queue); next(); }                                      // what you had said while it was changing
  setInterval(() => { if (!busy && !now && !thinks && !leaving && !queue.length && !rl.line && !voice.sounds && Date.now() - talked > 8000 && !has('typing') && isNew()) beginAgain([]); }, Number(process.env.OFFHAND_LOOK_EVERY) || 3000).unref();   // never in the middle of a task, or of what you say or type
  rl.on('SIGINT', () => { if (now) now.stop('you pressed Ctrl+C'); else if (!voice.hush() && !(watching.on && watching.stop())) process.exit(0); });
  rl.on('close', () => { if (leaving) return; (function wait() { if (busy) setTimeout(wait, 100); else process.exit(0); })(); });
}
module.exports = { describe };
if (require.main === module) main().catch(e => { console.error(C.red + '\u2716 ' + e.message + C.off); process.exit(1); });
