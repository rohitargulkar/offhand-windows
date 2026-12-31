// Is Offhand's thinking part the same here as on the Mac? Runs its checks in plain Node, on any computer:  node windows/brain-test.js [PART...]
// The checks are those of test/mcp-smoke.sh. They work on a pretend computer: nothing is clicked, typed, opened or looked at.
'use strict';
require('./test/values.js');
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..'), EXPECTED = 492;
const PARTS = ['actions', 'stops', 'speaking', 'safety', 'names', 'own_words', 'sharing', 'words', 'elements', 'settle', 'unseen', 'done', 'place', 'steps', 'questions', 'asking', 'review', 'reading', 'keep_watch'];
const NEEDS_NAMES = ['reading', 'keep_watch'];   // these parts expect the helper that knows the names of buttons
const text = file => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');

// Stands in for the bridge to macOS, `$` and `ObjC`: only what is needed for texts, files and settings. Everything else is refused.
function bridge() {
  const nil = { isNil: () => true, js: undefined };
  const words = s => { s = String(s); return { js: s, isNil: () => false, toString: () => s, length: s.length, dataUsingEncoding: () => bytes(Buffer.from(s, 'utf8')) }; };
  const bytes = b => ({ buffer: b, isNil: () => false, length: b.length, base64EncodedStringWithOptions: () => words(b.toString('base64')) });
  const event = (type, p, more) => Object.assign({ type, p, flags: 0, fields: {} }, more);
  const there = {
    NSUTF8StringEncoding: 4, NSPasteboardTypeString: 'text', NSTemporaryDirectory: words('/tmp/'),
    NSString: { alloc: { initWithDataEncoding: d => words(d.buffer.toString('utf8')) }, stringWithContentsOfFileEncodingError: p => { try { return words(fs.readFileSync(p.js, 'utf8').replace(/\r\n/g, '\n')); } catch (e) { return nil; } } },
    NSFileHandle: { fileHandleWithStandardOutput: { writeData: d => fs.writeSync(1, d.buffer) } },
    NSProcessInfo: { processInfo: { environment: { objectForKey: k => { const v = process.env[k && k.js || k]; return v === undefined ? nil : words(v); }, js: process.env }, processIdentifier: process.pid } },
    CGEventCreateMouseEvent: (s, type, p, button) => event(type, { x: p.x, y: p.y }, { button }),
    CGEventCreateKeyboardEvent: (s, code, down) => event(down ? 10 : 11, { x: 0, y: 0 }, { code }),
    CGEventCreateScrollWheelEvent2: () => event(22, { x: 0, y: 0 }),
    CGEventSetIntegerValueField: (e, k, v) => { e.fields[k] = v; }, CGEventGetIntegerValueField: (e, k) => e.fields[k] || 0,
    CGEventSetFlags: (e, v) => { e.flags = v; }, CGEventGetFlags: e => e.flags, CGEventGetType: e => e.type, CGEventGetLocation: e => e.p
  };
  globalThis.$ = new Proxy(function () {}, {
    get: (t, name) => { if (name in there) return there[name]; throw new Error('$.' + String(name) + ' is only there on a Mac'); },
    apply: (t, self, a) => a[0] === undefined || a[0] === null ? nil : typeof a[0] === 'string' ? words(a[0]) : a[0]
  });
  const plain = v => v && v.isNil && v.isNil() ? undefined : v && v.js !== undefined ? v.js : v;
  globalThis.ObjC = { import() {}, bindFunction() {}, unwrap: plain, deepUnwrap: plain, castRefToObject: v => v };
  globalThis.Ref = () => [0]; globalThis.delay = () => {}; globalThis.Application = () => { throw new Error('no apps here'); };
}

if (process.argv[2] === '--part') {
  bridge();
  const lines = text('test/mcp-smoke.sh').split('\n'), from = lines.indexOf('cat > "$WORK/mac.js" <<\'EOF\''), to = lines.indexOf('EOF', from);
  if (from < 0 || to < 0) throw new Error('the checks aren\'t where they were in test/mcp-smoke.sh');
  (0, eval)('(function () {' + lines.slice(from + 1, to).join('\n') + '\n;return run;})')()([process.argv[3], path.join(ROOT, 'lib', 'mac-mcp.js'), ROOT]);
} else {
  const wanted = process.argv.slice(2), parts = wanted.length ? wanted : PARTS;
  let ok = 0; const failed = [];
  Promise.all(parts.map(part => new Promise(done => {
    const env = Object.assign({}, process.env, { OFFHAND_STOP_FILE: '/make-believe/run/STOP', OFFHAND_LISTENING_FILE: '/make-believe/listening' });
    delete env.OFFHAND_ELEMENTS; if (NEEDS_NAMES.includes(part)) env.OFFHAND_ELEMENTS = '/make-believe/elements';
    const run = spawn(process.execPath, [__filename, '--part', part], { env, cwd: ROOT }); let out = '', err = '';
    run.stdout.on('data', d => { out += d; }); run.stderr.on('data', d => { err += d; });
    run.on('close', code => {
      const good = (out.match(/^ok /gm) || []).length, bad = out.split(/^(?=ok |FAIL )/m).filter(l => /^FAIL/.test(l));
      ok += good; if (code) bad.push('FAIL  ' + part + ' ended with an error: ' + err.slice(0, 300)); if (!good) bad.push('FAIL  ' + part + ': no checks');
      failed.push(...bad); console.log((bad.length ? 'FAIL  ' : 'ok    ') + part + ': ' + good + ' checks'); done();
    });
  }))).then(() => {
    if (!wanted.length && ok !== EXPECTED) failed.push('FAIL  ' + ok + ' checks, not ' + EXPECTED + '. If there are new ones, change EXPECTED.');
    failed.forEach(f => console.log(f.trimEnd())); console.log((failed.length ? 'FAIL: ' : 'PASS: ') + ok + ' checks'); process.exit(failed.length ? 1 : 0);
  });
}
