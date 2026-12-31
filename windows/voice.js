// Offhand's own voice on Windows: what it says, when, and when it is quiet. The sound is made by voice.cs. What is said is the same as on the Mac (lib/listen.js, "Offhand's
// voice"): the answers to what you have spoken, its questions while it listens, and what you want read out. What you type is only answered in writing.
//
// It must not hear itself. The ears are told "speaking on" before the first sound, and "speaking off" a moment after the last one. In between, a sentence only counts if it begins
// with "Offhand", or if it is "stop" or "quiet". Whatever else is heard then never becomes a task, and never answers a question.
'use strict';
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { STOP, NAME } = require('./ears.js'), { asksFor } = require('./meant.js');
const ECHO = 300, SOON = 1500;                             // ms: the loudspeakers and the room are a little behind; how long its own words may still arrive after that

// ---------------------------------------------------------------- which words are said
// No paths, links, code or names of tools, and never a password or a code: whoever is in the room would hear it.
const SECRET = /\b(?:pass ?(?:words?|codes?|phrases?|keys?)|pin(?: (?:code|number))?s?|(?:security|verification|verify|confirmation|one.?time|log.?in|sign.?in|access|auth\w*|2fa|two.?factor|recovery|backup|activation|unlock|sms|entry|door|gate|your|the|this) codes?|codes? is|otp|cvv|cvc|(?:api|secret|private|recovery|product|licen[cs]e|security|encryption|bitlocker) keys?|(?:access|api|auth\w*) tokens?|secret|(?:card|account|routing|passport) (?:number|no\.?)s?|iban|social security|ssn|seed phrase)\b/i;
const NO_SECRET = /\b(?:error|zip|area|postal|country|exit|status|source|qr|bar|dress) codes?\b/gi;
const TELLS = new RegExp('(?:' + SECRET.source.slice(2, -2) + ')\\b[^.!?:=]{0,30}?(?::|=|\\b(?:is|was|are|reads|says)\\b)\\s*(?:now |currently |set to )?(["\\u201C\'\\u2018]?)([^\\s"\\u201D]+)', 'i');
const USUAL = /^(?:not|no|now|wrong|incorrect|correct|right|invalid|expired|saved|stored|kept|set|changed|updated|needed|required|requested|missing|empty|hidden|shown|in|on|at|under|behind|below|above|too|very|weak|strong|there|here|ready|unknown|different|the|a|an|your|sent|being|asked|still|already|only|for|from|to|what|where|it|that|this|and|or)[.,!?;]*$/i;
const ODD = /(?:^|[^\w.])(?:\d[ -]?){3,}\d?(?![\w%])|(?:^|\s)["'(]?(?=[^\s]*\d)(?=[^\s]*[a-z])[^\s]{5,}|(?:^|\s)["'(]?(?=[^\s]*\w)[^\s]*[#$^*+=~!@&?][^\s.,!?]+/i;   // what could be one: digits, letters with digits, letters with signs
const NEVER = /\b(?:\d[ -]?){12,18}\d\b|\b\d{3}-\d{2}-\d{4}\b|\b[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){3,8}\b|\b(?=[\w-]*(?:\d[a-z]|[a-z]\d))[\w-]{16,}(?![\w-]|\.\w)/gi;   // cards, accounts, keys: also without such a word near them
const SIGNS_IN = /\b(?:sign|log)(?:ging|ing)?[ -]?in\b|\bverif|\bconfirm|\bauthent/i, SIX = /(?:^|[^\w.])(?:\d{6}|\d{3}[ -]\d{3})(?!\w)/;
const CODE = /=>|[{};]\s*$|^\s*(?:const|let|var|import|export|function|class|def|return|#include|using|public|private)\b.*[=({;:]|<\/?[a-z][^>]*>|\$\w+\s*=|^\s*(?:PS |\$ |> )/i;
const TOOL = /\b(?:the )?(?:mcp__\w+|click_element|list_elements|read_text|read_aloud|type_text|press_key|do_plan|open_app|open_url|open_file|quit_app|close_tabs|find_files|move_files|move_mouse|click_when|keep_watch|ask_user)\b(?! ?\.\w)(?: tool)?/g;
const HIDDEN = 'There is a password or a code here, and I don\u2019t say those aloud.';

function withoutSecrets(s) {
  let before = false, said = false;
  return s.split(/(?<=[.!?])\s+/).map(one => {
    const about = SECRET.test(one.replace(NO_SECRET, '')), m = about && TELLS.exec(one), told = m && (m[1] || !USUAL.test(m[2])) && !/\?$/.test(one), alone = /^["'\u201C]?\S+["'\u201D]?$|^[\d -]+[.!?]?$/.test(one);
    const hide = about && (told || ODD.test(one) || /[:=]\s*["'\u201C]?\S{4,}$/.test(one)) || before && (alone || SIX.test(one)) || SIGNS_IN.test(one) && SIX.test(one); before = about && !hide && one.split(' ').length <= 8 || before && hide && alone;
    if (!hide) return one.replace(NEVER, 'a number'); if (said) return ''; said = true; return HIDDEN;
  }).filter(Boolean).join(' ');
}
function forSpeech(text, most) {                           // plain words, and no more than anybody wants to listen to
  let s = String(text).replace(/\r/g, '').replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g, '\n').replace(/!?\[([^\]\n]*)\]\([^)\s]*\)/g, '$1');
  s = s.split('\n').map(l => l.trim()).filter(l => !CODE.test(l)).map(l => l.replace(/^(?:#+ |> ?|[-*\u2022\u25E6\u25AA] |\d+[.)] )/, '')).join('\n');
  s = s.replace(/\b(?:https?|ftp|file):\/{2,3}(?:www\.)?([^\s\/?#"'<>)\]]*)[^\s"'<>)\]]*/gi, (m, host) => host.replace(/[.,!?;:]+$/, '') + (/[.,!?;]$/.exec(m) || [''])[0]).replace(/\b(?:www\.)?((?:[a-z0-9-]+\.)+[a-z]{2,6})\/[^\s"'<>)\]]*/gi, (m, host) => host + (/[.,!?;]$/.exec(m) || [''])[0]);
  // Of a path, only the last name: "C:\Users\me\My Files\Letter.pdf" is Letter.pdf
  const LAST = '([^\\\\/\\s"<>|?*:]+(?: [^\\\\/\\s"<>|?*:]+){0,6}?\\.[a-z0-9]{1,5}\\b|[^\\\\/\\s"<>|?*:]*)';
  s = s.replace(new RegExp('(?:\\b[a-z]:|\\\\|%\\w+%|\\$(?:env:)?\\w+|~|(?<=^|[\\s"\'(`])\\.{1,2})[\\\\/]+(?:[^\\\\/\\n"<>|?*:]+[\\\\/]+)*' + LAST, 'gi'), '$1').replace(new RegExp('(?<![\\w/])(?:/(?:home|usr|etc|var|tmp|users|opt|mnt)|desktop|documents|downloads|pictures|videos|music|onedrive)/(?:[^/\\n"<>|?*:]+/)*' + LAST, 'gi'), '$1').replace(/(?<![\w\/])(?:[\w.-]+[\\\/])+([\w-]+\.[a-z][a-z0-9]{0,4})\b/gi, '$1');
  s = s.replace(/`([^`\n]*)`/g, (m, c) => /[\\\/{}()<>=;$|&]|--|(?:^|\s)-\w/.test(c) ? 'the code' : c).replace(TOOL, 'a tool');
  s = s.replace(/_/g, ' ').replace(/[\u201C\u201D"*`#|<>\[\]{}\\\u2022\u25CF]/g, '').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D]/gu, '').replace(/\s*(?:\u2192|\u2190|\u00B7|\u2014|\s\u2013\s)\s*/g, ', ').replace(/ & /g, ' and ').replace(/\(\s*\)/g, '');
  s = s.replace(/\s*\n+\s*/g, '. ').replace(/([.!?:,])\s*\./g, '$1').replace(/^[\s.,;:]+/, '').replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim(); s = withoutSecrets(s);
  if (s.length <= most) return s; const cut = s.slice(0, most), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! ')); return end > most / 3 ? cut.slice(0, end + 1) : cut.replace(/\s\S*$/, '') + '.';
}

// ---------------------------------------------------------------- what you can say or type to it: the same sentences as in lib/commands.zsh
const ON = /^((please )?(talk|speak) to me( again)?|(say|speak) your answers( out loud| aloud)?|answer (me )?(out loud|aloud|with (a|your) voice)|(turn |switch )?(your |the )?voice on|(turn|switch) on (your |the )?voice)$/;
const OFF = /^(stop (talking|speaking)( to me)?|(don't|do not) (talk|speak)( to me)?( any more)?|be quiet|(turn |switch )?(your |the )?voice off|(turn|switch) off (your |the )?voice)$/;
const QUIET = /^(?:(?:okay|ok|please|just)[ ,]+)*(?:be |keep )?(?:quiet|silent|enough|hush|shut up|stop talking|that.s enough)(?:[ ,]+(?:please|now|for now|offhand))*[ .!]*$/i;   // while it speaks: only this once
function command(line) {
  let s = String(line).toLowerCase().replace(/\u2019/g, '\'').trim().replace(/[\s.!?,]+$/, '').replace(/\s+/g, ' '), was;
  do { was = s; s = s.replace(/^(?:hey |pay )?(?:off?[ -]?hand|offand),? (?=.)/, '').replace(/^(?:please|can you|could you|ok|okay|now),? (?=.)/, '').replace(/([^,]),? please$/, '$1'); } while (s !== was);
  return ON.test(s) ? 'on' : OFF.test(s) ? 'off' : '';
}

const NUMBERS = /^(?:\d.*|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|point|percent|dollars?|cents?|euros?|pounds?|degrees?|am|pm|oclock|half|first|second|third)$/;   // written "12", heard "twelve"
const words = s => String(s).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').split(' ').filter(w => w && !NUMBERS.test(w)), count = (s, re) => (String(s).match(re) || []).length;
const NAMED = new RegExp('\\b' + NAME + '\\b[\\s,.;:!?-]*', 'gi'), STOPS = /\b(?:stop|halt|cancel|abort|never ?mind)\b/gi, HUSHES = /\b(?:quiet|silence|silent|enough|hush|shut up)\b/gi, ANSWER = /^(?:(?:um+|uh+|okay|oh|well)[ ,.]+)*(?:yes|yeah|yep|sure|no|nope|always|okay|ok|go ahead|don.t)\b/i;
const NOT_ME = /^\s*That wasn.?t for me, I think\.?\s*$/i, clean = s => String(s).replace(/[\x00-\x1F\x7F-\x9F]/g, ' ').slice(0, 60);

// ---------------------------------------------------------------- when it speaks, and when it is quiet
// o: state (folder), order(line) to the ears, show(line), listening(), working(), stop(why), meant(), and get, put, has, drop for files in the run folder
class Voice {
  constructor(o) { this.o = o; this.child = null; this.deadAt = 0; this.id = 0; this.on = this.sounds = this.over = this.hushed = this.due = this.spoken = false; this.text = this.mode = this.asked = this.wanted = this.noted = ''; this.endedAt = this.talks = this.since = 0; this.next = null; this.lines = []; this.said = new Set(); this.complained = false; }
  setting() { try { return fs.readFileSync(path.join(this.o.state, 'speaks'), 'utf8').trim(); } catch (e) { return ''; } }
  speaks() { return !/^off/.test(this.setting()); }
  open() { this.timer = setInterval(() => this.tick(), 50); this.timer.unref(); }
  close() { clearInterval(this.timer); const c = this.child; this.child = null; if (c) try { c.kill(); } catch (e) {} }

  // ---- the program
  start() {
    if (this.child) return true; const files = process.env.OFFHAND_VOICE_FILES, js = process.env.OFFHAND_VOICE_JS; if (process.env.OFFHAND_DRY_RUN && !files && !js) return false;   // a test never makes a sound
    if (Date.now() - this.deadAt < 60000) return false; const name = (/^on +(\S.*)/.exec(this.setting()) || [])[1], args = (js ? [js] : []).concat(files && !js ? ['--file', files] : [], name ? [name] : []); let c, rest = '';
    try { c = spawn(js ? process.execPath : require('./compile.js').voice(this.o.state), args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }); } catch (e) { this.fail(e.message); return false; }
    this.child = c; c.stdin.on('error', () => {}); c.on('error', () => {}); c.on('exit', () => { if (this.child === c) this.fail(''); }); c.stdout.setEncoding('utf8');
    c.stdout.on('data', d => { rest += d; for (let i; (i = rest.indexOf('\n')) >= 0;) { const l = rest.slice(0, i).trim().split('\t'); rest = rest.slice(i + 1); if (this.child === c) this.told(l[0], l[1] || '', l[2] || ''); } }); return true;
  }
  write(line) { try { this.child.stdin.write(line + '\n'); } catch (e) {} }
  told(what, a, b) {
    if (what === 'ready') { this.o.drop('no-voice'); const w = this.wanted; this.wanted = ''; const plain = s => s.replace(/^Microsoft /i, '').toLowerCase(); if (w && !plain(a).startsWith(plain(w))) { this.save(''); this.o.show('There is no voice called \u201C' + clean(w) + '\u201D here. There are: ' + b.replace(/Microsoft /g, '').split(',').join(', ') + '.'); } }
    else if (what === 'says') this.lines = this.lines.slice(-1).concat(b);
    else if (what === 'ends' && Number(a) === this.id) this.ended(); else if (what === 'problem') this.fail(a);
  }
  ended() {
    if (!this.sounds) return; this.sounds = false; this.mode = ''; this.endedAt = Date.now(); if (!this.o.working()) this.o.drop('busy');
    clearTimeout(this.echo); if (this.on) this.echo = setTimeout(() => { this.on = false; this.o.order('speaking off'); }, ECHO);
  }
  fail(why) {
    const c = this.child; this.child = null; this.deadAt = Date.now(); if (c) try { c.kill(); } catch (e) {} this.ended(); this.o.put('no-voice', '1');   // so read_aloud says that it can't, see hands.js
    if (!this.complained) { this.complained = true; this.o.show('\u26A0\uFE0F  Offhand\u2019s voice doesn\u2019t work just now' + (why ? ': ' + String(why).split('\n')[0].slice(0, 200) : '.')); }
  }

  // ---- speaking
  say(text, mode) {
    text = forSpeech(text, mode === 'read' ? 8000 : 400); if (!/[\p{L}\p{N}]/u.test(text)) return; if (!this.o.working()) this.o.drop('STOP'); else if (this.o.has('STOP')) return;
    if (this.o.heardElsewhere && this.o.heardElsewhere()) return this.o.show('Another Offhand window is listening and would hear me, so I don\u2019t speak here.');
    if (!this.start()) return; const t = Date.now(); clearTimeout(this.echo); this.text = (this.sounds || t - this.endedAt < SOON ? this.text.slice(-600) + ' ' : '') + text; this.mode = mode; this.since = t; this.lasts = 8000 + text.length * 150;
    this.on = true; this.over = this.hushed = false; this.o.order('speaking on'); this.sounds = true; this.write('say ' + (++this.id) + ' ' + text);   // first the ears, then the voice
  }
  soon(text, mode) { this.next = { text, mode, until: Date.now() + 8000 }; this.flush(); }                                       // not into your sentence: then it waits a moment
  tell(text) { if (!this.speaks()) return; const reads = this.sounds && this.mode === 'read'; this.next = { text, mode: 'tell', after: reads, until: Date.now() + (reads ? 900000 : 8000) }; this.flush(); }   // what you have waited for (watching.js): also if it doesn't listen, and after what it is reading out
  flush() { const n = this.next, t = Date.now(); if (n && n.after && this.sounds) return; if (!n || this.talks && t - this.talks < 1200) { if (n && t > n.until) this.next = null; return; } this.next = null; this.say(n.text, n.mode); }
  answer(text) { if (this.speaks() && this.o.listening() && !(this.sounds && this.mode === 'read')) this.soon(text, 'answer'); }
  hush() { this.next = null; if (!this.sounds) return false; if (!this.hushed) { this.hushed = true; this.write('quiet'); } return true; }      // true: it was speaking
  cut() { if (this.on) { clearTimeout(this.echo); this.on = false; this.o.order('speaking cut'); } this.hush(); }                    // you are talking to it: quiet, but the ears keep what you say
  tick() {
    const o = this.o, t = Date.now(), busy = o.working();
    if (this.sounds) { if (o.has('STOP')) this.hush(); else if (!busy && !o.has('busy')) o.put('busy', process.pid); if (t - this.since > this.lasts) this.fail('it didn\u2019t come to an end.'); }   // busy: so Alt + the Copilot key silences it, too
    if (o.has('aloud')) { const w = o.get('aloud'), i = w.indexOf('\n'); o.drop('aloud'); if (w.slice(0, i) === 'read' && !o.has('STOP')) this.say(w.slice(i + 1), 'read'); }   // from the tool read_aloud
    const q = busy && o.listening() ? o.get('question') : '';
    if (q !== this.asked) { this.asked = q; if (q && this.speaks()) this.soon(q.split('\n').slice(1).join(' '), 'question'); else if (!q) { if (this.mode === 'question') this.hush(); if (this.next && this.next.mode === 'question') this.next = null; } }
    if (this.next) this.flush();
  }

  // ---- the tasks, see offhand.js
  begins(task) { this.spoken = this.said.delete(task); this.due = false; this.noted = ''; if (this.mode !== 'read') this.hush(); this.next = null; }
  note(text) { if (this.due) { this.due = false; if (!NOT_ME.test(text)) { this.noted = text; this.answer(text); } } }               // you have said something meanwhile, so this is the answer to that
  finished(r) { if (!this.spoken || r.how === 'stopped') return; if (r.how === 'error') this.answer('Claude hit an error.'); else if (r.last && r.last !== this.noted && !NOT_ME.test(r.last)) this.answer(r.last); }
  save(s) { const f = path.join(this.o.state, 'speaks'); try { if (s) fs.writeFileSync(f, s + '\n'); else fs.unlinkSync(f); } catch (e) {} }
  set(what) {                                              // /speak on|off|NAME
    what = clean(what).trim(); if (/^(off|no)$/i.test(what)) { this.save('off'); if (this.mode !== 'read') this.hush(); } else if (/^(on|yes)$/i.test(what)) this.save(''); else if (/^\p{L}/u.test(what)) { this.save('on ' + what); this.wanted = what; if (this.child) this.write('voice ' + what); else this.start(); }
    else if (what) return this.o.show('Like this: /speak on, /speak off, or the name of a voice, such as /speak Zira.');
    const name = (/^on +(\S.*)/.exec(this.setting()) || [])[1]; if (!this.speaks()) return this.o.show('Offhand only shows its answers. /speak on: it also says them.');
    this.o.show('When you talk to it, Offhand says its answers' + (name ? ', with the voice ' + name : '') + '. "Stop", "quiet" or Esc silences it. /speak off: never.\nMore voices are free: Settings, Time & language, Speech, Add voices.');
  }
  switched(to, aloud) { this.save(to === 'off' ? 'off' : ''); if (to === 'off') { this.hush(); this.o.show('\u{1F507} I only show my answers now. \u201CTalk to me\u201D brings my voice back.'); } else { this.o.show('\u{1F50A} I say my answers now.'); if (aloud) this.answer('I say my answers now.'); } }
  typed(line) {                                            // true: that was only for the voice
    this.said.delete(line); const m = /^\/speak\b(.*)$/i.exec(line); if (m) { this.set(m[1]); return true; }
    if (this.sounds && (QUIET.test(line) || STOP.test(line) && !this.o.working())) return this.hush(); const c = command(line); if (c) this.switched(c, false); return !!c;
  }
  takes(text) {                                            // you have said this, and it counts. true: that was only for the voice
    this.hush(); const c = command(text); if (c) { this.switched(c, true); return true; }
    if (/^hello\?$/i.test(text)) this.answer('I\u2019m listening.'); else if (this.o.working()) this.due = true; else this.said.add(text); return false;
  }

  // ---- what the ears hear. true: that is dealt with
  own(w) { const mine = new Set(words(this.text)); return w.length ? w.filter(x => mine.has(x)).length / w.length : 1; }              // how much of it could be its own words
  behind(text) {                                           // what comes after its own words. Two of them in a row are its own
    const w = String(text).split(/\s+/).filter(Boolean), mine = ' ' + words(this.text).join(' ') + ' '; let from = 0;
    for (let i = 1; i < w.length; i++) { const two = words(w[i - 1] + ' ' + w[i]).join(' '); if (two.includes(' ') && mine.includes(' ' + two + ' ')) from = i + 1; } return w.slice(from).join(' ');
  }
  near() { return this.lines.length ? this.lines.join(' ') : this.text; }                                                             // what can still be in the ears: the sentence that it says, and the one before
  called(e) {                                              // its name, more often than it says that itself: what follows. Otherwise null
    const all = [...e.text.matchAll(NAMED)]; if (all.length + (e.named ? 1 : 0) <= count(this.near(), NAMED)) return null; const m = all[all.length - 1]; let w = (m ? e.text.slice(m.index + m[0].length) : e.text).trim().split(/\s+/).filter(Boolean);
    const mine = ' ' + words(this.text).join(' ') + ' '; let n = 0; for (let i = 2; i <= w.length && mine.includes(' ' + words(w.slice(0, i).join(' ')).join(' ') + ' '); i++) n = i; return w.slice(n).join(' ');   // while it falls silent, a few of its words may still be in there
  }
  hears(e, t) {
    if (e.on === 'ready') { if (this.speaks()) this.start(); if (this.on) this.o.order('speaking on'); return false; }
    if (e.on === 'stop' || e.on === 'dropped') { if (e.on === 'stop') this.hush(); this.talks = 0; this.over = false; return false; }
    if (!/^(?:words|early|prompt)$/.test(e.on)) return false; const done = e.on === 'prompt', text = e.text || '', o = this.o, meant = o.meant();
    if (!text) { this.talks = 0; this.over = false; return false; }                         // that was nothing
    if (!e.over && !this.over && !this.on) {
      if (!done) { this.talks = meant.is(e, t, o.working()) ? t : 0; return false; } this.talks = 0;
      return this.endedAt > 0 && (t - this.endedAt < 2500 && QUIET.test(text) || t - this.endedAt < SOON && this.own(words(text)) >= 0.5);
    }
    const rest = this.called(Object.assign({}, e, { text })), without = rest === null ? '' : rest.split(' ').filter(w => !words(this.text).includes(words(w)[0])).join(' ');
    const ends = rest === null ? count(text, STOPS) > count(this.near(), STOPS) ? 'stop' : count(text, HUSHES) > count(this.near(), HUSHES) ? 'quiet' : '' : STOP.test(rest) || STOP.test(without) ? 'stop' : QUIET.test(rest) ? 'quiet' : '';
    const after = this.behind(text), w = words(after), yours = rest === null && !ends && w.length > 0 && this.own(w) < 1 / 3 && (this.asked ? ANSWER.test(after) : w.length > 1 && asksFor(after) > 1 || w.length > 4) && meant.is({ text: after, bars: e.bars }, t, true);
    if (rest !== null || ends || yours) { this.cut(); this.over = true; } if (ends === 'stop') o.stop('you said "stop"'); if (!done) return true; this.over = false; if (!this.asked && command(rest === null ? after : rest) === 'off' && !QUIET.test(rest === null ? after : rest)) this.switched('off'); if (ends) return true;
    if (rest !== null) { e.text = rest ? rest[0].toUpperCase() + rest.slice(1) : 'Hello?'; e.named = true; return false; }
    if (yours) { if (this.asked) { if (o.hint) o.hint('Was that you? Say it again, or click.'); o.show('Was that you? Say it again, or type it.'); } else if (meant.leftOut({ text: after, bars: e.bars }, t)) { if (o.note) o.note('Was that for me? Say it again.'); o.show('\u201C' + clean(after) + '\u201D  Was that for me? Say it again.'); } } return true;
  }
}
module.exports = { Voice, forSpeech, command };
