// Gets what Offhand needs to understand speech: the model, a small one that notices voices, and the program that runs both. They are not part of Offhand, see THIRD-PARTY.md.
//   node speech.js [STATE_FOLDER]            gets what is missing. install.ps1 -Voice does this
//   node speech.js [STATE_FOLDER] --remove   takes all of it away again. install.ps1 -Voice -Remove
// speech-files.json says where each file comes from, how large it is, and its SHA-256. Those are the sums of files that work, and nothing with another sum is ever used.
// All of it goes into the folder "speech-new" first, and only once everything is there and right into "speech", where ears.js looks. So a half one never looks like a whole one. If this is stopped,
// the next time goes on where it was, also in the middle of a file. OFFHAND_SPEECH_FILES is for tests: another list.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), { spawnSync } = require('child_process');
const LIST = process.env.OFFHAND_SPEECH_FILES || path.join(__dirname, 'speech-files.json'), QUIET = Number(process.env.OFFHAND_SPEECH_QUIET) || 60000, SOON = Number(process.env.OFFHAND_SPEECH_SOON) || 500, TRIES = 5;   // ms without a single byte, and then until the next try, a little longer each time
const mb = n => n < 1e5 ? Math.max(1, Math.round(n / 1000)) + ' KB' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB', sleep = ms => new Promise(r => setTimeout(r, ms));
const inside = (dir, name) => { const f = path.resolve(dir, name); if (!f.startsWith(path.resolve(dir) + path.sep)) throw new Error('A file wants to go somewhere else: ' + name); return f; };

function sum(file, how) { return new Promise((yes, no) => { const h = crypto.createHash(how || 'sha256'); fs.createReadStream(file, { highWaterMark: 1 << 20 }).on('data', d => h.update(d)).on('error', no).on('end', () => yes(h)); }); }
const is = async (file, size, sha256) => { try { return fs.statSync(file).size === size && (await sum(file)).digest('hex') === sha256; } catch (e) { return false; } };

// One file. What is there already of it stays, and only the rest is asked for
async function get(from, to, size, right, tell) {
  const part = to + '.part'; fs.mkdirSync(path.dirname(to), { recursive: true });
  for (let again = 0, fresh = false, most = 0; ;) {
    let have = 0; try { have = fs.statSync(part).size; } catch (e) {} if (have > size) { fs.unlinkSync(part); have = 0; }
    if (have < size) try {
      const stop = new AbortController(); let timer = setTimeout(() => stop.abort(), QUIET), out = null;
      try {
        const r = await fetch(from, { headers: have ? { Range: 'bytes=' + have + '-', 'Accept-Encoding': 'identity' } : { 'Accept-Encoding': 'identity' }, signal: stop.signal }); if (!r.ok) throw Object.assign(new Error('the server says ' + r.status), { gone: r.status === 404 || r.status === 403 || r.status === 401 });
        if (have && r.status !== 206) have = 0;            // this one can't go on in the middle, so it begins anew
        out = fs.openSync(part, have ? 'a' : 'w'); for await (const d of r.body) { clearTimeout(timer); timer = setTimeout(() => stop.abort(), QUIET); if ((have += d.length) > size) throw new Error('it is larger than it should be'); for (let n = 0; n < d.length;) n += fs.writeSync(out, d, n); if (have > most + 65536) { most = have; again = 0; } tell(have); }
      } finally { clearTimeout(timer); if (out !== null) fs.closeSync(out); }
      if (have < size) throw new Error('the connection ended early');
    } catch (e) {
      if (e.code === 'ENOSPC') throw new Error('The disk is full.'); if (e.gone || ++again >= TRIES) throw new Error(path.basename(to) + ' could not be downloaded: ' + (e.name === 'AbortError' ? 'nothing came for ' + QUIET / 1000 + ' seconds' : e.cause && e.cause.code || e.message) + '.\nFrom: ' + from + '\nWhat is there already stays. Run the same command again, and it goes on from there.'); await sleep(Math.min(8000, SOON * 2 ** again)); continue;
    }
    if (await right(part)) { fs.renameSync(part, to); return; }
    fs.unlinkSync(part); if (fresh) throw new Error(path.basename(to) + ' is not the file that it should be (its SHA-256 is another one), so it was thrown away, and nothing of it is used.\nFrom: ' + from); fresh = true;   // once more from the beginning: an older half may have been broken
  }
}

