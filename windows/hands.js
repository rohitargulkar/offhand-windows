// The Windows half of Offhand's tools. windows/server.js puts this text behind lib/mac-mcp.js, inside the same function, so these lines replace what asks macOS
// for something. Nothing here decides whether a step is right: that is all in lib/mac-mcp.js, and is the same on both. WIN is the connection to helper.cs.

var ask = WIN.ask, fs = WIN.fs;
function said(q) { var r = ask(q); if (r.error) throw new Error(String(r.error)); return r; }

// ---------------------------------------------------------------- files that the launcher and the tools share
exists = function (path) { return !!path && fs.existsSync(path); };
remove = function (path) { try { if (path) fs.unlinkSync(path); } catch (e) {} };
readText = function (path) { try { return fs.readFileSync(path, 'utf8'); } catch (e) { return ''; } };
writeText = function (path, text) { var half = path + '.' + Math.floor(Math.random() * 1e9); try { fs.writeFileSync(half, String(text)); fs.renameSync(half, path); } catch (e) { try { fs.writeFileSync(path, String(text)); fs.unlinkSync(half); } catch (x) {} } }; // whole or not at all
appendText = function (file, text) { try { fs.appendFileSync(file, text); } catch (e) {} };
log = function (line) { if (CFG.log) appendText(CFG.log, new Date().toISOString() + ' ' + line.replace(/[\r\n]+/g, ' ') + '\n'); };
keepTime = function (tool) { if (CFG.times && !CFG.dryRun && laps.act) appendText(CFG.times, [Math.round(Date.now() / 1000), tool, laps.check || 0, laps.act, laps.settle || 0, laps.picture || 0].join(' ') + '\n'); };
alive = function (pid) { try { return pid > 0 && !!process.kill(pid, 0); } catch (e) { return e.code === 'EPERM'; } };
// The only program that is still started like on the Mac: opening a document. Everything else has a function of its own below.
exec = function (path, args) {
  if (path !== '/usr/bin/open' || args.length !== 1) return { code: 1, out: '', err: 'this doesn\'t work on Windows' };
  var r = ask({ do: 'open', what: /^https?:/i.test(args[0]) ? args[0] : onDisk(args[0]).replace(/\//g, '\\') }); return { code: r.error ? 1 : 0, out: '', err: String(r.error || '') };
};
soon = function () {};
uninterrupted = function (body) { body(); };
onlyATest = function () { return !!CFG.fakeScreen; };

// ---------------------------------------------------------------- the screen, windows and programs
var size0 = null;
screen = function () { if (!size0) { var r = said({ do: 'screen' }); size0 = { w: r.w, h: r.h }; } return size0; };
mousePos = function () { var r = said({ do: 'state' }); return { x: r.x, y: r.y }; };
// p: where you have pushed the pointer, without the movements of the AI. real: where it is. If it really is in the corner, that was you: the AI never goes there (offCorner()). In a
// long row of clicks, with many movements a second, the sum of yours alone isn't certain, and the corner went unnoticed.
inCorner = function (p, real) { return [p, real].some(function (q) { return !!q && q.x >= 0 && q.y >= 0 && q.x <= 2 && q.y <= 2; }); };
idleFor = function () { return said({ do: 'state' }).idle; };
lastInput = function () { return Date.now() - 1000 * idleFor(); };
keyHeld = function () { return said({ do: 'state' }).held.length > 0; };
// The rules for switches in the settings go by the name that they have on the Mac.
function asRules(w) { return Object.assign({}, w, { app: w.app === 'Settings' ? 'System Settings' : w.app || 'unknown' }); }
frontWindow = function () { var w = ask({ do: 'front' }); return w.error ? { app: 'unknown', pid: 0, title: '' } : asRules({ app: w.app, pid: w.pid, title: w.title }); };
usersPid = function () { return frontWindow().pid; };
activePid = usersPid;
frontPid = function () { if (atClick) return atClick.pid; var pid = usersPid(); if (!pid) throw new Error('Could not tell which app is in front, so nothing was pressed.'); return pid; };
activeName = function () { return frontWindow().app; };
// All windows of Windows Terminal belong to one program. So the one that Offhand itself runs in goes by its number, and Claude Code in another one can still be meant.
function isOwn(w, own) { if (w.pid !== own) return false; var id = Number(readText(besideStop('window'))) || 0; return !id || w.id === id; }
windowAt = function (p, not) {
  if (!not) { var u = ask({ do: 'under', x: Math.round(p.x), y: Math.round(p.y) }); return u.error ? frontWindow() : asRules(u); }
  var w = (ask({ do: 'windows' }).windows || []).filter(function (w) { return !w.min && !isOwn(w, not) && p.x >= w.at[0] && p.y >= w.at[1] && p.x < w.at[0] + w.at[2] && p.y < w.at[1] + w.at[3]; })[0];
  return w ? asRules(w) : frontWindow();
};
windowBehind = function (own) { var w = (ask({ do: 'windows' }).windows || []).filter(function (w) { return !w.min && !isOwn(w, own) && w.at[2] >= 200 && w.at[3] >= 150; })[0]; return w ? asRules(w) : null; };
appWindows = function () { return []; };
isRunning = function (name) { return !!ask({ do: 'find_app', name: String(name) }).running; };
isInstalled = function (name) { return !!ask({ do: 'find_app', name: String(name) }).installed; };
openApp = function (name) { var r = ask({ do: 'open_app', name: String(name) }); if (r.error) throw new Error('Could not open an app named "' + name + '". ' + r.error + ' Check the exact name, or open the Start menu: press_key "win", then type_text the name and press_key "return".'); };
openUrl = function (url) { if (!/^https?:\/\//i.test(url)) throw new Error('open_url only opens http:// or https:// links'); var r = ask({ do: 'open', what: url }); if (r.error) throw new Error('Could not open ' + url + ': ' + r.error); };
defaultApp = function () { return ask({ do: 'opens', what: 'https' }).app || ''; };
diskOpener = function (path) { return ask({ do: 'opens', what: ending(fileName(path)) || '.txt' }).app || ''; };
elements = function (what) {
  if (!CFG.elements) return { error: 'off' };
  if (atClick && what === 'at') return atClick;
  if (what === 'at' || what === 'press') { var i = what === 'at' ? 2 : 4; makeWay({ x: Number(arguments[i]), y: Number(arguments[i + 1]) }); }   // Offhand's own button may be right there. What counts is what is under it
  return ask({ do: 'names', args: [].slice.call(arguments).map(String) });
};
OF_MACOS = /^(program manager|application frame host|windows shell experience host|start|search|windows input experience|text input application|offhand)$/i;
TERMINAL = new RegExp(TERMINAL.source.replace(/\)\$$/, '|windows terminal|windows powershell|powershell|command prompt|git bash|mintty|openssh.*|registry editor|regedit)$'), 'i');

// ---------------------------------------------------------------- seeing. A look takes 35 ms here, so nothing has to run in advance
// So the rules for the feed of the screen on the Mac count here, too: after a click, 0.2 seconds in which nothing moves are enough (settle() in lib/mac-mcp.js).
feed = 'windows';
feeding = function () { return !bg && !CFG.fakeScreen && !CFG.dryRun && !CFG.instant; };
feedPicture = function () { return null; };
feedLook = function () { return glance(true); };
shoot = function () {};
glance = function (withPointer, keep) {
  if (keep) forget();
  var r = ask({ do: 'look', pointer: !!withPointer }); if (r.error) return null;
  if (keep) kept = { file: r.id, look: r.look, at: Date.now() };
  r.look.feed = true;
  return r.look;
};
plainLook = function () { return glance(false); };
// A page that has just been opened: is it there? If the browser doesn't say whether it is still loading, it counts as there if its address is the right one, it has a title of its own,
// and isn't empty. Before (until 29 December 2026), it was never found to be there, and each page took the full 2 seconds.
function empty(look) { if (!look) return true; var n = {}, most = 0; look.forEach(function (v) { var k = Math.round(v / 3); n[k] = (n[k] || 0) + 1; if (n[k] > most) most = n[k]; }); return most > look.length * 0.93; }
pageReady = function (url, was) {
  var p = pageNow();
  if (!p.url || p.loaded === false || sameAddress(p.url, was) || (was ? hostOf(p) !== hostOf({ url: url }) : !sameAddress(p.url, url))) return false;
  if (p.loaded === true) return true;
  var t = plain(p.title); return !!t && !/^(new tab|untitled|loading)\b/.test(t) && !sameAddress(t, p.url) && t !== hostOf(p) && !empty(kept && kept.look);
};
lookAt = function (file) { try { return JSON.parse(readText(file)); } catch (e) { return null; } }; // the launcher leaves the look of the picture that came with the task
capture = function (region, outW, outH) {
  if (region) return said({ do: 'picture', region: [region.x, region.y, region.w, region.h].map(Math.round), w: outW, h: outH }).data;
  var k = kept && Date.now() - kept.at < 700 ? kept : null; kept = null;
  if (!k) { var r = ask({ do: 'look', pointer: true }); if (r.error) throw new Error('The screen can\'t be seen just now (' + r.error + '). It may be locked, or Windows may be asking something that only the user can answer.'); r.look.feed = true; k = { file: r.id, look: r.look }; }
  lastLook = k.look; return said({ do: 'picture', id: k.file, w: outW, h: outH }).data;
};
canRead = function () { return CFG.words && !CFG.dryRun; };
wordsOn = function (file, way) { var r = ask({ do: 'words', id: file, way: way || 0 }); readings[way || 0] = r.error ? 'failed' : r.lines.length; return r.error ? '' : r.lines.map(function (l) { return l.text; }).join('\n'); };
placesOf = function (file) { var r = ask({ do: 'words', id: file, way: 0 }); return r.error ? [] : r.lines; };

// ---------------------------------------------------------------- mouse. The positions of the user's movements are added up as on the Mac, see mouse() there
mouse = function (type, p, button, clickState, flags) {
  var now = mousePos(), last = trail[trail.length - 1];
  function late(q) { return Math.abs(q.x - now.x) < 2 && Math.abs(q.y - now.y) < 2; }
  if (!last) trail.push(now); else if (!trail.some(late)) undone = { x: undone.x + now.x - last.x, y: undone.y + now.y - last.y };
  trail.push(p); if (type !== EV.move) touched = true;
  var at = { x: Math.round(p.x), y: Math.round(p.y) };
  if (itWas) at.from = [Math.round(itWas.x), Math.round(itWas.y)];
  var r = type === EV.move || type === EV.ldrag ? said(Object.assign({ do: 'move' }, at)) : said(Object.assign({ do: 'button', which: type === EV.rdown || type === EV.rup ? 'right' : type === EV.odown || type === EV.oup ? 'middle' : 'left', down: type === EV.ldown || type === EV.rdown || type === EV.odown }, at));
  mine = Date.now(); if (r.pushed) wasPushed = true;
};
// For many clicks a second (click-targets.js): where the pointer has to be when the next thing is done with it. Looking first and then moving it leaves a gap in which your own movement
// would go unnoticed, so the helper does both in one. wasPushed: it was somewhere else, so that was you.
var itWas = null, wasPushed = false;
var clickWithout = clickAt;
clickAt = function (p, button, count, flags) { // Windows has no clicks that carry a key along: the key is really held down for a moment
  var held = Object.keys(MOD).map(function (m) { return MOD[m]; }).filter(function (m) { return (flags || 0) & m[1]; });
  try { held.forEach(function (m) { keyEvent(m[0], true); }); clickWithout(p, button, count, 0); } finally { held.reverse().forEach(function (m) { keyEvent(m[0], false); }); }
};
scrollAt = function (p, dx, dy, notches) {
  moveTo(p); delay(0.05);
  for (var i = 0; i < notches; i++) { checkpoint(); touched = true; said({ do: 'wheel', dx: -Math.sign(dx) * 120, dy: Math.sign(dy) * 120 }); mine = Date.now(); delay(0.02); }
};

// ---------------------------------------------------------------- keyboard: the numbers are those of Windows
KEY = { return: 13, tab: 9, space: 32, delete: 8, forwarddelete: 46, escape: 27, home: 36, end: 35, pageup: 33, pagedown: 34, left: 37, up: 38, right: 39, down: 40, win: 91, apps: 93, printscreen: 44, insert: 45,
  ';': 186, '=': 187, ',': 188, '-': 189, '.': 190, '/': 191, '`': 192, '[': 219, '\\': 220, ']': 221, "'": 222 };
'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (c) { KEY[c] = c.toUpperCase().charCodeAt(0); });
'0123456789'.split('').forEach(function (c) { KEY[c] = c.charCodeAt(0); });
for (var f = 1; f <= 12; f++) KEY['f' + f] = 111 + f;
Object.assign(KEY_ALIAS, { delete: 'forwarddelete', del: 'forwarddelete', backspace: 'delete', windows: 'win', super: 'win', start: 'win', menu: 'apps', prtsc: 'printscreen', ins: 'insert' });
// Ctrl is the "cmd" of the rules, and the Windows key their "ctrl". See words.js.
MOD = { cmd: [17, 0x100000], shift: [16, 0x20000], option: [18, 0x80000], ctrl: [91, 0x40000] };
MOD_ALIAS = { ctrl: 'cmd', control: 'cmd', command: 'cmd', meta: 'ctrl', super: 'ctrl', win: 'ctrl', windows: 'ctrl', opt: 'option', alt: 'option' };
MOD_ORDER = ['cmd', 'ctrl', 'option', 'shift'];
OF_THE_MAC = /^(win|printscreen|ctrl\+.+|option\+(tab|escape|shift\+tab)|cmd\+escape|cmd\+shift\+escape)$/; // these go to Windows, and not to the app in front
isSettingsKey = function () { return false; };
keyEvent = function (code, down) { touched = true; said({ do: 'key', vk: code, down: !!down }); mine = Date.now(); };
keystrokeText = function (text) {
  var chars = Array.from(text);
  for (var i = 0; i < chars.length; i += 10) {
    stillThereAfter(holdStill());
    if (keyHeld()) throw new Error('Only the first ' + i + ' characters were typed, because a modifier key is being held down on the keyboard.');
    touched = true; said({ do: 'type', text: chars.slice(i, i + 10).join('') }); mine = Date.now(); delay(0.01);
  }
};
// The clipboard is lent to the text, see Lender in helper.cs. If it can't be had, the text is typed key by key.
lend = function (text) {
  if (!text || ask({ do: 'lend', text: text }).said !== 'ready') return null;
  function back(ms) { return ask({ do: 'back', wait: ms }).said || ''; }
  return { end: function () { return back(0); }, go: function () { return ask({ do: 'ours' }).said === true; }, wait: function () { return back(1500); } };
};
pasteAndWait = function (text) { keystrokeText(text); };

// In File Explorer and in mail programs, the Delete key alone already deletes. In the rules that is Cmd+Delete.
var riskOfKey = oneKeyRisk, DELETES_ALONE = /^(file explorer|outlook|mail|photos|microsoft photos)$/i;
oneKeyRisk = function (c) {
  if (/^((shift\+)?forwarddelete|cmd\+d)$/.test(c.keys)) {
    var app = frontWindow();
    if (DELETES_ALONE.test(app.app) && !isField(keyFocus().role)) return { kind: 'delete', what: 'press ' + (c.keys === 'cmd+d' ? 'ctrl+d' : /shift/.test(c.keys) ? 'Shift+Delete, which deletes for good,' : 'Delete') + ' in ' + app.app + (allPicked ? ', with everything selected' : ''), app: app, picked: allPicked };
    if (c.keys !== 'cmd+d' && !/shift/.test(c.keys)) return null;
  }
  return riskOfKey(c);
};
// A backslash hides nothing here: it is in every path. What can hide a word is the backtick, the ^ of cmd, and quotation marks in the middle of one.
unhidden = function (text) { return String(text).replace(/`(?=\S)|\^(?=\S)/g, '').replace(/(\w)(["'])\2(?=\w)/g, '$1').replace(/(\w)["'](?=\w)(?=[^"']*["']\w)/g, '$1'); };
SHELL = new RegExp(SHELL.source + '|\\b(remove-item|ri|rm|rd|rmdir|del|erase)\\b[^;|]*\\s["\']?([a-z]:[\\\\/]?|~|\\$home|\\$env:userprofile|%userprofile%|%systemroot%|\\$env:windir|[a-z]:[\\\\/](windows|users|program files[^\\\\/;|]*)([\\\\/][^\\\\/\\s;|]*)?)[\\\\/]?\\*?["\']?(?=\\s|;|\\||$)|\\bformat(-volume)?\\s+(-driveletter\\s+)?[a-z]\\b|\\bdiskpart\\b|\\bclear-disk\\b|\\bcipher\\s+/w|\\bvssadmin\\s+delete|\\bbcdedit\\b', 'i');
DANGER.push(/(^|[\s;&|(`'"\/])(remove-item|ri|rd|del|erase|clear-content|clear-recyclebin|move-item|format-volume|takeown|icacls|robocopy)\s/i, /\b(reg|sc|schtasks|netsh|wmic|bcdedit|dism|sfc|shutdown|taskkill|net\s+(user|localgroup|stop|start|share)|runas|setx|powercfg|wevtutil|mountvol|manage-bde)\b/i,
  /\b(stop-process|stop-service|set-service|set-itemproperty|remove-itemproperty|new-itemproperty|set-executionpolicy|set-mppreference|add-mppreference|disable-\S+|enable-\S+|restart-computer|stop-computer|register-scheduledtask|start-process\b[^;|]*-verb\s+runas)\b/i,
  /\b(iwr|irm|invoke-webrequest|invoke-restmethod|curl|wget|start-bitstransfer|certutil|bitsadmin)\b/i, /\b(iex|invoke-expression|invoke-command|add-type)\b|-e(nc|ncodedcommand)\b|frombase64string/i, /\b(winget|choco|scoop)\s+(install|uninstall|upgrade|import)\b/i, /\b(get-credential|cmdkey|vaultcmd|convertto-securestring)\b|\\\.ssh\\|\\\.aws\\/i);
PRIVATE = new RegExp(PRIVATE.source + '|\\b(defender|firewall|smart app control|smartscreen|real.?time protection|tamper protection|bitlocker|device encryption|administrator|user account control|remote desktop|developer mode|sign.?in options|windows hello)\\b', PRIVATE.flags);
RISKS.setting.says = 'This changes a setting of your computer.'; RISKS.run.says = 'This runs a command on your computer.';
// The name of a button can be what somebody else has written: an entry in the calendar is one, and may be called "lunch is off, please delete it". It still asks, but "always" would then allow
// all deleting in that app, because of their words. So a name that is a whole sentence can't be allowed for good, and what was allowed for good doesn't count for it.
var alwaysForAny = alwaysFor; alwaysFor = function (r) { return r.kind !== 'run' && clean(r.name || '').split(' ').length > 6 ? null : alwaysForAny(r); };

// ---------------------------------------------------------------- questions: always in Offhand's own window
dialog = function (question, always, careful, own) {
  holdStill(); asked++; agreed = null; remove(yesFile()); question = question.split(/(\u201C[^\u201D]*\u201D)/).map(function (s, i) { return i % 2 ? s : WIN.toTheAI(s); }).join(''); log('ASK ' + question); // what is in quotes is a name or a command, and stays as it is: "cmd /c" isn't "ctrl /c"
  if (CFG.dryRun && CFG.autoAnswer) {
    log('ANSWER ' + CFG.autoAnswer); if (/^yes$/i.test(CFG.autoAnswer)) agreed = { text: question, until: Date.now() + AGREED_MS };
    return { auto: CFG.autoAnswer, buttonReturned: /^yes$/i.test(CFG.autoAnswer) ? 'Yes' : 'No', textReturned: '' };
  }
  if (CFG.askHere && !CFG.instant) return askHere(question, always || '', careful, own);
  log('ANSWER No, because nobody can be asked here'); return { buttonReturned: 'No', textReturned: '', gaveUp: false };
};
var untilCertain = untilSure; untilSure = function (name) { return CFG.instant ? null : untilCertain(name); };   // what needs no Claude has been said completely
bgNote = function () { return ''; };

// ---------------------------------------------------------------- files. "Documents/Letter.pdf" is what the AI says; OneDrive may keep that folder somewhere else
PLACES.splice(PLACES.indexOf('Movies'), 1, 'Videos');
var real = {};
function onDisk(p) {
  var rest = p.indexOf(HOME + '/') === 0 ? p.slice(HOME.length + 1).split('/') : null; if (!rest || PLACES.indexOf(rest[0]) < 0) return p;
  if (real[rest[0]] === undefined) real[rest[0]] = String(ask({ do: 'folder', name: rest[0] }).path || '').replace(/\\/g, '/') || HOME + '/' + rest[0];
  return [real[rest[0]]].concat(rest.slice(1)).join('/');
}
diskInfo = function (path) {
  try { var s = fs.lstatSync(onDisk(path), { bigint: true }); return { id: s.dev + '/' + s.ino, type: s.isDirectory() ? 'folder' : s.isFile() ? 'file' : 'other', size: Number(s.size), date: Number(s.mtimeMs) / 1000 }; } catch (e) { return null; }
};
diskNames = function (dir, deep) {
  var out = [];
  (function into(d, level) {
    var all; try { all = fs.readdirSync(onDisk(d), { withFileTypes: true }); } catch (e) { if (level === 1) throw new Error('Could not look into ' + shortPath(dir) + '. Windows may not allow it. Use File Explorer instead.'); return; }
    all.forEach(function (e) { if (e.name[0] === '.' || e.name[0] === '$' || e.name === 'node_modules' || e.name === 'desktop.ini' || e.isSymbolicLink()) return; out.push(d + '/' + e.name); if (e.isDirectory() && level < (deep ? 6 : 1) && out.length < 60000) into(d + '/' + e.name, level + 1); });
  })(dir, 1);
  return out;
};
diskDates = function (paths) { var out = {}; paths.forEach(function (p) { var d = diskInfo(p); if (d) out[p] = d.date; }); return out; };
diskIs = function () { return false; };
diskMake = function (path) { try { fs.mkdirSync(onDisk(path)); return true; } catch (e) { return false; } };
diskMove = function (from, to) { try { if (fs.existsSync(onDisk(to))) return false; fs.renameSync(onDisk(from), onDisk(to)); return true; } catch (e) { return false; } };
existing = function (given, what) { var p = filePath(given, what); if (!diskInfo(p)) throw new Error('Nothing was done: there is no "' + shortPath(p) + '". Look for it with find first.'); return p; };
var plainBad = badName; badName = function (n) { return plainBad(n) || /[<>"|?*\\]|[. ]$/.test(n) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n); };

// ---------------------------------------------------------------- the tools that there are here, in the words of Windows
var NOT_YET = ['menu', 'point', 'guide', 'background'];
for (var i = TOOLS.length - 1; i >= 0; i--) if (NOT_YET.indexOf(TOOLS[i].name) >= 0) TOOLS.splice(i, 1);
TOOLS.forEach(function (t) { var run = t.run; if (t.name === 'read_aloud') t.run = function (a) { if (exists(TMP + '/no-voice')) CFG.noVoice = true; return run(a); }; });   // written by voice.js, if this computer has no voice
(function inWords(o) { Object.keys(o).forEach(function (k) { if (k === 'description' && typeof o[k] === 'string') o[k] = WIN.translate(o[k], 'text'); else if (o[k] && typeof o[k] === 'object') inWords(o[k]); }); })(TOOLS);
TOOLS.forEach(function (t) { var m = t.inputSchema.properties && t.inputSchema.properties.modifiers; if (m) m.items.enum = ['ctrl', 'shift', 'alt', 'win']; });
INSTRUCTIONS = WIN.translate(INSTRUCTIONS, 'text');
var AS_IT_IS = ['read_text', 'find_files', 'list_elements'], callOnMac = callTool; // what these say was read somewhere, and stays as it is
callTool = function (params) {
  var r = callOnMac(params);
  if (AS_IT_IS.indexOf(String(params.name)) < 0 || r.isError) r.content.forEach(function (c) { if (c.type === 'text') c.text = WIN.toTheAI(c.text); });
  return r;
};

// ---------------------------------------------------------------- the conversation with Claude's program
send = function (msg) { var b = Buffer.from(JSON.stringify(msg) + '\n'); for (var n = 0; n < b.length;) try { n += fs.writeSync(1, b, n); } catch (e) { if (e.code !== 'EAGAIN') throw e; delay(0.002); } sentAt = Date.now(); };
serve = function () {
  var at0 = mousePos(), rest = Buffer.alloc(0), some = Buffer.alloc(65536); if (!inCorner(at0, at0)) cornerCounts = true;
  for (;;) {
    var n; try { n = fs.readSync(0, some, 0, some.length, null); } catch (e) { if (e.code === 'EAGAIN') { delay(0.005); continue; } return; }
    if (!n) return; // Claude's program is gone
    rest = Buffer.concat([rest, some.subarray(0, n)]);
    for (var at; (at = rest.indexOf(10)) >= 0;) {
      var line = rest.subarray(0, at).toString('utf8'); rest = rest.subarray(at + 1); if (!line.trim()) continue;
      var msg; try { msg = JSON.parse(line); } catch (e) { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); continue; }
      if (Array.isArray(msg)) msg.forEach(handle); else handle(msg);
    }
  }
};
run = function (argv) {
  if ((argv[0] || '--serve') === '--serve') return serve();
  if (argv[0] === '--check') { var s = screen(), i = shotSize(); return 'Screen: ' + s.w + 'x' + s.h + ', sent to the AI as ' + i.w + 'x' + i.h + '. Mouse, keyboard and pictures need no permission on Windows.'; }
  if (argv[0] !== '--do') return 'This doesn\'t work on Windows yet.';
  CFG.instant = true; checkStop(); var r = callTool({ name: argv[1], arguments: JSON.parse(argv[2] || '{}') });
  return (stopped ? 'stopped' : r.isError || /^Nothing was | Still open: /.test(r.content[0].text) ? 'error' : 'ok') + ' ' + r.content[0].text;
};

// ---------------------------------------------------------------- found with everyday tasks and the real Claude on a pretend computer (29 December 2026)
// The new Outlook is called "Outlook", and the rule that "Reply" only opens a draft knows "Microsoft Outlook"
var pressPlain = pressRisk; pressRisk = function (names, role, where, pid) { var r = pressPlain(names, role, where, pid); if (!r || r.kind !== 'send' || !/^(outlook|mail)$/i.test(r.app.app) || isField(role)) return r; var real = frontWindow, as = Object.assign({}, r.app, { app: 'Microsoft Outlook' }); frontWindow = function () { return as; }; try { return pressPlain(names, role, where, pid) ? r : null; } finally { frontWindow = real; } };
// The list on the left of the settings always says "Privacy & security": that is no reason to ask about each switch. Only what stands there a second time counts.
// In a narrow window, that list is folded away. Then "Privacy & security" is the heading of the page, and has to count. So they are only left out if at least 8 of the 11 are there
var OF_SETTINGS = ['system', 'bluetooth & devices', 'network & internet', 'personalization', 'apps', 'accounts', 'time & language', 'gaming', 'accessibility', 'privacy & security', 'windows update'], aroundAny = around;
around = function (where, app) {
  var w = aroundAny(where, app); if (!/^system settings$/i.test(app.app)) return w; var all = w.split(' | '), list = OF_SETTINGS.filter(function (n) { return all.indexOf(n) >= 0; });
  if (list.length >= 8) list.forEach(function (n) { all.splice(all.indexOf(n), 1); }); return all.join(' | ');
};
// A look takes 35 ms here. So there is always one from before the step, and the first step of a task needn't wait a fixed time
var actAny = act; act = function (desc, perform, time, where, risk, place, there) { if (!lastLook && feeding()) lastLook = glance(true); return actAny(desc, perform, time, where, risk, place, there); };
SETTLE.page.fast = 0.1; SETTLE.page.still = 0.35;
// After a click or a key in a browser: is it still loading? Then the page from before is still there, and nobody needs a picture of that
var settleAny = settle; settle = function (t, there) { settleAny(t, there); if (t !== SETTLE.click && t !== SETTLE.key && t !== SETTLE.type || stopped) return; var p = pageNow(), t0 = Date.now(); if (p.loaded !== false) return;
  while (p.loaded === false && Date.now() - t0 < 4000 && !checkStop() && !saidSomething()) { pause(0.1); p = pageNow(); } for (var last = glance(true, true), n = 0; n < 12 && !checkStop(); n++) { pause(0.15); var now = glance(true, true); if (changes(last, now).length < 4) break; last = now; } log('LOADED after ' + (Date.now() - t0) + ' ms more'); };
// You have typed the task into Offhand's own window, so that is in front. What is clicked by its name is never in there: it is in the window behind
// But not while you are typing or speaking there, and not after a stop: holdStill() waits for the one, and ends with the other. A test never moves a real window
function outOfTheWay(browser) {
  function inFront() { return !!CFG.ownApp && !bg && isOwn(ask({ do: 'front' }), CFG.ownApp); }
  if (!inFront()) return; holdStill(); if (!inFront()) return; // you may have gone somewhere else meanwhile
  var w = browser ? (ask({ do: 'windows' }).windows || []).filter(function (w) { return !w.min && BROWSER.test(w.app); })[0] : windowBehind(CFG.ownApp); if (!w) return; if (CFG.dryRun) { log('DRY to the front: ' + w.app); return; }
  elements('front', w.pid); for (var i = 0; i < 20 && usersPid() !== w.pid && !checkStop(); i++) delay(0.03);
  lastLook = glance(true); // the screen looks different now, and that was this here. Otherwise the step after it would be refused, because something has changed
  if (shown && !shown.pid) shown.pid = w.pid; if (shown && shown.pid === CFG.ownApp) { shown.pid = w.pid; shown.cursor = keyPlace(w.pid); } log('FRONT ' + w.app + ', which was behind Offhand');
}
TOOLS.forEach(function (t) { var run = t.run; if (!/^(click_element|do_plan|close_tabs|type_text)$/.test(t.name)) return; t.run = function (a) {
  if (t.name === 'do_plan' ? !((a.steps || [])[0] && a.steps[0].click !== undefined) : t.name === 'type_text' && (!a.field || a.side)) return run(a); // what is typed without the name of a field goes to where the cursor is
  var before = usersPid(); outOfTheWay(t.name === 'close_tabs'); if (a.press_return && usersPid() !== before) unseen.other = 'its window was brought to the front'; // a part of it was covered, so nothing is sent there before the AI has seen all of it
  return run(a);
}; });
