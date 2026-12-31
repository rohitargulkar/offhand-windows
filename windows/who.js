// Does a message go to the person that it is for? windows/server.js puts this text behind unsaved.js, inside the same function.
//
// "Tell Anna I'm on my way" is the Yes to one message, and until now that one could go to anybody: only how many were asked for was counted. Here the name must also stand above the chat, in the
// title of the window or in the name of the field. If another one stands there, nothing is sent and Claude looks for the right chat; if it stays with it, the user is asked.
// A needless question is a nuisance, and spoken words are no form. So it only objects if that word is a name without doubt: "tell Anna I'm late", or a chat with that name stands in the list beside
// this one. "Text my boss I need to leave", "reply that I'm late" and an app that names nothing are left to Claude and to the other checks, as before.
(function () {
var VERB = /(?:^|[^\p{L}])(?<!\b(?:the|a|an|my|this|that|last) )(?:tell|text|message|dm|e-?mail|mail|ask|let|write(?: back)? to|(?:text|message) back)\s+/gu, TO = /(?<![\p{L}])(?:send|forward|text|message|e-?mail|mail|dm|write|share)(?![\p{L}])(?:(?!\s(?:and|then|go|open)\s).)*?\sto\s+/gu, GIVEN = /(?:^|[^\p{L}])(?:send|forward)\s+(?=\p{L}+(?: \p{L}+)? (?:a|an|the|my|this|that|these|those|i|i'm|im|i'll|we|we're)\s)/gu;
var UNCLEAR = /^(?:him|her|them|(?:my|our) (?!(?:mom|mum|mama|mother|dad|papa|father)\b)(?!\p{L}+ (?:\p{L}+ )?(?:group|chat|channel|team)\b)|claude|chatgpt|gpt|gemini|copilot|codex|grok|perplexity|ai)(?![\p{L}])|^(?:my|our) (?!mom|mum|mama|mother|dad|papa|father)(?!\p{L}+ (?:\p{L}+ )?(?:group|chat|channel|team)\b)/u, SHORT = 'mike michael|nick nicholas|josh joshua|steve steven stephen|dave david|tom thomas|kate katie katherine|sean shaun shawn|jeff geoff jeffrey|zoe zoey|zack zach zachary|jen jenny jennifer|tony anthony|liz elizabeth|bill will william|bob rob robert|jim james|andy andrew|jake jacob|nate nathan'.split('|').map(function (l) { return l.split(' '); });
var SKIP = /^(?:my|our|dear|friend|buddy|colleague|coworker|co-worker|classmate|roommate|neighbou?r|professor|prof|teacher|dr|doctor|mr|mrs|ms|miss|aunt|auntie|uncle|cousin|coach)$/;
var NOBODY = new RegExp('^(?:' + ['me us you him her them it this that these those the a an his their your its some any all both each every everyone everybody anyone anybody someone somebody whoever people person guy guys nobody no yes yeah ok okay sure thanks thank hi hello hey bye sorry good great nice happy merry congrats congratulations welcome love omw running lol haha sounds perfect',
  'i im i\'m i\'ll i\'ve i\'d we we\'re we\'ll he she they he\'s she\'s they\'re it\'s that\'s there there\'s what who how why when where which if whether whatever and or but then so because about with without from for in on at by of to into as not don\'t back out up down off over again now later soon today tonight tomorrow just please also only',
  'left right last first latest next new old other same one two three top bottom message messages text texts reply email mail chat chats group channel server team thread conversation story post comment photo photos picture file files link note notes list document screenshot',
  'brother sister wife husband girlfriend boyfriend partner boss manager landlord parents family son daughter kids friends brothers sisters grandma grandpa grandmother grandfather bro sis babe bestie', // the name above the chat is another one, and only the user knows which
  'claude chatgpt gpt gemini copilot codex grok perplexity ai assistant cursor offhand freefall siri alexa',
  'be do go get have make see say know come send write open call check look find click press type use try start stop finish explain summarize translate work school home bed lunch dinner class'].join('|').replace(/ /g, '|') + ')$');
var SAME = [/^(?:mom|mum|mama|mamma|mommy|mummy|mother|ma)$/, /^(?:dad|papa|daddy|father|pa|pop)$/];
var MESSAGING = /^(phone link|google messages|beeper|instagram|line|threema|element|google chat)$/i;

function wordsOf(s) { return String(s || '').normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g, "'").split(/[^\p{L}\p{M}\p{N}']+/u).map(function (w) { return w.replace(/'s$|^'+|'+$/g, ''); }).filter(Boolean); }
function bare(w) { return w.normalize('NFD').replace(/\p{M}/gu, ''); }
function heard(w) { // the microphone writes Katherine for Catherine, and Steven for Stephen. But Anna isn't Anne, and Maria isn't Marta
  return w.replace(/ph/g, 'f').replace(/ck|c|q/g, 'k').replace(/v/g, 'f').replace(/z/g, 's').replace(/ie|ee|y/g, 'i').replace(/h/g, '').replace(/([a-z])\1/g, '$1').replace(/(..)e$/, '$1');
}
function sameName(said, shown) {
  var a = bare(said), b = bare(shown); if (a === b || SAME.some(function (s) { return s.test(a) && s.test(b); }) || SHORT.some(function (l) { return l.indexOf(a) >= 0 && l.indexOf(b) >= 0; })) return true;
  if (Math.min(a.length, b.length) >= 3 && Math.abs(a.length - b.length) >= 3 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)) return true; // Alex is Alexander, and Dan isn't Dana
  return heard(a).length >= 3 && heard(a) === heard(b);
}
var SURE = /(?<![\p{L}'])(?<!\b(?:the|a|an|my|this|that|last|to|i'll|i|will|you|and i) )(?:tell|text|message|e-?mail|dm|send)\s+(\p{L}[\p{L}\p{M}'-]+)\s+(?:i'm|im|i'll|i am|i will|i've|that i|that i'm|that im|we're|we'll|that we)(?![\p{L}'])/gu;
// Whom do the user's own words name? [] if nobody, or if it isn't clear. out.sure: the ones that can be nothing but a name
function named(words) {
  var out = []; out.sure = [];
  words.replace(/\b(dr|mr|mrs|ms|prof)\./g, '$1').replace(/(^|\s)'[^']*(?:'(?=\p{L})[^']*)*'(?=\s|$|[,.!?])/gu, '$1it').split(/[.!?;\n]+/).forEach(function (s) {
    s.replace(SURE, function (m, n) { n = wordsOf(n)[0] || ''; if (n.length > 1 && !NOBODY.test(n) && !SKIP.test(n)) { out.push(n); out.sure.push(n); } });
    var said = /\b(?:saying|says?|that|asking|because|with the (?:text|words|message))\b|(?:^|\s)(?:reply|respond|answer)\s(?!(?:back )?to\b)|:/.exec(s); if (said) s = s.slice(0, said.index); // what comes then is the text itself
    s.replace(/\b(?:chat|conversation) with ([\p{L}]+)/gu, function (m, g) { if (!NOBODY.test(g)) out.push(g); }); s.replace(/\bin (?:the|our|my) ([\p{L}\p{N}]+) (?:[\p{L}\p{N}]+ )?(?:group|chat|channel|team)(?![\p{L}])/gu, function (m, g) { out.push(g); }); s.replace(/([\p{L}]+)'s (?:chat|conversation)\b/gu, function (m, g) { out.push(g); });
    var unclear = UNCLEAR.test((/(?:tell|text|message|e-?mail|dm|ask|send)\s+(.*)$/u.exec(s) || [])[1] || ''); if (unclear) { out.length = out.sure.length = 0; } [VERB, GIVEN, TO].forEach(function (find) { if (unclear) return;
      var m; find.lastIndex = 0;
      while ((m = find.exec(s))) {
        find.lastIndex = m.index + m[0].length; var rest = s.slice(find.lastIndex); if (UNCLEAR.test(rest)) { unclear = true; out.length = out.sure.length = 0; return; } var group = /^(?:the|our|my) ([\p{L}\p{N}]+) (?:[\p{L}\p{N}]+ )?(?:group|chat|channel|team)(?![\p{L}])/u.exec(rest);
        if (group && !NOBODY.test(group[1])) { out.push(group[1]); continue; }
        rest.split(/,|(?:^|\s)(?:and|&)\s/).every(function (part, i) { // "Anna, Ben and mom"
          var w = wordsOf(part).filter(function (x, k, all) { return !(SKIP.test(x) && all.slice(0, k).every(function (y) { return SKIP.test(y); })); }); if (!w.length || NOBODY.test(w[0]) || !/^\p{L}/u.test(w[0]) || w[0].length < 2 || i && w.length > 1 && VERB.test(part + ' ')) { VERB.lastIndex = 0; return false; }
          out.push(w[0]); return w.length <= 2; }); // after "Anna I'm late", what follows is no list of names any more
        find.lastIndex = m.index + m[0].length;
      }
    });
  });
  return out;
}

