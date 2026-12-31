// Offhand's words, a bit at a time: cuts what the AI says into pieces that can be read at a glance, and hands them to the round
// button one after another (lib/button.swift shows them in a bubble beside it). Nothing appears on the screen because of this.
//   osascript -l JavaScript bubble.js BUBBLE_FILE LAUNCHER_PID
//
// BUBBLE_FILE holds a mode line ("first", "live", "end" or "hide") followed by the text. The launcher and the printer rewrite it;
// this process puts the piece that is to be read now into the file "said" next to it. Each is up long enough to read, and has its
// number in front: "(1/4) ". "first" is the beginning of an answer that is still being written, so its number isn't known yet.
// The last piece of a "live" text stays up until the next text; the last one of an "end" text goes away after a few seconds. A new
// text or "hide" takes over at once, whatever is still waiting. In the text, a line break ends a paragraph, and a no-break space
// keeps two words in the same piece.
//
// It exits once the launcher is gone and nothing is left to show.
ObjC.import('Foundation');

var MAX_CHARS = 170;    // longest piece
var CHARS_PER_S = 17;   // reading speed: a piece stays up 1 second plus 1 second per 17 characters,
var MIN_MS = 2500;      // and at least this long
var SOONER_MS = 1500;   // but this much shorter if another part follows
var LINGER_MS = 6000;   // the last piece of an "end" text stays up at least this long
var ROOM = 270;         // what the bubble has room for, in normal letters; a Chinese or Japanese one takes the room of two

// ---------------------------------------------------------------- cutting a text into pieces

// What a cut costs. The cheapest set of cuts wins: at the end of a sentence if possible, else at a
// comma or dash, else at a space. Only a word too long for one piece is ever cut itself.
var CUT = { paragraph: 0, sentence: 40, clause: 250, space: 2000, inside: 3000 };
var BUBBLE = 100;                             // each piece costs a little, so short sentences share one
var TINY = { sentence: 400, leftover: 2200 };  // a piece of one or two words: a whole sentence ("Done.") or a rest

