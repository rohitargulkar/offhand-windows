// Offhand's tools on Windows: the same program as on the Mac, lib/mac-mcp.js, with other eyes and hands.
//   node server.js --serve          the MCP server that Claude's program starts (the launcher gives the settings, OFFHAND_... , and the helper's OFFHAND_PIPE)
//   node server.js --do TOOL JSON   one action without the AI
//   node server.js --watch FILE PID what goes on after a task ("tell me when ..."), without the AI, see keep-watch.js and watching.js
// lib/mac-mcp.js isn't changed. It is read as text, and windows/hands.js (with still.js, unsaved.js, who.js, also-risky.js, ask-more.js, click-when.js, click-targets.js and keep-watch.js) is put behind it, so that it can replace the functions that ask macOS for
// something. Everything that decides stays: what is risky, is it still the same place, plans, waiting, "what you asked for is your Yes".
'use strict';
const fs = require('fs'), path = require('path');
const { translate, toTheAI } = require('./words.js');

// Stands in for the bridge to macOS while lib/mac-mcp.js is being read. Whatever hands.js has forgotten to replace says so, and does nothing.
function bridge(env) {
  const nil = { isNil: () => true, js: undefined }, words = s => ({ js: String(s), isNil: () => false, toString: () => String(s) });
  const there = {
    NSUTF8StringEncoding: 4, getppid: () => process.ppid, NSTemporaryDirectory: () => words(require('os').tmpdir().replace(/\\/g, '/')),
    NSFileManager: { defaultManager: { fileExistsAtPath: p => fs.existsSync(p.js) } }, NSFileHandle: { fileHandleWithStandardOutput: {} },
    NSProcessInfo: { processInfo: { environment: { objectForKey: k => { const v = env[k.js || k]; return v === undefined ? nil : words(v); } } } }
  };
  const $ = new Proxy(function () {}, {
    get: (t, name) => { if (name in there) return there[name]; throw new Error('This doesn\'t work on Windows yet ($.' + String(name) + ').'); },
    apply: (t, self, a) => a[0] === undefined || a[0] === null ? nil : words(a[0])
  });
  const plain = v => v && v.isNil && v.isNil() ? undefined : v && v.js !== undefined ? v.js : v;
  return { $, ObjC: { import() {}, bindFunction() {}, unwrap: plain, deepUnwrap: plain, castRefToObject: v => v } };
}

// ask: the connection to the helper. more: code for tests, which runs at the end inside of it all.
function load(ask, env, more) {
  more = fs.readFileSync(path.join(__dirname, 'own-window.js'), 'utf8').replace(/\r\n/g, '\n') + '\n' + (more || '');   // last, because it is about what all of them do
  const text = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'), b = bridge(env), { sleep } = require('./pipe.js');
  const code = translate(text('../lib/mac-mcp.js'), 'code') + '\n' + text('hands.js') + '\n' + text('still.js') + '\n' + text('unsaved.js') + '\n' + text('who.js') + '\n' + text('also-risky.js') + '\n' + text('ask-more.js') + '\n' + text('click-when.js') + '\n' + text('click-targets.js') + '\n' + text('keep-watch.js') + '\n' + (more || '') + '\n;return { run: run, handle: handle, callTool: callTool, TOOLS: TOOLS, CFG: CFG };';
  return new Function('$', 'ObjC', 'Application', 'delay', 'Ref', 'WIN', code)(b.$, b.ObjC, () => { throw new Error('This doesn\'t work on Windows.'); }, s => sleep(s * 1000), () => [], { ask, fs, path, env, sleep, toTheAI, translate, setting: name => require('./settings.js').get(env.OFFHAND_STATE, name) });
}

if (require.main === module) {
  const env = Object.assign({}, process.env, { HOME: require('os').homedir().replace(/\\/g, '/'), OFFHAND_ELEMENTS: process.env.OFFHAND_ELEMENTS === '' ? '' : 'windows' });
  let ask;
  if (env.OFFHAND_PIPE) ask = require('./pipe.js').connect(env.OFFHAND_PIPE);
  else { // --watch has a helper of its own, so that an app that answers slowly never holds up a task. It only starts once something has to be looked at: a reminder needs none
    const p = require('./pipe.js'), looks = process.argv[2] === '--watch', own = () => p.connect(p.start(require('./compile.js').helper(env.OFFHAND_STATE), looks ? ['looks'] : []).name); let there = looks ? null : own();
    ask = q => { if (!looks) return there(q); try { there = there || own(); const r = there(q); if (/^(no answer|too slow)/.test(r.error || '')) there = null; return r; } catch (e) { process.exit(1); } };   // if that helper is gone, the next question starts another one. If that can't be, the launcher begins anew
  }
  if (env.OFFHAND_STOP_FILE) env.OFFHAND_STOP_FILE = env.OFFHAND_STOP_FILE.replace(/\\/g, '/');
  const said = load(ask, env).run(process.argv.slice(2)); if (said) console.log(said);
  process.exit(0);
}
module.exports = { load };
