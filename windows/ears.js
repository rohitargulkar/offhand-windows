// Offhand's ears on Windows: listens, and says what was said. Everything happens on this computer; no sound leaves it, and none is kept.
//   node ears.js              hears the microphone (windows/mic.cs) until its input closes
//   node ears.js FILE.wav     hears a file instead, for tests
// It writes one line of JSON for each thing: {on: "ready"}, "words" (so far), "early" (you pause, so this may have been all), "prompt", "stop", "dropped", "problem". Each has
// `bars` (how loud, 0 to 15), `named` (it began with "Offhand") and `from` (when it began, the same for all events of one sentence). It takes lines, too: "working on|off", "watching on|off" (for something after a task: "stop" ends that, too), "speaking on|off|cut" (Offhand's own voice), "mute on|off", "pause 1.5", "taken" (that has been done, forget it).
// While Offhand speaks, the microphone hears that, too. Then only the last seconds are looked at, more often, and each event says "over": windows/voice.js finds out whether it was you.
// "speaking off" forgets what was heard meanwhile. "speaking cut" keeps it, because it was cut short for you, and you are still talking.
// While the microphone is muted in Windows, the speech model isn't kept in memory: that is 700 MB of 750. When it comes back on, the model needs about 2 seconds. What you say meanwhile is kept and
// caught up with, so nothing is lost. (Switched off in Offhand, this whole program ends.)
// The numbers are those of lib/ears.swift on the Mac, where they were tried out for days.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const SPEECH = process.env.OFFHAND_SPEECH || path.join(process.env.OFFHAND_STATE || path.join(os.homedir(), '.offhand'), 'speech'), RATE = 16000, WINDOW = 512;
const LOOK_BACK = 0.6, WORD_GAP = 0.16, WHOLE_GAP = 0.4, PHRASE_GAP = 0.7, UNFINISHED = 1.5, LONGEST = 60, OVER = 2.5;

// ---- what the words mean for the ears
const NAME = '(?:off?[ -]?hands?|offand|off[ -]?end)', name = new RegExp('^(?:(?:hey|hi|hello|okay|ok|yo|so|and|oh|er|h?[ue]?m+|uh)[\\s,.!]+)*(?:pay )?' + NAME + '\\b[\\s,.;:!?-]*', 'i');
const STOP = /^(?:(?:okay|ok|no|hey|please|wait|oh)[\s,.!]+)*(?:stop|cancel|halt|never ?mind|abort)(?:[\s,.!]+(?:stop|it|that|this|now|please|everything|offhand|no|cancel))*[\s.!]*$/i;
const WHOLE = /^(?:(?:okay|ok|please|can you|and|now|just|um+|uh+)[\s,]+)*(?:scroll (?:up|down)(?: (?:a (?:bit|little|lot)|more|again|further))?|(?:go )?back|zoom (?:in|out)|louder|quieter|mute|unmute|pause|play|next(?: song| one)?|previous(?: song)?|turn it (?:up|down)(?: a (?:bit|little))?|again|close this tab|new tab)(?:[\s,]+please)?[\s.!]*$/i;
const OPEN_END = /(?:\b(?:and|or|but|the|a|an|to|of|for|with|in|on|at|my|your|is|are|that|then|so|because|if|when|from|about|into|like|can (?:we|you|i)|could you|i want(?: you)?(?: to)?|look for|search for|open|tell|ask)|,|\.\.\.|\u2026)\s*$/i;
const NOTHING = /^[\s.,!?-]*$|^(?:um+|uh+|hmm+|mm+|yeah|mhm|okay|ok|oh|huh)[\s.,!?]*$/i;

