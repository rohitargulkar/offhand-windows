// What needs no Claude: simple things that are clear from the words alone, such as "open Notepad", "search YouTube for sea otters", "volume 30" or "what's my battery?".
// They take a moment instead of 5 to 10 seconds. The same sentences as on the Mac (instant() in ../offhand, tried there for weeks). Only the whole sentence counts: "scroll down
// and open the first link" is for Claude. "Click", "type" and "press" are left out on purpose, because a voice in the room must not be able to do that.
'use strict';
const SITES = { youtube: 'www.youtube.com', google: 'www.google.com', gmail: 'mail.google.com', 'google maps': 'maps.google.com', 'google docs': 'docs.google.com', 'google drive': 'drive.google.com', 'google calendar': 'calendar.google.com', chatgpt: 'chatgpt.com', claude: 'claude.ai', netflix: 'www.netflix.com', wikipedia: 'www.wikipedia.org', github: 'github.com', reddit: 'www.reddit.com' };
const SEARCHES = { youtube: ['YouTube', 'www.youtube.com/results?search_query='], google: ['Google', 'www.google.com/search?q='], wikipedia: ['Wikipedia', 'en.wikipedia.org/w/index.php?search='], 'google maps': ['Google Maps', 'www.google.com/maps/search/'], 'google images': ['Google Images', 'www.google.com/search?udm=2&q='], amazon: ['Amazon', 'www.amazon.com/s?k='], reddit: ['Reddit', 'www.reddit.com/search/?q='], github: ['GitHub', 'github.com/search?q='] };
const SITE = '(youtube|google maps|google images|google|wikipedia|amazon|reddit|github)(?:\\.com|\\.org| on com| dot com)?';

