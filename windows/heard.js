// What the ears write isn't always what you said: "cloud" for "Claude", "till me when" for "tell me when", "discard" for "Discord". This puts such words right, after hearing
// and before anything decides what the sentence means. Only heard words, never typed ones, and only where the sentence leaves nearly no doubt: "ask cloud ..." means Claude,
// "upload it to the cloud" doesn't. If in doubt, the words stay: Claude sees the screen, and knows that a word can be misheard. No network, no AI, well under a millisecond.
//   Names of apps: only after "open", "switch to" and the like, only if exactly one name is close by its sound, and not if the word is the name of an app itself, or an everyday word.
//   Closing something is riskier: there, only the spaces and signs in a name are put right ("note pad"), never a sound. And if what is closed isn't named ("... and close it"),
//   no name in that sentence is touched, because "it" could be the app that was put right.
//   A sentence can be done in parts, at your first short pause already. What has been done stays as it was understood then, whatever follows it, or it would be done twice.
//   Only if you go on with the very same words ("open cloud ... storage"), it was something else after all, and then the whole sentence counts.
//   A stop: the event "stop" isn't even looked at, and a word that ends something is never taken away or put in.
'use strict';
const { STOP } = require('./ears.js'), { SITES } = require('./instant.js');
const ENDING = /\b(?:stop|halt|cancel|abort|never ?mind|quiet|silen(?:ce|t)|enough|hush|shut up|pause|mute|quit|exit|close|off|yes|no|always)\b/i;

// ---------------------------------------------------------------- the parts of a sentence
const PARTS = /[.,;:!?\u2026]+\s+|\s+(?:and then|and|then|but|or)\s+/gi;
const LEAD = /^\s*(?:(?:okay|ok|um+|uh+|uhm|hmm+|hey|hi|so|now|and|then|well|oh|yeah|yes|no|wait|actually|all ?right|right|great|cool|perfect|thanks|thank you|sorry|please|just|also|first|again|can you|could you|would you|will you|you can|i want you to|i need you to|i.d like you to|i want to|let.s|go ahead and|try to)[\s,.!]+)*/i;
const CONTENT = /^(?:type|write|draft|dictate|search|google|look (?:up|for)|find|say|spell|text|message|e-?mail|send|reply|answer|note|translate|define|call|name|rename|save|create|make|add|put|enter|fill|insert|paste|play|watch|listen|remind|(?:ask|tell) (?!me\b))\b/i;   // what comes after these are your words for something else

