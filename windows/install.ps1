# Makes Offhand an app of this user: an entry in the Start menu (without a terminal, see app.cs), and the command `offhand` for a terminal. It changes nothing else and needs no administrator.
#   powershell -ExecutionPolicy Bypass -File windows\install.ps1            again after the folder has been moved
#   powershell -ExecutionPolicy Bypass -File windows\install.ps1 -Key       also Alt + the Copilot key, and that starts with Windows. If you have it already, it is always renewed
#   powershell -ExecutionPolicy Bypass -File windows\install.ps1 -NoKey     takes only the key away again
#   powershell -ExecutionPolicy Bypass -File windows\install.ps1 -Voice     also what it needs to understand speech: about 670 MB from the internet, once, see speech.js. If you stop it, the same goes on later
#   powershell -ExecutionPolicy Bypass -File windows\install.ps1 -Voice -Remove     takes only that away again
#   powershell -ExecutionPolicy Bypass -File windows\install.ps1 -Remove    ends Offhand and takes everything away again. Your settings and the speech model stay in .offhand
# -Into FOLDER is for tests: everything goes into that folder instead of the places of Windows, and nothing is started that could be seen.
param([switch]$Remove, [switch]$Key, [switch]$NoKey, [switch]$Voice, [string]$Into)
$ErrorActionPreference = 'Stop'
if ($Into) { $bin, $menu, $auto, $state = 'bin', 'menu', 'startup', '.offhand' | ForEach-Object { (New-Item -ItemType Directory -Force (Join-Path $Into $_)).FullName } }
else { $bin = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps'; $menu = [Environment]::GetFolderPath('Programs'); $auto = [Environment]::GetFolderPath('Startup'); $state = Join-Path $env:USERPROFILE '.offhand' }   # Windows looks for commands in the first one already, so the path needs no change
$cmd = Join-Path $bin 'offhand.cmd'; $link = Join-Path $menu 'Offhand.lnk'; $programs = Join-Path $state 'programs'; $app = Join-Path $programs 'Offhand.exe'; $where = Join-Path $state 'app'
$keyExe = Join-Path $programs 'offhand-key.exe'; $startup = Join-Path $auto 'Offhand key.lnk'
function Stop-Key { Get-Process offhand-key -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $keyExe } | Stop-Process -Force -Confirm:$false; Start-Sleep -Milliseconds 300 }
function Take-Away($files) { foreach ($f in $files) { if (Test-Path $f) { Remove-Item $f -Confirm:$false; "Taken away: $f" } } }
function Make-Link($file, $target, $words, $says) { $s = (New-Object -ComObject WScript.Shell).CreateShortcut($file); $s.TargetPath = $target; $s.Arguments = $words; $s.WorkingDirectory = $env:USERPROFILE; $s.Description = $says; $s.Save() }
function Find-Node {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'User') + ';' + [Environment]::GetEnvironmentVariable('Path', 'Machine')   # as a new window will have it
  $n = (Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1).Source; if ($n) { $n } elseif (Test-Path 'C:\Program Files\nodejs\node.exe') { 'C:\Program Files\nodejs\node.exe' } else { Write-Host 'Node is missing. First:  winget install OpenJS.NodeJS'; exit 1 }
}
if ($Remove -and $Voice) { & (Find-Node) (Join-Path $PSScriptRoot 'speech.js') $state --remove; exit $LASTEXITCODE }
if ($Remove -or $NoKey) { Stop-Key; Take-Away $startup, $keyExe }
if ($NoKey) { return }
if ($Remove) {
  if (Test-Path $app) { $env:OFFHAND_STATE = $state; try { Start-Process $app -ArgumentList '--quit' -Wait } catch { }; Start-Sleep -Milliseconds 300; Get-Process Offhand -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $app } | Stop-Process -Force -Confirm:$false }
  # Those in a terminal, too: each has a folder with the number of its process. If one has crashed, or you were signed out, there may still be words of yours in there
  Get-ChildItem $state -Directory -Filter 'run-*' -ErrorAction SilentlyContinue | ForEach-Object {
    $id = $_.Name.Substring(4); $p = if ($id -match '^\d+$') { Get-CimInstance Win32_Process -Filter "ProcessId = $id" }
    if ($p -and $p.Name -eq 'node.exe' -and $p.CommandLine -match 'offhand\.js') { Stop-Process -Id $id -Force -Confirm:$false -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 700; "Ended: Offhand in a terminal" }
    Remove-Item $_.FullName -Recurse -Force -Confirm:$false -ErrorAction SilentlyContinue
  }
  Take-Away $cmd, $link, (Join-Path $auto 'Offhand.lnk'), $app, $where; Take-Away ('window-place', 'app-crashes', 'app-blocked', 'conversation', 'again-app', 'again-window', 'again-last', 'guarded', 'app-mic' | ForEach-Object { Join-Path $state $_ }); Get-ChildItem $programs -Filter 'Offhand-*.old.exe' -ErrorAction SilentlyContinue | ForEach-Object { Take-Away $_.FullName }; return
}
$node = Find-Node
$js = Join-Path $PSScriptRoot 'offhand.js'; $compile = Join-Path $PSScriptRoot 'compile.js'
if ((Test-Path $cmd) -and -not (Select-String -Path $cmd -Pattern 'offhand.js' -Quiet)) { "There is already another $cmd, so nothing was changed."; exit 1 }
[IO.File]::WriteAllText($cmd, "@echo off`r`nchcp 65001 >nul`r`n`"$node`" `"$js`" %*`r`n")
& $node $compile $state | Out-Null; foreach ($what in '--mic', '--voice') { & $node $compile $what $state | Out-Null }
$built = & $node $compile --button $state; if (-not $built -or -not (Test-Path $built)) { 'The app could not be built.'; exit 1 }
# A program that is running can be renamed, but not overwritten. The one that runs takes the new one by itself at its next start
if ((Test-Path $app) -and (Get-FileHash $app).Hash -ne (Get-FileHash $built).Hash) { Rename-Item $app ('Offhand-' + [DateTimeOffset]::Now.ToUnixTimeMilliseconds() + '.old.exe') }
if (-not (Test-Path $app)) { Copy-Item $built $app }
[IO.File]::WriteAllText($where, "$node`n$js`n"); if (Test-Path (Join-Path $state 'app-blocked')) { Remove-Item (Join-Path $state 'app-blocked') -Confirm:$false }   # you want it, so it is tried once more
$starts = try { (Start-Process $app -ArgumentList '--check' -Wait -PassThru).ExitCode -eq 0 } catch { $false }
if ($starts) { Make-Link $link $app '' 'Tell this computer what to do'; 'Ready. Open Offhand from the Start menu. In a terminal, the command  offhand  works as before.' }
else { Make-Link $link $env:ComSpec "/k `"$cmd`"" 'Tell this computer what to do'; 'Windows does not let the app start. So the Start menu opens Offhand in a terminal, as before. Everything else works.' }
if (Test-Path $keyExe) { $Key = $true }                               # an old key program does not know the app, and would open a terminal beside it
if ($Key) {
  $built = & $node $compile --key $state; if (-not $built -or -not (Test-Path $built)) { 'The key program could not be built.'; exit 1 }
  Stop-Key; Copy-Item $built $keyExe -Force; Make-Link $startup $keyExe "`"$state`"" 'Alt + the Copilot key starts and stops Offhand'
  if (-not $Into) {
  Start-Process $keyExe -ArgumentList "`"$state`""; Start-Sleep -Milliseconds 700
  if (Get-Process offhand-key -ErrorAction SilentlyContinue) { 'Alt + the Copilot key is ready. It starts with Windows.' } else { 'The key program did not start.' } }
}
$claude = Get-Command claude -ErrorAction SilentlyContinue
if (-not $claude) { 'Claude''s program is missing. Next:  winget install Anthropic.ClaudeCode   and then:  claude auth login' }
if ($Voice) { & $node (Join-Path $PSScriptRoot 'speech.js') $state; if ($LASTEXITCODE) { exit 1 } }
elseif (-not (Test-Path (Join-Path $state 'speech\silero_vad.onnx'))) { 'To talk to it as well as type, run the same again with  -Voice  at the end. That gets a speech model of about 670 MB.' }
