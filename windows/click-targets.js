// click_targets: many things that look alike, one after another. Only on Windows. server.js puts this text behind click-when.js.
// The AI shows one of them. Where the next one is, the helper finds out by itself (Learn and Find in helper.cs), and says what is there. Before each click, all is checked as
// for click_when, and one thing more: it has to be the same kind of thing as the first one. Where the first one is no button at all, a button that happens to look like it ends it.
function clickAlike(p, area, times, most, safeAt) {
  var until = Date.now() + most * 1000, pid = frontPid(), clicks = 0, why = '', size = askedSize(), pointer = mousePos(), t0 = 0, looks = 0, checks = [], r = null;
  function askedSize() { try { return fs.statSync(CFG.askedFile).size; } catch (e) { return -1; } }
  function pressable(is) { return ((is.chain || []).filter(function (e) { return isButton(e.role) || e.role === 'AXRow' || isField(e.role); })[0] || { role: '' }).role; }
  function whatIs(q, ms) { return ask({ do: 'watch', x: q.x, y: q.y, colour: '', ms: ms }).there || { error: 'no answer' }; }
  function tooLate() { return 'the time is over (' + most + ' seconds)'; }
  function trouble() {
    return checkStop() ? 'stop' : saidSomething() || askedSize() !== size ? ENDED.said : userIsBusy() || pushed() ? ENDED.user : '';
  }
  function wrong(is, q) { // right before each click. '' if it may be clicked
    var no = Date.now() > until ? tooLate() : trouble();
    if (no) return no;
    if (frontPid() !== pid) return ENDED.front;
    if (is.recent && !clear(is, target)) is = whatIs(q, 250); // see clear() in click-when.js
    if (is.error || !is.pid) return 'it isn\'t certain what is there now';
    if (is.pid !== pid) return ENDED.front;
    if (pressable(is) !== kind) return 'what looks like it there is something else';
    atClick = is;
    try { return safeAt(q); } finally { atClick = null; }
  }
  function pushed() { var at = mousePos(); return Math.abs(at.x - pointer.x) + Math.abs(at.y - pointer.y) > 4; } // is the pointer somewhere else than where it was put? Then you have moved it
  function yours() { return checkStop() ? 'stop' : ENDED.user; } // you have moved the mouse. Into the top-left corner? That is more than "I need it": it stops everything
  function press(q) { // the pointer is put somewhere else many times a second. So at each step, the helper looks whether it is still where it was, see `itWas` in hands.js
    var down = false;
    wasPushed = false;
    try {
      itWas = pointer; moveTo(q); if (wasPushed) return yours();
      itWas = pointer = q; delay(0.008);
      try { mouse(EV.ldown, q, 0, 1); down = !wasPushed; if (down) delay(0.02); } finally { if (down) mouse(EV.lup, q, 0, 1); }
    } finally { itWas = null; }
    if (down) clicks++;
    return wasPushed ? yours() : '';
  }
  var l = ask({ do: 'watch', like: 'learn', x: Math.round(p.x), y: Math.round(p.y), area: area });
  if (l.error) throw new Error('Nothing was clicked: ' + l.error + '. Give the middle of one of them, and an area with all of them in it, or use click.');
  try {
    var q = { x: l.x, y: l.y }, is = whatIs(q, 2000), kind = pressable(is);
    for (t0 = Date.now(); ;) {
      if ((why = wrong(is, q) || press(q)) || clicks === times) break;
      r = ask({ do: 'watch', like: 'find', real: !!kind, x: Math.round(q.x), y: Math.round(q.y), ms: Math.max(0, Math.min(4000, until - Date.now())), pid: pid, share: CFG.share && !CFG.instant, keys: !ignoreKey, stop: CFG.stopFile, asked: CFG.askedFile, size: size });
      if (r.error) throw new Error('It was clicked ' + clicks + ' times, and then the screen couldn\'t be watched any more (' + r.error + ').');
      looks += r.looks || 0;
      if (r.why === 'corner') requestStop('mouse moved to the top-left corner');
      if (r.why !== 'seen') { why = trouble() || ENDED[r.why] || (Date.now() >= until ? tooLate() : r.why === 'same' ? 'the last one still looks the same after the click, and no other one is there' : 'no more of them came'); break; }
      checks.push(r.check); q = { x: r.x, y: r.y }; is = r.there;
    }
  } finally { ask({ do: 'watch', like: 'end', x: 0, y: 0 }); atClick = null; }
  var each = clicks > 1 ? Math.round((Date.now() - t0) / clicks) : 0;
  checks.sort(function (a, b) { return a - b; });
  log('ALIKE ' + clicks + ' of ' + times + ', ' + l.w + 'x' + l.h + ' pixels large, ' + l.all + ' of them at first' +
    (each ? ', ' + each + ' ms each, ' + looks + ' looks, asking what is there: ' + (checks[checks.length >> 1] || 0) + ' ms, at most ' + (checks[checks.length - 1] || 0) : '') + (why ? ', ended: ' + why : ''));
  return { clicks: clicks, why: why, each: each };
}

