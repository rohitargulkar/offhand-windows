// Offhand listening box: hold a key, speak, let go. What you said becomes the next task.
//   osascript -l JavaScript listen.js RUN_DIR LAUNCHER_PID OWNER_FILE   wait for the keys while Offhand runs
//   osascript -l JavaScript listen.js --preview [TEXT]                  show the box for a few seconds (layout check)
//
// While Offhand's interactive mode is open, this waits in the background. These open a small box at
// the bottom of the screen and start macOS Dictation in it; your words appear there as you speak:
//   - Command and the right Shift key held down together, or 🎤 held down: letting go sends. 🎤 works
//     once `offhand --mic-key on` has turned it into a right Control key, which MacBooks don't have.
//   - a RUN_DIR/listen.request file (/voice in the Offhand window): Return sends.
//
// Cmd+Comma, or a short tap on 🎤, switches hands-free conversation on, and off again. No box opens then:
// lib/ears listens all the time, and each pause ends a prompt. A small sign at the top of the screen says
// what is going on. If hands-free can't work on this Mac, Cmd+Comma opens the box: press it again to send.
// Return always sends; Esc, or clicking somewhere else, cancels. Nothing is ever sent by itself. The
// text goes to RUN_DIR/voice-task, which the launcher runs as a task.
//
// Why only modifier keys can be held: a normal key repeats while it's down, and Dictation pauses at
// every key press. Modifier keys such as Shift and Control don't repeat, and Dictation ignores them.
//
// The box also opens while a task runs. The file "listening", next to OWNER_FILE, then tells the AI's
// tools (lib/mac-mcp.js) to hold still. If you send something, the launcher stops that task and
// continues with what you said; if you cancel, the task goes on. Only while another Offhand window
// works on a task does the box stay closed.
//
// The box takes the keyboard without becoming the active app, so the app you were using stays in
// front and gets the keyboard back. None of this needs an extra macOS permission. With several
// Offhand windows open, the newest one has the keys: OWNER_FILE holds the process ID of the listener
// that owns them.
//
// The log never contains what you said, only its length.
// For tests, OFFHAND_LISTEN_TEST=1 leaves the screen, the keyboard, the real keys and the microphone
// alone. A listen.request file then stands for them: "hold" (Command and right Shift), "hold mic",
// "tap mic", "shortcut" ("hold" with one more key), "flicker" (held keys look up for a moment),
// "let go", "press" and "release" (Cmd+Comma), "esc", "say WORDS" for dictated words, "hold esc" and
// "let go of esc", or "pointer X Y". Hands-free mode then only works with OFFHAND_EARS, a stand-in for lib/ears.
// OFFHAND_LISTEN_NO_MIC=1 only leaves out the microphone.
// OFFHAND_BUTTON_RECORDABLE=1 lets screen recordings see the box, as with the bubble.
ObjC.import('Cocoa');
ObjC.import('Carbon');
ObjC.import('CoreGraphics');
ObjC.import('CoreServices');
ObjC.import('CoreAudio');

ObjC.bindFunction('RegisterEventHotKey', ['int', ['unsigned int', 'unsigned int', 'unsigned long', 'void *', 'unsigned int', 'void **']]);
ObjC.bindFunction('UnregisterEventHotKey', ['int', ['void *']]);
ObjC.bindFunction('GetApplicationEventTarget', ['void *', []]);
ObjC.bindFunction('kill', ['int', ['int', 'int']]);
ObjC.bindFunction('signal', ['long', ['int', 'long']]);
ObjC.bindFunction('AudioObjectGetPropertyData', ['int', ['unsigned int', 'void *', 'unsigned int', 'void *', 'void *', 'void *']]);

// A borderless panel normally can't take the keyboard; this one can.
ObjC.registerSubclass({
  name: 'OffhandListenPanel',
  superclass: 'NSPanel',
  methods: { canBecomeKeyWindow: { types: ['bool', []], implementation: function () { return true; } } }
});

var KEY = { esc: 53, ret: 36, enter: 76 };
var HOT_KEYS = [{ name: 'Cmd+Comma', code: 43, modifiers: 256 }];
// The keys to hold while you talk: which modifier keys must be down, and which must not. Left and right
// keys also have a bit of their own. They count once they've been down for `wait` milliseconds without
// any other key, so shortcuts such as Cmd+Shift+T still work.
var COMMAND = 0x100000, SHIFT = 0x20000, CONTROL = 0x40000, OPTION = 0x80000;
var HOLD_KEYS = [
  { name: 'Cmd + right Shift', down: COMMAND | SHIFT | 0x4, others: 0x2 | CONTROL | OPTION, wait: 200, hint: 'both keys' },
  { name: '\u{1F3A4} (right Control)', down: CONTROL | 0x2000, others: 0x1 | SHIFT | COMMAND | OPTION, wait: 100, hint: 'the key', single: true }
];
var UP_MS = 60;               // a key counts as let go after this long: the AI's own key presses may hide a held key for a moment
var DOUBLE_MS = 700;          // pressing a key again this soon after it opened the box is a double tap, not "send"
var MIC_MS = 500;             // from Dictation's "listening" until it really hears you
var TAIL_MS = 250;            // keep listening this long after letting go, for the end of the last word
var LATE_MS = 20000;          // on a busy Mac, Dictation may start this long after it was asked to
var STOP_MS = 10000;          // how long to try to switch it off once it's on
var QUIET_MS = 120000;        // close by itself after two minutes without a new word
var W = 620, PAD = 18, TOP_H = 18, GAP = 8, LINE = 22, MAX_LINES = 8, LIFT = 56;
var FM = $.NSFileManager.defaultManager, UTF8 = $.NSUTF8StringEncoding;
var ENV = ObjC.deepUnwrap($.NSProcessInfo.processInfo.environment);

function rect(x, y, w, h) { return { origin: { x: x, y: y }, size: { width: w, height: h } }; }
function white(alpha) { return $.NSColor.colorWithCalibratedWhiteAlpha(1, alpha); }
function exists(p) { return FM.fileExistsAtPath($(p)); }
function remove(p) { if (exists(p)) FM.removeItemAtPathError($(p), null); }
function write(p, s) { return $(s).writeToFileAtomicallyEncodingError($(p), true, UTF8, null); }
function read(p) {
  var s = $.NSString.stringWithContentsOfFileEncodingError($(p), UTF8, null);
  return s && !s.isNil() ? s.js : '';
}
function log(s) {
  $.NSFileHandle.fileHandleWithStandardError.writeData($(new Date().toISOString() + ' ' + s + '\n').dataUsingEncoding(UTF8));
}
function alive(pid) { return pid > 0 && $.kill(pid, 0) === 0; }
function fourChars(s) {
  return ((s.charCodeAt(0) << 24) | (s.charCodeAt(1) << 16) | (s.charCodeAt(2) << 8) | s.charCodeAt(3)) >>> 0;
}
// The modifier keys that are down, as this login session sees them and as the keyboards report them.
// Unlike in NSEvent, left and right keys have their own bits here.
function modifiers() { return [0, 1].map(function (source) { return Number($.CGEventSourceFlagsState(source)); }); }
function commandDown() { return modifiers().some(function (bits) { return bits & COMMAND; }); }
function otherKeyDown() { // is a normal key or a mouse button down? (54 to 63 are the modifier keys)
  if (Number($.NSEvent.pressedMouseButtons)) return true;
  for (var code = 0; code < 128; code++) if ((code < 54 || code > 63) && $.CGEventSourceKeyState(0, code)) return true;
  return false;
}

// ---------------------------------------------------------------- is it meant for Offhand?
// The microphone hears the TV, videos and everybody in the room as well. On 26 December 2026, 96 of 237 sentences weren't for Offhand, and each one went to the
// AI, with a picture of the screen. So this looks at the words and at how loud they were, on this Mac, before anything goes out.
var LEAD = '(?:(?:okay|ok|um+|uh+|hmm+|hey|hi|yo|yeah|yes|yep|no|nope|oh|ah|wait|actually|now|and|then|so|but|al?right|right|hello|good|great|nice|well|like|i mean|never ?mind|awesome|cool|also|just|again|perfect|thanks|thank you|sorry|first|quick)[ ,.!?\u2026-]+)*';
var KINDLY = '(?:(?:please|i (?:want|need|would like) you to|i.d like you to|you can|let.s|go ahead and|try to|have it|make sure (?:to|you)|in (?:the )?(?:background|safari|chrome|browser|finder|notes|terminal)|on the (?:left|right)(?: side)?)[ ,]+)*';
var FIRST = 'open|close|quit|scroll|(?:double[ -]?)?click|type|google|search|look (?:up|for)|find|(?:un|re)?install|play|pause|text|e-?mail|send|go (?:to|back)|ask|tell|turn|show|circle|read|press|switch';   // also after a comma
var DO = FIRST + '|look at|download|upload|refresh|reload|mini?mi[sz]e|maxi?mi[sz]e|screenshot|copy|paste|undo|redo|zoom|(?:un)?mute|skip|reply|remind|translate|summari[sz]e|calculate|solve|highlight|select|rename|delete|create|(?:dis)?connect|' +
  'restart|shut down|log (?:in|out|into)|sign (?:in|out|into)|go (?:on|ahead)|till|write|draft|set|check|continue|keep|explain|compare|plot|draw|record|export|import|print|run|stop|grab|answer|allow|quote|describe|list|track|figure out|terminate|' +
  'sort|move|drag|fill|book|order|add|make|start|build|schedule|cancel|save|edit|change|enable|disable|increase|lower|raise|watch|repeat|slash|talk to|give me|help me|teach me|guide me|let me know|call|take a (?:screenshot|picture|look)|use|' +
  'do (?:it|that|this|the|one)|forget|remember|carry on|resume|be quiet|(?:never|always|from now on,?) (?:ever )?(?:use|open|send|delete|click|press|type|write|e-?mail|text|message|buy|ask|tell|show|close|quit|touch|play|answer|speak|read|search|install|change)|turning (?:it )?(?:up|down)';
var NOT_ME = '(?! (?:him|her|them|us|your|yourself|my (?:mom|dad|brother|sister)s? to|source|for me, not)\\b)';   // "ask him", "take your socks off": to somebody else
var THINGS = '(?:tab|window|app|page|site|website|browser|video|song|music|playlist|episode|movie|note|file|folder|document|doc|message|e?mail|chat|session|screen(?:shot)?|volume|brightness|button|link|image|picture|photo|recording|download|article|' +
  'calendar|event|reminder|timer|alarm|desktop|finder|terminal|command|settings?|wi-?fi|bluetooth|storage|battery|keyboard|mouse|clipboard|google|chrome|safari|youtube|netflix|spotify|wikipedia|gmail|github|claude|cloud code|chat ?gpt|codex|offhand|' +
  'left side|right side|side chat|benchmark)s?';
