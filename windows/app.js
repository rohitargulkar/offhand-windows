// Offhand as an app of its own: what offhand.js needs if it was started by Offhand.exe (app.cs) and not in a terminal. There is no console then. What would be shown in the terminal goes to
// the window of the app, line by line, and what is typed and clicked there comes from it. Everything else is the same program: the same tasks, rules and stops.
//   offhand.js --app        only Offhand.exe starts it like this. It tells it what it needs in OFFHAND_AGAIN, OFFHAND_APP_EXE, OFFHAND_APP_IS, OFFHAND_APP_ARGS, OFFHAND_FELL and OFFHAND_FALLS
//   app.js --guard FOLDER   looks after Offhand.exe while no offhand.js is behind it, usually for less than a second
// If Offhand.exe is gone without a word, it has crashed, and this starts another one, which then starts the next of these. If this one crashes, Offhand.exe does the same for it.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), { PassThrough, Writable } = require('stream');
const NEWER = 76, FALLS = 3, SOON = 600;                   // how it ends if Offhand.exe itself is an old one; so many crashes in so many seconds, and it stays down

// What a line in the terminal is, by the sign that it begins with. The window has signs of its own (app.cs)
const KINDS = [[/^\u203A /, 'you'], [/^\u{1F3A4} (?!Now I can hear you)/u, 'voice'], [/^\u{1F4AC} /u, 'answer'], [/^\u2753 /, 'question'], [/^\u2705 /, 'done'], [/^\u25A0 /, 'stopped'], [/^(?:\u2716|\u26A0\uFE0F) +/, 'problem'], [/^\u26A1 /, 'quick'], [/^\u{1F514} /u, 'bell'], [/^\u{1F441} +/u, 'watch'], [/^ {2}\u26A0\uFE0F +/, 'hitch'], [/^ {2}(?=\S)/, 'step']];
// More than a few accents on one letter end Offhand.exe: what draws the letters in Windows can't take them. 3,000 of them did, in one answer
const tame = s => s.replace(/(\p{M}{8})\p{M}+/gu, '$1'), LONG = 20000;                 // characters that the window shows of one line. The rest would only make it slow
const SIGN = /^\s*(?:(?:\p{Extended_Pictographic}|\u2022)\uFE0F?\s*)+/u, big = s => s ? s[0].toUpperCase() + s.slice(1) : '';
function entry(text) {
  text = String(text).replace(/\x1b\[[\d;]*m/g, '').trimEnd(); if (!text.trim() || /^Offhand for Windows\. |^\u{1F3A4} Listening\. Just talk\. |^\u{1F507} The microphone is off\. /u.test(text)) return null;   // the window says these things in its own way
  const k = KINDS.find(x => x[0].test(text)), kind = k ? k[1] : 'note'; let s = k ? text.replace(k[0], '') : text;
  if (kind === 'step' || kind === 'note') s = s.replace(SIGN, ''); if (kind === 'step') s = big(s); if (kind === 'question') s = s.replace(/ {2}yes \/ no(?: \/ always)?, or say what to do instead$/, '');
  s = tame(s.trim()); return { app: 'line', kind, text: s.length > LONG ? s.slice(0, LONG) + '\u2026 (and ' + (s.length - LONG).toLocaleString('en-US') + ' more characters)' : s };
}

// Is Offhand.exe still made from the newest button.cs and app.cs? If not, the new one takes its name. A program that is running can be renamed, but not overwritten. is: the sum of the one
// that runs. install.ps1 may have put the new one there already. One that Windows didn't start (app-blocked, see Restore() in app.cs) isn't tried again
const sum = b => require('crypto').createHash('sha256').update(b).digest('hex');
function newest(exe, state, is) {
  const dir = path.dirname(exe); try { for (const f of fs.readdirSync(dir)) if (/^Offhand-\d+\.old\.exe$/.test(f)) try { fs.unlinkSync(path.join(dir, f)); } catch (e) {} } catch (e) {}      // one that is still running stays until the next time
  let blocked = ''; try { blocked = fs.readFileSync(path.join(state, 'app-blocked'), 'utf8').trim(); } catch (e) {}
  let built; try { built = fs.readFileSync(require('./compile.js').button(state)); if (sum(built) === is || sum(built) === blocked) return true; if (built.equals(fs.readFileSync(exe))) return false; } catch (e) { return true; }                               // offhand.js has looked whether it can be built. If not, the old one goes on
  const old = path.join(dir, 'Offhand-' + Date.now() + '.old.exe'); try { fs.renameSync(exe, old); } catch (e) { return true; } try { fs.writeFileSync(exe, built); return false; } catch (e) { try { fs.renameSync(old, exe); } catch (x) {} return true; }
}

// Offhand.exe has crashed: another one, or, after the fourth crash in ten minutes, only a message (Gone() in app.cs). falls: when that was, with an x if it was Offhand.exe itself
function again(exe, state, falls, args) {
  const now = Date.now() / 1000, all = String(falls || '').split(',').filter(t => t && now - parseInt(t) < SOON).concat(Math.round(now) + 'x'), more = all.length <= FALLS;
  try { fs.appendFileSync(path.join(state, 'app-crashes'), new Date().toISOString() + ' Offhand.exe is gone. ' + (more ? 'Another one starts.' : 'It was the ' + all.length + '. crash in ten minutes, so that was all.') + '\n'); } catch (e) {}
  try { spawn(exe, (more ? ['--fallen', all.join(',')] : ['--gone']).concat(String(args || '').split(' ').filter(Boolean)), { stdio: 'ignore', detached: true, env: Object.assign({}, process.env, { OFFHAND_STATE: state }) }).unref(); } catch (e) {}
}
// While no offhand.js is behind Offhand.exe, that has nobody who would notice a crash. This looks at it until the file "guarded" is gone, or is about another one
function guard(state) {
  const f = path.join(state, 'guarded'), read = () => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } }, was = read(); let g; try { g = JSON.parse(was); } catch (e) { return; }
  setInterval(() => { if (read() !== was) process.exit(0); try { process.kill(g.pid, 0); return; } catch (e) { if (e.code === 'EPERM') return; } if (read() !== was) process.exit(0); try { fs.unlinkSync(f); } catch (e) {} again(g.exe, state, g.falls, g.args); process.exit(0); }, 150);
}

