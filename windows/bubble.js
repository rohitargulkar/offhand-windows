// What the hand on the screen and the bubble beside it show (windows/button.cs draws them), and what a click there does.
// offhand.js says what happens: task(), look(), said(), over(), heard(), mic(). This makes one picture of it, and sends it whenever it has changed. Without the
// button, all of this does nothing, and the terminal works as before. The states and the texts are those of lib/button.swift, the reading times those of lib/bubble.js.
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { tame } = require('./app.js');

// How a long text is cut into pieces that can be read at a glance: the code of the Mac, taken out of lib/bubble.js.
let cutter = null;
function cut(text) {
  if (!cutter) {
    const all = fs.readFileSync(path.join(__dirname, '..', 'lib', 'bubble.js'), 'utf8').replace(/\r\n/g, '\n'), from = all.indexOf('var MAX_CHARS'), to = all.indexOf('// ---------------------------------------------------------------- one after another');
    if (from < 0 || to < from) throw new Error('lib/bubble.js has changed: windows/bubble.js doesn\'t find the cutting in it');
    const letters = s => ({ rangeOfComposedCharacterSequenceAtIndex: at => { let start = 0; for (const g of new Intl.Segmenter().segment(s)) { if (g.index > at) break; start = g.index; } return { location: start }; } });
    cutter = new Function('$', all.slice(from, to) + '\nreturn { numbered: numbered, stay: stay, most: MAX_CHARS, room: ROOM, linger: LINGER_MS };')(letters);
  }
  const room = t => t.length + (t.match(/[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFF60]/g) || []).length;    // a Chinese or Japanese letter takes the room of two
  for (let most = cutter.most; ; most = Math.round(most * 0.8)) { const l = cutter.numbered(text, most); if (most < 50 || l.every(p => room(p) <= cutter.room)) return l; }
}
const tidy = s => tame(String(s || '')).replace(/[\x00-\x09\x0B-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g, ' ').replace(/ *\n\s*/g, '\n').replace(/ {2,}/g, ' ').trim();   // what comes from a page must not turn the text round
const big = s => s ? s[0].toUpperCase() + s.slice(1) : '';

// From what is going on to what is shown: a symbol instead of the hand, one line or a heading with a line below, and at most one thing to click. A question has more.
function picture(s) {
  const p = o => Object.assign({ icon: '', voice: false, title: '', detail: '', spoken: false, tail: false, act: '', ask: null, busy: !!s.busy, mic: !!s.mic, starts: !!s.starts && !s.mic, watch: s.watch || '', tip: 'Offhand is ready' }, o), stop = s.busy ? 'stop' : '';
  if (s.busy && s.ask) return p({ icon: 'question', ask: s.ask, tip: 'Offhand has a question for you' });
  if (s.words) return p({ icon: 'mic', voice: true, title: s.words, spoken: true, act: stop, tip: 'Listening' });                     // your own words come first
  if (s.problem) { const m = /^(.{1,70}?[.!?]) +(?=\S)/s.exec(s.problem); return p({ title: m ? m[1].replace(/\.$/, '') : 'Needs attention', detail: m ? s.problem.slice(m[0].length) : s.problem, tail: true, act: stop, tip: 'Something needs your attention' }); }
  if (s.busy && s.hold) return p({ icon: 'pause', title: 'Go ahead, I\u2019ll wait.', act: 'stop', tip: 'Paused' });
  if (s.rings) return p({ icon: 'bell', title: s.rings, act: stop, tip: 'It has happened' });                                        // also in the middle of a task, for a moment
  if (s.note) return p({ icon: s.busy ? 'progress' : s.mic ? 'mic' : '', voice: !s.busy && !!s.mic, title: s.note, act: stop, tip: s.busy ? 'Working' : 'Listening' });
  if (s.stopped) return s.mic ? p({ title: 'Task stopped', detail: 'Hands-free on', voice: true, act: 'off', tip: 'Stopped' }) : p({ title: s.stopped === true ? 'Stopped' : 'Task stopped', detail: s.stopped === true ? '' : big(s.stopped), tip: 'Stopped' });
  if (s.busy) return p({ icon: 'progress', title: s.said || '', act: s.said ? 'stop' : '', tip: 'Working' });                           // the wheel alone says it all
  if (s.said) return p({ title: s.said, tip: 'Answering' });
  if (s.bell) return p({ icon: 'bell', title: s.bell, tip: 'It has happened' });
  if (s.watch) return p({ icon: 'eye', title: s.watch, detail: s.mic ? 'Hands-free on' : '', voice: !!s.mic, act: 'stop', tip: 'Watching' });
  return s.mic ? p({ icon: 'mic', voice: true, tip: 'Listening' }) : p({});
}

class Bubble {
  // asks: the number of the last question. It doesn't begin at 1, because the hand of the app outlives this program: no answer to a question from before may fit one of now
  constructor() { this.s = {}; this.last = ''; this.asks = Math.floor(Date.now() / 100) % 1e9; this.q = ''; this.parts = []; this.at = 0; this.text = ''; this.end = false; this.since = 0; this.clocks = {}; this.open = new Set(); this.ear = null; this.tries = 0; this.on = false; this.send = null; this.o = {}; }
  // One clock for each thing that goes away by itself. A new one takes the place of the old one.
  after(name, ms, f) { clearTimeout(this.clocks[name]); if (f) { this.clocks[name] = setTimeout(f, ms); if (this.clocks[name].unref) this.clocks[name].unref(); } }
  set(o) { if (!this.on) return; Object.assign(this.s, o); const p = JSON.stringify(picture(this.s)); if (this.send && p !== this.last) { this.last = p; this.send(p); } }
  passing(name, value, ms) { if (!this.on) return; this.after(name, ms, value ? () => this.set({ [name]: '' }) : null); this.set({ [name]: value }); }

  // ---- what offhand.js says
  task() { this.q = ''; this.read(''); ['words', 'problem', 'note', 'stopped'].forEach(k => this.after(k)); this.set({ busy: true, ask: null, hold: false, words: '', problem: '', note: '', stopped: '' }); }
  look(question, hold) {                               // every 60 ms while it works: has a question come or gone, does it wait for you?
    if (!this.on || question === this.q && !!hold === !!this.s.hold) return; const o = { hold: !!hold };
    if (question !== this.q) { this.q = question; const [head, ...rest] = question.split('\n'), text = tidy(rest.join('\n').replace(/\n+/g, '\n')); this.after('hint'); o.ask = text ? { id: ++this.asks, text, always: tidy(head.split('\t')[1]), hint: '' } : null; }
    this.set(o);
  }
  said(text) { this.read(text, false); }
  over(how, text, why) {
    this.q = ''; if (!this.on) return; ['words', 'note', 'hint'].forEach(k => this.after(k)); Object.assign(this.s, { busy: false, ask: null, hold: false, words: '', note: '' });
    if (how === 'done') return this.read(text, true); this.read(''); text = tidy(text) || 'Claude\u2019s program ended without an answer.';
    if (how === 'stopped') this.passing('stopped', tidy(why) || true, 6000); else this.passing('problem', text.length > 400 ? text.slice(0, 399) + '\u2026' : text, 15000);
  }
  // The text goes by in pieces. The last one stays until the next text comes, or for as long as it takes to read once the task is over.
  read(text, end) {
    if (!this.on) return; text = tidy(tidy(text).replace(/\*\*|`/g, '')); if (!text) { this.parts = []; this.text = ''; this.after('said'); return this.set({ said: '' }); } const again = text === this.text && this.parts.length; this.end = !!end;
    if (!again) { this.text = text; this.parts = cut(text); this.at = 0; } else if (this.at < this.parts.length - 1) return this.set({});  // the last words come twice: they don't begin again
    this.piece();
  }
  piece() {
    const last = this.at === this.parts.length - 1, ms = cutter.stay(this.parts[this.at], last); this.set({ said: this.parts[this.at] });
    this.after('said', last ? Math.max(ms, cutter.linger) : ms, last && !this.end ? null : last ? () => this.read('') : () => { this.at++; this.piece(); });
  }
  note(text) { this.passing('note', text, 5000); }
  // "Tell me when ...", see watching.js. What it waits for is there whenever nothing else is. What has happened comes at once, and then stays until you are back.
  watch(line) { this.set({ watch: tidy(line) }); }
  happened(text) { if (!this.on) return; if (!this.s.busy) this.read(''); ['note', 'stopped', 'bell'].forEach(k => this.after(k)); this.set({ bell: tidy(text), note: '', stopped: '' }); this.passing('rings', tidy(text), 8000); }
  back() { if (this.on && this.s.bell) this.after('bell', 4000, () => this.set({ bell: '' })); }
  hint(text) { if (this.on && this.s.ask) { this.set({ ask: Object.assign({}, this.s.ask, { hint: text }) }); this.after('hint', 6000, () => this.s.ask && this.set({ ask: Object.assign({}, this.s.ask, { hint: '' }) })); } }
  // The microphone. Its sign goes off when the program that listens has really ended, and not already when it was told to.
  mic(ear) { this.ear = ear; this.set({ starts: true }); ear.on('exit', () => { this.open.delete(ear); this.set({ mic: this.open.size > 0, words: '', starts: this.ear === ear ? false : !!this.s.starts }); }); }   // starts: it has been asked for, and takes a few seconds
  heard(e, yours) {                                    // yours(): is it meant for Offhand? What others say in the room isn't shown
    if (!this.on) return; if (e.on === 'ready') { this.open.add(this.ear); this.after('problem'); this.set({ mic: true, starts: false, problem: '' }); }
    else if (e.on === 'problem') this.passing('problem', tidy(e.why) || 'The microphone has stopped.', 15000);
    else if (e.on === 'silent') this.passing('problem', 'The microphone is muted. Press the key with the microphone on your keyboard.', 15000);
    else if (e.on === 'sound') this.passing('problem', '');
    else if (e.on === 'words' || e.on === 'early') this.passing('words', e.text && yours() ? tidy(e.text) : '', 6000);
    else this.passing('words', '');
  }

  // ---- what you click and type. It takes the same way as in the terminal, so the same rules hold
  clicked(e) {
    const o = this.o, now = this.s.ask ? this.s.ask.id : 0;
    if (e.do === 'stop') return o.stop('you clicked Stop', e.file); if (e.do === 'off') return o.listen(false); if (e.do === 'problem') { this.passing('problem', tidy(e.why), 10000); return o.show('\u26A0\uFE0F  ' + tidy(e.why)); }
    const text = tidy(e.text).replace(/\s+/g, ' '); if (!text || e.do !== 'answer' && e.do !== 'say') return;
    if (e.do === 'answer' || e.id) { if (!now || e.id !== now) return this.note('That question is over.'); this.after('hint'); this.set({ ask: null }); return o.answer(text); }   // only for the question that you saw
    if (now) return this.hint('This question came first. Please answer it, and then say it again.'); o.say(text);
  }

  close() { const c = this.child; this.on = false; this.send = this.child = null; Object.keys(this.clocks).forEach(k => clearTimeout(this.clocks[k])); if (c) try { c.kill(); } catch (e) {} }

  // ---- the program. It comes before the microphone, or it wouldn't know that it is on. run: the folder of this window. o: {say, answer, stop, listen, show}, and `build`, which gives the path of the program
  start(run, o) {
    const { app } = require('./app.js'); if (app) { cut('ready'); return app.start(this, run, o); }                                                                       // Offhand.exe has started this, and it is the hand
    const js = process.env.OFFHAND_BUTTON_JS; this.o = o; if (!js && (!process.stdout.isTTY || process.env.OFFHAND_DRY_RUN || process.env.OFFHAND_BUTTON === '0')) return;   // never in a test: it would be on your screen
    this.on = true; const begun = Date.now(), args = [run, String(process.pid)]; let c;
    try { cut('ready'); c = js ? spawn(process.execPath, [js, '--button'].concat(args), { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }) : spawn(o.build(), args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true, env: Object.assign({}, process.env, { OFFHAND_DEFAULTS: require('./settings.js').DEFAULTS }) }); } catch (e) { this.on = false; return o.show(e.message.split('\n')[0]); }
    let rest = ''; c.stdin.on('error', () => {}); c.on('error', e => o.show(e.message)); c.stdout.setEncoding('utf8');
    c.stdout.on('data', d => { rest += d; for (let i; (i = rest.indexOf('\n')) >= 0;) { const l = rest.slice(0, i); rest = rest.slice(i + 1); let e; try { e = JSON.parse(l); } catch (x) { continue; } this.clicked(e); } });
    c.on('exit', code => { if (this.child !== c) return; this.send = this.child = null; ['button', 'typing', 'aside'].forEach(f => { try { fs.unlinkSync(path.join(run, f)); } catch (e) {} }); if (Date.now() - begun > 60000) this.tries = 0; if (code !== 3 && ++this.tries < 3) setTimeout(() => this.start(run, o), 1000).unref(); else this.on = false; });   // 3: it can't be shown here
    this.child = c; this.send = p => { try { c.stdin.write(p + '\n'); } catch (e) {} }; this.last = ''; this.set({ mic: this.open.size > 0 });
  }
}
module.exports = { Bubble, picture, cut };