var REQUEST = new RegExp('^' + LEAD + KINDLY + '(?:' + DO + ')\\b' + NOT_ME, 'i'), LATER = new RegExp(', ' + LEAD + KINDLY + '(?:' + FIRST + ')\\b' + NOT_ME, 'i');
var CAN_YOU = new RegExp('^' + LEAD + '(?:can|could|would|will) (?:you|u)\\b(?! (?:guys|come|bring|say|stop (?:it|that)))', 'i');
var ASKS_IT = new RegExp('^' + LEAD + '(?:what|where|when|which|how)(?: [a-z]+)? (?:did|do|are|were|have|would) you\\b(?! (?:mean|guys|want))|^' + LEAD + '(?:did|do|have|are) you (?:just |already |still |even )?(?:do|doing|did|done|finish|see|hear|listening|there|there|sure|open|sen[dt]|ready|working|stuck|remember)', 'i');
var ABOUT = new RegExp('^' + LEAD + '(?:what|which|who|where|when|why|how)(?:.s| is| are| was| were| do| does| did| much| many| long| far| old| tall| big| should| can| could| would)?\\b[^.!?]*\\?', 'i');
var YES_NO = new RegExp('^' + LEAD + '(?:is|are|do|does|did|have|has|was|were|should|can|could)\\b[^.!?]*\\?', 'i'), ABOUT_THIS = new RegExp('\\b' + THINGS + '\\b', 'i');
var CALLS = /^(?:(?:hey|yo|um+|uh+|okay|oh)[ ,.]+)*(?:hello|hey|can you hear me|are you (?:there|listening|on))[ .!?]*$/i;
function asksFor(text) { // 3: it calls Offhand, 2: this is something that you say to an assistant, 1: perhaps, 0: no
  var s = String(text).replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim(), words = s.split(' ').length, best = 0;
  if (CALLS.test(s)) return 3;
  var parts = s.split(/(?<=[.!?\u2026]) /);
  if (parts.length > 4) parts = [parts[0]].concat(parts.slice(-2));         // in a long talk, a request stands at its beginning or at its end
  parts.forEach(function (p) {
    var thing = ABOUT_THIS.test(p);
    best = Math.max(best, REQUEST.test(p) || CAN_YOU.test(p) || ASKS_IT.test(p) || words <= 25 && LATER.test(p) || ABOUT.test(p) && thing ? 2 : ABOUT.test(p) || YES_NO.test(p) || thing ? 1 : 0);
  });
  return best;
}
// ---------------------------------------------------------------- (end of: is it meant for Offhand?)

// ---------------------------------------------------------------- macOS Dictation

// Apple doesn't document the calls in this part, so a macOS update may break them. The box then still
// opens for typing, but it may not hear you.

// When Dictation starts, it looks for the window to write in by its app's ID. osascript has no ID, so
// Dictation would search for six seconds and give up. This gives this process one; the process ID in
// it keeps two Offhand windows apart.
function takeAppID(pid) {
  var id = 'local.offhand.listen.' + pid;
  try {
    ObjC.bindFunction('_LSGetCurrentApplicationASN', ['id', []]);
    ObjC.bindFunction('_LSSetApplicationInformationItem', ['int', ['int', 'id', 'id', 'id', 'void *']]);
    $._LSSetApplicationInformationItem(-2, $._LSGetCurrentApplicationASN(), $('CFBundleIdentifier'), $(id), $());
  } catch (e) {}
  var now = $.NSRunningApplication.currentApplication.bundleIdentifier;
  return !now.isNil() && now.js === id;
}

// AppKit's stopDictation: can't be used: it learns from the Start/Stop Dictation menu item whether
// Dictation is on, and in an app without that menu it always starts it. These two calls only reach
// Dictation in our own box.
var IDLE = 0, LISTENING = 2, CHANGING = 4, SWITCHED_OFF = 8, UNKNOWN = -1;
ObjC.bindFunction('TSMProcessIronwoodSessionAction', ['int', ['unsigned int', 'int']]);
ObjC.bindFunction('TSMGetIronwoodSessionState', ['bool', ['id *']]);
// In test mode, a listener that gets as far as the real Dictation ends itself. Tests bring stand-ins for these three
// functions; if one is missing or doesn't fit, nothing must happen on the real Mac. test/no-real-mic.zsh looks for this line:
var REFUSES_REAL_MIC_IN_TESTS = 1;
var TESTING = !!ENV.OFFHAND_LISTEN_TEST;
function notInTests() {
  if (!TESTING) return;
  log('REFUSED: a test wanted to use the real Dictation');
  $.kill(Number($.NSProcessInfo.processInfo.processIdentifier), 9);
}
function beginDictation() { notInTests(); $.NSApplication.sharedApplication.startDictation($()); }
function endDictation(keepWords) {
  notInTests();
  try { $.TSMProcessIronwoodSessionAction(fourChars(keepWords ? 'dsmp' : 'dssh'), 0); } catch (e) {}
}
function dictationState() { // one of the numbers above
  notInTests();
  try { var r = Ref(); return $.TSMGetIronwoodSessionState(r) ? Number(ObjC.unwrap(r[0])) : UNKNOWN; } catch (e) { return UNKNOWN; }
}

// Is any app using the microphone? This asks the Mac's sound system, not Dictation. null: it doesn't say.
function micInUse() {
  try { var device = audio(1, 'dIn '), used = device ? audio(device, 'gone') : null; return used === null ? null : used !== 0; } catch (e) { return null; }
}
var audioMemory;
function audio(object, what) {
  var out = numbers([0]), where = numbers([fourChars(what), fourChars('glob'), 0]), size = numbers([4]);
  var failed = $.AudioObjectGetPropertyData(object, where.mutableBytes, 0, null, size.mutableBytes, out.mutableBytes);
  audioMemory = [out, where, size]; // still needed here: otherwise their memory may be freed before the call has ended
  var hex = /0x([0-9a-f]{8})/.exec(out.description.js);
  return failed || !hex ? null : parseInt(hex[1].match(/../g).reverse().join(''), 16);
}
function numbers(list) { // 32-bit numbers in memory, which JXA can only fill by way of base64
  var data = $.NSMutableData.data, digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  list.forEach(function (n) {
    for (var i = 0; i < 4; i++, n = Math.floor(n / 256)) {
      var byte = n % 256;
      data.appendData($.NSData.alloc.initWithBase64EncodedStringOptions($(digits[byte >> 2] + digits[(byte & 3) << 4] + '=='), 0));
    }
  });
  return data;
}

// ---------------------------------------------------------------- the box

function makeBox() {
  var panel = $.OffhandListenPanel.alloc.initWithContentRectStyleMaskBackingDefer(
    rect(0, 0, W, 100), 128 /* borderless + non-activating */, 2, false);
  panel.opaque = false;
  panel.backgroundColor = $.NSColor.clearColor;
  panel.level = 101;                              // above the bubble
  panel.hasShadow = true;
  panel.hidesOnDeactivate = false;
  panel.becomesKeyOnlyIfNeeded = false;
  panel.collectionBehavior = 1 | 16 | 64 | 256;   // every Space, stays put, not in Cmd-`, over full-screen apps
  panel.sharingType = ENV.OFFHAND_BUTTON_RECORDABLE === '1' ? 1 : 0;

  var back = $.NSBox.alloc.initWithFrame(rect(0, 0, W, 100));
  back.boxType = 4; back.borderWidth = 0; back.cornerRadius = 16; back.titlePosition = 0;
  back.contentViewMargins = { width: 0, height: 0 };
  back.fillColor = $.NSColor.colorWithCalibratedWhiteAlpha(0, 0.88);
  panel.contentView = back;

  function label(size, weight, alpha) {
    var l = $.NSTextField.labelWithString($(''));
    l.font = $.NSFont.systemFontOfSizeWeight(size, weight);
    l.textColor = white(alpha);
    back.contentView.addSubview(l);
    return l;
  }
  var status = label(13, 0.3, 0.95), help = label(12, 0, 0.6), placeholder = label(17, 0, 0.35);
  placeholder.stringValue = $('Say what you want done\u2026');

  var scroll = $.NSScrollView.alloc.initWithFrame(rect(PAD, PAD, W - 2 * PAD, LINE));
  scroll.drawsBackground = false; scroll.hasVerticalScroller = false; scroll.borderType = 0;
  var tv = $.NSTextView.alloc.initWithFrame(rect(0, 0, W - 2 * PAD, LINE));
  tv.richText = false;
  tv.drawsBackground = false;
  tv.textContainerInset = { width: 0, height: 0 };
  tv.textContainer.lineFragmentPadding = 2;
  tv.textContainer.widthTracksTextView = true;
  tv.verticallyResizable = true; tv.horizontallyResizable = false;
  tv.minSize = { width: 0, height: LINE }; tv.maxSize = { width: W, height: 100000 };
  tv.font = $.NSFont.systemFontOfSizeWeight(17, 0);
  tv.textColor = white(1);
  tv.insertionPointColor = white(1);
  // Send exactly what was said or typed: no curly quotes, no long dashes, no automatic corrections.
  tv.automaticQuoteSubstitutionEnabled = false; tv.automaticDashSubstitutionEnabled = false;
  tv.automaticTextReplacementEnabled = false; tv.automaticSpellingCorrectionEnabled = false;
  tv.continuousSpellCheckingEnabled = false;
  scroll.documentView = tv;
  back.contentView.addSubview(scroll);

  var messageOnly = false;
  function text() { return tv.string.js; }
  function layout() {
    var textH = 0;
    if (!messageOnly) {
      tv.layoutManager.ensureLayoutForTextContainer(tv.textContainer);
      var used = Number(tv.layoutManager.usedRectForTextContainer(tv.textContainer).size.height);
      textH = Math.min(Math.max(LINE, Math.ceil(used)), LINE * MAX_LINES);
    }
    var H = PAD + TOP_H + (textH ? GAP + textH : 0) + PAD;
    var screen = $.NSScreen.screens.objectAtIndex(0), f = screen.frame, v = screen.visibleFrame;
    panel.setFrameDisplay(rect(Math.round(Number(f.origin.x) + (Number(f.size.width) - W) / 2),
      Math.round(Number(v.origin.y) + LIFT), W, H), true);
    help.sizeToFit;
    var helpW = Math.ceil(Number(help.frame.size.width));
    status.frame = rect(PAD, H - PAD - TOP_H, W - 2 * PAD - (helpW ? helpW + 8 : 0), TOP_H);
    help.frame = rect(W - PAD - helpW, H - PAD - TOP_H, helpW, TOP_H);
    scroll.frame = rect(PAD, PAD, W - 2 * PAD, textH || LINE);
    placeholder.frame = rect(PAD, PAD - 1, W - 2 * PAD, LINE);
    scroll.hidden = messageOnly;
    placeholder.hidden = messageOnly || text() !== '';
  }
  return {
    panel: panel, view: tv, text: text, layout: layout, status: function () { return status.stringValue.js; },
    say: function (statusText, helpText) { status.stringValue = $(statusText); help.stringValue = $(helpText || ''); layout(); },
    mode: function (onlyMessage) { messageOnly = onlyMessage; panel.ignoresMouseEvents = onlyMessage; },
    clear: function () { tv.string = $(''); },
    // Dictation needs a real text field that has the keyboard. Hidden, it still is one, and the button shows the words.
    hidden: function (on) { panel.alphaValue = on ? 0.01 : 1; panel.hasShadow = !on; if (on) panel.ignoresMouseEvents = true; }
  };
}

