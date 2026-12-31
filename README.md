# Offhand for Windows

You tell it what to do, by typing or talking, and Claude looks at your screen and uses the mouse and keyboard to do it. It isn't made by Anthropic or Microsoft.

For the Mac, see [offhand-mac](../../../offhand-mac).

It runs on your own Claude account with a paid plan, through Anthropic's own program ([Claude Code](https://code.claude.com/docs/en/setup)). You install and sign in to that yourself. Offhand never sees your password or login. Tasks count against your plan's normal usage limits. If your account comes from a school or an employer, their rules apply and they can see usage.

## Install

You need Windows 11. So far, Offhand has only been tried on one computer. In PowerShell:

```powershell
winget install Git.Git
```
```powershell
winget install OpenJS.NodeJS
```
```powershell
winget install Anthropic.ClaudeCode
```

Open a new PowerShell window, and sign in to Claude:

```powershell
claude auth login
```

Then get Offhand and install it:

```powershell
git clone https://github.com/rohitargulkar/offhand-windows offhand-windows
```
```powershell
powershell -ExecutionPolicy Bypass -File offhand-windows\windows\install.ps1
```

Open **Offhand** from the Start menu. Keep the folder: Offhand runs from there. With `-Key` at the end, Alt + the Copilot key opens and stops it, too. With `-Remove`, Offhand is taken away again. Your settings, the speech model and the programs that were built stay in the folder `.offhand` in your user folder. `-Voice -Remove` takes the speech model away, and after both you can delete that folder.

**To talk to it** as well, put `-Voice` at the end. That downloads a speech model and the program that runs it, 673 MB, once. Then click Turn On in the window, or type `/mic`. The words are recognised on your computer, and no sound leaves it.

## Before you use it

- It sees everything on your main screen while it works, and can read the words of a window (never passwords). Those pictures and words go to Anthropic.
- It clicks and types for real, and an AI makes mistakes. It asks before many risky steps, but it can't notice all of them.
- Text on a website or in a mail could try to trick the AI. Don't let it work alone where money, passwords or other people's data are.
- To stop it: hold Esc, push the mouse into the top left corner, or click Stop.

## It starts out careful

The microphone is off until you switch it on. Only your words go along with a task, and Claude looks at the screen when it needs to. It asks before many steps that send, delete, replace or install something, even if you have asked for them, but it can't notice all of them. Type `/settings` to see this, and to change it.

Everything else, what it can do and what to do if something doesn't work, is in [windows/README.md](windows/README.md). How it works inside is in [docs/windows-how-it-works.md](docs/windows-how-it-works.md).

## License

MIT, see [LICENSE](LICENSE). Parts and ideas from other projects, and what the voice downloads: [THIRD-PARTY.md](THIRD-PARTY.md).