// ---------------------------------------------------------------- Claude
const C = '(?:cloud|claud|clowd|klaud|clawed|clod)', NOUN = '(?:window|chat|tab|conversation)', SIDE = '(?: on (?:the|my) (?:left|right|other)(?: (?:side|screen))?)?';
const OPENS = '(?:open up|open|launch|start|bring up|pull up|switch (?:over |back )?to|go (?:back |over )?to|focus on|mini?mi[sz]e|maxi?mi[sz]e)';
const DONE = '(?: (?:is|has)|.s)? (?:done|finished|ready(?! for)|stuck|waiting|thinking|responding|answering|writing|typing|asking|through with|answered|replied|responded|stopped|(?:still|not|already) (?:working|thinking|writing|going|busy|typing|answering|waiting|done|finished|ready))\\b|(?: is)? working(?= (?:on|now|right now|and|then)\\b|\\s*[.,?!]|$)| (?:finishes|answers|replies|responds|asks|stops|says|said|wrote|thinks|wants|needs (?:me|my|something|permission|approval|help|an? (?:answer|approval|permission|yes)))\\b';
const UNTIL = '(?=\\s+(?:and|then|again|please|now|instead|first|for me|next to|so|but|on (?:the|my) (?:left|right|second|other|top)|in (?:the|a|my) (?:new |other |front )?(?:tab|window|browser|background)|in (?:chrome|edge|firefox))\\b|\\s*[.,;:!?\u2026]|\\s*$)';
const re = s => new RegExp(s.replace(/ /g, '\\s+'), 'id');               // d: it also says where in the sentence the name stands
const TELL = /^(?:tell|dell|till?|.til|tale|tail) me (?:when|wh?en|win(?= (?:the|it|claude|cloud|my|this|that|there)\b))\b/i;
const ASK = re('^(?:ask|tell|talk to) (' + C + ')\\b(?=(?: code)?(?: (?:to|if|whether|what|which|who|where|when|why|how|about|that|not|again|please|it|it.s|i|i.m|we|he|she|they|this|the|my|yes|no|okay|go|and|then|on the (?:left|right))\\b|\\s*[.,;:!?\u2026]|\\s*$))');
const OPEN = re('^' + OPENS + ' (' + C + ')\\b(?=\\.ai\\b| dot ai\\b|(?: (?:code|app|desktop|' + NOUN + '))?' + UNTIL + ')');
const NAMED = re('^(' + OPENS + ') (?:the |my )?(.+?)(?=(?: (?:app|application|window|program))?' + UNTIL + '| (?:app|application|on|in|with|for|from|to|at)\\b)'), CLOSES = re('^(?:quit|close|exit) (?:the |my )?(.+?)(?=(?: (?:app|application|window|program))?(?: (?:please|now|again|for me|without)\\b|[.,;:!?\u2026]|$))');
const HELLO = re('^(?:(?:hey|hi|hello|thanks|thank you) )(' + C + ')(?=[.,!?]|$)');
const ANYWHERE = [
  re('\\b(?:the|my|other|left|right) (' + C + ')(?= (?:code )?' + NOUN + '\\b)'),                                       // "the cloud window", but not "the Google cloud window"
  re('(?<!\\b(?:the|a|this|that|those|these|google|our|their|your|my) )\\b(' + C + ')(?=.?s (?:last |latest )?(?:answer|reply|response|window|message|chat|question)\\b)'),
  re('\\b(?:when|once|as soon as|until|till|after|if|whether|what|whatever|because|did|has|is|does) (' + C + ')(?=(?: code)?' + SIDE + '(?:' + DONE + '))'),                                       // "when cloud is finished", but not "if cloud is cheaper"
  re('\\bnew (' + C + ')(?= (?:code )?(?:chat|conversation)\\b)'), re('\\bdoes (' + C + ')(?= (?:code )?(?:say|think|want|answer)\\b)'),
  re('\\bdid (' + C + ')(?= (?:code )?(?:say|answer|write|reply|respond|finish|ask|do)\\b)'), re('\\bwhat.?(?:s| is) (' + C + ')(?= (?:code )?(?:doing|saying|asking|waiting for|working on|thinking)\\b)'),
  re('\\b(?:in|using|use|with|ask|tell|open|start|launch|restart|(?:switch|go|go back|talk) to) (' + C + ')(?= code' + UNTIL + ')')];

// ---------------------------------------------------------------- names of apps, by their sound
const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u2018\u2019']/g, '').replace(/\+/g, ' plus').replace(/[^\p{L}\p{N}#]+/gu, ' ').trim();
const letters = s => plain(s).replace(/ /g, '').replace(/([a-z])\1/g, '$1');                                                        // "note pad", "what's app"
// About how it is spoken, one sign for each sound: vowels as a, e, i, o, u; S for sh, C for ch, 0 for th. "codecs" and "Codex" are the same
function sound(s) {
  s = plain(s).replace(/ /g, '').replace(/^(?:kn|gn|pn)/, 'n').replace(/^wr/, 'r').replace(/^x/, 's').replace(/ph/g, 'f').replace(/tch/g, 'C').replace(/ch(?=[rl])/g, 'k').replace(/ch/g, 'C').replace(/sh/g, 'S').replace(/th/g, '0').replace(/gh(?=t|$)/g, '').replace(/gh/g, 'g');
  s = s.replace(/[tc]i(?=[ao])/g, 'S').replace(/si(?=on)/g, 'S').replace(/ck/g, 'k').replace(/dg(?=[eiy])/g, 'j').replace(/qu/g, 'kw').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/g(?=[eiy])/g, 'j').replace(/z/g, 's');
  s = s.replace(/([^aeiouy])\1+/g, '$1').replace(/([aeiouy][^aeiouy]+)e$/, '$1').replace(/^y(?=[aeiou])/, 'Y').replace(/[aeiouy][aeiouyw]*(?![aeiouyw])/g, v => /^(?:ee|ea|ie|i|y)/.test(v) ? 'i' : /^(?:oo|ou|u)/.test(v) ? 'u' : v[0]); return s;
}
const VOWEL = /[aeiou]/, ALIKE = ['td', 'pb', 'kg', 'gj', 'fv', 'mn', 'sS', 'SC', 'jC', 't0', 'd0', 's0', 'f0'], near = new Set(ALIKE.concat(ALIKE.map(p => p[1] + p[0]))), weak = c => VOWEL.test(c) || c === 'h' ? 0.35 : 1;
function apart(a, b) {                                     // how different two sounds are: 0 is the same, 1 is another word. A vowel, or t for d, counts a third
  let row = [0]; for (let j = 0; j < b.length; j++) row.push(row[j] + weak(b[j]));
  for (let i = 0; i < a.length; i++) { const next = [row[0] + weak(a[i])]; for (let j = 0; j < b.length; j++) next.push(Math.min(row[j] + (a[i] === b[j] ? 0 : near.has(a[i] + b[j]) || VOWEL.test(a[i]) && VOWEL.test(b[j]) ? 0.35 : 1), row[j + 1] + weak(a[i]), next[j] + weak(b[j]))); row = next; }
  return row[b.length] / Math.max(a.length, b.length, 1);
}
const CLOSE = 0.1, PHRASE = 0.06, SAME = 0.04;              // "discard" and "Discord" are 0.05 apart, "word" and "work" 0.25, "stream" and "Steam" 0.2