// The sign of the hands-free mode, at the top of the screen, away from the bubble. Clicks pass through it,
// and like them it is left out of the AI's screenshots.
function makeSign() {
  var H = 34, panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(rect(0, 0, 300, H), 128, 2, false);
  panel.opaque = false;
  panel.backgroundColor = $.NSColor.clearColor;
  panel.level = 101;
  panel.hasShadow = true;
  panel.hidesOnDeactivate = false;
  panel.ignoresMouseEvents = true;
  panel.collectionBehavior = 1 | 16 | 64 | 256;
  panel.sharingType = ENV.OFFHAND_BUTTON_RECORDABLE === '1' ? 1 : 0;
  var back = $.NSBox.alloc.initWithFrame(rect(0, 0, 300, H));
  back.boxType = 4; back.borderWidth = 0; back.cornerRadius = H / 2; back.titlePosition = 0;
  back.contentViewMargins = { width: 0, height: 0 };
  back.fillColor = $.NSColor.colorWithCalibratedWhiteAlpha(0, 0.88);
  panel.contentView = back;
  var label = $.NSTextField.labelWithString($(''));
  label.font = $.NSFont.systemFontOfSizeWeight(14, 0.3);
  label.textColor = white(1);
  back.contentView.addSubview(label);
  return {
    show: function (s) {
      label.stringValue = $(s);
      label.sizeToFit;
      var w = Math.ceil(Number(label.frame.size.width)), h = Math.ceil(Number(label.frame.size.height));
      var screen = $.NSScreen.screens.objectAtIndex(0), f = screen.frame, v = screen.visibleFrame;
      panel.setFrameDisplay(rect(Math.round(Number(f.origin.x) + (Number(f.size.width) - w - 2 * PAD) / 2),
        Math.round(Number(v.origin.y) + Number(v.size.height) - H - 8), w + 2 * PAD, H), true);
      label.frame = rect(PAD, (H - h) / 2, w, h);
      panel.orderFrontRegardless;
    },
    hide: function () { panel.orderOut($()); }
  };
}

// ---------------------------------------------------------------- main