// The packages of npm are .tgz. Their files are few and plain, so this reads them itself: no npm is needed, and no script of theirs ever runs
function unpack(tgz) {
  const b = zlib.gunzipSync(fs.readFileSync(tgz)), all = {}, text = (at, n) => { const s = b.subarray(at, at + n), end = s.indexOf(0); return s.subarray(0, end < 0 ? n : end).toString('utf8'); };
  for (let at = 0; at + 512 <= b.length && b[at];) { const size = parseInt(text(at + 124, 12).trim() || '0', 8), kind = String.fromCharCode(b[at + 156] || 48), before = text(at + 345, 155), name = (before ? before + '/' : '') + text(at, 100); if (kind === '0') all[name.replace(/^[^/]+\//, '')] = b.subarray(at + 512, at + 512 + size); at += 512 + Math.ceil(size / 512) * 512; }
  return all;
}

async function install(state, say) {
  const { files, packages } = JSON.parse(fs.readFileSync(LIST, 'utf8')), every = files.concat(packages), here = path.join(state, 'speech'), coming = path.join(state, 'speech-new'); if (process.arch !== 'x64') throw new Error('The speech program that Offhand uses is only there for PCs with an Intel or AMD processor (x64), and this Node is for ' + process.arch + '. Typing works.');
  const has = async (dir, f) => { if (!f.files) return is(inside(dir, f.to), f.size, f.sha256); for (const [n, s] of Object.entries(f.files)) try { if ((await sum(inside(inside(dir, f.to), n))).digest('hex') !== s) return false; } catch (e) { return false; } return true; };
  const missing = async () => { const l = []; for (const f of every) if (!await has(here, f)) l.push(f); return l; };
  let todo = await missing(); if (!todo.length) { say('Everything for speech is there already, and right.'); return check(here, files, say); }
  const all = todo.reduce((n, f) => n + f.size, 0), hosts = [...new Set(todo.map(f => new URL(f.from).host))]; let done = 0;
  say('For talking to Offhand, this gets a speech model and the program that runs it: ' + mb(all) + ' in all, once.\n  the model, NVIDIA Parakeet Unified (English), and the program: sherpa-onnx, with Silero VAD\n  from ' + hosts.join(', ') + '\n  into ' + here + '\nWhat you say is then understood on this computer, and no sound leaves it. Ctrl+C stops this, and the same command goes on later.');
  fs.mkdirSync(coming, { recursive: true }); try { const d = fs.statfsSync(coming), free = d.bavail * d.bsize, need = all * 1.1 + 6e7; if (free < need) throw Object.assign(new Error('There is not enough room on the disk: it needs ' + mb(need) + ', and ' + mb(free) + ' are free.'), { full: true }); } catch (e) { if (e.full) throw e; }
  for (const f of todo) {
    const to = inside(coming, f.to), name = path.basename(f.to); let shown = 0; const tell = have => { const p = Math.floor(10 * have / f.size) * 10; if (f.size > 2e7 && p > shown && p < 100) { shown = p; say('  ' + name + ': ' + p + ' %'); } };
    if (await has(coming, f)) ; else if (!f.files) await get(f.from, to, f.size, async part => (await sum(part)).digest('hex') === f.sha256, tell);
    else {
      const tgz = to + '.tgz'; if (!fs.existsSync(tgz) || 'sha512-' + (await sum(tgz, 'sha512')).digest('base64') !== f.integrity) await get(f.from, tgz, f.size, async part => 'sha512-' + (await sum(part, 'sha512')).digest('base64') === f.integrity, tell);
      const parts = unpack(tgz); for (const [n, s] of Object.entries(f.files)) { if (!parts[n] || crypto.createHash('sha256').update(parts[n]).digest('hex') !== s) throw new Error(name + ' has another ' + n + ' than it should, so nothing of it is used.'); const file = inside(to, n); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, parts[n]); } fs.unlinkSync(tgz);
    }
    done += f.size; say('  ' + name + ': there, and right (' + mb(done) + ' of ' + mb(all) + ')');
  }
  // From here on it takes a moment. silero_vad.onnx comes last: without that, ears.js says that nothing is there
  const move = todo.flatMap(f => f.files ? Object.keys(f.files).map(n => f.to + '/' + n) : [f.to]).sort((a, b) => (a === 'silero_vad.onnx') - (b === 'silero_vad.onnx'));
  try { for (const n of move) { const to = inside(here, n); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(inside(coming, n), to); } } catch (e) { if (!/^(EPERM|EBUSY|EACCES)$/.test(e.code)) throw e; throw new Error('Something is using the old speech files. Quit Offhand (right-click the hand), and run the same command again. Nothing has to be downloaded twice.'); }
  fs.rmSync(coming, { recursive: true, force: true }); todo = await missing(); if (todo.length) throw new Error('Something is still missing: ' + todo.map(f => f.to).join(', ')); return check(here, files, say);
}
// Does it really work here? A sentence out of a file that comes with the model. Nothing is heard, and the microphone stays off
function check(here, files, say) {
  const wav = files.find(f => /\.wav$/.test(f.to)); if (!wav) return; say('A try, with a sentence out of a file \u2026'); const r = spawnSync(process.execPath, [path.join(__dirname, 'ears.js'), path.join(here, wav.to)], { encoding: 'utf8', windowsHide: true, timeout: 120000, env: Object.assign({}, process.env, { OFFHAND_SPEECH: here }) });
  const words = (r.stdout || '').split('\n').filter(l => l[0] === '{').map(l => { try { return JSON.parse(l); } catch (e) { return {}; } }).filter(e => e.on === 'prompt').map(e => e.text).join(' '); if (!words) throw new Error('The files are all there and right, but the speech program doesn\u2019t run here' + ((r.stderr || '').trim() ? ': ' + r.stderr.trim().split('\n').find(l => /Error/.test(l)) : '.'));
  say('It understood: \u201C' + words + '\u201D');
}
function remove(state, say) {                              // renamed first: if anything in it is still used, Windows refuses that, and nothing is half gone
  const here = path.join(state, 'speech'), gone = here + '-gone', coming = here + '-new', there = [here, coming, gone].some(d => fs.existsSync(d)); fs.rmSync(gone, { recursive: true, force: true, maxRetries: 5 });
  if (fs.existsSync(here)) try { fs.renameSync(here, gone); } catch (e) { throw new Error('Something is using the speech files. Quit Offhand (right-click the hand), and run the same command again. Nothing has been taken away.'); }
  [gone, coming].forEach(d => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 })); say(there ? 'Taken away: ' + here : 'There are no speech files.');
}
module.exports = { install, remove, unpack, LIST };
if (require.main === module) (async () => {
  const a = process.argv.slice(2), state = path.resolve(a.find(x => !/^--/.test(x)) || process.env.OFFHAND_STATE || path.join(os.homedir(), '.offhand')); if (a.includes('--remove')) remove(state, console.log);
  else { await install(state, console.log); console.log(require('./settings.js').get(state, 'mic') === 'on' ? 'Ready. Offhand listens from its next start on.' : 'Ready. The microphone of Offhand is off until you switch it on: with Turn On in its window, or by typing /mic.'); }
})().catch(e => { console.error('\u2716 ' + e.message); process.exit(1); });
