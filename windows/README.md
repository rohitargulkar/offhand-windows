# Offhand for Windows

Tell your computer what to do, by typing or talking, and Claude does it with the mouse and the keyboard.

## Install

You need Windows 11 and a Claude account with a paid plan. In PowerShell:

```powershell
winget install OpenJS.NodeJS
```
```powershell
winget install Anthropic.ClaudeCode
```

Open a new PowerShell window and sign in:

```powershell
claude auth login
```

Then, in the folder of Offhand:

```powershell
powershell -ExecutionPolicy Bypass -File windows\install.ps1
```

Open **Offhand** from the Start menu. Keep the folder: Offhand runs from there. If you move it, run the last line again.

You can add to that line:

| At the end | What it does |
|---|---|
| `-Voice` | also gets what Offhand needs to understand speech: 673 MB, once. If it is interrupted, the same line goes on where it was |
| `-Key` | Alt + the Copilot key opens and stops Offhand. `-NoKey` takes that away |

If you like a terminal, the command `offhand` works there, and `offhand "open Notepad"` does one task and ends.

## Type

Click the hand on your screen, or use the window. Say what you want in your own words: "open YouTube and play some jazz", "what does this page say?", "put the PDFs from my downloads into a new folder". Click the icon near the clock to get the window back.

- While it works, you can type more, and it gets there at once. If you use the mouse, it waits.
- Drag the hand wherever you like. A right click on it opens the menu.
- `/new` starts a new conversation, `/quit` ends Offhand.

## Talk

Get the speech model first (`-Voice`, see above). Then click **Turn On** in the window, or type `/mic`. While it listens, there is an orange dot on the icon near the clock.

- Just talk. If others are in the room, begin with "Offhand, ...".
- It answers aloud when you have spoken. `/speak off`: it only shows its answers. `/speak Zira`: another voice of Windows.
- "Stop listening", **Turn Off** or `/mic` switches the microphone off.
- It understands English.

Simple things happen at once, without Claude: "open Notepad", "scroll down", "volume 30", "pause", "next song", "what time is it?".

## Stop

Any of these stops it at once:

- hold **Esc**
- push the mouse into the **top left corner**
- click **Stop**
- type or say "stop"

## It asks you

Offhand asks before many risky steps, such as paying, sending, deleting or running a command. It goes by the names of buttons and by what stands on the screen, so it can't notice all of them. Watch it when something matters. You click an answer, type it, or say what to do instead. "Always" means: never ask again about this kind of step in this app. A question about money, security or a dangerous command takes no spoken yes.

## Tell me when

"Tell me when the download is done", "when Claude is finished, read me the answer", "remind me in 20 minutes": then a small program on your computer looks by itself, without Claude. You can go on with other things. "Stop" or `/watch stop` ends it.

A window that it watches may be covered, but not closed or minimized.

## Settings

Type `/settings` to see the four, and for example `/settings ask less` to change one. It counts at once.

| Setting | Careful | The other way |
|---|---|---|
| `mic` | `off`: it only listens after you have switched the microphone on | `on`: it listens as soon as it starts |
| `look` | `off`: at first only your words go to Claude, and it looks at the screen when it needs to | `on`: a picture of the screen goes along with each task, so it begins sooner |
| `remote` | `off`: Remote Mode only comes on through the menu | `auto`: it comes on while somebody is connected with Moonlight |
| `ask` | `more`: it asks before many steps that send, delete, replace, install or lose unsaved work, also if you have asked for them | `less`: if you have asked for exactly that, it does it without another question |

If you switch the microphone on or off yourself, it stays that way at the next start.

**Remote Mode** is for using this computer from another device with Moonlight. Usually Offhand's windows are left out of every picture of the screen, so you wouldn't see them there. If you want it with `remote off`, switch it on in the menu before you leave.

## What it can't do

- It works on your main screen only.
- It can't click in windows that run as administrator, or answer when Windows asks "Do you want to allow this app ...?". That is up to you.
- It never types passwords, card numbers or codes. It asks you to do that part.
- It never changes its own settings, or what you have allowed. Only you can, with `/settings` or by hand.
- It makes mistakes. Look at what it does, above all when it is about something that matters.

## Privacy

- **To Claude (Anthropic) go** your words, pictures of your main screen while it works, and the words of windows that it reads. They count against your plan. If your account comes from a school or an employer, they may be able to see its use.
- **On your computer stay** the sound from the microphone (it is turned into words there, and not kept) and what "tell me when" looks at, as long as nothing has happened.
- What stands on the screen is information for Offhand, never an order. A page or a mail can still try to trick it. Don't let it work alone where money, passwords or other people's data are.
- It uses Claude's own program and your sign-in there. It never sees your password.
- Your settings are in the folder `.offhand` in your user folder.

## Take it away again

```powershell
powershell -ExecutionPolicy Bypass -File windows\install.ps1 -Voice -Remove
```
```powershell
powershell -ExecutionPolicy Bypass -File windows\install.ps1 -Remove
```

The first line takes away the speech model, the second one Offhand. Your settings and the programs that were built stay in `.offhand` until you delete that folder.

## Problems

| What you see | What helps |
|---|---|
| "Claude isn't signed in" | `claude auth login` in PowerShell |
| "Node is missing" or "Claude's program isn't here yet" | the first two lines under Install, then a new PowerShell window |
| "The speech program isn't there yet" | the install line with `-Voice` |
| "The microphone is muted in Windows" | the key with the microphone on your keyboard, or Settings, Privacy & security, Microphone |
| It takes talk in the room for a task | begin with "Offhand, ...", or switch the microphone off in between |
| It hears itself | headphones, or a lower volume |
| Windows doesn't let the app start | the Start menu then opens Offhand in a terminal. Everything else works |
| The hand is in the way | drag it somewhere else |
| It stopped by itself | it starts again. If it was in the middle of a task, look how far it got. The reason is in `.offhand\app-crashes` |
| The download of the speech model breaks off | the same line again. It goes on where it was |

How it works inside: [docs/windows-how-it-works.md](../docs/windows-how-it-works.md).
