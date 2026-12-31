// Asks windows/helper.cs something and waits for the answer. Everything in lib/mac-mcp.js happens one after the other, so this does, too: a pipe can be
// opened like a file, and then it takes well under a millisecond.
'use strict';
const fs = require('fs'), { spawn } = require('child_process');
const nap = new Int32Array(new SharedArrayBuffer(4));
function sleep(ms) { if (ms > 0) Atomics.wait(nap, 0, 0, ms); }

function connect(name, wait) {
  const at = '\\\\.\\pipe\\' + name; let fd = -1, rest = Buffer.alloc(0); const some = Buffer.alloc(1 << 20);
  function open(ms) { for (const t0 = Date.now(); ;) { try { fd = fs.openSync(at, 'r+'); return; } catch (e) { if (Date.now() - t0 > ms) throw new Error('Offhand\'s helper for Windows doesn\'t answer (' + e.code + ').'); sleep(15); } } }
  open(wait || 8000);
  function ask(question) {
    if (fd < 0) open(1500);
    try {
      const line = Buffer.from(JSON.stringify(question) + '\n'); for (let n = 0; n < line.length;) n += fs.writeSync(fd, line, n);
      const parts = [rest];
      for (let end = rest.indexOf(10); ;) {
        if (end >= 0) { const all = Buffer.concat(parts), cut = all.indexOf(10); rest = all.subarray(cut + 1); return JSON.parse(all.subarray(0, cut).toString('utf8')); }
        const n = fs.readSync(fd, some, 0, some.length, null); if (!n) throw new Error('it has ended'); const more = Buffer.from(some.subarray(0, n)); parts.push(more); end = more.indexOf(10);
      }
    } catch (e) { try { fs.closeSync(fd); } catch (x) {} fd = -1; rest = Buffer.alloc(0); return { error: 'no answer: ' + e.message }; }
  }
  ask.close = function () { try { if (fd >= 0) fs.closeSync(fd); } catch (e) {} fd = -1; };
  return ask;
}
// Starts the helper. It ends by itself when this process is gone.
function start(exe, more) {
  const name = 'offhand-' + process.pid + '-' + require('crypto').randomBytes(8).toString('hex');
  const child = spawn(exe, [name, String(process.pid)].concat(more || []), { stdio: 'ignore', windowsHide: true }); child.on('error', () => {}); child.unref();
  return { name, child };
}
module.exports = { connect, start, sleep };
