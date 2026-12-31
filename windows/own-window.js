// Offhand's own window, if it is an app and doesn't run in a terminal (app.cs). windows/server.js puts this text behind all the others.
// That window is in no picture that Claude gets, like the hand. So for Claude it isn't there: "in front" is what is behind it, a click goes to what is under it, and no key ever lands in it.
// In a terminal, the file "window" has the number of that window. Here it has 0: every window of that program is Offhand's own. If it is a terminal, nothing here does anything.
if (CFG.ownApp && readText(besideStop('window')).trim() === '0') (function () {
  var seesFront = frontWindow, wayOfHand = makeWay, actOn = act, named = appNamed;
  function inFront() { return ask({ do: 'front' }).pid === CFG.ownApp; }
  frontWindow = function () { var w = seesFront(); return bg || w.pid !== CFG.ownApp ? w : windowBehind(CFG.ownApp) || { app: 'File Explorer', pid: 0, title: '' }; }; // nothing behind it: the desktop
  // Before each step: if you have just typed something into Offhand's window, the one behind it comes to the front, or the keys would go to Offhand. holdStill(): not while you type there
  function giveWay() {
    if (bg || CFG.dryRun || !inFront()) return; if (!CFG.instant) holdStill(); if (!inFront()) return;
    var w = windowBehind(CFG.ownApp), i; if (w) { elements('front', w.pid); for (i = 0; i < 20 && inFront() && !checkStop(); i++) delay(0.03); }
    if (inFront()) { writeText(besideStop('own-aside'), ''); for (i = 0; i < 30 && inFront() && !checkStop(); i++) delay(0.03); } // there is only the desktop, or it didn't work: then it goes down into the taskbar
    if (inFront() && !stopped) throw new Error('Offhand\'s own window is in front and has the keyboard, so nothing was done. Call open_app for the app that you mean first.');
    if (w && shown && shown.pid === w.pid) shown.cursor = keyPlace(w.pid); log('FRONT ' + (w ? w.app : 'the desktop') + ', which was behind Offhand');
  }
  act = function (desc, perform, time) { if (!/^(app|page|quit)$/.test(time)) giveWay(); return actOn.apply(null, arguments); };
  // Is it right there, where a click has to go? Then it goes behind the others (Aside() in app.cs)
  makeWay = function (p) {
    wayOfHand(p); if (bg || CFG.dryRun || !exists(besideStop('own-window'))) return; var id = Number(readText(besideStop('own-window'))), x = Math.round(p.x), y = Math.round(p.y);
    for (var i = 0; i < 25; i++) { var u = ask({ do: 'under', x: x, y: y }); if (u.error || u.id !== id) return; if (!i) writeText(besideStop('own-aside'), x + ' ' + y); delay(0.03); }
    throw new Error('Offhand\'s own window lies right there and didn\'t go aside, so nothing was clicked. Ask the user to move it.');
  };
  appNamed = function (name) { var a = named(name); if (a.pid === CFG.ownApp) throw new Error('That is Offhand itself, the program that you work in. There is nothing to read there for you.'); return a; };
})();
