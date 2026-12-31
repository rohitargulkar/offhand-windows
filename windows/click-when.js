// The instant click, click_when. On the Mac, clickEach() in lib/mac-mcp.js looks each millisecond whether lib/screen has seen the colour. Here the helper waits by itself
// and answers once, together with what is there at that moment (Spot in helper.cs). All the rest is as in clickEach(): the order, the checks right before each click, and what
// they say. So what changes there has to change here. server.js puts this text behind hands.js.
var clickNow = TOOLS.filter(function (t) { return t.name === 'click_when'; })[0], runClickNow = clickNow.run;
clickNow.run = function (a) { target = String(a.target || ''); return runClickNow(a); };
quickLook = function (p) { return CFG.elements ? { ask: function (ms) { return ask({ do: 'watch', x: Math.round(p.x), y: Math.round(p.y), colour: '', ms: ms || 250 }).there || { error: 'no answer' }; }, end: function () {} } : null; };

var ENDED = { user: 'the user is using the computer', said: 'the user has just said something, and their words come next', front: 'another app is in front now', dark: 'the screen can\'t be seen just now', gone: 'the watching was ended', stop: 'stop', corner: 'stop' };
// Do the names alone say what a click there does? The words around it are from before the waiting (Names.Read in helper.cs). "Continue" may have become the last step of a
// payment since then. target: what the AI calls it. That is checked like a name, so it counts here, too.
var target = '';
function clear(is, target) {
  var chain = is.chain || [], names = chain.map(function (e) { return e.name; }).concat(target || '').map(clean).filter(Boolean);
  if (is.dialog || !names.length || names.some(function (n) { return VAGUE.test(n) || /\b(yes|no|continue|confirm|proceed|complete|finish|leave|discard)\b/.test(n); })) return false;
  return !chain.some(function (e) { return /^AX(CheckBox|Switch|PopUpButton|RadioButton)$/.test(e.role); }) || !/^system settings$/i.test(frontWindow().app); // a switch in the settings is judged by the words, too
}
clickEach = function (p, colour, times, first, most, safe, quick) {
  var until = Date.now() + most * 1000, clicks = 0, why = '', took = 0, pid = frontPid(), there = quick && quick.ask(2000), size = askedSize(), looks = []; // the first answer of all takes longer
  if (quick && (there.error || !there.pid)) quick = null; // an app that tells nothing: then only the app itself counts
  function askedSize() { try { return fs.statSync(CFG.askedFile).size; } catch (e) { return -1; } } // the launcher adds what the user says meanwhile
  function press() { var at; try { mouse(EV.ldown, p, 0, 1); at = Date.now(); delay(0.02); } finally { mouse(EV.lup, p, 0, 1); } return at; }
  function tooLate() { return 'it didn\'t happen within ' + most + ' seconds'; }
  function trouble() {
    var at = mousePos();
    return checkStop() ? 'stop' : saidSomething() || askedSize() !== size ? ENDED.said : userIsBusy() || Math.abs(at.x - p.x) + Math.abs(at.y - p.y) > 4 ? ENDED.user : '';
  }
  function wrong(is) { // right before each click: all that may have changed while it was waiting. '' if it may be clicked
    var no = Date.now() > until ? tooLate() : trouble();
    if (no) return no;
    if (frontPid() !== pid) return ENDED.front;
    if (!quick) return safe();
    if (is && is.recent && !clear(is, target)) is = null; // then the words around it decide, so they have to be those of this moment, even if that takes longer
    is = is || quick.ask();
    if (is.error || !is.pid) return 'it isn\'t certain what is there now';
    if (is.pid !== there.pid) return ENDED.front;
    atClick = is;
    try { return safe(); } finally { atClick = null; }
  }
  moveTo(p); delay(0.06);
  while (clicks < times && !why) {
    if (clicks || first) {
      if (clicks) pause(0.5);
      if ((why = wrong())) break;
      if (first) { press(); pause(0.15); }
    }
    var r = ask({ do: 'watch', x: Math.round(p.x), y: Math.round(p.y), colour: colour, ms: Math.max(0, until - Date.now()), pid: pid, share: CFG.share && !CFG.instant, keys: !ignoreKey, stop: CFG.stopFile, asked: CFG.askedFile, size: size }), t = Date.now();
    if (r.error) throw new Error('The screen can\'t be watched just now (' + r.error + '), so it wasn\'t clicked. Use wait and click.');
    looks.push(r.looks + ' looks, ' + r.each + ' ms each' + (r.why === 'seen' ? ', ' + r.check + ' ms to ask what is there' : ''));
    if (r.why === 'corner') requestStop('mouse moved to the top-left corner');
    if (r.why !== 'seen') why = trouble() || ENDED[r.why] || tooLate();
    else if (!(why = wrong(r.there))) { took = Math.max(took, Math.round(r.took + press() - t)); clicks++; }
  }
  log('WATCHED ' + looks.join('; '));
  return { clicks: clicks, why: why, took: took };
};