function bare(line) { // without what people only say to begin and to be polite: "Okay, um, I want you to go to ..."
  let s = String(line).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s.!?]+$/, '');
  const less = () => { for (let was; s !== was;) { was = s; s = s.replace(/^(?:okay|ok|o\.k\.|um+|uh+|uhm|hmm+|so|now|and|then|alright|all right|hey|well|oh|yeah|yes|great|cool|perfect|nice|thanks|thank you|please|just|actually)[ ,.!]+(?=.)/, '').replace(/^(?:i want you to|i need you to|i'd like you to|can you|could you|would you|will you|go ahead and|let's) (?=.)/, ''); } };
  less(); s = s.replace(/^(?:hey |pay )?(?:off?[ -]?hand|offand)[,.!]? (?=.)/, ''); less(); return s.replace(/([^,]),? please$/, '$1');
}
function search(s) { // only a search on one of these sites? [site, words]
  let m, site, words;
  if ((m = /^(?:(?:open|go to|go on) youtube,? (?:and then |and |then )?)?(?:find|search for|look for|look up|search)(?: me)?(?: a| some)? videos? (?:on|about|for|of) (.+)$/.exec(s))) { site = 'youtube'; words = m[1].replace(/ on youtube$/, ''); }
  else if ((m = new RegExp('^(?:search|check) (?:on )?' + SITE + ' for (.+)$').exec(s)) || (m = new RegExp('^(?:open up|open|go to|go on|on) ' + SITE + ',? (?:(?:and then|and|then) )?(?:i want you to )?(?:search|look)(?: it)? (?:for|up) (.+)$').exec(s))) { site = m[1]; words = m[2]; }
  else if ((m = new RegExp('^(?:search for|search|look up|look for|find) (.+) (?:on|in) ' + SITE + '$').exec(s))) { site = m[2]; words = m[1]; }
  else if ((m = /^google (.+)$/.exec(s)) && !/^google (?:maps|images|docs|drive|calendar|chrome|it)\b/.test(s)) { site = 'google'; words = m[1]; } else return null;
  // A second step, or something that only the conversation or the screen can tell: that is for Claude
  return words.length <= 80 && /[\p{L}\p{N}]/u.test(words) && !/[,;:]/.test(words) && !/(?:^| )(?:and|then|but|or|it|its|that|this|them|those|these|they|he|she|him|her|his|my|me|mine|our|we|us|same|here|there|one|ones|tell|video|videos)(?: |$)/.test(words) ? [site, words] : null;
}
function volume(s) {
  const by = /\b(?:bit|little|tad|slightly)\b/.test(s) ? 6 : /\b(?:a lot|way)\b/.test(s) ? 25 : 12, it = '(?:it|the volume|the sound|the music|the audio|volume|sound|music|my volume|my music)', much = '(?: a (?:little )?(?:bit|little|tad)| slightly| a lot| way| more)?', is = (...a) => a.some(x => new RegExp('^' + x + '$').test(s)); let m;
  if (is(`(?:turn|crank) ${it} up${much}`, `(?:turn|crank) up ${it}${much}`, '(?:make it )?(?:(?:a (?:little )?(?:bit|little)|way|a lot|much) )?louder', `volume up${much}`, `(?:raise|increase) ${it}${much}`)) return ['+', by];
  if (is(`turn ${it} (?:way )?down${much}`, `turn down ${it}${much}`, '(?:make it )?(?:(?:a (?:little )?(?:bit|little)|way|a lot|much) )?quieter', `volume down${much}`, `(?:lower|decrease|reduce) ${it}${much}`)) return ['-', by];
  if ((m = /^(?:(?:set|turn|put) )?(?:the |my )?(?:volume|sound)(?: up| down)?(?: to| at)? ([0-9]+) ?(?:%|percent)?$/.exec(s)) && Number(m[1]) <= 100) return ['=', Number(m[1])];
  if (/^(?:(?:set|turn|put) )?(?:the |my )?volume(?: up| down)?(?: to| at)? half$/.test(s)) return ['=', 50]; if (/^(?:(?:set|turn|put) )?(?:the |my )?volume(?: up| down)?(?: to| at)? (?:max|maximum|full|the max)$|^(?:full|max|maximum) volume$/.test(s)) return ['=', 100];
  const all = '(?:it|the sound|the volume|the audio|the music|sound|my pc|the pc|my laptop|my computer)'; if (is('mute', `mute ${all}`, 'turn (?:the )?(?:sound|volume|audio) off', 'turn off (?:the )?(?:sound|volume|audio)')) return ['mute', 0]; if (is('un-?mute', `unmute ${all}`, 'turn (?:the )?(?:sound|volume|audio) (?:back )?on', 'turn on (?:the )?(?:sound|audio)')) return ['unmute', 0];
  return null;
}
function media(s) {
  const what = '(?:(?:the |my |this )?(?:music|song|track|video|playback|audio)|it|this)';
  if (new RegExp(`^pause(?: ${what})?$`).test(s) || /^stop (?:the |my )?(?:music|song|video|playback)$/.test(s)) return ['pause', 'Paused']; if (new RegExp(`^(?:resume|unpause|keep playing)(?: ${what})?$`).test(s) || /^play(?: (?:it|the music|the song|the video))?(?: again)?$/.test(s)) return ['play', 'Playing'];
  if (/^(?:play |go to |skip to )?(?:the )?next (?:song|track)$|^skip(?: (?:this|the) (?:song|track)| it| this)?$/.test(s)) return ['next', 'Next song']; if (/^(?:play |go (?:back )?to )?(?:the )?(?:previous|last) (?:song|track)$|^go back (?:a|one) (?:song|track)$/.test(s)) return ['previous', 'Previous song']; return null;
}
function fact(s) {
  const my = '(?:(?:my|the|your) )?', pc = '(?:pc|computer|laptop)', is = (...a) => a.some(x => new RegExp('^' + x + '$').test(s));
  if (is(`(?:(?:what'?s|what is|how'?s|how is|check|show me|tell me) )?${my}battery(?: (?:level|percentage|percent|status|life))?(?: (?:at|doing|right now|now))*`, `how much (?:battery|charge|juice)(?: life)?(?: (?:do i have|have i got|is left|is there|left))*(?: on (?:my|this|the) ${pc})?`, `what (?:percent|percentage) is ${my}battery(?: at| on)?`, `is my ${pc} charging`)) return 'battery';
  if (is(`(?:(?:what'?s|what is|how'?s|check|show me|tell me) )?${my}(?:storage|storage space|disk space|free space)(?: (?:left|at|right now|now|on (?:my|this) ${pc}))*`, `how much (?:storage|space|storage space|disk space|free space)(?: (?:do i have|have i got|is left|is there|is free|left|free))*(?: on (?:my|this|the) (?:${pc}|disk|drive))?`, `how full is my (?:${pc}|disk|drive|storage)`)) return 'storage';
  if (is(`(?:am i|is my ${pc}) (?:connected to|on) (?:the |my )?(?:wi[ -]?fi|internet)(?: right now| now)?`, 'is (?:my |the )?(?:wi[ -]?fi|internet) (?:on|working|connected|up|down|off)', 'do i have (?:wi[ -]?fi|internet)')) return 'wifi';
  if (is("(?:what time is it|what'?s the time|what is the time|tell me the time|do you (?:know|have) the time)(?: right now| now)?")) return 'time'; if (is("(?:what'?s|what is) (?:the date|today'?s date|the date today)", 'what (?:day|date) is (?:it|today)(?: today)?')) return 'date';
  if (is("(?:(?:what did you|what'd you) (?:just )?say|say (?:that|it) again|(?:can you )?repeat (?:that|it)|come again|what was that)")) return 'again'; return '';
}
// Nothing that anybody should do, such as "That's the other thing."
function justTalk(line) {
  const say = '(?:okay|ok|um+|uh+|so|well|alright|all right|oh|yeah|yes|right|cool|great|nice|perfect|good|thanks|thank you|sorry)', s = String(line).toLowerCase().replace(/[\u2018\u2019]/g, "'").trim().replace(/[\s.!?]+$/, '');
  if (/\?\s*$/.test(line) || / (?:you|please|can|could|should|want|need|let|make|open|turn|stop|wait|don.t|never|not|no|delete|send|click|type|search|find|look|tell|show|read|write|close|play|do|go|put|set|and then) /.test(' ' + s + ' ')) return false;
  return new RegExp(`^${say}(?:[ ,]+${say})*$`).test(s) || new RegExp(`^(?:${say}[ ,]+)*(?:that|it|this|he|she|they|we)(?:'s|'re| is| was| are| were)(?: [^ ,]+){1,4}$`).test(s) || new RegExp(`^(?:${say}[ ,]+)*i'm (?:done|good|fine|back|bored|tired|ready|here)(?: .*)?$`).test(s);
}