// What stands above the chat, and in the title and the field. null: it can't be seen
function above(r) {
  var c = keyPlace(r.app.pid), chat = CHAT.test(r.app.app) || MESSAGING.test(r.app.app); if (!c || !isField(c.role) || /\b(?:search|find|filter)\b/i.test(c.name) || !chat && !isMessage(c)) return null;
  var all = elements('shown', r.app.pid).items; if (!all || !all.length) return null;
  var f = all.filter(function (e) { return isField(e.role) && e.name === c.name && Math.abs(e.x - c.x) < 60; }).sort(function (a, b) { return Math.abs(a.y - c.y) - Math.abs(b.y - c.y); })[0]; if (!f) return null;
  var left = f.x - (f.w || 0) / 2 - 100, right = f.x + (f.w || 0) / 2 + 100;
  var over = all.filter(function (e) { return e !== f && e.y < f.y - 5 && e.x > left && e.x < right && wordsOf(e.name + ' ' + (e.value || '')).length && !/^(?:minimi[sz]e|maximi[sz]e|restore|close|(?:video |voice )?call|search|menu)\b/i.test(e.name); }).sort(function (a, b) { return a.y - b.y; }); if (!over.length) return null;
  if (chat && !BROWSER.test(r.app.app)) over = over.filter(function (e) { return e.y <= over[0].y + 110; }); // the head of the chat. Further down, Bob can write about Anna
  var beside = all.filter(function (e) { return e.x + (e.w || 0) / 2 <= f.x - (f.w || 0) / 2 + 20; }).map(function (e) { return wordsOf(e.name)[0] || ''; }).filter(Boolean); // the list of chats: with whom each one is comes first
  return { head: [r.app.title, f.name].concat(over.map(function (e) { return e.name + ' ' + (e.value || ''); })), beside: beside };
}
function wrongPerson(r) { // '' or the names that were said
  if (r.whom !== undefined) return r.whom; r.whom = '';
  if (r.kind !== 'send' || !CFG.elements || !CFG.askedFile || CFG.instant || /\b(submit|apply now|enroll|turn in|hand in|post|publish|tweet)\b/.test(clean(r.name || ''))) return '';
  var who = named(ownWords()); if (!who.length) return '';
  var there = above(r); if (!there) return '';
  var shown = wordsOf(there.head.join(' ')); function isIn(list) { return function (n) { return list.some(function (s) { return sameName(n, s); }); }; } if (who.some(isIn(shown))) return '';
  who = who.filter(function (n) { return who.sure.indexOf(n) >= 0 || isIn(there.beside)(n); }).filter(function (n, i, l) { return l.indexOf(n) === i; }); if (!who.length) return '';
  r.whom = who.join(', '); RISKS.send.says = SAYS + ' \u201C' + short(r.whom) + '\u201D isn\'t above this chat.'; return r.whom;
}

var SAYS = RISKS.send.says, allowedAny = allowed; allowed = function (risk) { RISKS.send.says = SAYS; return allowedAny(risk); }; // only the question says it, so that an earlier Yes to the same step still fits
var lookAny = lookBefore, told = {};
lookBefore = function (r) {
  var blind = lookAny(r); if (blind) return blind; if (forGood(r) || CFG.dryRun) return null; // a Yes "for good" is about all chats of this app
  var who = wrongPerson(r), key = readText(CFG.askedFile) + '|' + who + '|' + r.app.app + '|' + r.app.title; if (!who || told[key]) return null;
  told[key] = true; refused = true; log('REFUSED for now, "' + who + '" isn\'t above this chat: ' + r.what);
  return errorResult('Nothing was sent: the user named \u201C' + short(who) + '\u201D, and that name isn\'t above this chat, in the title or in the field. Look who this chat is with. If it is somebody else, take the text out and open the right chat. If you are sure that it is the right person under another name, do it again: then the user is asked.');
};
var askedEver = askedFor; askedFor = function (r) { return wrongPerson(r) ? false : askedEver(r); };
})();
