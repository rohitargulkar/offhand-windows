// Builds windows/helper.cs once for each version of it, with the compiler that comes with Windows. Returns the path of the program.
// The hand is built together with app.cs into one program, because a second one would only take memory. offhand.ico is its icon, drawn by itself: Offhand.exe --icon windows/offhand.ico
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { spawnSync } = require('child_process');
const NET = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319'), META = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WinMetadata');

// what: 'helper', 'key' (windows/key.cs), 'mic' (windows/mic.cs), 'voice' (windows/voice.cs) or 'button' (windows/button.cs). test: a file that is built together with it, and whose class Test begins instead
function build(what, state, test) {
  const sources = [path.join(__dirname, what + '.cs')].concat(what === 'button' ? path.join(__dirname, 'app.cs') : [], test || []), icon = what === 'button' && path.join(__dirname, 'offhand.ico'), text = Buffer.concat(sources.concat(icon && fs.existsSync(icon) ? icon : []).map(f => fs.readFileSync(f))), dir = path.join(state || path.join(os.homedir(), '.offhand'), 'programs');
  const exe = path.join(dir, 'offhand-' + what + (test ? '-test-' : '-') + crypto.createHash('sha256').update(text).digest('hex').slice(0, 12) + '.exe');
  if (fs.existsSync(exe)) return exe;
  if (!fs.existsSync(path.join(NET, 'csc.exe'))) throw new Error('The compiler of the .NET Framework isn\'t there: ' + NET);
  fs.mkdirSync(dir, { recursive: true });
  const refs = ['System.dll', 'System.Core.dll', 'System.Drawing.dll', 'System.Windows.Forms.dll', 'System.Web.Extensions.dll', 'Microsoft.CSharp.dll', 'System.Runtime.dll', 'System.Threading.Tasks.dll', 'System.Runtime.InteropServices.WindowsRuntime.dll', 'System.Runtime.WindowsRuntime.dll'].map(f => path.join(NET, f))
    .concat(['WindowsBase.dll', 'UIAutomationClient.dll', 'UIAutomationTypes.dll', 'System.Speech.dll'].concat(what === 'button' || test ? ['PresentationCore.dll', 'PresentationFramework.dll'] : [], test ? ['UIAutomationProvider.dll'] : []).map(f => path.join(NET, 'WPF', f)))
    .concat(what === 'button' || test ? [path.join(NET, 'System.Xaml.dll')] : [], what === 'button' ? [] : ['Windows.Foundation.winmd', 'Windows.Media.winmd', 'Windows.Graphics.winmd', 'Windows.Globalization.winmd', 'Windows.Storage.winmd'].map(f => path.join(META, f)));
  const half = exe + '.' + process.pid + '.exe';
  const r = spawnSync(path.join(NET, 'csc.exe'), ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warn:1', '/out:' + half].concat(refs.map(f => '/r:' + f), test ? '/main:Test' : [], icon && fs.existsSync(icon) ? '/win32icon:' + icon : [], sources), { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error('The ' + what + ' program could not be built:\n' + (r.stdout || '') + (r.stderr || ''));
  try { fs.renameSync(half, exe); } catch (e) { if (!fs.existsSync(exe)) throw e; fs.unlinkSync(half); }   // another window was quicker
  return exe;
}
const helper = (state, test) => build('helper', state, test), key = state => build('key', state), mic = state => build('mic', state), voice = state => build('voice', state), button = state => build('button', state);
module.exports = { helper, key, mic, voice, button };
if (require.main === module) { const t = Date.now(); if (process.argv[2] === '--key') console.log(key(process.argv[3])); else if (process.argv[2] === '--mic') console.log(mic(process.argv[3])); else if (process.argv[2] === '--voice') console.log(voice(process.argv[3])); else if (process.argv[2] === '--button') console.log(button(process.argv[3])); else console.log(helper(process.argv[2]) + '\n' + button(process.argv[2]) + '  (' + (Date.now() - t) + ' ms)'); }
