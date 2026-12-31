// "ask: more" (see settings.js): before these steps the user is asked, also if their own words ask for exactly that. windows/server.js puts this text behind who.js, inside the same function.
// With "less", nothing here does anything. A Yes "for good" for an app still counts, and so does a Yes to the AI's own question about this very step. Whatever isn't in this list, such as closing,
// opening, typing, scrolling and playing, asks no more than before. A plan ends before such a step by itself: act() in lib/mac-mcp.js only lets one through that needs no question.
(function () {
var FIRST = /^(?:send|delete|unsaved|over|change|agree)$/;
// The app's own "Are you sure?" right after such a Yes is about the same thing (sameStep in lib/mac-mcp.js)
function follows(r) { CFG.askMore = true; try { return sameStep(r) ? 'follows' : false; } finally { CFG.askMore = false; } }
var askedLess = askedFor; askedFor = function (r) { return (FIRST.test(r.kind) || r.kind === 'run' && r.danger) && WIN.setting('ask') === 'more' ? follows(r) : askedLess(r); }; // a dangerous command deletes or sends something, too
})();
