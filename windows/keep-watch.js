// "Tell me when Claude on the left is finished", "each time Skip is there, click it", "remind me in 20 minutes": the tool keep_watch, and the small process without any AI that looks
// after the task (watchOn in lib/mac-mcp.js, started by watching.js). The orders, the timing and what they say are those of the Mac. Here is only what asks macOS for something there,
// and what Windows needs on top. server.js puts this text behind the others.
//
// It never uses the mouse. A button is pressed as a screen reader does it (Names.Watched in helper.cs), so it may be covered, and nothing comes in the way of your pointer. Even that
// waits: until no task runs, in this window or another one, and until your hands have been off the mouse and the keyboard for a moment.

// ---------------------------------------------------------------- one window, by its number
var missed = {};
windowById = function (id) { // a window that is hidden may be there again in a moment. So that has to be the case twice before it counts as closed
  var w = ask({ do: 'watched', what: 'window', window: id });
  if (w.error === 'hidden' && !missed[id]) { missed[id] = true; return { id: id, at: [0, 0, 0, 0] }; }
  if (!w.error) missed[id] = false;
  return w.error === 'gone' || w.error === 'hidden' ? null : w.error ? { id: id, at: [0, 0, 0, 0] } : w;
};
topWindow = function (pid) { // of an app that may be behind the others, but not the window that Offhand itself runs in
  var all = (ask({ do: 'windows' }).windows || []).filter(function (w) { return w.pid === pid && !isOwn(w, CFG.ownApp); }), w = all.filter(function (w) { return !w.min; })[0];
  if (!w && all.length) throw new Error(all[0].app + ' is minimized, so nobody can see what happens there. Nothing is watched. Open it first, with open_app.');
  return w ? { id: w.id, at: w.at, title: w.title } : {};
};
// A browser shows another page in the same window once you change the tab. What stands there says nothing about the first one, and a "Skip" there is another button. So it goes by the
// website at the first look. As long as another one is shown, nobody can tell, as if the window were minimized.
var site = '', slow = false, lastSeen = ''; // slow: it took too long to answer. lastSeen: what it has read last
function anotherSite(o, url) { // a new tab, or a page of the browser itself, has no website. That is another page, too
  var is = hostOf({ url: url }) || (url && BROWSER.test(o.app) ? 'no website, ' + String(url).replace(/[?#].*$/, '') : '');
  if (is && !site) site = is; return !!site && is !== site;
}
lookAtWords = function (o, most) {
  if (!alive(o.pid) || !windowById(o.window)) return { gone: true };
  var r = ask({ do: 'watched', what: 'text', window: o.window, side: o.side || 'all', most: most || 10000 }); // nothing if it is minimized: then what it says may be old
  if (r.error === 'too slow') slow = true;
  if (anotherSite(o, r.url)) return null;
  lastSeen = String(r.text || '');
  return typeof r.text === 'string' && r.text ? { text: r.text.split('\n').filter(function (l) { return !/^\[field /.test(l); }).join('\n'), stop: !!r.stop } : null;
};
var beside = ''; // the words around the button when it was judged. They must still be the same when it is pressed
buttonThere = function (o, how, x, y) {
  var q = { do: 'watched', what: 'button', window: o.window, side: o.side || 'all', name: o.words, web: BROWSER.test(o.app) };
  if (how === 'press') {
    if (!readOrders(besideStop('watches')).some(function (k) { return k.id === o.id; })) return { error: 'stopped' }; // you have ended it in this very moment
    Object.assign(q, { press: true, x: x, y: y, near: beside, needs: besideStop('watches'), unless: [CFG.stopFile, besideStop('busy'), CFG.listeningFile].filter(Boolean) });
  }
  var r = ask(q); if (r.error === 'too slow') slow = true; if (!r.error && how !== 'press' && anotherSite(o, r.url)) return { error: 'another page' }; beside = String(r.around || ''); return r;
};

// ---------------------------------------------------------------- when it may press something
var HANDS_OFF = 1.5, held = false; // seconds. held: it would have, but had to wait
working = function () {
  var state = String(WIN.env.OFFHAND_STATE || ''), runs = [];
  try { runs = fs.readdirSync(state).filter(function (d) { return /^run-\d+$/.test(d) && alive(Number(d.slice(4))); }).map(function (d) { return state + '/' + d + '/busy'; }); } catch (e) {}
  held = runs.concat(besideStop('busy')).some(exists) || ask({ do: 'state' }).idle < HANDS_OFF; return held;
};

// Every button goes through clickRisk(), like each click of the AI, as if its window were in front. There, a risk becomes a question; here, nobody is asked, and nothing is pressed.
// On top of that: whatever answers a question about a permission, of Windows or of an AI program. Those are there so that a person looks.
UNWATCHED = new RegExp(UNWATCHED.source + '|\\b(unblock|decline|refuse|elevate|permit)\\b');
SENSITIVE = new RegExp(SENSITIVE.source + '|\\b(deny|reject|do you want (?:to|this|the|claude|codex|chatgpt|copilot|cursor|gemini)|make changes to|administrator|publisher|smartscreen|protected your pc|firewall|windows hello|credentials?|bypass|agree to|terms (?:of|and)|licen[cs]e agreement)\\b', 'i');
var GUARDS = /\b(consent ui|user account control|credential manager|windows security|smartscreen|windows hello|lockapp|logonui)\b/i; // windows that only ask such things
function guards(app, title) { return GUARDS.test(app || '') || GUARDS.test(title || ''); }
// And whatever signs in, installs, updates, restarts or deletes, or takes a call or an offer, also if it was ordered by that name. That was hours ago, and nobody is asked now. Better one
// harmless name too many than one of these too few. (Not in UNWATCHED: "when Update is there, look what is new" is fine.)
var NOT_ALONE = new RegExp('\\b(?:(?:sign|log)[ -]?(?:in|on|out|up)|(?:un|re)?install\\w*|updates?|upgrade\\w*|restart|reboot|shut ?down|power off|download|delete|remove|erase|empty|wipe|purge|recycle bin|trash|end task|kill|force (?:stop|quit|close))\\b' +
  '|^(?:continue|proceed|go on|link) (?:with|as)\\b|^(?:get|open|join|connect|pair|answer|unlock|claim|redeem|activate|verify|register|enroll|let)\\b|^keep\\b(?! \\w+ing\\b)');
var ALONE = 'it may sign in, install, restart or delete something, and that is up to you';
// "Continue" says nothing by itself. So there, all words of the page count, and not only those beside it: "Claude needs your permission" may stand further up
function wordsFor(name, at) {
  var near = String(at.around || ''), wide = near + ' | ' + String(at.wider || ''), all = wide + ' | ' + String(at.words || '');
  return VAGUE.test(name) || at.dialog || near.length <= 60 ? all : ANSWERS.test(name) && !/^skip\b/.test(name) ? wide : near;
}
risky = function (o, b) {
  var name = clean(b.name), words = wordsFor(name, b), front = frontWindow, r;
  if (guards(o.app, b.window) || UNWATCHED.test(name) || SENSITIVE.test(words)) return 'it answers a question that a person should read';
  if (NOT_ALONE.test(name)) return ALONE;
  frontWindow = function () { return asRules({ app: o.app, pid: o.pid, title: b.window }); };
  atClick = { pid: o.pid, chain: b.chain || [{ role: b.role, name: b.name }], window: b.window, page: b.page, url: b.url, dialog: b.dialog, words: words + (b.dialog ? '' : ' | ' + String(b.words || '')) };
  try { r = clickRisk({ x: b.x, y: b.y }, b.name, 'left'); } catch (e) { return 'it isn\u2019t certain what that does'; } finally { atClick = null; frontWindow = front; }
  return !r ? '' : r.nameless ? 'its name doesn\u2019t say what it does' : ((RISKS[r.kind] || {}).says || 'This may be hard to undo.').replace(/^This /, 'this ').replace(/\.$/, '');
};

// ---------------------------------------------------------------- how often it looks, and what it remembers
// What it knows about each order (how often the words were there, which files, which button it has pressed) is written down, too. So after a restart, or if this process has crashed,
// nothing is said or pressed twice.
var paceOnMac = pace; pace = function (o, s, now, cost) { return held || s.waits ? Math.max(1000, cost * 12) : paceOnMac(o, s, now, cost); };
var onceOnMac = watchOnce, memory = null, noted = {};
watchOnce = function (o, s, now) {
  var file = besideStop('watch.memory'), r;
  if (!memory) { try { memory = JSON.parse(readText(file)) || {}; } catch (e) { memory = {}; } }
  if (!s.known) Object.assign(s, memory[o.id], { known: true });
  if (s.seen && now - s.seen > 120000) { s.changed = now; s.worked = 0; } // the computer has slept, or nobody could tell what is there. That was no quiet time: it begins anew
  held = slow = false; lastSeen = ''; site = s.site || ''; r = s.waits || onceOnMac(o, s, now); delete s.waits; if (site) s.site = site;
  s.slow = slow ? (s.slow || 0) + 1 : 0; if (s.slow > 2) r = { end: o.where + ' takes too long to say what is there, so I stopped waiting.' }; // or you would wait for ever
  if (r && r.hit && (o.what === 'finished' || o.then === 'go_on') && ASKING.test(lastSeen.slice(-1500))) r = o.then === 'go_on' ? { end: o.where + ' asks for a permission, and a person should read that. So I didn\u2019t go on.' } : { hit: o.where + ' asks for a permission.' }; // it isn't finished: it waits for you
  if (r && r.hit && o.then === 'open' && working()) { s.waits = r; r = null; } // opening a file takes the keyboard: not into a task, nor into what you type
  if (lastSeen) s.seen = now;
  var is = JSON.stringify(Object.assign({}, s, { nextLook: undefined, seen: undefined }));
  if (is !== noted[o.id]) { noted[o.id] = is; memory[o.id] = Object.assign(JSON.parse(is), { seen: s.seen }); if (file) writeText(file, JSON.stringify(memory)); }
  return r;
};

// ---------------------------------------------------------------- downloads
PARTLY = /\.(crdownload|download|part|partial|opdownload|tmp)$/i; // Chrome and Edge begin with a .tmp
var downloadsOnMac = inDownloads; inDownloads = function () { var r = downloadsOnMac(); r.ready = r.ready.filter(function (f) { return !/^~\$/.test(fileName(f)); }); return r; }; // Office puts a file of its own beside each one that is open

// ---------------------------------------------------------------- if the AI goes on by itself
// Nobody may be there then. On the Mac, the AI asks before such a step. Here it can't even ask: whatever answers a question about a permission is left as it is, whether by a click or
// with a key. Being woken must be no way around the rule above.
var LEAVE = { what: 'answer a question about a permission', refuse: 'Nothing was done: this window asks for a permission, or that would answer such a question. Offhand has woken you by itself, so perhaps nobody is there, and a person has to read that. Leave it exactly as it is, don\'t try another way, and finish: say what it asks for, and that they should look at it.' };
var LETS = /\b(allow|approve|permit|grant|authori[sz]e|trust|deny|unblock)\b/, ANSWERS = /^(no|not now|cancel|continue|next|submit|skip|decline|block|open|dismiss|reject|\d)\b/;
var PERMISSION = /\b(permissions?|allow\w*|approv\w*|wants? to|would like to|grant|access to|trust|deny|do you want to|make changes to|administrator|publisher|smartscreen|firewall)\b/i;
var ASKING = /\[(?:always allow|allow|approve|deny|reject|don.?t allow|trust)\b[^\]\n]{0,40}\]|(?:^|\n)[^\p{L}\p{N}\n]*1[.)] ?yes\b|\bdo you want to (?:proceed|make this edit)\b[^\n]{0,120}\?/iu; // not every question that ends an answer: "Do you want to run the tests now?" may well be answered by "go on"
function leaveIt() { return Object.assign({}, LEAVE); }
function askedJustNow() { var w = frontWindow(); return guards(w.app, w.title) || ASKING.test(String(elements('text', w.pid, 'all', 'end', 2500).text || '').slice(-1500)); }
var pressOnWindows = pressRisk; pressRisk = function (names, role, where, pid) {
  var w = where || {};
  if (woken() && !isField(role) && (guards(frontWindow().app, w.window) || names.map(clean).some(function (n) {
    return LETS.test(n) || (UNWATCHED.test(n) || ANSWERS.test(n) || VAGUE.test(n)) && PERMISSION.test([w.around, w.wider, w.dialog || VAGUE.test(n) ? w.words : ''].join(' | '));
  }))) return leaveIt();
  return pressOnWindows(names, role, where, pid);
};
var keyOnWindows = oneKeyRisk; oneKeyRisk = function (c) { return woken() && /(^|\+)(return|space|escape|\d|y|n|a)$/.test(c.keys) && askedJustNow() ? leaveIt() : keyOnWindows(c); };
var typeOnMac = typeRisk; typeRisk = function (text, enter, byKeys) { return woken() && askedJustNow() ? leaveIt() : typeOnMac(text, enter, byKeys); };
var namesOnWindows = elements; elements = function (what) { // what is around the button that the AI wants to click. That is a question more, so only then. Also for each click of click_when and click_targets
  var r = namesOnWindows.apply(null, arguments), a; if (what === 'at' && !r.error && woken()) { a = ask({ do: 'around', x: Math.round(Number(arguments[2])), y: Math.round(Number(arguments[3])) }); r.around = a.words || ''; r.wider = a.wider || ''; } return r;
};

// ---------------------------------------------------------------- the tool, and the process
TOOLS.forEach(function (t) {
  if (t.name !== 'keep_watch') return; var order = t.run; t.run = function (a) {
    site = ''; if (a.until !== 'button' || a.then !== 'click' || !NOT_ALONE.test(clean(a.words))) return order(a);
    refused = true; return errorResult('"' + short(flat(a.words)) + '" is never clicked without the user (' + ALONE.replace('you', 'them') + '), so nothing is watched. Use then "tell" instead, so that they can look at it themselves, and say so.');
  };
  t.description = t.description.replace('it may be covered later', 'it may be covered later, but not minimized, and in a browser its tab has to stay in front');
});
var runOnWindows = run; run = function (argv) {
  if (argv[0] !== '--watch') return runOnWindows(argv);
  idleFor = function () { return 0; }; // whether you are back is up to the launcher (watching.js): it still knows after a restart that it has rung
  watchOn(argv[1], parseInt(argv[2], 10)); return '';
};