TOOLS.push({
  name: 'click_targets',
  description: 'Click things that look alike, one after another, as soon as each is there, without you: many times faster than one click after the other. For work with many clicks in different places: many equal boxes to tick, or many entries with the same button. ' +
    'Look first. Then give x, y and target of one that is there now: it is clicked first, and all that look just like it are clicked after it. ' +
    'area: where they are (the list, the form), in pixels of the screenshot; left out, the whole window. It ends after `times` clicks, or if no new one comes for 4 seconds. Not for anything that buys, sends or deletes.',
  inputSchema: { type: 'object', properties: {
    x: XY.x, y: XY.y, target: { type: 'string', description: 'what they are, in the words on the screen, such as "box in front of each name"' },
    times: { type: 'integer', minimum: 1, maximum: 100, description: 'how many in all' },
    area: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } }, required: ['x', 'y', 'width', 'height'] },
    seconds: { type: 'number', description: 'how long in all, at most 60 (the usual)' }
  }, required: ['x', 'y', 'target', 'times'] },
  run: function (a) {
    target = String(a.target || '').trim();
    if (!target) throw new Error('Nothing was clicked: say with target what they are.');
    if (!CFG.elements) throw new Error('Nothing was clicked: this needs to know what is there, and that doesn\'t work just now. Use click.');
    var times = clamp(Math.round(Number(a.times) || 1), 1, 100), most = clamp(Number(a.seconds) || 60, 1, 60), p = aim(a.x, a.y), i = shotSize(), s = screen(), box = a.area;
    var w = ask({ do: 'front' }).at || [0, 0, s.w, s.h], l = w[0], t = w[1], r = w[0] + w[2], b = w[1] + w[3]; // never outside of the window in front
    if (box) {
      l = Math.max(l, num(box.x, 'area.x') * s.w / i.w); r = Math.min(r, (box.x + num(box.width, 'area.width')) * s.w / i.w);
      t = Math.max(t, num(box.y, 'area.y') * s.h / i.h); b = Math.min(b, (box.y + num(box.height, 'area.height')) * s.h / i.h);
    }
    l = Math.max(0, Math.round(l)); t = Math.max(0, Math.round(t)); r = Math.min(s.w, Math.round(r)); b = Math.min(s.h, Math.round(b));
    if (!(p.x >= l && p.y >= t && p.x < r && p.y < b)) throw new Error('Nothing was clicked: x and y have to be inside of the area, and in the window in front.');
    function riskAt(q) {
      var k = clickRisk(q, target, 'left');
      return k && !k.refuse ? { refuse: k.nameless ? 'Nothing was clicked: that says where it is, but not what it does. Say it in target, such as "box in front of each name".' : 'Nothing was clicked, because this may be hard to undo (' + k.what + '). Look first, and use click.' } : k;
    }
    return act('click each \u201C' + short(target) + '\u201D from (' + a.x + ', ' + a.y + ') on, up to ' + times + ' times', function () {
      var d = clickAlike(p, [l, t, r - l, b - t], times, most, function (q) { return riskAt(q) ? 'what is there now may be hard to undo' : ''; });
      checkpoint();
      if (d.clicks < times) refused = true;
      return { said: (d.clicks === times ? 'Done: clicked ' + d.clicks + ' of them' : 'Clicked ' + d.clicks + ' of at most ' + times + '. It ended because ' + d.why) + (d.each ? '. Each took ' + d.each + ' ms on average.' : '.') };
    }, 'click', ' on each "' + short(target) + '"', function () { return riskAt(p); }, { points: [p], asks: function () { return [['at', 0, p.x, p.y]]; } });
  }
});