const POLITE = /^(?:(?:please|thanks|thank you|okay|ok|now|right now|for me|um+|uh+)[\s.,!]*)+$/i;   // what may still come after a sentence, and changes nothing
// app(name): the full name of the one app that is meant, or ''
class Instant {
  constructor(app) { this.app = app; this.last = null; this.lastAt = 0; }
  // One sentence: what to do for it, or null. spoken: tabs and zooming only then, because when you type, this window is in front and would get the keys
  of(line, spoken) {
    const s = bare(line); let m, how, n = 0; if (!s || s.length > 140) return null;
    if ((m = /^(?:scroll|go|move) (up|down)$|^scroll (up|down) (?:more|again)$/.exec(s))) n = 5; else if ((m = /^scroll (up|down) a (?:bit|little|little bit)$/.exec(s))) n = 2; else if ((m = /^scroll (up|down) a lot$/.exec(s))) n = 15; else if ((m = /^page (up|down)$|^scroll (up|down) (?:a|one) (?:page|screen)$/.exec(s))) n = 7;
    if (n) { const way = m[1] || m[2]; return { tool: 'scroll', args: { direction: way, amount: n }, done: 'Scrolled ' + way, again: true }; }
    if ((how = volume(s))) return { tool: 'volume', args: how, done: '', again: /[+-]/.test(how[0]) }; if ((how = media(s))) return { tool: 'media', args: how[0], done: how[1] }; if ((how = fact(s))) return { tool: 'fact', args: how, done: '' };
    if (/^(?:again|once more|more|keep going|keep scrolling)$/.test(s)) return this.last && Date.now() - this.lastAt < 15000 && (s !== 'keep scrolling' || this.last.tool === 'scroll') ? this.last : null;
    if (spoken) { const key = /^(?:(?:go|switch) to )?(?:the )?next tab$/.test(s) ? ['ctrl+tab', 'Next tab'] : /^(?:(?:go|switch) to )?(?:the )?(?:previous|last) tab$/.test(s) ? ['ctrl+shift+tab', 'Previous tab'] : /^(?:open )?(?:a )?new tab$/.test(s) ? ['ctrl+t', 'New tab'] : s === 'close this tab' ? ['ctrl+w', 'Closed the tab'] : s === 'zoom in' ? ['ctrl+=', 'Zoomed in'] : s === 'zoom out' ? ['ctrl+-', 'Zoomed out'] : /^(?:go )?back$/.test(s) ? ['alt+left', 'Went back'] : null; if (key) return { tool: 'press_key', args: { keys: key[0] }, done: key[1] }; }
    if ((how = search(s))) return { tool: 'open_url', args: { url: 'https://' + SEARCHES[how[0]][1] + encodeURIComponent(how[1]).replace(/'/g, '%27') }, done: 'Searched ' + SEARCHES[how[0]][0] + ' for \u201C' + how[1] + '\u201D' };
    if (s.length <= 50 && (m = /^(?:open up|open|launch|go back to|go to|switch over to|switch to|bring up|pull up) (?:the |my )?([a-z0-9][a-z0-9 .+-]*)$/.exec(s))) { // an app of that name comes first
      const name = m[1].replace(/ (?:app|application)$/, ''), app = this.app(name), site = SITES[name.replace(/\.com$/, '')]; return app ? { tool: 'open_app', args: { name: app }, done: 'Opened ' + app } : site ? { tool: 'open_url', args: { url: 'https://' + site }, done: 'Opened ' + site } : null;
    }
    if (s.length <= 80 && (m = /^(?:quit|close) ([a-z0-9][a-z0-9 ,.+-]*)$/.exec(s))) { // one or several, if all of them are apps on this computer. "Close it" and "close this tab" are none
      const names = m[1].replace(/,? and /g, ',').split(',').map(x => x.trim().replace(/^(?:the|my) /, '').replace(/ (?:app|application)$/, '')).filter(Boolean).map(x => this.app(x)); return names.length && names.every(Boolean) ? { tool: 'quit_app', args: { names }, done: 'Closed ' + names.join(', ') } : null;
    }
    return null;
  }
  // A whole line. "Okay, that's the other thing. Open YouTube.": if everything in it is either one of these or just talk, it needs no Claude. Otherwise null
  line(text, spoken) {
    const one = this.of(text, spoken); if (one) return [one]; const parts = String(text).split(/(?<=[.!?])\s+/); if (parts.length < 2 || parts.length > 5) return null;
    const all = []; for (const p of parts) { const x = this.of(p, spoken); if (x) all.push(Object.assign({}, x, { text: p })); else if (!justTalk(p)) return null; } return all.length ? all : null;
  }
  // May it begin at the first short pause, before it is certain that you have finished? Only if what could still come hardly ever makes it wrong: "open Notepad" (and then?), "pause", "louder".
  // ("Pause the music ... in ten minutes" pauses at once. That is rare, and easily put right.)
  // Not a search ("for sea ... otters"), a number ("volume 3 ... 0"), the time ("... in Tokyo") or closing something ("Word ... without saving").
  static soon(all) { return all.every(x => x.tool === 'open_app' || x.tool === 'open_url' && /^https:\/\/[^\/?]+\/?$/.test(x.args.url) || x.tool === 'media' || x.tool === 'volume' && x.args[0] !== '=' || x.tool === 'fact' && /^(?:battery|storage|wifi)$/.test(x.args)); }
  // You went on after a part that has been done already: what comes after it. '' if nothing does, or only "please"; null if it begins in another way. "You tube" is YouTube here
  static after(done, text) {
    const plain = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), less = s => String(s).trim().replace(/^(?:(?:um+|uh+|uhm|hmm+|er|okay|ok|so|and|now|well|hey|oh)[\s,.!\u2026]+)+(?=\S)/i, ''), want = plain(less(done)), w = less(text).split(/\s+/); let got = '';   // an "um" is sometimes heard, and sometimes not
    for (let i = 0; i < w.length; i++) { got += plain(w[i]); if (got === want) { const rest = w.slice(i + 1).join(' ').replace(/^[\s.,;:!?\u2026-]+/, ''); return !rest || POLITE.test(rest) ? '' : rest[0].toUpperCase() + rest.slice(1); } if (!want.startsWith(got)) return null; } return null;
  }
  static polite(text) { return POLITE.test(text); }
  did(x) { if (x.again) { this.last = x; this.lastAt = Date.now(); } }
  // "Open Notepad and ..." needs Notepad in any case, while you are still talking. Only an app, and only as the first thing you say
  opening(text) { const m = /^(?:open up|open|launch|pull up) ([a-z0-9][a-z0-9 .+-]*?),? (?:and|then)(?:[ ,.\u2026]|$)/.exec(bare(text) + ' '); return m ? this.app(m[1].replace(/^(?:the|my) /, '').replace(/ (?:app|application)$/, '')) : ''; }
}
module.exports = { Instant, bare, SITES };
