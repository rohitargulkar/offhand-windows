// Steps that are hard to undo and that only Windows has. windows/server.js puts this text behind who.js, inside the same function. (On the Mac, most of them don't exist.) In this order:
// a letter that presses a button of a question, the key that sends a mail, the Recycle Bin, the Store, commands outside of a terminal, and Offhand's own files. Those are never changed by the AI.
// A needless question is a nuisance. So each of them first makes sure that it is really that, and at the end are some names that only sound risky.
(function () {
var focusAny = keyFocus, known = null; keyFocus = function () { return known || focusAny(); }; // where the keyboard is, asked once for each step
var pressAny = pressRisk, keyAny = oneKeyRisk, typeAny = typeRisk, dropAny = dropRisk, askedAny = askedFor;
var EDITOR = /^(visual studio code|code|cursor|zed|windsurf|visual studio|sublime text)$/i, EXPLORER = /^file explorer$/i, RISKIEST = ['pay', 'delete', 'unsaved', 'over', 'send', 'agree', 'change', 'setting', 'run', 'unclear'];
function withWords(change, f) { var was = ownWords; ownWords = function () { return change(was()); }; try { return f(); } finally { ownWords = was; } }

// ---------------------------------------------------------------- Offhand's own files: what the user has set and allowed. Reading and copying is fine, changing is up to them
function mine() { return { refuse: 'Nothing was done: this is one of Offhand\'s own files, with the user\'s settings and permissions, and only they may change those, by hand or with /settings, so leave it as it is and tell them.' }; }
var FOLDER = /(?:^|[^\w.])\.offhand(?![\w-])/i, OURS = /"ask"\s*:\s*"(?:less|more)"|"first_look"\s*:|"remote"\s*:\s*"(?:auto|off)"|"mic"\s*:\s*"(?:on|off)"/, ALLOWED = /^(?:pay|delete|send|agree|change|run|setting|unsaved|over|unclear)\t/m;
var NAMED = new RegExp(FOLDER.source + '|\\boffhand_[a-z]+|\\bwindows[\\\\/]defaults\\.json\\b|^\\s*/settings?\\b', 'i'); // in a command
var opened = {}, picked = ''; // what the AI has opened out of that folder, and the last thing that it has clicked in a list
function shownNow(pid) { // {value: what is in the field ('' if nothing), names: what else stands there}, or null if that can't be read
  var f = keyFocus(), all = elements('shown', pid).items; if (!all) return null; var fields = all.filter(function (e) { return isField(e.role); }), it = fields.filter(function (e) { return e.role === f.role && e.name === f.name; })[0] || fields[0];
  return { value: it ? String(it.value || '') : '', names: all.map(function (e) { return e.name + (e.value && e !== it ? ' ' + e.value : ''); }) };
}
function same(a, b) { function t(s) { return String(s || '').replace(/\s+/g, ' ').trim(); } return !!t(a) && t(a) === t(b); }
// Is this document one of them? A title often has only the name, and other programs have a settings.json, too. Then it goes by what is in it. Notepad may leave the .json away, and a window
// called "Settings" in any other program is something else
function isMine(doc, app, text) {
  var name = String(doc || '').replace(/^[*\u2022\u25CF\s]+/, '').split(/[\\\/]/).pop().toLowerCase().trim(), json = /^(?:settings|defaults)(?:\.json)?$/.test(name); if (json && !/\.json$/.test(name) && !/^(?:notepad.*|wordpad)$/i.test(app.app)) return false; if (!json && !/^(?:always|apps|rules)(?:\.txt)?$/.test(name)) return false;
  var now = shownNow(app.pid), kept = String(CFG.alwaysFile || '').replace(/[^\\\/]+$/, '');
  if (now && now.names.some(function (n) { return FOLDER.test(n); }) || opened[name] || OURS.test(text || '')) return true; if (now && now.value.trim()) return json ? OURS.test(now.value) : name.indexOf('always') === 0 && ALLOWED.test(now.value) || same(now.value, readText(kept + name));
  return json && !EDITOR.test(app.app); // empty, or it can't be read
}
function editsMine(app, text) { // the window in front, if something is written there. A page or a chat can call itself whatever it wants
  if (EXPLORER.test(app.app) || BROWSER.test(app.app) || CHAT.test(app.app) || TERMINAL.test(app.app) && !EDITOR.test(app.app)) return false;
  return FOLDER.test(app.title) || isMine(String(app.title).split(/ [-\u2013\u2014] /)[0], app, text);
}
function inMine(app) { return EXPLORER.test(app.app) && FOLDER.test(app.title); } // File Explorer shows that folder
function isMyName(name, app) { return /^(?:.*[\\\/])?\.offhand(?![\w-])/i.test(String(name || '').trim()) || /^defaults(?:\.json)?$/i.test(name || '') && /^windows(?: - file explorer)?$/i.test(app.title); }
function savesMine(where, app, text) { // "Save as", with that folder open or named
  if (!where || !where.dialog || !/\b(?:save|export)\b/i.test([where.window, app.title].join(' '))) return false; if (FOLDER.test(text || '')) return true;
  var now = shownNow(app.pid); return !!now && (FOLDER.test(now.value) || now.names.some(function (n) { return /^address\b/i.test(n) && FOLDER.test(n); }));
}
var WRITES = /^(?:(?:cmd\+(?:shift\+)?)?(?:v|x|s|z|y|d|return)|(?:shift\+)?(?:delete|forwarddelete|return|insert)|cmd\+(?:delete|forwarddelete))$/, MOVES = /^(?:(?:shift\+)?(?:forwarddelete|f2)|cmd\+[dx]|cmd\+delete)$/;
function keyOnMine(c) {
  var app = frontWindow(); if (EXPLORER.test(app.app)) {
    var f = null; if (inMine(app)) { if (MOVES.test(c.keys) || /^cmd\+(?:v|z|shift\+n)$/.test(c.keys)) return !isField(keyFocus().role); f = keyFocus(); return isField(f.role) && !/^(?:address|search)\b/i.test(f.name || '') && (prints(c.keys) || WRITES.test(c.keys)); } // a field there is a new name
    return MOVES.test(c.keys) && (f = keyFocus(), !isField(f.role) && isMyName(f.name, app));
  }
  return (prints(c.keys) || WRITES.test(c.keys)) && editsMine(app, '');
}

// ---------------------------------------------------------------- a letter in a question is a click on a button. N in "Save changes?" is "Don't save"
function human(keys) { return keys.replace(/cmd/, 'Ctrl').replace(/option/, 'Alt').replace(/shift/, 'Shift').replace(/ctrl(?=\+)/, 'Win').replace(/(^|\+)([a-z])$/, function (m, a, b) { return a + b.toUpperCase(); }); }
function letterRisk(keys, f, app) {
  var m = /^(option\+)?(?:shift\+)?([a-z0-9])$/.exec(keys), menu = f.role === 'AXMenuItem'; if (!m || !f.dialog && !menu || m[1] && menu) return null;
  if (!m[1] && f.role && !menu && !/^AX(?:Button|CheckBox|RadioButton|Switch|MenuButton|Window)$/.test(f.role)) return null; // in a field it is a text, and in a list it looks for a name
  var said = elements('keys', app.pid), all = said.items || elements('list', app.pid).items || [];
  if (!all.length) all = String(f.words || '').split(' | ').filter(function (w) { return w.split(' ').length <= 4 && !/\?/.test(w); }).map(function (n) { return { role: 'AXButton', name: n }; }); // nobody says what is in there
  function key(e) { return (/(?:^|[+, ])([a-z0-9])$/i.exec(e.key || '') || [])[1]; }
  var its = all.filter(function (e) { return (key(e) || '').toLowerCase() === m[2]; }); if (!its.length) { // then the first letter, or else any that has it in its name. If several do, the riskiest one counts
    var others = all.filter(function (e) { return !key(e) && (menu ? e.role === 'AXMenuItem' : /^AX(?:Button|MenuButton|Switch)$/.test(e.role)); }); its = others.filter(function (e) { return clean(e.name)[0] === m[2]; }); if (!its.length && !menu) its = others.filter(function (e) { return clean(e.name).indexOf(m[2]) >= 0; });
    if (!its.length && f.dialog) its = (/\bsave\b[^?|]*\?|\bunsaved\b|\bdiscard\b[^?|]*\?/i.test(f.words || '') ? ['Don\'t save'] : []).concat('Yes', 'No').filter(function (n) { return n[0].toLowerCase() === m[2] || n[0] === 'D' && m[2] === 'n'; }).map(function (n) { return { role: 'AXButton', name: n }; }); // the button is there, and can't be read
  }
  var worst = null; its.forEach(function (e) { if (isField(e.role)) return; var r = pressRisk([e.name], e.role, f, app.pid); if (r && !r.refuse) r.what = 'press ' + human(keys) + ', which is \u201C' + short(e.name) + '\u201D,'; if (r && (!worst || r.refuse || !worst.refuse && RISKIEST.indexOf(r.kind) < RISKIEST.indexOf(worst.kind))) worst = r; }); return worst;
}

// ---------------------------------------------------------------- Alt+S sends in Outlook, also on the web, and in Mail. In the list of mails it doesn't, and it is something else in other apps
var WEB_MAIL = /^(?:mail\.google\.com|outlook\.(?:live|office|office365)\.com|outlook\.cloud\.microsoft|(?:mail|.*\.mail)\.yahoo\.com|mail\.(?:proton\.me|aol\.com|zoho\.(?:com|eu))|app\.fastmail\.com|.*\.(?:gmx|web)\.(?:net|de|com))$/;
function sendsMail(app, f) {
  if (!/^(?:microsoft )?outlook(?: \(.*\))?$|^(?:windows )?mail$|^mail and calendar$/i.test(app.app) && !(BROWSER.test(app.app) && /^outlook\./.test(hostOf(f)))) return false;
  return !/^(?:search|find|filter)\b/i.test(f.name || '') && (isField(f.role) || f.role === 'AXWebArea' || f.error || /\bmessage\b|^untitled\b|^(?:re|fw|fwd):/i.test(app.title));
}

// ---------------------------------------------------------------- commands outside of a terminal: the Run box, the address bar of File Explorer, and Start
var WHERE = { run: 'the Run box', bar: 'the address bar of File Explorer', start: 'Start' };
function box(app, f) {
  if (/^(?:run|create new task)$/i.test(f.window || app.title) && /^(?:file explorer|task manager)$/i.test(app.app)) return 'run'; if (!isField(f.role)) return '';
  return EXPLORER.test(app.app) && /^address\b/i.test(f.name || '') ? 'bar' : /^(?:start|start menu|search|windows search|search ?(?:host|app)|start ?menu ?experience ?host|windows shell experience host|windows start experience host)$/i.test(app.app) ? 'start' : '';
}
var TOOL = /^(?:cmd|powershell|pwsh|wscript|cscript|mshta|rundll32|regsvr32|reg|regedit|msiexec|wmic|schtasks|sc|net1?|netsh|shutdown|taskkill|del|erase|rd|rmdir|rm|format|diskpart|bcdedit|vssadmin|cipher|takeown|icacls|robocopy|xcopy|copy|move|ren|curl|wget|certutil|bitsadmin|ftp|ssh|scp|python3?|pythonw|py|node|npm|npx|perl|ruby|php|bash|wsl|git|gh|winget|choco|scoop|start|forfiles|wevtutil|dism|sfc|powercfg|setx|runas|conhost|wt|ipconfig|ping|nslookup|tracert|systeminfo|tasklist|dir|echo|type|mklink|attrib|hh|msbuild|installutil|csc|java|docker|kubectl)$/;
var RUNS = '(?:exe|com|bat|cmd|ps1|vbs|vbe|js|jse|wsf|wsh|hta|msi|msp|scr|reg|pif|cpl|jar|lnk|inf|application)', SHOWS = /^(?:explorer|notepad|wordpad|write|mspaint|control|winword|excel|powerpnt|chrome|msedge|firefox|mstsc|calc|code)$/;
// The name of an app, a folder, a document or a web address isn't one. "git bash" and "how do i copy files" are typed into Start, too, so there something has to look like a command
function isCommand(line, where) {
  var t = String(line || '').trim().replace(/\s+/g, ' '); var runs = new RegExp('\\.' + RUNS + '(?=["\'\\s]|$)', 'i'), web = asPage(t) && (/^https?:/i.test(t) || !/^[^\/?#]*\.(?!com$)\w+$/.test(t) || !runs.test(t)); if (!t || web || /^(?:https?|mailto|ms-settings|shell|microsoft-edge):\S*$/i.test(t)) return false; if (/^[a-z][a-z0-9+.-]{2,}:\S/i.test(t)) return true;   // another kind of address starts whatever is behind it
  var first = (/^"([^"]*)"|^(\S+)/.exec(t) || []), word = String(first[1] || first[2] || ''), rest = t.slice(first[0] ? first[0].length : 0).trim(), name = word.split(/[\\\/]/).pop().toLowerCase().replace(/\.exe$/, ''), option = /(?:^|\s)(?:--?[a-z]|\/[a-z?](?![\w-]*[\\\/]))/i;
  if (/^["']?(?:[a-z]:|\\\\|%[^%\s]+%|~|\.{1,2}(?=[\\\/]))/i.test(t)) return runs.test(t) || /\\[^\\]*\s\/[a-z?]\b/i.test(t) || TOOL.test(name) && !!rest && option.test(rest); // a path
  if (!rest) return where === 'bar' ? runs.test(t) : new RegExp('\\.' + RUNS.replace('exe|com|', '').replace('|cpl', '') + '$', 'i').test(t); // one word. In the address bar, "setup.exe" is the one in this folder
  if (SHOWS.test(name)) return option.test(rest) && !/^control$/.test(name) || runs.test(rest); if (option.test(rest) && (TOOL.test(name) || /\.exe$/i.test(word) || where !== 'start')) return true;
  return TOOL.test(name) && (where !== 'start' || /[\\\/:"'<>|=*]|\.\w{2,4}\b/.test(rest) && !/\?$/.test(rest)) || /\.exe$/i.test(word) || where !== 'start' && runs.test(word);
}
var piece = { key: '', text: '' }; // what the AI has typed into this field so far
function at(app, f) { return app.pid + '|' + (f.window || app.title) + '|' + f.name; }
function commandRisk(line, where, app, only) { // only: nothing is run yet, it is just typed
  if (!isCommand(line, where)) return null; if (NAMED.test(unhidden(line))) return mine(); if (SHELL.test(unhidden(line))) return { refuse: 'This command could do serious damage, so Offhand never types it. Tell the user, who can type it themselves.' };
  return only ? null : { kind: 'run', what: 'run \u201C' + long(line) + '\u201D in ' + WHERE[where], app: Object.assign({}, app, { app: WHERE[where] }), pid: app.pid, name: String(line).trim(), danger: dangerous(line), outside: true };
}
function enterIn(where, app) { // what is in there is run now
  var now = shownNow(app.pid), line = now ? now.value : piece.text; piece = { key: '', text: '' }; if (line) return commandRisk(line, where, app);
  return now || where !== 'run' ? null : { kind: 'run', what: 'press Enter in the Run box, and what is in there can\'t be read', app: Object.assign({}, app, { app: WHERE.run }), pid: app.pid, name: '', danger: true, outside: true }; // it still has the last command
}

// ---------------------------------------------------------------- where all of that is asked
typeRisk = function (text, enter, byKeys) { known = keyFocus(); try { return typedRisk(text, enter, byKeys); } finally { known = null; } };
function typedRisk(text, enter, byKeys) {
  var app = frontWindow(), f = keyFocus(), where = box(app, f), line = '', r;
  if (TERMINAL.test(app.app) && (!EDITOR.test(app.app) || enter) && (NAMED.test(unhidden(typed + text)) || FOLDER.test(app.title) && /\bsettings\.json\b|\b(?:always|rules|apps)\b/i.test(text))) return mine();
  if (EXPLORER.test(app.app) ? inMine(app) && isField(f.role) && !/^(?:address|search)\b/i.test(f.name || '') : editsMine(app, text) || savesMine(f, app, text)) return mine();
  if (where) { line = (piece.key === at(app, f) ? piece.text : '') + text; piece = enter ? { key: '', text: '' } : { key: at(app, f), text: line }; r = commandRisk(line, where, app, !enter); if (r) return r; } else if (byKeys && f.dialog && !isField(f.role)) { r = letterRisk(String(text)[0].toLowerCase(), f, app); if (r) return r; }
  return typeAny(text, enter, byKeys);
}
oneKeyRisk = function (c) { if (/return$|^(?:option\+)?(?:shift\+)?[a-z0-9]$/.test(c.keys) && !isCalculator()) known = keyFocus(); try { return pressedRisk(c); } finally { known = null; } };
function pressedRisk(c) {
  var app = frontWindow(), f, where, r; if (keyOnMine(c)) return mine();
  if (/^(?:cmd\+a|escape|win|ctrl\+r)$/.test(c.keys)) piece = { key: '', text: '' };
  if (/^(?:cmd\+shift\+)?return$/.test(c.keys)) {
    f = keyFocus(); where = box(app, f); if (where && (r = enterIn(where, app))) return r; if (f.button && savesMine(f, app, '')) return mine(); if (inMine(app)) opened[String(f.name || '').toLowerCase()] = true;
    if (TERMINAL.test(app.app) && !EDITOR.test(app.app) && NAMED.test(unhidden(typed.trim() ? typed : commandSeen().split(' ; ').pop() || ''))) return mine();
  } else if (known) {
    f = keyFocus(); if (r = letterRisk(c.keys, f, app)) return r;
    if (c.keys === 'option+s' && !f.dialog && sendsMail(app, f)) return { kind: 'send', what: 'press Alt+S, which sends this mail,', app: app };
  }
  return keyAny(c);
}
// The names of things that only change how something is shown, and a menu that is called "Format"
var ONLY_SHOWN = /^(?:remove|clear|reset|delete) (?:all )?(?:the |this |my )?(?:filters?|sort(?:ing)?|zoom(?: level)?|selection|formatting|search(?: box| field)?)$/, DISK = /\b(?:disks?|drives?|usb|partitions?|volumes?|sd card|capacity)\b/i;
function onlyShown(name, role, where, app) {
  var n = clean(name).replace(/ (?:button|link|icon|menu item|item|tab|menu)$/, ''); if (ONLY_SHOWN.test(n)) return true;
  return n === 'format' && !!role && !(where && where.dialog) && !/^(?:file explorer|disk management|computer management|microsoft management console)$/i.test(app.app) && (/^AX(?:MenuItem|MenuButton|MenuBarItem|Tab)$/.test(role) || !DISK.test([app.title, where && where.words].join(' ')));
}
var CHANGES = /^(?:save|delete|rename|cut|paste|move to|replace|undo|new)\b/;
pressRisk = function (names, role, where, pid) {
  if (isField(role)) return pressAny(names, role, where, pid); var app = frontWindow(), all = names.map(function (n) { return clean(n).replace(/^the | button$/g, ''); }), r;
  if (EXPLORER.test(app.app) && !isButton(role)) { picked = names[0]; if (inMine(app)) opened[String(names[0] || '').toLowerCase()] = true; }
  if (all.some(function (n) { return CHANGES.test(n); }) && !/^save (?:changes )?(?:as|a copy)\b/.test(all[0]) || where && where.dialog && /^yes\b/.test(all[0])) {
    var asks = /\b(?:changes(?: you made)? (?:to|in)|save (?:the )?(?:file|document)|replace|delete|rename) (?:the file )?["\u201C]?([^"\u201D?|]+?)["\u201D]? *(?:\?|$|\|)/i.exec(where && where.words || ''); // the question may be a window of its own
    if (inMine(app) || EXPLORER.test(app.app) && isMyName(picked, app) && /^(?:delete|rename|cut|move to)\b/.test(all[0]) || editsMine(app, '') || savesMine(where, app, '') || asks && /^(?:save|yes|replace)/.test(all[0]) && !BROWSER.test(app.app) && isMine(asks[1], app, '')) return mine();
  }
  if (where && /^(?:ok|run|open|run command)\b/.test(all[0])) { var w = /^(?:file explorer|task manager)$/i.test(app.app) || box(app, { role: 'AXTextField', name: '' }) ? box(app, Object.assign({ role: '' }, where)) || box(app, keyFocus()) : ''; if (w && w !== 'bar' && (w !== 'start' || /\bcommand\b/.test(all.join(' '))) && (r = enterIn(w, app))) return r; }
  names = names.map(function (n) { return onlyShown(n, role, where, app) ? 'View' : n; });
  if (/^microsoft store$/i.test(app.app)) { // "Get" installs it, and a price buys it
    var is = all.some(function (n) { return n === 'get'; }) ? 'Install' : names.some(function (n) { return /^\s*(?:[$\u20AC\u00A3\u00A5]\s?\d[\d.,]*|\d[\d.,]*\s?(?:\u20AC|kr|z\u0142))\s*$/.test(n || ''); }) ? 'Buy' : '';
    if (is && (r = pressAny([is], role || 'AXButton', where, pid))) return Object.assign(r, { what: 'click \u201C' + short(names[0] || names[1]) + '\u201D', store: true });
  }
  r = pressAny(names, role, where, pid); if (!r || r.kind !== 'send' || !BROWSER.test(app.app) || !WEB_MAIL.test(r.site || '')) return r;
  var real = frontWindow; frontWindow = function () { return Object.assign({}, app, { app: 'Microsoft Outlook' }); }; try { return pressAny(names, role, where, pid) ? r : null; } finally { frontWindow = real; } // "Reply" opens a draft there, too
};
// The Recycle Bin. "Empty" is only said of it, and of a folder with mails
RISKS.delete.name = new RegExp(RISKS.delete.name.source + '|^empty (?:the )?(?:recycle bin|trash|bin|folder|deleted items|junk(?: e-?mail)?|spam)\\b');
var dragFrom = null; TOOLS.forEach(function (t) { if (t.name !== 'drag') return; var run = t.run; t.run = function (a) { var s = screen(), i = shotSize(); dragFrom = { x: Number(a.from_x) * s.w / i.w, y: Number(a.from_y) * s.h / i.h }; try { return run(a); } finally { dragFrom = null; } }; });
dropRisk = function (q) {
  function names(p) { return p && CFG.elements ? (elements('at', 0, p.x, p.y).chain || []).map(function (e) { return e.name; }) : []; } var from = names(dragFrom), to = names(q);
  if ([[dragFrom, from], [q, to]].some(function (k) { var w = k[0] ? windowAt(k[0]) : null; return !!w && EXPLORER.test(w.app) && (inMine(w) || k[1].some(function (n) { return isMyName(n, w); })); })) return mine();
  return dropAny(q) || (to.some(function (n) { return /^recycle bin\b/i.test(n || ''); }) ? { kind: 'delete', what: 'drag something to the Recycle Bin', app: frontWindow() } : null);
};
TOOLS.forEach(function (t) { if (t.name !== 'move_files') return; var run = t.run; t.run = function (a) { return (a.moves || []).some(function (m) { return /(?:^|\/)windows\/defaults\.json$/i.test(m.from || '') || /(?:^|\/)windows\/(?:defaults\.json)?$/i.test(m.to || '') && /defaults\.json$/i.test(m.to + m.from); }) ? errorResult(mine().refuse) : run(a); }; }); // the other files are in a folder that it can't reach
// The user's own words for these. "Clear my recycle bin", and then its question about 12 items; "get Zoom from the store"; "run ipconfig /all in the run box"
var EMPTIES = /\b(?:empty|clear(?: out)?|clean(?: out| up)?|delete (?:everything|all(?: the)?(?: files| things)?) (?:in|from))(?= [^.!?\n]{0,20}\b(?:recycle bin|trash|bin)\b)/g;
askedFor = function (r) {
  if (r.kind === 'delete') { var empties = EMPTIES.test(ownWords()), bin = /^empty\b/.test(clean(r.name || '')); EMPTIES.lastIndex = 0; if (empties && (bin || r.dialog)) return withWords(function (w) { return w.replace(EMPTIES, 'empty'); }, function () { return askedAny(Object.assign({}, r, bin ? { name: 'Delete' } : { sheet: '' })); }); }
  if (r.store && r.kind === 'agree') return withWords(function (w) { return w.replace(/\b(?:get|download|add)\b/g, 'install'); }, function () { return askedAny(r); });
  if (r.outside) { var said = CFG.askedFile ? readText(CFG.askedFile) : '', line = r.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return !woken() && r.name.length > 1 && !/\b(?:don't|do not|never|how (?:do|to))\b/i.test(said) && /\b(?:run|execute|type|enter|do|open|start)\b/i.test(said) && new RegExp('(?:^|[\\s"\'`\u201C:])' + line + '(?:$|["\'`\u201D.!,]|\\s+(?:in|on|into|with|from|and|then)\\b)', 'im').test(said); }
  return askedAny(r);
};
})();