class Ears {
  // hear(samples) -> text; voiced(samples of WINDOW) -> is that a voice?; send(event); all times are in seconds of sound
  constructor(o) { Object.assign(this, o); this.pause = o.pause || 1.5; this.at = 0; this.past = []; this.rest = new Float32Array(0); this.working = this.speaking = this.watching = this.muted = false; this.took = 0; this.reset(); }
  reset() { this.parts = []; this.from = -1; this.last = -1; this.asked = -1; this.text = ''; this.early = ''; this.stopped = false; this.peeked = 0; this.power = []; this.over = this.speaking; }
  order(line) { const [k, v] = line.trim().split(/\s+/); if (k === 'taken') { if (this.from >= 0 && this.at - this.last > 0.1 && this.last <= this.asked) this.reset(); return; }   // what you have said is being done already. If you are talking again, or have said one more short word ("no"), it all stays together
    if (k === 'pause') this.pause = Math.max(0.5, Math.min(5, Number(v) || 1.5)); else if (k === 'speaking') { const was = this.speaking; this.speaking = v === 'on'; if (v === 'on') this.over = true; else if (was && v === 'off' && this.at - this.last > 0.12) { this.reset(); this.past = []; } } else if (['working', 'watching', 'mute'].includes(k)) { this[k === 'mute' ? 'muted' : k] = v === 'on'; if (k === 'mute' && v === 'on') this.reset(); } }
  feed(more) { const all = new Float32Array(this.rest.length + more.length); all.set(this.rest); all.set(more, this.rest.length); let i = 0; for (; i + WINDOW <= all.length; i += WINDOW) this.window(all.slice(i, i + WINDOW)); this.rest = all.slice(i); }
  window(w) {
    this.at += WINDOW / RATE; this.past.push(w); if (this.past.length > LOOK_BACK * RATE / WINDOW) this.past.shift(); if (this.muted) return;
    const voice = this.voiced(w); let s = 0; for (const x of w) s += x * x; const db = 10 * Math.log10(s / WINDOW + 1e-10);
    if (voice) { if (this.from < 0) { this.reset(); this.from = this.at; this.parts = this.past.slice(0, -1); } this.last = this.at; this.power.push(db); }
    if (this.from < 0) return; this.parts.push(w); const quiet = this.at - this.last, long = this.at - this.from;
    if (this.speaking && long > OVER + 0.7) { const n = Math.round(OVER * RATE / WINDOW); this.parts = this.parts.slice(-n); this.power = this.power.slice(-n); this.from = this.at - OVER; }
    if (long > LONGEST) { const p = this.parts.length; this.send({ on: 'dropped', why: 'someone talked for a minute without a pause' }); this.reset(); return void p; }
    if (voice) { this.peeked = 0; if (this.at - Math.max(this.asked, this.from) >= (this.speaking ? Math.max(0.25, 2 * this.took) : 0.5) && long > 0.45) this.listen('words'); return; }
    if ((this.working || this.speaking || this.watching) && quiet >= WORD_GAP && !this.peeked && this.last - this.from < 3) { this.peeked = 1; if (STOP.test(this.plain(this.listen(this.speaking ? 'words' : '')))) return this.stop(); }
    if (!this.working && !this.speaking && quiet >= WHOLE_GAP && this.peeked < 2 && this.last - this.from < 2.2) { this.peeked = 2; if (WHOLE.test(this.plain(this.listen('')))) return this.end(); }
    // Also again after a short word that came after that pause ("... no"): it is too short for a look of its own, and must not get lost
    if (quiet >= PHRASE_GAP && (!this.early || this.last > this.asked)) { const was = this.early; this.early = this.listen('') || ' '; if (STOP.test(this.plain(this.early)) && (this.working || this.speaking || this.watching)) return this.stop(); if (this.early !== was && this.early.trim() && !NOTHING.test(this.early)) this.send(this.say('early', this.early)); }
    if (quiet >= this.pause && this.last > this.asked) this.listen('');
    if (quiet >= this.pause + (OPEN_END.test(this.text.replace(/[.!?]\s*$/, '')) ? UNFINISHED : 0)) this.end();
  }
  sound() { const a = new Float32Array(this.parts.length * WINDOW); this.parts.forEach((p, i) => a.set(p, i * WINDOW)); return a; }
  listen(tell) { this.asked = this.at; const t0 = Date.now(), t = this.hear(this.sound()).trim(); this.took = (Date.now() - t0) / 1000; if (t !== this.text && this.early && tell) this.early = ''; this.text = t; if (tell && t && !NOTHING.test(t)) this.send(this.say(tell, t)); return t; }
  plain(t) { return t.replace(name, ''); }
  bars() { const p = [...this.power].sort((a, b) => b - a), top = p[Math.floor(p.length * 0.2)]; return p.length ? Math.max(0, Math.min(15, Math.round((top + 62) / 3.2))) : 0; }
  say(on, t) { const named = name.test(t), text = this.plain(t).trim(); return { on, from: +this.from.toFixed(3), text: text ? text[0].toUpperCase() + text.slice(1) : '', named, bars: this.bars(), over: this.over || undefined }; }
  stop() { this.send(this.say('stop', this.text)); this.reset(); }
  end() { const t = this.text, e = this.say('prompt', t); this.reset(); if (!e.text && e.named) return this.send({ on: 'prompt', text: 'Hello?', named: true, bars: e.bars, over: e.over }); if (!e.text || NOTHING.test(t)) return this.send({ on: 'words', text: '', named: false, bars: 0 }); this.send(e); }
}

