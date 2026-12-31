// Is this sentence meant for Offhand? The microphone hears the TV and everybody in the room as well. The words are judged by the same code as on the Mac: it is taken out of
// lib/listen.js, between its two marks. How loud it was, and whether you are talking with Offhand just now, is judged here, by the rules of meant() there.
'use strict';
const fs = require('fs'), path = require('path');
const all = fs.readFileSync(path.join(__dirname, '..', 'lib', 'listen.js'), 'utf8').replace(/\r\n/g, '\n'), from = all.indexOf('var LEAD ='), to = all.indexOf('// ---------------------------------------------------------------- (end of: is it meant for Offhand?)');
if (from < 0 || to < from) throw new Error('lib/listen.js has changed: windows/meant.js doesn\'t find the rules in it');
const asksFor = new Function(all.slice(from, to) + '\nreturn asksFor;')();                                          // 3: it calls Offhand, 2: a request, 1: perhaps, 0: no
const TALK = 90000, NOISE = 4;

class Meant {
  constructor(file) { this.file = file; this.heardAt = 0; this.before = 0; this.refusals = 0; this.refusedAt = 0; this.left = { text: '', at: 0 }; this.quietYes = 0; this.latest = 0; try { this.loud = fs.readFileSync(file, 'utf8').split(/\s+/).map(Number).filter(n => n > 0); } catch (e) { this.loud = []; } }
  usual() { const a = [...this.loud].sort((x, y) => x - y); return a.length < 8 ? 0 : a[a.length >> 1]; }
  near() { return Math.max(NOISE, Math.round(this.usual() * 0.7)); }
  asLoudAsYou() { return Math.max(this.near(), Math.round(this.usual() * 0.8)); }
  alike(a, b) { const w = s => s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').split(' ').filter(Boolean), x = w(a), y = w(b), n = x.filter(k => y.includes(k)).length; return n > 0 && n / Math.max(x.length, y.length) >= 0.6; }
  is(e, now, working) {
    if (e.named) return true; if (this.left.at && now - this.left.at < 20000 && this.alike(e.text, this.left.text)) return true;
    const asks = asksFor(e.text); if (asks === 3) return true; if (working || now - this.heardAt < TALK) return asks > 0 || e.bars >= this.near();
    if (asks === 2 && e.bars >= this.near() || asks === 1 && e.bars >= this.asLoudAsYou()) return true;
    return this.usual() > 0 && e.bars >= this.asLoudAsYou() && e.text.split(/\s+/).length <= 20 && !(this.refusals > 1 && now - this.refusedAt < TALK * 2 / 3);
  }
  // An answer may approve something, "always" even for good. So it has to be about as loud as you, or said again, or with the name.
  answers(e, now) { if (e.named || e.bars >= this.near()) return true; const again = now - this.quietYes < 10000; this.quietYes = now; return again && !/\b(?:always|every ?time|for good|forever|from now on|(?:never|don.?t|do not|stop) ask)/i.test(e.text); }
  leftOut(e, now) { this.left = { text: e.text, at: now }; return e.bars >= this.near(); }                             // true: loud enough to say so
  taken(e, now, working) { if (!working) this.before = this.heardAt; this.heardAt = now; this.left.at = 0; this.latest = e.bars && (e.named || asksFor(e.text) > 1) ? e.bars : 0; }
  over(notForMe, now) {                                // the task is over. Did the AI say that it wasn't for it? It may be wrong: only the second time ends the conversation
    if (notForMe) { this.refusals = now - this.refusedAt < TALK * 2 ? this.refusals + 1 : 1; this.refusedAt = now; this.heardAt = this.refusals > 1 ? 0 : Math.max(this.before, now - TALK * 2 / 3); }
    else { this.refusals = 0; this.heardAt = now; if (this.latest) { this.loud = this.loud.concat(this.latest).slice(-30); try { fs.writeFileSync(this.file, this.loud.join(' ') + '\n'); } catch (e) {} } } this.latest = 0;
  }
}
module.exports = { Meant, asksFor };