class App {
  constructor(state) {
    // The name may come in small letters: the start menu and Windows' own start did that on 30 December 2026, and then no new version was ever taken
    const e = process.env; this.state = state; this.exe = e.OFFHAND_APP_EXE || ''; this.note = e.OFFHAND_AGAIN || path.join(state, 'again-app'); this.fell = this.down = e.OFFHAND_FELL === '1'; this.o = this.kept = null; this.early = []; this.was = ''; this.over = false; e.OFFHAND_AGAIN = this.note;
    if (this.exe && e.OFFHAND_APP_IS && /^offhand\.exe$/i.test(path.basename(this.exe)) && !newest(path.join(path.dirname(this.exe), 'Offhand.exe'), state, e.OFFHAND_APP_IS)) process.exit(NEWER);
    this.own = { pid: process.ppid, id: 0 };               // 0: every window of that program is Offhand's own, see isOwn() in hands.js and own-window.js
    process.argv.splice(2); ['OFFHAND_TTY', 'OFFHAND_BUTTON_JS', 'OFFHAND_APP_EXE', 'OFFHAND_APP_IS', 'OFFHAND_FELL'].forEach(k => delete e[k]);
    this.mic = ''; this.listen = e.OFFHAND_LISTEN || '';
    // The real input and output belong to the conversation with Offhand.exe. For the rest of the program, there is nothing to read, and what it writes there goes nowhere
    let rest = ''; const real = process.stdin; real.setEncoding('utf8'); real.on('data', d => { rest += d; for (let i; (i = rest.indexOf('\n')) >= 0;) { const l = rest.slice(0, i); rest = rest.slice(i + 1); let m; try { m = JSON.parse(l); } catch (x) { continue; } this.hears(m); } });
    real.on('end', () => this.alone()); real.on('error', () => this.alone());
    Object.defineProperty(process, 'stdin', { value: new PassThrough(), configurable: true }); Object.defineProperty(process, 'stdout', { value: new Writable({ write(a, b, done) { done(); } }), configurable: true });
    console.log = (...a) => this.line(a.join(' '));
  }
  write(text) { const b = Buffer.from(text + '\n'); try { for (let n = 0; n < b.length;) n += fs.writeSync(1, b, n); } catch (e) {} }      // at once, also right before the end
  line(text) {
    if (/^\u2728 /.test(text) && this.fell) { this.fell = false; return; }                                      // it begins again because it has crashed, and not because there is a new version
    const e = entry(text); if (e) this.write(JSON.stringify(e)); this.keep();
  }
  // ---- what is clicked and typed there. Each has a number, and the answer to that comes first: if this ends now, it is sent again, and otherwise never twice
  hears(m) {
    if (m.n) this.write(JSON.stringify({ app: 'got', n: m.n })); if (m.do === 'quit') { this.over = true; process.exit(0); } if (!this.o) return void this.early.push(m);
    if (m.do !== 'mic') { this.bubble.clicked(m); if (m.do === 'off') this.keep(true); return; }   // off is written down at once: a crash right after it must not switch it on again. The same below for on
    if (require('./ears.js').there() || process.env.OFFHAND_EARS_JS) { this.o.listen(true); this.keep(true); } else console.log('\u26A0\uFE0F  ' + this.o.noEars);
  }
  // From bubble.js, instead of starting the hand: that is there already
  start(bubble, run, o) {
    this.bubble = bubble; this.run = run; this.o = o; bubble.on = true; bubble.o = o; bubble.send = p => { this.write(p); this.keep(); }; 
    // Have you switched the microphone while this was only starting? It is asked for as late as possible, right before offhand.js would begin to listen: then it isn't on for a single moment. From
    // here on, only the file "kept" knows that it is off
    try { this.mic = fs.readFileSync(path.join(this.state, 'app-mic'), 'utf8').trim(); } catch (e) {} if (this.mic === 'off') { process.env.OFFHAND_LISTEN = '0'; require('./settings.js').set(this.state, 'mic', 'off'); this.keep(true); } this.write(JSON.stringify({ app: 'run', folder: run, mic: this.mic }));
    bubble.last = ''; bubble.set({ mic: bubble.open.size > 0 });
    if (this.down) bubble.passing('problem', 'Offhand had stopped. It goes on now. If it was in the middle of a task, please look how far it got.', 15000);
    setImmediate(() => { this.early.splice(0).forEach(m => this.hears(m)); if (this.mic === 'on') this.hears({ do: 'mic' }); });
  }
  // ---- what has to survive a crash: the conversation, the microphone, and what it is waiting for. It is written down whenever something has happened, so nothing has to look at a clock
  keeps(f) { this.kept = f; this.keep(); }
  keep(now) {
    if (!this.kept) return; const write = () => { this.soon = null; const s = JSON.stringify(this.kept()); if (s === this.was || this.over) return; const f = path.join(this.run, 'kept'); try { fs.writeFileSync(f + '.new', s); fs.renameSync(f + '.new', f); this.was = s; } catch (e) {} };
    if (now) write(); else if (!this.soon) { this.soon = setTimeout(write, 250); this.soon.unref(); }
  }
  alone() {                                                // Offhand.exe is gone, and you haven't quit
    if (this.over) return; this.over = true; try { if (this.kept) fs.writeFileSync(this.note, JSON.stringify(this.kept())); } catch (e) {} process.env.OFFHAND_LISTEN = this.listen;
    process.on('exit', () => { if (this.exe && !fs.existsSync(path.join(this.state, 'guarded'))) again(this.exe, this.state, process.env.OFFHAND_FALLS, process.env.OFFHAND_APP_ARGS); }); process.exit(1);   // only when everything of this one has ended: the microphone, the helper, Claude. If the guard is there, it does it
  }
}

let app = null;
// The very first thing in offhand.js. In a terminal, it is null, and nothing here does anything
function begin() { if (process.argv[2] === '--app' && !app) app = new App(process.env.OFFHAND_STATE || path.join(os.homedir(), '.offhand')); return app; }
module.exports = { begin, entry, newest, tame, get app() { return app; } };
if (require.main === module && process.argv[2] === '--guard') guard(process.argv[3]);