// The memory of the model only comes back when Node clears up, and by itself it does that after minutes or never: it doesn't know how big the model is
function tidy() { const v8 = require('v8'); v8.setFlagsFromString('--expose-gc'); const gc = require('vm').runInNewContext('gc'); let n = 0; const again = () => { gc(); if (++n < 4) setTimeout(again, 50); }; again(); }
function model(later) {
  const dir = path.join(SPEECH, 'model'), one = fs.existsSync(dir) && fs.readdirSync(dir).find(d => fs.existsSync(path.join(dir, d, 'tokens.txt'))), vad = path.join(SPEECH, 'silero_vad.onnx'); if (!one || !fs.existsSync(vad)) return null;
  const sherpa = require(path.join(SPEECH, 'program', 'node_modules', 'sherpa-onnx-node')), f = n => path.join(dir, one, fs.readdirSync(path.join(dir, one)).find(x => x.startsWith(n) && x.endsWith('.onnx')));
  const how = { featConfig: { sampleRate: RATE, featureDim: 80 }, modelConfig: { transducer: { encoder: f('encoder'), decoder: f('decoder'), joiner: f('joiner') }, modelType: 'nemo_transducer', tokens: path.join(dir, one, 'tokens.txt'), numThreads: 4, provider: 'cpu', debug: 0 } }; let r = null;
  const v = new sherpa.Vad({ sileroVad: { model: vad, threshold: 0.5, minSilenceDuration: 0.1, minSpeechDuration: 0.1, windowSize: WINDOW, maxSpeechDuration: 90 }, sampleRate: RATE, numThreads: 1, provider: 'cpu', debug: 0 }, 100);
  const hear = a => { const s = r.createStream(), x = new Float32Array(a.length + RATE * 0.3); x.set(a); s.acceptWaveform({ sampleRate: RATE, samples: x }); r.decode(s); return r.getResult(s).text; };
  const voiced = w => { v.acceptWaveform(w); while (!v.isEmpty()) v.pop(); return v.isDetected(); };
  const use = one => { r = one; hear(new Float32Array(RATE)); };               // the first time takes longer
  if (!later) use(new sherpa.OfflineRecognizer(how));
  return { hear, voiced, load: async () => use(await sherpa.OfflineRecognizer.createAsync(how)), drop: () => { r = null; tidy(); } };
}
const there = () => fs.existsSync(path.join(SPEECH, 'silero_vad.onnx')) && fs.existsSync(path.join(SPEECH, 'model')) && fs.existsSync(path.join(SPEECH, 'program', 'node_modules', 'sherpa-onnx-node'));
module.exports = { Ears, there, STOP, WHOLE, OPEN_END, NAME, name };

