// While a step is watched until the screen holds still, Claude's picture is made already. windows/server.js puts this text behind hands.js. How long is watched, and what ends it, isn't
// touched: that is settle() and settlePage() in lib/mac-mcp.js, and what hands.js adds for a browser that is still loading. But after that, another 50 ms went by before the picture was made
// smaller (30 December 2026). Now the helper begins with it at the first look that shows nothing new, on another core, mostly in the pause between two looks (Ahead() in helper.cs). It only counts if the last
// look is the same to the last dot. If anything has moved since, or just a cursor has blinked, the picture is made afterwards, as before.
// What was tried and left out, because then a change was missed that was noticed before: looks that are closer together, so that it ends right when the time is over (something that came 0.35
// seconds after a click), and asking the browser before the time is over and not after it (a page that only began to load then).
var watched = null;                                    // only while it watches: the look since which nothing has moved, and whether a picture is being made of it
function ahead() { if (!kept || chained || planning === 'between' || expecting) return; var s = shotSize(); ask({ do: 'ahead', id: kept.file, w: s.w, h: s.h }); }   // no picture follows after a part of a step
var glanceOnly = glance; glance = function (withPointer, keep) {
  var look = glanceOnly(withPointer, keep); if (!watched || !keep) return look;
  if (!look || !watched.look || changes(watched.look, look).length >= 4) watched = { look: look }; else if (!watched.made) { watched.made = true; ahead(); }
  return look;
};
function andAhead(wait) { return function (a, b) { if (watched || !feeding()) return wait(a, b); watched = {}; try { return wait(a, b); } finally { watched = null; } }; }
settle = andAhead(settle); settlePage = andAhead(settlePage);