// Also called so, see ALSO in helper.cs
const ALSO = ['explorer', 'files', 'finder', 'terminal', 'chrome', 'edge', 'system settings', 'vs code', 'cmd', 'powershell'];
const SITE = { youtube: 'YouTube', gmail: 'Gmail', chatgpt: 'ChatGPT', github: 'GitHub' }, big = s => SITE[s] || s.replace(/\b[a-z]/g, c => c.toUpperCase());
const HELPS = /\b(?:uninstall|readme|help|website|documentation|faqs?|release notes)\b/i;
// Words that you say every day, and that sound like some app or other. "Open the story" isn't Microsoft Store
const EVERYDAY = new Set(('cloud clouds ' +
  'activate age axes axis back bag bank bed bird bit black block blunder board book books box bravo bug calculators call candle car card cards cart case cat chat check chimp clack clad claudia claudio click clip cloak clog close clued clyde coat code codes color colors colour count court cover cram cream crew crime crm crown cursory cut data date day days deck desk disk dock document door down draft drawer drawing drive dims ' +
  'edible edit email end entry exile eye face fact file files fire first floor folder folders foot form front game games gate gift girl glad glade good group guide hand head heart here history home hot house image images inbox info item job juggle jump keyboard key kicked kind kindly kitchen lamp last late leaner letter letters life lift light lights line liner link links list lists live lock log long look lot love ' +
  'mail main male mall man map maps mark menu message messages milk mind model money month mops more motion mouse mouth movie movies music name naps nation new news next night note notes number ocean office old one open order others overnight page pages pain pants paper park part party past path pdf pen phone photo photos pick picture pictures piece pint place plan play plunder point pool post power present press print printer problem project question radio rain read recast recipe red redid report rest right road roof room row ruin rune safe sale same school scoop scope screen search second seat section send sentence sentences session setting shop shoe show side sign site sittings skip sky sleek sleep slick slide slides smart song soon sound space speech speed spot stair stairs star stare start state station steam steamy stem steps stings stock stop storage store stores stories story stream street study stuff sum table tap task tasks tape team test text theme themes thing things ticket time times title today tomorrow toms top town trash tree trip truck trunk tunes turn type umbrella update version video videos view voice wall war ward watch water way weather web week weird wide wider wife window windows wine winter wood word words wordy work world worried worth wrap yard year').split(' '));
const NO_NAME = /\b(?:the|my|your|his|their|our|its|with|for|from|about|or|so|to|it|this|that|these|those|them|him|her|me|us|you|he|she|they|we|i|is|are|was|were|be|what|where|which|who|why|how|when|if|as|not|don.?t|every|everything|something|anything|nothing|all|both|each|some|any|another|other|same|next|last|new|first|second|third)\b/i;
function split(t) { let from = 0; const parts = []; for (const m of t.matchAll(PARTS)) { parts.push([from, m.index + (/^\s/.test(m[0]) ? 0 : 1)]); from = m.index + m[0].length; } parts.push([from, t.length]); return parts; }   // where its parts begin and end