if (require.main === module) {
  const send = e => fs.writeSync(1, JSON.stringify(e) + '\n'), m = model(); if (!m) { send({ on: 'problem', why: 'The speech model isn\'t there.' }); process.exit(1); }
  const file = process.argv[2], ears = new Ears(Object.assign({ send: e => send(file ? Object.assign({ at: +ears.at.toFixed(2) }, e) : e) }, m)); const pcm = b => { const a = new Float32Array(b.length >> 1); for (let i = 0; i < a.length; i++) a[i] = b.readInt16LE(i * 2) / 32768; return a; };
  if (file) { (process.env.EARS_ORDERS || '').split(';').filter(Boolean).forEach(o => ears.order(o)); const b = fs.readFileSync(file).subarray(44); for (let i = 0; i < b.length; i += 1600) ears.feed(pcm(b.subarray(i, i + 1600))); ears.feed(new Float32Array(RATE * 4)); process.exit(0); }
  // ---- the model goes when it has been muted for a while, and not at once: that key is also pressed for a cough
  const MUTED_FOR = Number(process.env.EARS_MUTED_FOR) || 10000, KEPT = 60 * RATE; let state = 'here', timer = null, kept = [], much = 0, muted = false;
  const tell = what => { state = what; if (process.env.EARS_TELL) send({ on: 'model', is: what }); };
  const catchUp = () => { const all = kept; kept = []; much = 0; all.forEach(a => ears.feed(a)); };
  const load = async () => { tell('coming'); try { await m.load(); } catch (e) { send({ on: 'problem', why: 'The speech model can\u2019t be loaded again: ' + e.message }); process.exit(1); } tell('here'); catchUp(); if (muted) away(); };
  const away = () => { clearTimeout(timer); timer = setTimeout(() => { if (!muted || state !== 'here') return; ears.reset(); m.drop(); tell('gone'); }, MUTED_FOR); };
  const muting = on => { muted = on; if (on) return away(); clearTimeout(timer); if (state === 'gone') load(); };
  const hears = a => { if (state === 'here') return ears.feed(a); if (state === 'gone') return; kept.push(a); much += a.length; while (much > KEPT) much -= kept.shift().length; };
  const instead = process.env.OFFHAND_MIC_JS, mic = spawn(instead ? process.execPath : require('./compile.js').mic(process.env.OFFHAND_STATE), instead ? [path.join(__dirname, instead)] : [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true }); let odd = Buffer.alloc(0), first = true, why = '', said = '';
  mic.stderr.on('data', d => { said += d; for (let i; (i = said.indexOf('\n')) >= 0;) { const l = said.slice(0, i).trim(); said = said.slice(i + 1); if (/^mute o(?:n|ff)$/.test(l)) { muting(l === 'mute on'); if (!first) send({ on: muted ? 'silent' : 'sound' }); } else why += l + ' '; } }); mic.on('exit', () => { send({ on: 'problem', why: why.trim() || 'The microphone program has ended.' }); process.exit(1); });
  mic.stdout.on('data', d => {
    if (first) { first = false; send({ on: 'ready' }); if (muted) send({ on: 'silent' }); } let b = odd.length ? Buffer.concat([odd, d]) : d; if (b.length % 2) { odd = b.subarray(-1); b = b.subarray(0, -1); } else odd = Buffer.alloc(0); hears(pcm(b));
  });
  let lines = ''; process.stdin.on('data', d => { lines += d; for (let i; (i = lines.indexOf('\n')) >= 0;) { ears.order(lines.slice(0, i)); lines = lines.slice(i + 1); } });
  const end = () => { try { mic.stdin.end(); } catch (e) {} setTimeout(() => { try { mic.kill(); } catch (e) {} process.exit(0); }, 400); }; process.stdin.on('end', end); process.stdin.on('close', end);
}
