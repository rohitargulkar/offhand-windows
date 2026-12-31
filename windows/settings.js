// What differs from one person to the next. There is one code for everybody, and four things that each can have their own way:
//   mic         on: it listens from the start            off: only after you have switched the microphone on
//   first_look  on: a picture of the screen goes along with a task     off: only your words do, and Claude looks when it needs to
//   remote      auto: Remote Mode comes on by itself while somebody is connected with Moonlight     off: only through the menu
//   ask         less: what you ask for in plain words is your yes     more: before sending, deleting and the like, it asks all the same
// defaults.json has what counts at first. What you choose yourself is in settings.json in the state folder, and wins. Both are read each time that somebody asks, so a change counts at once, also
// for the tools (ask-more.js) and for the hand (Remote in button.cs, which reads both files by itself). OFFHAND_DEFAULTS is for tests: another file instead of defaults.json.
'use strict';
const fs = require('fs'), path = require('path'), { sleep } = require('./pipe.js');
const VALUES = { mic: ['on', 'off'], first_look: ['on', 'off'], remote: ['auto', 'off'], ask: ['less', 'more'] }, CAREFUL = { mic: 'off', first_look: 'off', remote: 'off', ask: 'more' };   // the careful ones count if a file is broken
const DEFAULTS = process.env.OFFHAND_DEFAULTS || path.join(__dirname, 'defaults.json'), own = state => path.join(state, 'settings.json');

function read(file) {                                      // {} if it isn't there. Somebody may be writing it at that very moment, then it is there again right after
  for (let i = 0; ; i++) try { const all = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')), good = {}; for (const k in VALUES) if (VALUES[k].includes(all[k])) good[k] = all[k]; else if (k in all) good[k] = CAREFUL[k]; return good; }
  catch (e) { if (e.code === 'ENOENT') return {}; if (i >= 5) return Object.assign({}, CAREFUL); sleep(4); }
}
const all = state => Object.assign({}, CAREFUL, read(DEFAULTS), state ? read(own(state)) : {}), get = (state, name) => all(state)[name];
const chosen = (state, name) => name in read(own(state));  // by yourself, and not just what counts at first
function set(state, name, value) {                         // true: it is written down
  const f = own(state), now = read(f), half = f + '.' + process.pid; if (now[name] === value) return true; now[name] = value;
  try { fs.writeFileSync(half, JSON.stringify(now, null, 1) + '\n'); } catch (e) { return false; }
  for (let i = 0; i < 40; i++) try { fs.renameSync(half, f); return true; } catch (e) { sleep(5); } try { fs.unlinkSync(half); } catch (e) {} return false;
}
// Something that is only said once, and never again: true the first time
function once(state, what) { const f = path.join(state, 'told-' + what); if (fs.existsSync(f)) return false; try { fs.writeFileSync(f, ''); } catch (e) {} return true; }

// ---- /settings
const NAMES = { mic: 'mic', look: 'first_look', remote: 'remote', ask: 'ask' }, SHORT = n => Object.keys(NAMES).find(k => NAMES[k] === n);
const SAYS = {
  mic: { on: 'Offhand listens as soon as it starts.', off: 'Offhand only listens after you have switched the microphone on.' },
  first_look: { on: 'A picture of your screen goes to Claude with each task, so it can begin sooner.', off: 'Only your words go to Claude at first, and it looks at your screen when it needs to.' },
  remote: { auto: 'Offhand can be seen and clicked from another device while Moonlight is connected.', off: 'Offhand can only be seen and clicked from another device after you have switched on Remote Mode in its menu.' },
  ask: { less: 'What you ask for in plain words is done without another question, except for paying.', more: 'Before many steps that send, delete, replace, install or lose something, Offhand asks you first, also if you have asked for them.' }
};
const line = (name, value) => (SHORT(name) + ' ' + value).padEnd(12) + SAYS[name][value], HELP = 'To change one:  ' + Object.entries(NAMES).map(([k, n]) => '/settings ' + k + ' ' + VALUES[n].join('|')).join('   ');
// What was typed: null if it isn't for here, otherwise {text: what to say, name, value: what to change}
function command(typed, state) {
  const m = /^\/settings?\b\s*(.*)$/i.exec(typed); if (!m) return null; const w = m[1].toLowerCase().replace(/[=:_]+/g, ' ').replace(/^first look\b/, 'look').replace(/^microphone\b/, 'mic').trim().split(/\s+/).filter(Boolean), name = NAMES[w[0]], now = all(state);
  if (!w.length) return { text: Object.keys(VALUES).map(n => line(n, now[n])).join('\n') + '\n' + HELP }; if (!name) return { text: 'There is no setting called \u201C' + w[0].slice(0, 30) + '\u201D. ' + HELP };
  if (w.length === 1) return { text: line(name, now[name]) + '\nThe other way:  /settings ' + w[0] + ' ' + VALUES[name].find(v => v !== now[name]) }; if (w.length > 2 || !VALUES[name].includes(w[1])) return { text: 'Like this:  ' + VALUES[name].map(v => '/settings ' + w[0] + ' ' + v).join('  or  ') };
  return { name, value: w[1], text: SAYS[name][w[1]] };
}
module.exports = { all, get, set, chosen, once, command, DEFAULTS, VALUES, CAREFUL };