class Heard {
  // names(): the apps that are installed or open, or null while that isn't known yet. It must not wait
  constructor(names) { this.names = names || (() => null); this.latest = this.done = null; this.at = -1e9; this.all = []; this.known = null; this.exact = new Map(); this.bad = 0; }
  load(now) {
    if (now - this.at < (this.known ? 30000 : this.bad ? 60000 : 900)) return; this.at = now; let l = null; try { l = this.names(); } catch (e) {} this.bad = l === undefined ? 1 : 0; if (Array.isArray(l) && l.length) this.take(l);
  }
  begin(times) { this.load(Date.now()); if (!this.known && times > 0) setTimeout(() => this.begin(times - 1), 1000).unref(); }        // Windows takes 1 to 5 seconds for the first list
  take(l) {
    const all = new Map(), exact = new Map(), add = (name, app) => { const w = letters(name); if (w.length < 2 || ENDING.test(name)) return; const x = exact.get(w); if (!x) exact.set(w, { name, app }); else if (app) x.app = true; if (!all.has(w)) { const s = sound(name); all.set(w, { name, w, s, n: s.replace(/[aeiouh]/g, '').length }); } };
    this.known = new Set(ALSO); for (const k of Object.keys(SITES)) this.known.add(k);
    for (const full of l) { const p = plain(full); if (!p) continue; this.known.add(p); if (HELPS.test(full)) continue; const base = full.replace(/\s*\([^)]*\)\s*$/, ''), short = base.replace(/^(?:Microsoft|Google|Adobe|Mozilla)\s+/i, '').replace(/\s+(?:[\d.]+|Desktop|Workplace|Studio|for Windows)$/i, ''); this.known.add(plain(short)); add(base, true); add(short, true); if (p === 'visual studio code') add('VS Code', true); if (/\bpowershell\b/.test(p)) add('PowerShell', true); }
    for (const k of Object.keys(SITES)) add(big(k), false); exact.set('gethub', { name: 'GitHub', app: false }); this.all = [...all.values()]; this.exact = exact; this.apps = l.map(n => ' ' + plain(n) + ' ');
    if (!this.warm) { this.warm = true; for (let i = 0; i < 20; i++) ['Open discourt and ask cloud, please.', 'Till me when cloud is finished.', 'Close note pat and switch to spotty fire.'].forEach(t => { this.fix(t); this.fix(t + '\u2026'); }); }   // the first time takes 10 ms, and that shouldn't be your sentence
  }
  is(w) { return this.known.has(w) || this.apps.some(n => n.includes(' ' + w + ' ')) || [...this.known].some(n => n.length > 2 && (' ' + w + ' ').includes(' ' + n + ' ')); }   // the name of an app, a part of one, or one with something more
  same(w, how) { w = plain(w); const x = this.known && this.exact.get(letters(w)); return x && (how !== 'close' || x.app && !/^(?:an?|one|two|three|this|that|some|any|all)\b/.test(w)) ? x.name : ''; }          // only its spaces and signs are different. "Close one note" can be one of several
  // The name that was meant, or ''. how: 'open', 'go' (also said about places), or 'close'. all: with the words before it. "Open the ..." is seldom an app
  name(words, how, all) {
    const w = plain(words); if (!w || !this.known || this.is(w)) return '';
    const x = this.same(w, how); if (x) return x;
    if (how === 'close' || /\s(?:the|my)\s+\S/i.test(all) || NO_NAME.test(w) || /^an?\b/.test(w) || EVERYDAY.has(w)) return '';
    const s = sound(w), n = s.replace(/[aeiouh]/g, '').length, limit = how === 'go' ? SAME : / /.test(w) ? PHRASE : CLOSE; let best = null, by = 9, several = false;
    for (const k of n < 2 ? [] : this.all) { if (Math.abs(n - k.n) > 2 * CLOSE * Math.max(s.length, k.s.length)) continue; const d = apart(s, k.s); if (d > 2 * CLOSE || k.n < 3 && d > 0) continue; if (best && k.name.toLowerCase() === best.name.toLowerCase()) { by = Math.min(by, d); continue; } if (best) several = true; if (d < by) { best = k; by = d; } }
    return best && !several && by <= limit ? best.name : '';
  }

  // What to put right in a sentence: [where, how long, the right words]
  edits(t) {
    if (t.length > 400 || !/\bclaud|cl(?:ou|ow|aw|o)e?d|klaud|\b(?:tell|till?|tale?|tail|dell) me\b|\b(?:open|launch|start|bring|pull|switch|go|focus|mini?mi[sz]e|maxi?mi[sz]e|quit|close)\b/i.test(t) || STOP.test(t)) return [];
    const edits = [], put = (from, was, now) => { if (was.toLowerCase() !== now.toLowerCase() && !ENDING.test(was) && !ENDING.test(now) && !edits.some(e => e[0] < from + was.length && from < e[0] + e[1])) edits.push([from, was.length, now]); };
    const claude = (at, m) => { if (m) put(at + m.indices[1][0], m[1], 'Claude'); };
    const names = !this.closes(t);
    for (const [a, b] of split(t)) {
      const at = a + LEAD.exec(t.slice(a, b))[0].length, s = t.slice(at, b); let m; if (!s) continue;
      if ((m = TELL.exec(s))) { const right = (/^[A-Z]/.test(s) ? 'Tell' : 'tell') + ' me when'; if (m[0].toLowerCase() !== 'tell me when') put(at, m[0], right); }
      if ((m = ASK.exec(s))) { if (names) claude(at, m); continue; }                                       // the rest is for Claude
      if (CONTENT.test(s)) break; if ((m = HELLO.exec(t.slice(a, b)))) claude(a, m);
      const app = (i, how) => { const more = (/^\s+app\b/i.exec(s.slice(m[0].length)) || [''])[0], long = more && !this.is(plain(m[i])) && this.same(m[i] + more, how); put(at + m.indices[i][0], m[i] + (long ? more : ''), long || this.name(m[i], how, m[0]) || m[i]); };   // "what's app" is no app called "what's"
      if ((m = CLOSES.exec(s))) app(1, 'close');
      if (!names) continue; if ((m = OPEN.exec(s)) && !this.cloudy()) claude(at, m); ANYWHERE.forEach(r => claude(at, r.exec(s)));
      if ((m = NAMED.exec(s)) && m[2].split(/\s+/).length <= 4) app(2, /^(?:go|start)/i.test(m[1]) ? 'go' : 'open');
    }
    return edits.sort((x, y) => y[0] - x[0]);
  }
  // The sentence as it was meant. The same text if there is nothing to put right. done: {raw, text} of a beginning that has been done already
  fix(text, done) {
    const t = String(text || ''), all = this.edits(t); let out = t, from = 0, head = '';
    if (done) for (const [, b] of split(t)) { const h = t.slice(0, b); if (plain(h) !== plain(done.raw) && plain(this.fix(h)) !== plain(done.text)) continue; from = b; head = done.text.replace(/[\s.,;:!?\u2026]+$/, '') + /[.,;:!?\u2026]*$/.exec(h)[0]; break; }
    for (const [i, n, now] of all) if (i >= from) out = out.slice(0, i) + now + out.slice(i + n); this.old = from > 0 && !all.some(e => e[0] >= from); if (from) out = head + out.slice(from); return STOP.test(out) && !STOP.test(t) ? t : out;
  }
  cloudy() { return !!this.apps && this.apps.some(n => n.includes(' cloud ')); }                                                     // then "open cloud" can be that one
  // Does it close or delete something that isn't called by its name? What you tell Claude to do ("tell cloud to close the window") isn't meant
  closes(t) {
    const s = t.replace(re('\\b(?:ask|tell) ' + C + '(?: code)? (?:to|that|not to)\\b.*?(?=\\s+(?:and|then)\\s|[.,;:!?\u2026]|$)'), ''), all = [...s.matchAll(/\b(close|quit|exit|kill|terminate|end|shut|uninstall|delete|remove)\b\s*(.*?)(?=\s+(?:and|then|but|or|please|now|for me|without)\b|[.,;:!?\u2026]|$)/gi)];
    return all.some(m => { const w = plain(m[2].replace(/^(?:the|my)\s+/i, '')); return !(/^(?:close|quit|exit)$/i.test(m[1]) && w && (/\btabs?$/.test(w) || this.known && !new RegExp('\\b' + C + '\\b').test(w) && (this.known.has(w) || this.name(m[2].replace(/^(?:the|my)\s+/i, ''), 'close')))); });
  }

  // Each thing that comes from the ears. The names are read when they begin, and while you are still talking ("words"), so your sentence never waits for them
  // soon: what came last is being done now, before it is certain that you have finished. from: when the sentence began
  hear(e) {
    if (e.on === 'ready') return this.begin(10); if (e.soon) { this.done = this.latest; return; } if (e.on !== 'words' && e.on !== 'early' && e.on !== 'prompt' || !e.text || e.checked) return; if (e.on === 'words' && /\b(?:open|launch|start|bring|pull|switch|go|quit|close)\b/i.test(e.text)) this.load(Date.now());
    const raw = e.text, now = this.fix(raw, e.from !== undefined && this.done && this.done.from === e.from ? this.done : null); e.checked = true; this.latest = { from: e.from, raw, text: now }; e.text = now; if (now !== raw && !this.old) e.raw = raw;   // old: you have seen that already, with the part that has been done
  }
}
module.exports = { Heard, sound, apart };