var EMOJI = /(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[\u200D\uFE0F\u20E3 ])+$/u; // one or more at the end
var SENTENCE_END = /[.!?\u2026\u3002\uFF01\uFF1F]["'\u201C\u201D\u2019\u00BB)\]]*$/;
var CLAUSE_END = /[,;:\u2013\u2014\u3001\uFF0C\uFF1A\uFF1B]["'\u201C\u201D\u2019\u00BB)\]]*$|^-+$/;
var SHORT_FORM = /^["'(\u201C\u2018\u201E\u00AB]*(?:(?:\p{L}\.)+|(?:Mr|Mrs|Ms|Dr|Prof|St|Mt|vs)\.)$/iu;
var LINKING_WORD = /^(?:and|or|but|so|because|which|who|that|when|while|where|if|then|than|as|to|for|from|with|without|in|into|on|at|by|of|about|after|before)$/i;

// The words of TEXT, each with the gap after it (a space or nothing) and the cost of a cut there.
function words(text, limit) {
  var list = [];
  text.split('\n').forEach(function (paragraph) {
    var first = list.length;
    paragraph.split(' ').forEach(function (w) {
      if (!w) return;
      if (list.length > first && !w.replace(EMOJI, '')) { list[list.length - 1].text += ' ' + w; return; } // an emoji stays with the word before it
      var bits = w.length > limit ? pieces(w) : w.match(/[^\u2014]+\u2014*|\u2014+/g);
      bits.forEach(function (bit, i) { list.push({ text: bit, gap: i < bits.length - 1 ? '' : ' ' }); });
    });
    for (var i = first; i < list.length; i++) list[i].cut = i < list.length - 1 ? cutCost(list[i], list[i + 1].text) : CUT.paragraph;
  });
  return list;
}
function cutCost(word, next) {
  var w = word.text.replace(EMOJI, '');
  if (!word.gap && !/[\u2014\u3001\u3002\uFF01\uFF0C\uFF1A\uFF1B\uFF1F]$/.test(w)) return CUT.inside;
  if (SENTENCE_END.test(w) && !abbreviated(w, next)) return CUT.sentence;
  var cost = CLAUSE_END.test(w) || /^[(\[]/.test(next) ? CUT.clause : CUT.space;
  return cost - (LINKING_WORD.test(next) ? 5 : 0); // "opened the page | and pressed play" reads better than "opened the | page"
}
// "Dr. Smith", "at 9 a.m. today" and "Dec. 28": no sentence ends at these dots.
function abbreviated(w, next) {
  return SHORT_FORM.test(w) || /^["'(\u201C\u2018\u201E\u00AB]*\p{Ll}/u.test(next) || (/^\D{1,5}\.$/.test(w) && /^\d/.test(next));
}
// A word too long for one piece, such as a file path, in pieces: cut after a / or - and the like,
// never inside an emoji.
function pieces(w) {
  var out = [];
  w.match(/[^\/\\\-_.,;:?&=\u3001\u3002\uFF01\uFF0C\uFF1A\uFF1B\uFF1F]+[\/\\\-_.,;:?&=\u3001\u3002\uFF01\uFF0C\uFF1A\uFF1B\uFF1F]*|./g).forEach(function (bit) {
    while (bit.length > 40) {
      var at = Number($(bit).rangeOfComposedCharacterSequenceAtIndex(40).location) || 40;
      out.push(bit.slice(0, at));
      bit = bit.slice(at);
    }
    out.push(bit);
  });
  return out;
}

// TEXT as a list of pieces of at most LIMIT characters.
function split(text, limit) {
  var w = words(text, limit), best = [0], from = [0]; // best[n]: the lowest cost of pieces for the first n words
  for (var end = 1; end <= w.length; end++) {
    best[end] = Infinity;
    for (var start = end - 1, len = 0; start >= 0; start--) {
      len += w[start].text.length + (start < end - 1 ? w[start].gap.length : 0);
      if (len > limit && start < end - 1) break;
      var cost = best[start] + BUBBLE + 30 * Math.pow(1 - len / limit, 2) + (end < w.length ? w[end - 1].cut : 0);
      if (end - start <= 2 && len <= 30 && w.length > 2) {
        var whole = (!start || w[start - 1].cut <= CUT.sentence) && w[end - 1].cut <= CUT.sentence;
        cost += whole ? TINY.sentence : TINY.leftover;
      }
      if (cost < best[end]) { best[end] = cost; from[end] = start; }
    }
  }
  var out = [];
  for (var n = w.length; n > 0; n = from[n]) {
    out.unshift(w.slice(from[n], n).map(function (x) { return x.text + x.gap; }).join('').trim());
  }
  return out;
}

function readingTime(text) { return Math.max(MIN_MS, 1000 + text.length * 1000 / CHARS_PER_S); }
// How long it stays up: a part of a longer answer moves on to the next one sooner.
function stay(text, last) { return last ? readingTime(text) : Math.max(MIN_MS, readingTime(text) - SOONER_MS); }

// TEXT as piece of at most LIMIT characters with their numbers in front, "(1/4) ", so that you know how much is still to
// come. One alone has none.
function numbered(text, limit) {
  var list = split(text, limit), n;
  if (list.length < 2) return list;
  do { // with the numbers, it may take more pieces, and "(10/12) " is longer than "(1/9) "
    n = list.length;
    list = split(text, limit - number(n, n).length);
  } while (number(list.length, list.length).length > number(n, n).length);
  return list.map(function (c, i) { return number(i + 1, list.length) + c; });
}
function marked(bubble, mark) { return bubble.replace(/^(\(1\/\d+\) )?/, '$1' + mark); } // the mark comes after the number
function number(i, n) { return '(' + i + '/' + n + ') '; }

// ---------------------------------------------------------------- one after another

function alive(pid) {
  var t = $.NSTask.alloc.init;
  t.executableURL = $.NSURL.fileURLWithPath('/bin/kill');
  t.arguments = $(['-0', pid]);
  t.standardError = $.NSFileHandle.fileHandleWithNullDevice;
  if (!t.launchAndReturnError(null)) return true;
  t.waitUntilExit;
  return Number(t.terminationStatus) === 0;
}

function run(argv) {
  var file = argv[0], launcher = String(argv[1] || '');
  var dir = file.replace(/\/[^\/]+$/, '');
  var FM = $.NSFileManager.defaultManager, UTF8 = $.NSUTF8StringEncoding;
  var seen = null;                       // the bubble file, as last read
  var mode = '', mark = '', text = '';   // what it says; the mark is a ✅ or the like in front of the text
  var parts = [], at = 0, since = 0;     // the text's pieces, which one is up, and since when
  var up = '', gone = false, tick = 0;

  function show(text) { up = text; $(text).writeToFileAtomicallyEncodingError($(dir + '/said'), true, UTF8, null); }
  function hide() { if (up) FM.removeItemAtPathError($(dir + '/said'), null); up = ''; }
  function put(i) { at = i; since = Date.now(); show(parts[i]); }
  function clear() { text = ''; parts = []; hide(); }
  function room(t) { return t.length + (t.match(/[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFF60]/g) || []).length; }
  function fits(t) { return room(t) <= ROOM; }
  function bubble(t) { // wide letters, such as Japanese ones, fill the bubble sooner: then use fewer
    for (var limit = MAX_CHARS - 3; ; limit = Math.round(limit * 0.8)) { // - 3: room for a mark, which may come later
      var list = numbered(t, limit);
      if (limit < 50 || list.every(function (c) { return fits('\u2705 ' + c); })) return list;
    }
  }
  function read(s) {
    var nl = s.indexOf('\n'), body = nl < 0 ? '' : s.slice(nl + 1).trim(), oldMark = mark;
    mode = (nl < 0 ? s : s.slice(0, nl)).trim();
    mark = (/^[\u2705\u2716\u26A0\u25A0]\uFE0F? /.exec(body) || [''])[0];
    body = body.slice(mark.length);
    if (!body || mode === 'hide') clear();
    else if (mode === 'first') { text = ''; parts = [body]; put(0); }
    else {
      // The AI's last words come twice: as "live", then as "end" with a \u2705. Don't start them again, and don't cut them anew:
      // the total must stay what the first piece said.
      if (body === text && parts.length) {
        if (mark && !oldMark) {
          parts[0] = marked(parts[0], mark);
          if (at === 0) put(0); // it looks new, so it gets its full time
        }
        if (at === parts.length - 1) since = Date.now();
        return;
      }
      text = body;
      parts = bubble(text);
      parts[0] = marked(parts[0], mark);
      put(0);
    }
  }

  for (;;) {
    if (!gone && !FM.fileExistsAtPath($(dir))) gone = true;
    if (!gone) {
      var s = $.NSString.stringWithContentsOfFileEncodingError($(file), UTF8, null);
      var now = s.isNil() ? seen : s.js; // unreadable, e.g. just being deleted: keep what is shown
      if (now !== null && now !== seen) { seen = now; read(now); }
    }
    if (parts.length) {
      var shown = Date.now() - since, needs = stay(parts[at], at === parts.length - 1);
      if (at < parts.length - 1) { if (shown >= needs) put(at + 1); }
      else if (mode === 'end' && shown >= Math.max(needs, LINGER_MS)) clear();
    }
    if (launcher && ++tick % 40 === 0 && !gone && !alive(launcher)) gone = true;
    if (gone && !(parts.length && mode === 'end')) { // let a final message finish, then leave
      hide();
      if (FM.fileExistsAtPath($(dir + '/bye'))) FM.removeItemAtPathError($(dir), null); // the launcher has left the folder for this
      return;
    }
    $.NSThread.sleepForTimeInterval(0.05);
  }
}
