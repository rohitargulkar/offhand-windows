// Work that isn't saved, and files that would be replaced. windows/server.js puts this text behind hands.js, inside the same function.
//
// "Close Notepad without saving" is the Yes to "Don't save", and "close Notepad" alone isn't. Here is which buttons lose something ("Don't save", but also "No" to
// "Save changes?" and "Leave" for a page with changes), and which words of the owner ask for exactly that. Only their own words for this task count, from the file
// that the launcher writes. The screen only says which app and which document it is about, so it can turn a Yes into a question, and never the other way round.
// They are kinds of their own: "delete the last line and close it" is no Yes to losing the rest, and a file that has been deleted doesn't use up this Yes.
(function () {
RISKS.unsaved = { says: 'What isn\'t saved is lost then.', name: /\b(?:close|quit|exit|leave)\b[^.?!]*\bwithout saving\b|\bdon't save\b|\bdiscard (?:\S+ ){0,2}changes\b/ };
RISKS.over = { says: 'This replaces a file that is already there.', name: /\b(?:replace|overwrite)\b/ };
DOES.unsaved = { sure: 'unsave', others: '(?!)', stem: 'unsave|without sav|discard' }; DOES.over = { sure: 'overwrite', others: '(?!)', stem: 'overwrit|replac' }; // "unsave": see ordersIn()

// ---- which buttons. words: what the question says
var SAVES = /\bsave\b(?![^?|]*\b(?:password|card|address|login|payment|info|information)\b)[^?|]*\?/, LOSES = /\bwithout saving\b[^?|]*\?|\b(?:discard|lose) (?:\S+ ){0,3}?changes ?\?|\bdiscard ?\?/;
var LOST = /\bunsaved\b|\b(?:(?:may|might|will) not|won't) be saved\b|\b(?:changes|work|edits|text)\b[^?|.]*\bbe lost\b/;
var GOES_ON = /^(?:yes|ok|okay|continue|proceed|leave|reload|refresh|exit|quit)(?: (?:anyway|now|this|page|site|to all))*$/;
function losing(name, words, dialog) {
  if (/^(?:do(?:n't| not) save(?: (?:the |my |your |any |these )*(?:changes|file|document|it|all))?|(?:close|quit|exit|leave|continue) (?:\S+ ){0,2}?(?:without saving|and (?:discard|don't save))(?: (?:the |my |your |any )*changes)?)$/.test(name)) return 'unsaved';
  if (/^(?:replace|overwrite) (?:the |this |these |all |existing )*files?\b/.test(name)) return 'over';
  if (!dialog) return '';                              // the other names say nothing without a question
  if (/\balready (?:exists?|has|contains)\b/.test(words)) return (/\b(?:replace|overwrite)\b/.test(words) ? /^(?:yes|ok|okay|replace|overwrite|save|continue)(?: (?:it|anyway|all|to all))?$/ : /^(?:replace|overwrite)(?: (?:it|all))?$/).test(name) ? 'over' : '';
  if (/^no(?: to all)?$/.test(name)) return SAVES.test(words) && !LOSES.test(words) ? 'unsaved' : '';
  if (/^discard(?: (?:the|my|your|all|these|unsaved|changes|edits|it|and|close|leave|exit|quit))*$/.test(name)) return SAVES.test(words) || LOSES.test(words) || LOST.test(words) ? 'unsaved' : '';
  return GOES_ON.test(name) && (LOSES.test(words) || LOST.test(words) && !SAVES.test(words)) ? 'unsaved' : '';
}
var pressAny = pressRisk;
pressRisk = function (names, role, where, pid) {
  var words = plain(where && where.words), kind = '', which = '', own = '';
  var others = isField(role) ? names : names.map(function (raw, i) { // names: what Windows calls it, then what the AI calls it. If one of them is a risk of another kind, that counts
    var name = clean(raw).replace(/^the | button$/g, ''), k = losing(name, words, !!(where && where.dialog)); if (k && !kind) { kind = k; which = raw; }
    if (k && !i) own = name;
    return k ? '' : own ? name.replace(own, ' ').replace(/\b(?:don't save|discard)\b(?: (?:the |your |any )*changes\b)?/g, ' ') : raw;
  });
  var r = pressAny(others, role, where, pid);
  if (kind && !r) r = Object.assign(pressAny(['discard'], 'AXButton', where, pid), { kind: kind, what: 'click \u201C' + short(which) + '\u201D', name: which, picked: false, asks: words });
  return r;
};

// ---- which words. "Close Word without saving" becomes "unsave all", and "don't save it" becomes "unsave it", but only if this app or this document is meant. Then
// timesAsked() counts that like any other order, with all that it knows about "don't", "how do I", "remind me to" and what a text is to say.
var NOT_IN = '(?:close|quit|exit|open|start|go|save|write|type|copy|move|delete|send|then|not|never|don\'t|dont|if|unless|until|when|before|after|because)\\b', NAME = '((?:(?!' + NOT_IN + ')[^\\s;!?]*[^\\s;!?.](?=\\.*(?:\\s|$)|[;!?]) ?){0,7}?)';
var IT = '(?:it|this|that|them|these|anything|everything|what i \\S+|(?:(?:the|my|any|your|all|these|those|unsaved) )*(?:changes|edits|text|draft|file|document|doc|note|message|e-?mail|work))';
var NO_SAVE = '(?:(?<!\\b(?:i|we|they) )(?:don\'t|dont|do not|no need to) save|(?:don\'t|dont|do not) (?:have to |need to |want to |bother to |bother )sav(?:e|ing)|(?:discard|lose|forget)(?= ' + IT + '\\b)|(?<=\\b(?:click|press|hit|choose|select)(?: on)? )discard)';
var AND_LOSE = new RegExp('\\b(?:close|quit|exit|leave|shut|end) ' + NAME + '[,.;:]?\\s*(?:(?:and|but|just|please|then|so|also|you) )*(?:without (?:saving|keeping)\\b|' + NO_SAVE + '|i (?:don\'t|dont|do not) (?:need|want|care about) ' + IT + '\\b(?! (?:open|running|now|right|today|yet|at)\\b)|throw (?:away ' + IT + '|' + IT + ' away)\\b|(?:it|that|this)(?:\'s not| isn\'t| is not) important)(?: ' + IT + ')?(?! (?:(?!and\\b|then\\b)[^\\s,.;!?]+ ){0,3}?(?:as|to|in|until|yet|before|unless)\\b)', 'g');
var JUST_LOSE = new RegExp('(?<![\\p{L}\'])' + NO_SAVE + '(?: ' + IT + ')?(?: (?:in|to|from) ' + NAME.replace('0,7', '1,7') + ')?(?=\\s*(?:$|[,.;:!?\\n]|(?:and|then|or|but|so|please|thanks|when|if|now|at all|any ?more)\\b))', 'gu');
var OVER = /\b(?:replace|overwrite|save (?:it |this |that )?over|write over)((?: (?:it|them|that|this|those|these|the|my|any|all|both|everything|old|older|existing|other|previous|one|ones|files?|versions?|cop(?:y|ies)|documents?|\S+\.\w{2,5}))*)(?=\s*(?:$|[,.;!?\n]|(?:and|then|if|in|on|there|when|please|too|already|with (?:it|this|that|the new|my new))\b))/g;
var ANY_NAME = /^(?:the|my|this|that|these|those|your|a|an|it|its|them|all|every|everything|both|of|in|on|from|to|up|down|out|just|please|now|again|open|current|apps?|applications?|programs?|windows?|documents?|docs?|files?|notes?|text|pages?|tabs?|form|thing|changes)$/;
var KINDS = [[/^(?:browser|website|site)$/, BROWSER], [/^(?:spreadsheet|workbook)$/, /excel/i], [/^(?:presentation|slides)$/, /powerpoint/i], [/^(?:drawing|picture|image|painting)$/, /paint|photo/i]];
var MAKER = /\b(?:microsoft|windows|google|mozilla|adobe|app|application)\b/g, APPS = ['notepad', 'wordpad', 'paint', 'word', 'excel', 'powerpoint', 'outlook', 'onenote', 'chrome', 'edge', 'firefox', 'file explorer'];
function parts(s) { return plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean); }

function ordersIn(r) {
  var names = [], t = '\n' + readText(CFG.askedFile).normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\b(click|press|hit|choose|select)( on)? ["\u201C]([^"\u201D]*)["\u201D]/g, '$1$2 $3')
    .replace(/["\u201C\u201E]([^"\u201C\u201D]*)["\u201C\u201D]/g, function (m, q) { return '\u0002' + names.push(q); }) // what is in quotes is a name or a text, and no order
    .replace(/\b(?:don't|dont|do not|without|no need to) ask(?:ing)?(?: me| first| again)*\b|\bno questions(?: asked)?\b/g, '').replace(/ +/g, ' ');
  // An order of its own, also after "write hello and ...". But not if something is said there, or forbidden, or asked.
  function order(what, before) {
    var sentence = /[^.!?;\n]*$/.exec(before)[0], own = /(?:^|,|\band|\bthen)\s*(?:(?:just|please|also|then) )*$/.test(sentence) && !/\b(?:says?|saying|reads|with the (?:text|words|message)|don't|dont|do not|never|not|why|did|does|remind|remember)\b/.test(sentence);
    return /^\s*(?:why|did|does|was|were|is|are|has|have)\b|\b(?:write|type|text|email|e-mail|message|tell|reply|post|send)\b[^:]*:/.test(sentence) ? ' ' : (own ? '\n' : '') + what + '\n'; // "did you close it without saving?", "write to Bob: don't save it"
  }
  if (r.kind === 'over') { // the file that the question names must be one of theirs, if they name any
    var file = /([^\s\\\/|]+\.\w{2,5}) already/.exec(r.asks);
    if (file && /[^\s.]\.[a-z]\w{1,4}\b/.test(t + names.join(' ')) && (t + names.join(' ')).indexOf(file[1]) < 0) return '';
    return t.replace(OVER, function (m, what, at) { return order('overwrite' + what, t.slice(0, at)); });
  }
  var app = parts(r.app.app), web = BROWSER.test(r.app.app), apps = APPS.concat((openApps() || []).map(function (p) { return plain(plain(p.name).replace(MAKER, '')); })).filter(Boolean);
  var named = (/\b(?:changes(?: you made)? (?:to|in|for)|save (?:the )?(?:file|document)) (.+?) *(?:\?|\||$)/.exec(r.asks) || [])[1] || '';
  var doc = parts(web ? r.site : named && !/^(?:this|the|your) /.test(named) ? named : r.app.title); // a page can call itself whatever it wants
  function isIn(all) { return function (w) { return all.indexOf(w) >= 0; }; }
  function elsewhere(words) { // is the app that these words name last another one?
    var at = -1, last = '';
    apps.forEach(function (n) { var m, find = new RegExp('(?<![\\p{L}\\p{N}])' + (n === 'word' ? '(?<!\\b(?:a|the|this|that|first|last|next|second|each|every|one) )' : '') + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'gu'); while ((m = find.exec(words))) if (m.index > at) { at = m.index; last = n; } });
    return !!last && !parts(last).every(isIn(app));
  }
  function meant(target, before) { // '': something else; 'all': whatever is open in this app; 'it': one document
    target = String(target || '').replace(/\u0002(\d+)/g, function (m, i) { return names[i - 1]; }); var not = target.split(/\b(?:except|besides|other than|apart from)\b/);
    if (not[1] && parts(not[1]).filter(function (w) { return !ANY_NAME.test(w); }).every(isIn(app.concat(doc)))) return '';
    return not[0].split(/,| and | or | & /).map(function (one) {
      var words = parts(one).filter(function (w) { return !ANY_NAME.test(w); }), every = /\b(?:all|every|everything)\b/.test(one);
      if (!words.length) return !one.trim() && target.trim() || !(every && !/\b(?:tabs?|documents?|files?|notes?|it)\b/.test(one)) && elsewhere(before) ? '' : every ? 'all' : /\bboth\b/.test(one) ? 'both' : 'it';
      if (elsewhere(one)) return '';
      if (words.every(isIn(app)) && words.join(' ').replace(MAKER, '').trim()) return 'all';
      return words.every(function (w) { return isIn(app.concat(doc))(w) || KINDS.some(function (k) { return k[0].test(w) && k[1].test(r.app.app); }); }) ? 'it' : '';
    }).sort(function (a, b) { return (b === 'all') - (a === 'all') || b.length - a.length; })[0];
  }
  function lose(m, target, at, all) { var what = meant(target, all.slice(0, at)); return what ? order('unsave ' + what, all.slice(0, at)) : ' '; }
  t = t.replace(AND_LOSE, lose).replace(JUST_LOSE, lose);
  // "Save it, and close it without saving", or "no, save it" a moment later: then it isn't clear, and that is a question.
  for (var m, find = /(?<!\b(?:asks?|asked|asking|wants|not|don't|dont|never)\b[^.,;\n]{0,25})\bsave\b((?: (?!(?:as|to|in|on|under|with|and|then|before|first|at|into|for)\b)[^\s,.;!?]+){0,5})/g; (m = find.exec(t)); ) if (meant(m[1], t.slice(0, m.index))) return '';
  return t;
}
var askedAny = askedFor;
askedFor = function (r) {
  if (r.kind !== 'unsaved' && r.kind !== 'over') return askedAny(r);
  if (!CFG.askedFile || woken() || ruleAsks(r.kind)) return false;
  var may = timesAsked(r.kind, ordersIn(r));
  return may >= 100 || doneByWords(r.kind).length < may && !/\ball\b(?! (?:the |my |your )?(?:changes|edits))/.test(clean(r.name)); // "No to all" is more than one
};
})();