function run(argv) {
  var app = $.NSApplication.sharedApplication;
  app.setActivationPolicy(1); // accessory: no Dock icon
  app.finishLaunching;
  var me = Number($.NSProcessInfo.processInfo.processIdentifier);
  var hasID = takeAppID(me);  // before the box first appears, because Dictation remembers the ID it saw first
  var box = makeBox(), panel = box.panel;

  function nextEvent(seconds) {
    // -1 is "any event". Hot keys need all 64 bits of this mask, and JXA garbles $.NSEventMaskAny.
    var ev = app.nextEventMatchingMaskUntilDateInModeDequeue(
      -1, $.NSDate.dateWithTimeIntervalSinceNow(seconds), $.NSDefaultRunLoopMode, true);
    return ev && !ev.isNil() ? ev : null;
  }

  if (argv[0] === '--preview') {
    if (argv[1]) box.view.string = $(argv[1]);
    box.say('\u{1F3A4} Listening\u2026', 'Let go to send  \u00b7  Esc cancels');
    panel.orderFrontRegardless;
    log('window ' + Number(panel.windowNumber));
    for (var until = Date.now() + 4000; Date.now() < until;) { var e = nextEvent(0.05); if (e) app.sendEvent(e); }
    return;
  }

  var dir = argv[0], launcher = Number(argv[1]), ownerFile = argv[2], stateDir = ownerFile.replace(/\/[^\/]*$/, '');
  var requestFile = dir + '/listen.request', outFile = dir + '/voice-task', bubbleFile = dir + '/bubble';
  var listeningFile = stateDir + '/listening';
  var testing = TESTING;
  var useMic = testing ? typeof testDictation === 'object' : ENV.OFFHAND_LISTEN_NO_MIC !== '1'; // the test adds testDictation to its copy

  function working() { return exists(dir + '/busy'); } // is this window's Offhand running a task?
  function otherWorking() { // or another one?
    var names = ObjC.deepUnwrap(FM.contentsOfDirectoryAtPathError($(stateDir), null)) || [];
    return names.some(function (n) {
      var pid = /^run\./.test(n) ? Number(read(stateDir + '/' + n + '/busy')) : 0;
      if (pid && !alive(pid)) remove(stateDir + '/' + n + '/busy'); // left by an Offhand that was ended by force
      return pid !== launcher && alive(pid);
    });
  }

  // ---- the keys. They belong to one listener at a time: the newest, or another once that one is gone.

  var haveKeys = false, keyRefs = [];
  function takeKeys() {
    haveKeys = true; keyRefs = [];
    var names = HOLD_KEYS.map(function (k) { return k.name; });
    HOT_KEYS.forEach(function (k, i) {
      var ref = Ref(), id = (i + 1) * 4294967296 + fourChars('OFHD');
      var err = testing ? 0 : $.RegisterEventHotKey(k.code, k.modifiers, id, $.GetApplicationEventTarget(), 0, ref);
      if (err === 0) { if (!testing) keyRefs.push(ref[0]); names.push(k.name); }
      else log('could not register ' + k.name + ' (error ' + err + ')');
    });
    log('ready: this window has ' + names.join(', '));
  }
  function dropKeys() {
    keyRefs.forEach(function (ref) { $.UnregisterEventHotKey(ref); });
    haveKeys = false; keyRefs = [];
    log('another Offhand window has the keys now');
    stopTalk('another window has the keys', '\u{1F507} The microphone is off: another Offhand window has the keys now.'); // Cmd+Comma could no longer switch it off
  }
  function checkOwner() {
    if (exists(listeningFile) && !alive(Number(read(listeningFile)))) remove(listeningFile);
    var owner = Number(read(ownerFile)) || 0;
    if (owner !== me) {
      if (alive(owner)) { if (haveKeys) dropKeys(); return; }
      write(ownerFile, String(me));
    }
    if (!haveKeys) takeKeys();
  }

  var fake = { bits: 0, key: false, once: false, next: 0 }; // tests: the keys that are "down". `once`: only for one look, then `next`
  var fakeEsc = false, fakePointer = [300, 300];            // and whether Esc is, and where the pointer is
  function keysDown() {
    if (!testing) return modifiers();
    var bits = fake.bits;
    if (fake.once) { fake.once = false; fake.bits = fake.next; }
    return [bits];
  }

  // Modifier keys can't be registered as hot keys, so this looks at their state many times a second.
  var holdKey = null, holdState = 'up', holdSince = 0, upSince = 0; // up, waiting (just pressed), held (counts), or other (part of a normal shortcut)
  function checkHold() { // returns "hold" when a key starts to count, "let go" when that ends, and "tap" for a short press
    var keys = keysDown(), now = Date.now();
    function isDown(k) { return keys.some(function (bits) { return (bits & k.down) === k.down; }); }
    if (holdState === 'up') {
      holdKey = HOLD_KEYS.filter(isDown)[0];
      if (!holdKey) return '';
      holdState = 'waiting'; holdSince = now; upSince = 0;
    } else if (isDown(holdKey)) upSince = 0;
    else {
      upSince = upSince || now;
      if (now - upSince < UP_MS) return '';
      var was = holdState;
      holdState = 'up';
      return was === 'held' ? 'let go' : was === 'waiting' ? 'tap' : '';
    }
    if (holdState === 'waiting') {
      // While a task runs, the AI presses keys too. They mustn't keep you from talking, so they don't count.
      var others = !working() && ((testing ? fake.key : otherKeyDown()) || keys.some(function (bits) { return bits & holdKey.others; }));
      if (!haveKeys || others) holdState = 'other';
      else if (now - holdSince >= holdKey.wait) { holdState = 'held'; return 'hold'; }
    }
    return '';
  }
  function keepHolding() { return '\u{1F3A4} Keep holding ' + holdKey.hint + ' while you talk.'; }

  // ---- the box: opening it, following Dictation, closing it

  var open = false, how = '', keyDown = false;          // opened by: hold, press or typed; is the pressed key still down?
  var openedAt = 0, changedAt = 0, shownAt = 0, lastText = '', messageUntil = 0;
  var frontApp = 0, retakes = 0, during = false;        // the app in front; how often the keyboard was taken back; was a task running?
  var mic = 'off', micAt = 0, state = UNKNOWN, stateAt = 0; // off, starting, on or paused; when to start; Dictation's own state
  var landed = false;                                   // has the start arrived in the box?
  // When Dictation was asked to start; 0 once it's certain that it is off again. micFile says the same, for the
  // next listener in case this one crashes.
  var askedAt = 0, micFile = stateDir + '/mic';
  var usedBefore = false, askedTwice = false, again = false, takenAt = 0; // another app uses the microphone? asked again
  // before it had started? start it again once it ends? when the keyboard was taken
  var watchUntil = 0, watchedAt = 0, wasUsed = false, warned = false, wasMine = false, cameOn = false; // after closing without being certain: keep an eye on it until then
  var heard = false;                                    // has it listened at all since the box opened?
  var quiet = false;                                    // is the box hidden, because the button shows what it says?
  var holdStillUntil = 0;                               // after sending: keep the AI's tools waiting until the launcher has the text

  function frontPid() { return Number($.NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier); }
  function hasKeyboard() { return testing || panel.isKeyWindow; }
  function takeKeyboard() {
    if (!testing) { panel.makeKeyAndOrderFront($()); panel.makeFirstResponder(box.view); }
    micAt = Date.now() + 80;
    takenAt = Date.now();
  }
  function message(s, ms) { // a short note without a text field; it never takes the keyboard
    if (hasButton()) { panel.orderOut($()); messageUntil = 0; signNote(s, ms || 2500); return; }
    box.hidden(false);
    box.mode(true); box.say(s, '');
    if (testing) log('note: ' + s); else panel.orderFrontRegardless;
    messageUntil = Date.now() + (ms || 2500);
  }
  function mayStart() { // for the box and for the hands-free mode
    if (otherWorking()) { message('\u23F3 Another Offhand window is working on a task. Stop it or let it finish, then try again.'); return false; }
    if (!haveKeys) { write(ownerFile, String(me)); takeKeys(); } // /voice in an older window: that one gets the keys
    return true;
  }
  function start(by) {
    if (!mayStart()) return;
    write(listeningFile, String(me));                   // the AI's tools hold still from here on
    tell('mute on');                                    // in hands-free mode, the same words would arrive twice
    if (exists(bubbleFile)) write(bubbleFile, 'hide\n');
    open = true; how = by; keyDown = by === 'press'; during = working();
    openedAt = changedAt = Date.now(); shownAt = 0; lastText = ''; messageUntil = holdStillUntil = retakes = 0;
    mic = 'off'; state = UNKNOWN; stateAt = 0; heard = again = false;
    frontApp = frontPid();
    box.clear(); box.mode(false);
    quiet = by !== 'typed' && hasButton() && ENV.OFFHAND_BOX !== '1';  // /voice lets you correct the words by typing, so there you see the box
    box.hidden(quiet);
    showState();
    takeKeyboard();
    log('opened (' + by + ')' + (during ? ' during a task' : '') + '; has the keyboard: ' + (hasKeyboard() ? 'yes' : 'no'));
  }

  function startMic() {
    askedTwice = askedAt > 0;
    if (!askedTwice) usedBefore = micInUse() === true;
    mic = 'starting'; landed = false; askedAt = stateAt = Date.now();
    noteMic();
    beginDictation();
  }
  function noteMic() { write(micFile, me + ' ' + askedAt + (landed ? ' started\n' : '\n')); }
  function micIsOff() { // only call this when it's certain
    if (askedTwice) watchUntil = askedAt + LATE_MS;     // the other start may still come
    else remove(micFile);
    askedAt = 0; askedTwice = false;
  }
  function checkMic() { // follows Dictation as it starts, and in case it stops by itself
    if (mic === 'off') return;
    var s = dictationState(), now = Date.now();
    if (s !== state) { state = s; stateAt = now; }
    if (!landed && isOn(s)) { landed = true; noteMic(); }
    if (landed && askedAt && (s === SWITCHED_OFF || s === IDLE && now - stateAt >= 90)) { // for example after 30 seconds without a word
      log('Dictation stopped by itself');
      micIsOff();
      mic = how === 'hold' && s === IDLE || again ? 'off' : 'paused'; // whoever still holds the keys still wants to talk
      if (!heard) micAt = now + 500;
      again = false;
    } else if (mic === 'starting' && (s === LISTENING ? now - stateAt >= MIC_MS : s === UNKNOWN && now - stateAt > 1500)) {
      log('listening after ' + (now - openedAt) + ' ms' + (s === UNKNOWN ? ' (probably: macOS gives no answer)' : ''));
      mic = 'on'; heard = true;
    } else if (mic === 'starting' && !landed && retakes && now - Math.max(askedAt, takenAt) > 3000 && s === IDLE) mic = 'off'; // it may have started elsewhere, and ended there: ask again
  }
  function isOn(s) { return s === UNKNOWN ? micInUse() !== false : s === LISTENING || s === CHANGING; } // no answer from either: it counts as on
  // Switches Dictation off, and doesn't come back before that is certain, or it can't be. A start can take seconds
  // on a busy Mac, and an "off" that comes before it is lost. So not having started yet doesn't count as off: this
  // waits for the start, with the keyboard, because otherwise Dictation would start in the app behind.
  // Returns whether it's certain, and whether Esc was pressed meanwhile.
  function stopMic(keepWords) {
    if (!askedAt) return { off: true, esc: false };
    var t0 = Date.now(), sentAt = 0, tries = 0, offSince = 0, takenBack = 0, elsewhere = false, certain = false, said = false;
    var until = Math.max(askedAt + LATE_MS, t0 + 1500);
    if (landed) until = t0 + STOP_MS;
    function off() {
      var s = dictationState(), now = Date.now(), on = isOn(s);
      if (on && !landed) { landed = true; noteMic(); until = now + STOP_MS; }
      if (!landed && !hasKeyboard() && now - takenBack > 1000) {
        elsewhere = !usedBefore && !talk && micInUse() === true; // it has just started there, and ends once the box has the keyboard
        takeKeyboard();
        takenBack = now; landed = elsewhere;
      }
      if (elsewhere) on = micInUse() !== false;
      if ((on || s === UNKNOWN) && now - sentAt > 700) { endDictation(keepWords); sentAt = now; tries++; }
      if (on || !landed) offSince = 0; else if (!offSince) offSince = now;
      certain = s === SWITCHED_OFF || offSince > 0 && now - offSince >= 90;
      if (!certain && !said && now - t0 > 1200) {
        said = true;
        if (quiet) setSign('\u{1F3A4} Switching the microphone off\u2026');
        box.say('\u{1F3A4} Switching the microphone off\u2026', landed ? 'One moment' : 'Dictation is slow to start right now. One moment');
      }
      return certain || now > until;
    }
    var esc = wait(LATE_MS + STOP_MS, off, true);
    if (certain) micIsOff();
    log((certain ? 'Dictation ended after ' : landed ? 'Dictation is still on after ' : 'Dictation hasn\u2019t started, and may still do so, after ')
      + (Date.now() - t0) + ' ms' + (tries > 1 ? ' and ' + tries + ' tries' : ''));
    return { off: certain, esc: esc };
  }
  // The box has closed, but Dictation may still be on, or come on. It ends when the box takes the keyboard from it.
  function watchMic(now) {
    if (now - watchedAt < 500) return;
    watchedAt = now;
    var mine = isOn(dictationState()), inUse = micInUse(), used = mine || !talk && inUse === true; // in hands-free mode, lib/ears uses it too
    if (talk && wasUsed && !wasMine && inUse !== false) used = true; // so then this can't tell whether the other one has ended
    if (mine) cameOn = true;
    wasMine = mine;
    if (mine) endDictation(false);
    else if (used && !wasUsed) {
      log('the microphone has come on after the box had closed');
      wasUsed = cameOn = true;
      var held = exists(listeningFile);
      write(listeningFile, String(me));                 // a task may be running: the AI mustn't type into the box
      box.clear(); box.mode(false); box.say('\u{1F3A4} Switching the microphone off\u2026', 'One moment');
      takeKeyboard();
      wait(3000, function () { return micInUse() !== true; }, true);
      panel.orderOut($());
      if (!held) remove(listeningFile);
      inUse = micInUse(); used = inUse === true;
    }
    if (used && !warned) { warned = true; log('the microphone is still on'); message(MIC_ON, 8000); }
    else if (!used && wasUsed) {
      log(inUse === false ? 'the microphone is off again' : 'Dictation is off again');
      if (!askedTwice && (landed || cameOn)) watchUntil = now;                // that was it, so nothing more can come
      message(inUse === false ? '\u{1F507} The microphone is off again.' : 'Dictation is off again.' + (talk ? ' Hands-free mode is still listening.' : ''), 5000);
    }
    wasUsed = used;
    // Never give up on a Dictation that is known to be on. If it's only that some app uses the microphone, such as a call, do after a minute.
    if (now > watchUntil && (!used || now > watchUntil + 60000 && !(mine && dictationState() !== UNKNOWN))) {
      if (used && !usedBefore) message(MIC_ON, 8000);
      if (inUse === false) log('the microphone is off');
      watchUntil = 0; askedAt = 0; askedTwice = warned = wasMine = cameOn = false;
      if (Number(read(micFile).split(' ')[0]) === me) remove(micFile);
    }
  }
  var MIC_ON = '\u26A0\uFE0F The microphone may still be on. If you see the orange dot at the top of the screen, press Esc or the Dictation key.';
  var MIC_LATE = '\u26A0\uFE0F I can\u2019t tell if the microphone is off: Dictation hasn\u2019t answered. If the orange dot appears, press Esc.';
  // Another listener asked for Dictation, and crashed before it was off again. Only one listener takes this over.
  function adoptMic() {
    var note = read(micFile).trim().split(' '), mine = micFile + '.' + me;
    if (!Number(note[0]) || Number(note[0]) === me || alive(Number(note[0]))) return;
    if (!FM.moveItemAtPathToPathError($(micFile), $(mine), null)) return;
    remove(mine);
    askedAt = Number(note[1]) || Date.now(); landed = note[2] === 'started'; askedTwice = false;
    noteMic();
    log('the last listener crashed with the microphone ' + (landed ? 'on' : 'about to come on'));
    if (!landed && Date.now() < askedAt + LATE_MS) {    // take the keyboard, so that it starts here and not elsewhere
      write(listeningFile, String(me));
      box.clear(); box.mode(false); box.say('\u{1F3A4} Switching the microphone off\u2026', 'One moment');
      takeKeyboard();
      var sure = stopMic(false).off;
      panel.orderOut($());
      remove(listeningFile);
      if (sure) return;
      message(MIC_LATE, 8000);
    }
    watchUntil = Date.now() + (landed ? 3000 : LATE_MS); // if it had started, it should have ended with that listener
    watchedAt = 0; wasUsed = warned = false;
  }
  // Keeps the box going until done() or the time is up. Keys typed meanwhile are dropped; Esc makes it return
  // true, and right away unless toTheEnd is set.
  function wait(ms, done, toTheEnd) {
    var esc = false;
    for (var end = Date.now() + ms; Date.now() < end && (toTheEnd || !esc) && !done();) {
      var ev = nextEvent(0.03), type = ev ? Number(ev.type) : 0;
      if (type === 10) esc = esc || Number(ev.keyCode) === KEY.esc;
      else if (ev && type !== 12) app.sendEvent(ev);
      // The corner counts here too: otherwise a stop while the box says "Sending" would be lost, and the words sent.
      var why = emergency(Date.now());
      if (why) esc = true;                              // emergency() reports each stop only once, so it must not get lost here
      if (why && (!open || /^mouse/.test(why))) { halt(why); stopTalk(why, '\u25A0 Stopped. The microphone is off too.'); } // while the box is open, Esc only closes that
    }
    return esc;
  }
  function settled() { // a test for wait(): have the last words arrived? They may come just after Dictation has ended.
    var t0 = Date.now(), since = t0, last = box.text();
    return function () {
      var now = box.text(), t = Date.now();
      if (now !== last || box.view.hasMarkedText) { last = now; since = t; box.layout(); }
      return t - since > 300 && (now !== '' || t - t0 > 1200);
    };
  }

  function finish(action, why, note) {
    if (action === 'send') {
      box.say('Sending\u2026', 'Esc cancels');
      if (mic === 'on' && how === 'hold' && wait(TAIL_MS, function () { return false; })) action = 'cancel';
    }
    var stopped = stopMic(action === 'send');
    if (stopped.esc || !stopped.off) action = 'cancel';
    if (!stopped.off) {
      note = (landed ? MIC_ON : MIC_LATE) + (box.text().trim() ? ' Your words weren\u2019t sent.' : '');
      watchUntil = Date.now() + LATE_MS; watchedAt = 0; wasUsed = landed || usedBefore; warned = landed || usedBefore; // if it comes on after this, say so
    }
    if (action === 'send' && heard && wait(2500, settled())) action = 'cancel';
    var text = action === 'send' ? box.text().replace(/\s+/g, ' ').trim() : '';
    panel.orderOut($());
    box.clear();
    open = false; mic = 'off';
    tell('mute off');
    log((action !== 'send' ? 'cancelled' : text ? 'sent ' + text.length + ' characters' : 'nothing to send')
      + (why ? ': ' + why : '') + (useMic && !heard ? '; it never listened' : ''));
    if (text) {
      // Sent a moment ago and not picked up yet? Whoever moves the file away has it: the launcher does that too.
      // Otherwise the same words could be taken there and be sent again here, and the task would be done twice.
      var mineNow = outFile + '.mine', waiting = '';
      if (FM.moveItemAtPathToPathError($(outFile), $(mineNow), null)) { waiting = read(mineNow).trim(); remove(mineNow); }
      // "Stop" must arrive alone: after other words it would be a part of the next task, and stop nothing.
      if (working() && /^(stop|cancel|never ?mind)[.!?]?$/i.test(text)) { noteHalt('you said "' + text + '"'); waiting = ''; }
      write(outFile, (waiting ? waiting + ' ' : '') + text);
      saidAt = Date.now(); holdStillUntil = saidAt + 10000;
    } else {
      remove(listeningFile);
      if (action === 'send') note = '\u{1F3A4} I didn\u2019t catch anything. Try again.';
    }
    if (note) message(note, stopped.off ? 0 : 8000);
  }
  function boxSign() { // for the button: your words, or what the box would say
    var words = box.text().replace(/\s+/g, ' ').trim();
    return words ? '\u{1F3A4} ' + quote(words) : mic === 'on' ? '\u{1F3A4} Listening' : box.status().replace(/^(?=\w)/, '\u{1F3A4} ');
  }
  function showState() {
    var again = how === 'hold' ? 'Let go to send' : how === 'press' ? 'Press it again to send' : 'Return sends';
    var help = (during ? 'Offhand is waiting  \u00b7  ' : '') + again + '  \u00b7  Esc cancels';
    if (!useMic) box.say('Type your task', help);
    else if (keyDown) box.say('\u{1F3A4} Let go, then speak', 'Esc cancels');
    else if (mic === 'on') box.say('\u{1F3A4} Listening\u2026', help);
    else if (mic === 'paused') box.say('\u{1F3A4} Paused', help);
    else if (state === SWITCHED_OFF) box.say('Dictation is off. Turn it on in System Settings \u2192 Keyboard.', 'Esc closes');
    else if (Date.now() - Math.max(openedAt, stateAt) < 4000) box.say('\u{1F3A4} Starting the microphone\u2026', help);
    else box.say('The microphone didn\u2019t start', 'Type instead, Return sends  \u00b7  Esc cancels');
  }

  // ---- hands-free conversation. lib/ears has the microphone, and it runs only while this is on: once that
  // process has ended, the microphone is off. It also ends by itself if this process is gone.

  var talk = null;                                      // while it's on, and until the microphone is off again
  var canTalk = testing ? !!ENV.OFFHAND_EARS : useMic; // no longer after a problem: then Cmd+Comma opens the box
  var stopFile = dir + '/STOP', actionsFile = dir + '/actions.log', pauseFile = stateDir + '/pause', levelFile = stateDir + '/noise';
  var sign = testing ? { show: function (s) { log('sign: ' + s); }, hide: function () { log('sign: gone'); } } : makeSign();
  var signText = '', noteText = '', noteUntil = 0, crashes = 0;
  // PIPE: whoever writes to a program that has just ended gets this signal, and it ends the writer without a word. sigblock protected only one of this
  // program's threads, so it came through now and then: whenever the MacBook was closed, for example, listening was over (27 December 2026).
  $.signal(13, 1);                                      // 1: ignore it. The writer then gets an error, which tell() catches

  // The round button in the corner shows what the sign says (lib/button.swift). Only without it, the sign appears by itself:
  // you must always be able to see that the microphone is on.
  var buttonFile = dir + '/button', signFile = dir + '/sign', drawn = false;
  function hasButton() { var pid = parseInt(read(buttonFile), 10); return pid > 0 && alive(pid); }
  // And this file says whether hands-free mode is on: "starting", "on" or "stopping", and it is gone when the microphone is off again. The sign isn't good
  // enough for that: it also shows Dictation, and other news.
  function capture(s) { if (s) write(dir + '/hands-free', s + '\n'); else remove(dir + '/hands-free'); }
  function setSign(s) { if (s !== signText) { signText = s; putSign(); } }
  function putSign() {
    var own = testing || !hasButton();
    if (signText) write(signFile, signText + '\n'); else remove(signFile);
    if (own && signText) sign.show(signText); else if (own || drawn) sign.hide();
    drawn = own && !!signText;
  }
  // What you say during a task goes to it at once, if it can take words (see lib/words.zsh). Otherwise it waits for the end.
  var takesFile = dir + '/takes-words', wordsFile = dir + '/words';
  // A closed MacBook has no microphone. Closing it doesn't mean that you want hands-free mode off, so it comes back when you open it again.
  var waitsForLid = false, lidAt = 0;
  function lidClosed() {
    if (testing) return read(ENV.OFFHAND_LID || '/dev/null').trim() === 'closed';
    var t = $.NSTask.alloc.init, out = $.NSPipe.pipe;
    t.executableURL = $.NSURL.fileURLWithPath('/usr/sbin/ioreg'); t.arguments = $(['-r', '-k', 'AppleClamshellState', '-d', '1']);
    t.standardOutput = out; t.standardError = $.NSFileHandle.fileHandleWithNullDevice;
    if (!t.launchAndReturnError(null)) return false;
    var said = $.NSString.alloc.initWithDataEncoding(out.fileHandleForReading.readDataToEndOfFile, UTF8); t.waitUntilExit;
    return !said.isNil() && /"AppleClamshellState" = Yes/.test(said.js);
  }
  function signNote(s, ms) { noteText = s; noteUntil = Date.now() + (ms || 3500); }
  function pauseLength() { return String(Number(read(pauseFile)) || 1.5); }
  function noiseLevel() { var s = read(levelFile).trim(); return /^\d+$/.test(s) ? s : '5'; } // in bars; quieter speech is background noise
  function tell(s) {
    if (!talk || talk.offAt) return;
    try { talk.input.writeData($(s + '\n').dataUsingEncoding(UTF8)); } catch (e) {} // if they have ended, converse() sees it
  }
  // Stops the task, also one that is just about to start. The launcher looks at haltFile once it has written "busy";
  // this writes haltFile first and then looks for "busy". So one of the two always sees the other. If you have just
  // said something, this also stops whatever begins within a second.
  var haltFile = dir + '/halted', haltWhy = '', haltUntil = 0, saidAt = 0;
  function noteHalt(why) { write(haltFile, Date.now() + ' ' + why + '\n'); }
  function halt(why) {
    var now = Date.now();
    noteHalt(why);
    remove(outFile); haltWhy = why; haltUntil = now + (now - saidAt < 1000 ? 1000 : 50);
    checkHalt();
  }
  function checkHalt() { if (Date.now() < haltUntil && working() && !exists(stopFile)) write(stopFile, haltWhy); }
  // The emergency stop, as in lib/watcher.js, which only looks out for it once a task runs. Here it always counts:
  // while Offhand only listens, and just before a task begins. Returns the reason, or ''.
  var hand = { leftCorner: false, escSince: 0 };
  function emergency(now) {
    var at = $.NSEvent.mouseLocation, x = testing ? fakePointer[0] : Number(at.x), y = testing ? fakePointer[1] : Number(at.y);
    var corner = ObjC.unwrap($.NSScreen.screens).some(function (s) { // y counts from the bottom here
      var f = s.frame;
      return Math.abs(x - Number(f.origin.x)) <= 2 && Math.abs(Number(f.origin.y) + Number(f.size.height) - y) <= 2;
    });
    if (!corner) hand.leftCorner = true;                // it may still be there from the last stop
    if (!(testing ? fakeEsc : $.CGEventSourceKeyState(0, KEY.esc))) hand.escSince = 0;
    else if (!hand.escSince) hand.escSince = now;
    var why = corner && hand.leftCorner ? 'mouse moved to the top-left corner' : hand.escSince && now - hand.escSince >= 450 ? 'Esc held down' : '';
    if (corner) hand.leftCorner = false;                // once each time
    if (why && !corner) hand.escSince = Infinity;       // until it is let go
    return why;
  }
  function startTalk() {
    if (!mayStart()) return;
    waitsForLid = false;
    var ears = ENV.OFFHAND_EARS || String($.NSProcessInfo.processInfo.arguments.objectAtIndex(3).js).replace(/[^\/]*$/, 'ears');
    var events = dir + '/ears', pipe = $.NSPipe.pipe, task = $.NSTask.alloc.init, pause = pauseLength(), level = noiseLevel();
    write(events, '');                                  // their events, among them your words: gone as soon as the microphone is off
    task.executableURL = $.NSURL.fileURLWithPath($(ears));
    task.arguments = $(['--pause', pause, '--level', level]);
    task.standardInput = pipe;
    task.standardOutput = $.NSFileHandle.fileHandleForWritingAtPath($(events));
    talk = {
      task: task, input: pipe.fileHandleForWriting, events: $.NSFileHandle.fileHandleForReadingAtPath($(events)), at: 0,
      since: Date.now(), offAt: 0, ready: false, preparing: false, pause: pause, level: level, words: '', early: '', next: [], sound: false,
      working: false, others: false, oldStop: exists(stopFile), size: -1, did: '', didAt: 0, how: null
    };
    log('hands-free: on'); capture('starting');
    if (!task.launchAndReturnError(null)) { canTalk = false; talk = null; capture(''); signNote('\u26A0\uFE0F Hands-free mode couldn\u2019t start. Press \u2318, again to talk the other way.', 8000); }
  }
  function stopTalk(why, note) {
    if (!talk || talk.offAt) return;
    if (voice && voice.mode !== 'read') hushVoice();
    tell('quit');
    try { talk.input.closeFile; } catch (e) {}
    capture('stopping');
    talk.offAt = Date.now(); talk.words = ''; talk.next = []; talk.note = note;
    log('hands-free: off, ' + why);
  }
  // Is this sentence meant for Offhand? In a conversation, which lasts for a while after the last thing that was, nearly everything counts. After that, only
  // what sounds like a request, or is short and about as loud as you usually are, or begins with the name. A sentence that was left out counts if you say it again.
  // Offhand's AI can be wrong, too, when it says that something wasn't for it: only the second time in a row ends the conversation. And a new window goes on with the
  // conversation of the one before it, since Offhand restarts by itself. (Until 27 December 2026, both of these left you standing there: "sometimes it says that to me".)
  var CONVERSATION = (Number(ENV.OFFHAND_CONVERSATION) || 90) * 1000, heardAt = 0, heardBefore = 0, refusals = 0, refusedAt = 0, leftOut = { text: '', at: 0 }, latest = null;
  var listensFile = stateDir + '/listens', usualFile = stateDir + '/loudness', notForMe = dir + '/not-for-me';   // that one comes from lib/printer.js: the AI has said so
  var talkedFile = stateDir + '/talked';
  function talked(at) { heardAt = at; write(talkedFile, at + '\n'); }
  heardAt = Math.min(Number(read(talkedFile)) || 0, Date.now());
  function loudness() { return read(usualFile).split(/\s+/).map(Number).filter(function (n) { return n > 0; }); }
  function usual() { var all = loudness().sort(function (a, b) { return a - b; }); return all.length < 8 ? 0 : all[Math.floor(all.length / 2)]; } // 0: not known yet
  function near() { return Math.max(Number(noiseLevel()), Math.round(usual() * 0.7)); }
  function loud() { return Math.max(near(), Math.round(usual() * 0.8)); }   // about as loud as you
  function inTalk(now) { return working() || now - heardAt < CONVERSATION; }
  function alike(a, b) {
    function words(s) { return s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').split(' ').filter(Boolean); }
    var x = words(a), y = words(b), same = x.filter(function (w) { return y.indexOf(w) >= 0; }).length;
    return same > 0 && same / Math.max(x.length, y.length) >= 0.6;
  }
  function meant(text, how, now) {
    var set = read(listensFile).trim(), bars = how ? how.bars : null;
    if (set === 'always' || bars === null || how.named) return true;
    if (set === 'name') return false;
    if (leftOut.at && now - leftOut.at < 20000 && alike(text, leftOut.text)) return true;
    var asks = exists(dir + '/watching') && /^(?:(?:okay|ok|offhand)[ ,]+)*(?:stop|cancel|never ?mind)[ .!]*$/i.test(text) ? 2 : asksFor(text), enough = near(); // "stop" ends what it watches for, see lib/watching.zsh
    if (asks === 3) return true;
    if (inTalk(now)) return asks > 0 || bars >= enough;
    if (asks === 2 && bars >= enough || asks === 1 && bars >= loud()) return true;
    // Neither a request nor a question, but short and right in front of the Mac: the AI decides. Not while people are talking there: then it has just said no twice.
    return usual() > 0 && bars >= loud() && text.split(/\s+/).length <= 20 && !(refusals > 1 && now - refusedAt < CONVERSATION * 2 / 3);
  }
  // An answer to its question may approve something, "always" even for good. So it has to be yours: about as loud as you usually are, or with the name. With "/listen
  // name", only with the name. (Until 27 December 2026, any "yes" in the room counted. "Stop" always does: that never comes through here.)
  // A quiet yes counts when you say it again: nobody should have to shout. But not "always", because that is for good.
  var quietYes = 0;
  function mayAnswer(text, how, now) {
    var set = read(listensFile).trim();
    if (set === 'always' || !how || how.named) return true;
    if (set === 'name') return false;
    if (how.bars >= near()) return true;
    var again = now - quietYes < 10000; quietYes = now;
    return again && !/\b(?:always|every ?time|for good|forever|from now on|(?:never|don.?t|do not|stop) ask)/i.test(text);
  }
  function leaveOut(text, how, now) {
    log('hands-free: not sent, ' + text.length + ' characters that don\u2019t seem to be for Offhand, ' + how.bars + ' bars');
    leftOut = { text: text, at: now };
    if (how.bars >= near()) { talk.hint = 'Was that for me? Say it again.'; talk.hintUntil = now + 4000; }   // the TV in the background brings up nothing at all
  }
  function itCounts(text, how, now) { hushVoice(); if (voice && speaks() && asksFor(text) < 3) order('sound'); if (!working()) heardBefore = heardAt; talked(now); leftOut.at = 0; latest = how && how.bars && (how.named || asksFor(text) > 1) ? how.bars : null; }
  function taskIsOver(now) { // was it really for Offhand? Then the conversation goes on, and it knows a little better how loud you are
    if (exists(notForMe)) { remove(notForMe); refusals = now - refusedAt < CONVERSATION * 2 ? refusals + 1 : 1; refusedAt = now; talked(refusals > 1 ? 0 : Math.max(heardBefore, now - CONVERSATION * 2 / 3)); }   // at least 30 seconds to say it again
    else { refusals = 0; talked(now); if (latest) write(usualFile, loudness().concat(latest).slice(-30).join(' ') + '\n'); }
    latest = null;
  }
  // ---- Offhand's voice. lib/voice says its answers to what you have spoken, its questions, and what you want read out. It starts with hands-free mode and stays.
  var aloudFile = dir + '/aloud', speaksFile = stateDir + '/speaks', voice = null, voiceDead = 0, asked = '', wasBusy = false;
  function speaks() { return !/^off/.test(read(speaksFile)); }                       // /speak on|off|NAME
  function startVoice() {
    if (voice && voice.task.running) return true;
    if (Date.now() - voiceDead < (testing ? 1500 : 60000) || testing && !ENV.OFFHAND_SPEAKER) return false;
    var own = String($.NSProcessInfo.processInfo.arguments.objectAtIndex(3).js).replace(/[^\/]*$/, 'voice'), events = dir + '/voice-events';
    var task = $.NSTask.alloc.init, pipe = $.NSPipe.pipe, name = (/^on +(\S.*)/.exec(read(speaksFile).trim()) || [])[1];
    write(events, '');
    task.executableURL = $.NSURL.fileURLWithPath($(ENV.OFFHAND_SPEAKER || own)); task.arguments = $(name ? [name] : []);
    task.standardInput = pipe; task.standardOutput = $.NSFileHandle.fileHandleForWritingAtPath($(events));
    if (!task.launchAndReturnError(null)) { voiceDead = Date.now(); return false; }
    voice = { task: task, input: pipe.fileHandleForWriting, events: $.NSFileHandle.fileHandleForReadingAtPath($(events)), at: 0, on: 0, text: '', mode: '', endedAt: 0 };
    tell('ignore ' + Number(task.processIdentifier));
    return true;
  }
  function order(s) { try { voice.input.writeData($(s + '\n').dataUsingEncoding(UTF8)); } catch (e) {} }
  function forSpeech(s, most) { // plain words, without signs, and no more than anybody wants to listen to
    s = String(s).replace(/https?:\/\/(?:www\.)?([^\s\/]+)\S*/g, '$1').replace(/[\u201C\u201D"*_`#|<>\[\]]/g, '').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\uFE0F]/gu, '')
      .replace(/\s*\n+\s*/g, '. ').replace(/([.!?:])\s*\./g, '$1').replace(/\s+/g, ' ').trim();
    if (s.length <= most) return s;
    var cut = s.slice(0, most), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
    return end > most / 3 ? cut.slice(0, end + 1) : cut.replace(/\s\S*$/, '') + '.';
  }
  function sayAloud(text, mode) {
    text = forSpeech(text, mode === 'read' ? 8000 : 400);
    if (!/[\p{L}\p{N}]/u.test(text) || !startVoice()) return;
    voice.text = text; voice.mode = mode; voice.on++;
    order('say ' + text); log('voice: says ' + text.length + ' characters, ' + mode);
  }
  function hushVoice() { if (voice && voice.on) order('quiet'); }
  // The microphone may hear what Offhand itself is saying. Whatever is mostly made of those words isn't you.
  function itsOwnWords(text, now) {
    if (!voice || !voice.text || !voice.on && now - voice.endedAt > 1500) return false;
    function words(s) { return s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, '').split(' ').filter(Boolean); }
    var said = words(voice.text), heard = words(text);
    return heard.length > 0 && heard.filter(function (w) { return said.indexOf(w) >= 0; }).length / heard.length >= 0.5;
  }
  function useVoice(now, panic) {
    var busy = working();
    if (voice) {
      voice.events.seekToFileOffset(voice.at);
      var s = $.NSString.alloc.initWithDataEncoding(voice.events.readDataToEndOfFile, UTF8), lines = s.isNil() ? '' : s.js.slice(0, s.js.lastIndexOf('\n') + 1);
      voice.at += lines.length;                         // only plain letters come from there
      lines.split('\n').forEach(function (line) {
        if (line === 'begins') tell('speaking on');
        else if (line === 'ends') { voice.on = Math.max(0, voice.on - 1); voice.endedAt = now; if (!voice.on) tell('speaking off'); }
      });
      if (!voice.task.running) { voice = null; voiceDead = now; tell('speaking off'); log('voice: ended by itself'); }
    }
    // Esc, the stop corner, the next task, or you hold the key and talk: then it is quiet at once.
    if (panic || open || hand.escSince || busy && !wasBusy && voice && voice.mode !== 'read') hushVoice();
    wasBusy = busy;
    if (exists(aloudFile)) { // from lib/printer.js, the launcher or the AI's tool read_aloud: "answer" or "read", and then the text
      var what = read(aloudFile), i = what.indexOf('\n'), reading = voice && voice.on && voice.mode === 'read', tells = what.slice(0, i) === 'tell';
      if (tells && reading) return;                      // it waits until that is over
      remove(aloudFile);
      if (tells) { // something that you waited for has happened, see lib/watching.zsh. You may be somewhere else, so it rings, also without hands-free mode and over a film
        if (startVoice()) { order('bell'); log('voice: bell'); }
        if (speaks()) sayAloud(what.slice(i + 1), 'tell');
      } else if (what.slice(0, i) === 'read') sayAloud(what.slice(i + 1), 'read');
      else if (talk && talk.ready && speaks() && !talk.sound && !reading) sayAloud(what.slice(i + 1), 'answer');   // not over a film
    }
    var question = talk && talk.ready && busy ? openQuestion() : '';
    if (question !== asked) {
      asked = question;
      if (question && speaks()) sayAloud(question.split('\n').slice(1).join(' '), 'question');
      else if (!question && voice && voice.mode === 'question') hushVoice();
    }
  }
  function newEvents() {
    talk.events.seekToFileOffset(talk.at);
    var s = $.NSString.alloc.initWithDataEncoding(talk.events.readDataToEndOfFile, UTF8);
    if (s.isNil()) return [];                           // cut in the middle of a letter: the rest is there next time
    s = s.js.slice(0, s.js.lastIndexOf('\n') + 1);
    talk.at += Number($(s).lengthOfBytesUsingEncoding(UTF8));
    return s.split('\n').slice(0, -1);
  }
  function openQuestion() { return read(dir + '/question'); } // see lib/asking.zsh; '' if there is none
  function lookAtActions(now) { // the last thing the AI did, from its tools' log: DO, ASK, ANSWER …
    var about = FM.attributesOfItemAtPathError($(actionsFile), null), size = about.isNil() ? 0 : Number(about.fileSize);
    if (size === talk.size) return;
    var last = read(actionsFile).split('\n').map(function (l) { return (/^[0-9-]+T\S+ +(\w+)/.exec(l) || [])[1]; }).filter(Boolean).pop();
    if (talk.size >= 0) talk.didAt = now;
    talk.size = size; talk.did = last || '';
  }
  function quote(s) { return '\u201C' + (s.length > 70 ? '\u2026' + s.slice(-69).replace(/^\S*\s/, '') : s) + '\u201D'; } // the end of it
  function describe(now) {
    if (talk.offAt) return '\u{1F507} Switching the microphone off\u2026';
    if (!talk.ready) return talk.preparing ? '\u23F3 Getting hands-free mode ready. The first time, this takes a moment\u2026' : '\u23F3 Switching the microphone on\u2026';
    var words = talk.next.concat(talk.words || []).join(' ');
    if (talk.working && openQuestion()) return words ? '\u{1F3A4} ' + quote(words) : talk.askHint && now < talk.askUntil ? '\u2753 ' + talk.askHint : /^careful/.test(openQuestion()) ? '\u2753 Click the answer, or hold your talk key and say it'
      : read(listensFile).trim() === 'name' ? '\u2753 Begin your answer with \u201COffhand\u201D, or click' : '\u2753 Offhand is asking you something. Just say it'; // all but the last one are shown under the question, see lib/button.swift
    if (talk.working && talk.did === 'ASK') return '\u2753 Offhand is asking you something. Please click an answer.';
    if (talk.hint && now < talk.hintUntil && !words) return '\u{1F3A4} ' + talk.hint;
    if (talk.working) {
      var acting = /^(DO|DRY)$/.test(talk.did) && now - talk.didAt < 2500;
      return (acting ? '\u{1F5B1} Acting' : '\u{1F4AD} Thinking') + '  \u00b7  ' + (words ? (exists(takesFile) ? 'you: ' : 'next: ') + quote(words) : 'say \u201Cstop\u201D to stop');
    }
    if (talk.others) return '\u23F3 Another Offhand window is working. After that: ' + quote(words);
    if (words) return '\u{1F3A4} ' + quote(words);
    return '\u{1F3A4} Listening  \u00b7  ' + (talk.sound ? 'sound is playing, so begin with \u201COffhand\u201D' : '\u2318, turns it off');
  }
  // Its own microphone is off by then. But as long as it isn't certain that Dictation is off, too, don't say so.
  function proven(s) { return askedAt || watchUntil || micInUse() !== false ? s.replace(/The microphone is off( too)?/, 'Hands-free mode is off') : s; }
  function converse(now, panic) {
    var ended = !talk.task.running;                     // before reading, so that the last events aren't missed
    newEvents().forEach(function (line) {
      var event = line.split('\t')[0], text = line.slice(event.length + 1).trim();
      if (talk.offAt) return;                           // whatever it still hears no longer counts
      if (event === 'preparing') talk.preparing = true;
      else if (event === 'ready') { talk.ready = true; if (speaks()) startVoice(); if (voice) tell('ignore ' + Number(voice.task.processIdentifier)); capture('on'); log('hands-free: listening after ' + (now - talk.since) + ' ms'); }
      else if (event === 'mic') log('hands-free: microphone: ' + text);
      else if (event === 'loud') log('hands-free: loudness ' + text + ', needs ' + noiseLevel());
      else if (event === 'how') talk.how = { bars: parseInt(text, 10), named: / named$/.test(text) };
      else if (event === 'words') {
        var own = itsOwnWords(text, now), yours = !own && meant(text, talk.how, now);
        talk.words = own ? '' : yours || inTalk(now) ? text : ''; talk.early = ''; talk.yours = yours;
        if (yours && voice && voice.on && / /.test(text.trim())) hushVoice();   // you talk, so it stops talking
      }
      else if (event === 'early') talk.early = !itsOwnWords(text, now) && meant(text, talk.how, now) ? text : '';
      else if (event === 'dropped') {
        talk.words = talk.early = ''; talk.how = null; log('hands-free: not sent, ' + text);
        // Your words were on the sign and would just vanish. For the other reasons, the sign already says what to do.
        var quiet = /too quiet: (\d+)/.exec(text);     // short, because the family in the background can bring it up again and again
        talk.hint = quiet ? 'Too quiet, so ignored (' + quiet[1] + ' of 15, needs ' + noiseLevel() + ')' : /unclear/.test(text) ? 'I didn\u2019t catch that. Please say it again.' : /five minutes/.test(text) ? 'That was too long without a pause, so it wasn\u2019t sent.' : '';
        talk.hintUntil = quiet && !inTalk(now) ? 0 : now + 4000;
      }
      else if (event === 'sound') talk.sound = text === 'on';
      else if (event === 'problem' && /^No sound comes/.test(text) && lidClosed()) { waitsForLid = true; lidAt = now; stopTalk('the MacBook is closed', '\u{1F507} The MacBook was closed, so the microphone is off.'); }
      else if (event === 'problem') { canTalk = false; stopTalk("problem: " + text, "\u26A0\uFE0F " + text + " For now, \u2318, opens the box to talk."); }
      else if (event === 'stop') {
        talk.words = talk.early = ''; talk.next = []; talk.how = null;
        if (voice && voice.on) { hushVoice(); if (!working()) { noteHalt('you said "stop" to its voice'); log('hands-free: stop, for its voice'); return; } }
        if (working()) { noteHalt('you said "stop"'); write(outFile, 'stop'); } // the launcher stops the task at once
        else halt('you said "stop"');                   // it may be just about to start one
        log('hands-free: stop');
      } else if (event === 'prompt') {
        var how = talk.how; talk.words = talk.early = ''; talk.how = null;
        var answers = working() && /^(check|own)\t/.test(openQuestion()) && /^(?:(?:um+|uh+|okay|oh|well)[ ,.]+)*(?:yes|yeah|yep|sure|no|nope|always|just|once|only|okay|ok|do|don.t|go ahead|never|the |number |\d|both|all|none|left|right)/i.test(text);
        if (text && itsOwnWords(text, now)) { log('hands-free: not sent, its own voice'); return; }
        if (text && voice && (voice.on || now - voice.endedAt < 2500) && /^(?:(?:okay|ok|please|just)[ ,]+)*(?:be |keep )?(?:quiet|silent|enough|hush|shut up|stop talking|that.s enough)(?:[ ,]+(?:please|now|for now|offhand))*[ .!]*$/i.test(text)) { hushVoice(); noteHalt('you said "quiet"'); return; }
        if (text && answers && !mayAnswer(text, how, now)) {
          log('hands-free: not taken as an answer, ' + how.bars + ' bars');
          talk.askHint = read(listensFile).trim() === 'name' ? 'Begin your answer with \u201COffhand\u201D, or click.' : 'Was that you? Say it again, or click.'; talk.askUntil = now + 6000; return;
        }
        if (text && !answers && !meant(text, how, now)) { leaveOut(text, how, now); return; }
        if (text && !working() && asksFor(text) === 3) {   // "Hello?" You aren't sure whether it hears you, so there is no need to ask the AI
          itCounts(text, how, now); talk.hint = 'I\u2019m listening. What can I do?'; talk.hintUntil = now + 4000; if (speaks() && !talk.sound) sayAloud('I\u2019m listening.', 'answer'); log('hands-free: called'); return;
        }
        saidAt = now; haltUntil = 0;                      // said after the last stop, so that doesn't mean this
        // An answer to a dialog may approve something risky. A voice in the background must not do that.
        // The question that Offhand waits with now may be answered like this, as long as it isn't about money or security.
        if (working() && /^(check|own)\t/.test(openQuestion())) { if (text) { hushVoice(); write(outFile, text); log('hands-free: an answer of ' + text.length + ' characters'); } }
        else if (working() && (talk.did === 'ASK' || openQuestion())) log('hands-free: not sent, a question is open');
        else if (text) { itCounts(text, how, now); talk.next.push(text); log('hands-free: heard ' + text.length + ' characters'); }
      }
    });
    if (talk.offAt || ended) {
      if (!ended) {
        if (now - talk.offAt > 1000) $.kill(Number(talk.task.processIdentifier), now - talk.offAt > 2000 ? 9 : 15);
      } else {
        if (!talk.offAt) { canTalk = talk.ready && ++crashes < 3; log('hands-free: ears ended by themselves'); }
        signNote(proven(talk.note || (talk.offAt ? '\u{1F507} The microphone is off.' : '\u26A0\uFE0F Hands-free mode stopped working. The microphone is off.'
          + (canTalk ? ' Press \u2318, to try again.' : ''))), talk.offAt && canTalk ? 0 : 8000);
        log('hands-free: the microphone is off' + (talk.offAt ? ' after ' + (now - talk.offAt) + ' ms' : ''));
        remove(dir + '/ears'); capture('');
        talk = null;
      }
      return;
    }
    if (panic) { stopTalk(panic, '\u25A0 Stopped. The microphone is off too.'); return; }
    var busy = working(), stopped = exists(stopFile);
    if (busy !== talk.working) { talk.working = busy; tell('working ' + (busy ? 'on' : 'off')); if (!busy) taskIsOver(now); }
    lookAtActions(now);
    if (!stopped) talk.oldStop = false;
    else if (!talk.oldStop && !/^getting a fresh start/.test(read(stopFile))) { // that one is no stop, but a real one may take its place
      talk.oldStop = true;
      // The emergency stop ends everything: what you say in a fright must not start the next task.
      if (!/^((you|the user) said|paused after)/.test(read(stopFile))) { stopTalk('the task was stopped', '\u25A0 Stopped. The microphone is off too.'); return; }
    }
    var send = talk.next.length && !busy && !open && !exists(outFile);
    talk.others = send && otherWorking();               // two AIs must not use the mouse at the same time
    if (send && !talk.others) { write(outFile, talk.next.join(' ')); talk.next = []; saidAt = Date.now(); }
    if (talk.next.length && busy && !stopped && !open && exists(takesFile) && !exists(wordsFile) && !openQuestion() && talk.did !== 'ASK') {
      write(wordsFile, talk.next.join(' ')); talk.next = []; saidAt = Date.now(); log('hands-free: to the running task');
    }
    var pause = pauseLength();
    if (pause !== talk.pause) { talk.pause = pause; tell('pause ' + pause); }
    var level = noiseLevel();
    if (level !== talk.level) { talk.level = level; tell('level ' + level); }
  }
  function toggleTalk(typed) { // Cmd+Comma, a tap on 🎤, or /hands-free in the Offhand window
    if (!talk) { startTalk(); refusals = 0; talked(Date.now()); }   // you have just pressed it, so you want to say something
    else if (typed || Date.now() - talk.since > DOUBLE_MS) {
      halt('you switched hands-free mode off');         // off means everything
      stopTalk('switched off');
    }
  }

  // What you have said so far, for the launcher: it may already open what you have named (see "while you are still speaking" there).
  // Only while nothing is running, and gone as soon as you have finished.
  var speakingFile = dir + '/speaking', soFar = '';
  function share(s) { if (s === soFar) return; soFar = s; if (s) write(speakingFile, s + '\n'); else remove(speakingFile); }

  // And what will be sent if you say nothing more: the AI may think about it already (see "thinking while you pause" there). It goes only
  // after voice-task has come, so that the launcher never takes "sent" for "changed your mind".
  var earlyFile = dir + '/early', thought = '';
  function shareEarly(s) { if (s === thought) return; thought = s; if (s) write(earlyFile, s); else remove(earlyFile); }

  // ---- the loop

  if (useMic && !hasID) log('macOS gave this window no app ID, so Dictation may not hear anything in it');
  write(ownerFile, String(me));
  checkOwner();
  var checkedAt = Date.now(), withCommand = false;

  for (;;) {
    var hold = false, letGo = false, tap = false, press = false, release = false, typed = false, action = '', why = '', note = '';
    // Looking at the held keys is cheap, but waking up AppKit isn't. So while the box is closed, look at the keys more often.
    for (var i = 0; i < (open ? 1 : 3); i++) {
      if (!open) $.NSThread.sleepForTimeInterval(0.04);
      var change = checkHold();
      if (change) { hold = change === 'hold'; letGo = change === 'let go'; tap = change === 'tap'; break; }
    }
    for (var ev = nextEvent(open ? 0.03 : 0), n = 0; ev; ev = ++n < 40 ? nextEvent(0) : null) {
      var type = Number(ev.type), code = type === 10 ? Number(ev.keyCode) : -1, hot = type === 14 ? Number(ev.subtype) : 0;
      if (hot === 6) { press = true; withCommand = commandDown(); }              // a hot key went down
      else if (hot === 9) release = true;                                        // and was let go
      else if (!open) app.sendEvent(ev);
      else if (type === 12) continue;            // modifier keys by themselves: nothing Dictation should see
      else if (code === KEY.esc) action = 'cancel';
      else if (type === 10 && during && Date.now() - openedAt < 700) continue; // the AI's last key press
      else if (code === KEY.ret || code === KEY.enter) action = action || 'send';
      else if (type === 10 && how === 'hold' && !Number(ev.isARepeat)) { action = action || 'cancel'; why = 'another key was pressed'; }
      else app.sendEvent(ev);
    }
    if (exists(requestFile)) {
      var word = read(requestFile).trim();
      remove(requestFile);
      if (testing && /^(hold|shortcut|hold mic|tap mic|flicker|let go)$/.test(word)) {
        if (word === 'flicker') fake = { bits: 0, key: false, once: true, next: fake.bits };
        else fake = { bits: word === 'let go' ? 0 : HOLD_KEYS[/mic/.test(word) ? 1 : 0].down, key: word === 'shortcut', once: word === 'tap mic', next: 0 };
      } else if (word === 'press') { press = true; withCommand = false; } else if (word === 'release') release = true;
      else if (testing && word === 'esc') action = open ? 'cancel' : '';
      else if (testing && /^(hold esc|let go of esc)$/.test(word)) fakeEsc = word === 'hold esc';
      else if (testing && /^pointer /.test(word)) fakePointer = word.split(' ').slice(1).map(Number);
      else if (testing && /^say /.test(word)) box.view.insertTextReplacementRange($(word.slice(4)), box.view.selectedRange);
      // The button's menu says what it wants: "Stop Listening" must never switch anything on, whatever is listening just now, and however often it is chosen.
      else if (testing && word === 'pipe?') log('PIPE is ignored: ' + (Number($.signal(13, 1)) === 1));
      else if (word === 'talk off') {
        waitsForLid = false;
        hold = press = tap = typed = false;
        if (open) { action = 'cancel'; why = 'Stop Listening was chosen'; }
        if (talk && !talk.offAt) { halt('you switched hands-free mode off'); stopTalk('switched off'); }
      } else if (word === 'talk on') {
        if (!talk && !open) { if (canTalk) startTalk(); else signNote('\u26A0\uFE0F Hands-free mode isn\u2019t available in this window.'); }
      }
      else if (word === 'talk') { if (canTalk || talk) toggleTalk(true); else signNote('\u26A0\uFE0F Hands-free mode isn\u2019t available in this window.'); }
      else typed = true;
    }
    var now = Date.now();

    if (waitsForLid && !talk && !open && now - lidAt > 3000) {
      lidAt = now;
      if (!lidClosed()) { log('hands-free: the MacBook is open again'); startTalk(); }
    }

    if (!open) {
      if ((press || (tap && holdKey.single)) && (canTalk || talk)) { toggleTalk(); press = tap = false; }
      if (hold || press || typed) { start(hold ? 'hold' : press ? 'press' : 'typed'); hold = press = typed = false; }
      else if (tap && holdKey.single) message(keepHolding());
      else if (messageUntil && now > messageUntil) { messageUntil = 0; panel.orderOut($()); }
      if (!open && holdStillUntil && (!exists(outFile) || now > holdStillUntil)) { holdStillUntil = 0; remove(listeningFile); }
    }
    if (open) {
      if (hold) { how = 'hold'; if (mic === 'paused') mic = 'off'; again = false; } // opened some other way, but now held: listen again, and letting go sends
      if ((press || typed) && now - openedAt > DOUBLE_MS) action = action || 'send';
      if (release || (keyDown && ((withCommand && !commandDown()) || now - openedAt > 3000))) keyDown = false;
      if (letGo && how === 'hold' && !action) {
        if (useMic && !heard && !box.text().trim()) {
          action = 'cancel'; why = 'let go before it was listening';
          note = now - openedAt < 2500 ? keepHolding() : 'The microphone didn\u2019t start. Is Dictation on in System Settings \u2192 Keyboard?';
        } else { action = 'send'; why = 'let go'; }
      }
      // Only with the keyboard: otherwise Dictation would start in the app behind.
      var ready = !action && !keyDown && !(how === 'hold' && upSince) && now >= micAt && hasKeyboard();
      if (useMic && mic === 'off' && ready) startMic();
      var text = box.text();
      if (text !== lastText) { lastText = text; changedAt = now; box.layout(); }
      if (!action && now - shownAt > 100) {
        shownAt = now;
        checkMic();
        showState();
        if (!hasKeyboard() && now - openedAt > 400) {
          // Clicking elsewhere or switching apps cancels. But an app may also come to the front by itself, such as
          // one that the AI had just opened. While you hold the keys, or if the box has only just opened, take the
          // keyboard back then.
          var clickedAgo = $.CGEventSourceSecondsSinceLastEventType(0, 1) * 1000, openFor = now - openedAt;
          var clicked = clickedAgo < 1000 && clickedAgo < openFor; // a click before the box opened was the AI's
          var takeBack = how === 'hold' || (during ? openFor < 3000 : openFor < 1000 && frontPid() === frontApp);
          if (clicked || retakes >= 3 || !takeBack) {
            action = 'cancel'; why = 'the keyboard went to another window';
            if (!clicked && text.trim()) note = 'Not sent: another window took the keyboard.';
          } else { retakes++; frontApp = frontPid(); log('took the keyboard back'); takeKeyboard(); again = landed; } // that has ended Dictation, if it had started
        }
      }
      if (!action && now - changedAt > QUIET_MS) { action = 'cancel'; why = 'two quiet minutes'; }
      if (action) finish(action, why, note);
    }

    var panic = emergency(now);
    if (open && panic) {                                // while the box is open, Esc only closes that
      if (/^mouse/.test(panic)) {
        halt(panic);                                    // first the task: switching the microphone off may take a moment
        stopTalk(panic, '\u25A0 Stopped. The microphone is off too.');
        finish('cancel', panic);
      }
      panic = '';
    }
    if (!open && watchUntil) watchMic(now);
    if (talk) try { converse(now, panic); } catch (e) { // whatever goes wrong here: the microphone goes off, and the held keys still work
      log('hands-free: ' + e);
      var ears = talk.task;
      canTalk = false; talk = null;
      $.kill(Number(ears.processIdentifier), 9);
      for (var i = 0; ears.running && i < 40; i++) $.NSThread.sleepForTimeInterval(0.05);
      signNote(ears.running ? '\u26A0\uFE0F Hands-free mode stopped working, and the microphone may still be on. Look for the orange dot.'
        : proven('\u26A0\uFE0F Hands-free mode stopped working. The microphone is off.'), 8000);
    }
    try { useVoice(now, panic); } catch (e) { log('voice: ' + e); voice = null; voiceDead = now; }
    if (panic) halt(panic); else checkHalt();           // after converse(), which knows what you have just said
    setSign(open ? (quiet ? boxSign() : '') : now < noteUntil && (!talk || talk.offAt) ? noteText : talk ? describe(now) : '');

    var said = open ? box.text() : talk && !talk.offAt && !talk.next.length && talk.yours ? talk.words : ''; // on the sign you see all of them, but only yours may open anything
    share(said && !working() && !exists(outFile) ? (open ? 'box ' : 'free ') + said.replace(/\s+/g, ' ').trim() : '');
    shareEarly(!open && talk && !talk.offAt && !talk.next.length && !working() && !exists(outFile) ? talk.early : '');

    if (now - checkedAt > 1000) {
      checkedAt = now;
      if (!testing && signText && drawn === hasButton()) putSign(); // the button has come, or gone
      if (!exists(dir) || !alive(launcher)) {
        if (open) finish('cancel', 'Offhand closed');
        stopTalk('Offhand closed');
        for (var i = 0; talk && talk.task.running && i < 30; i++) {
          if (i === 20) $.kill(Number(talk.task.processIdentifier), 9);
          $.NSThread.sleepForTimeInterval(0.05);
        }
        talk = null;
        for (var giveUp = Date.now() + 80000; watchUntil && Date.now() < giveUp;) { watchMic(Date.now()); wait(100, function () { return false; }); } // not before the microphone is off
        share(''); shareEarly('');
        if (Number(read(listeningFile)) === me) remove(listeningFile);
        if (Number(read(ownerFile)) === me) remove(ownerFile);
        return;
      }
      checkOwner();
      if (!open && !watchUntil) adoptMic();
    }
  }
}
