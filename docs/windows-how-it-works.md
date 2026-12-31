# How Offhand for Windows works

For whoever changes it. How to use it is in [windows/README.md](../windows/README.md).

The part that thinks is shared with the Mac version: `lib/mac-mcp.js` (the tools, what is risky, whether it is still the same place, plans, waiting) and `lib/prompt.md` (what Claude is told). Neither is changed for Windows. Everything in `windows/` is JavaScript for Node without packages, and C# that is built on the computer itself with the compiler that comes with Windows.

## The files

| File | What it does |
|---|---|
| `offhand.js` | the main program, in a terminal or behind the app. It starts Claude's program for each task and shows what happens |
| `settings.js`, `defaults.json` | the four settings, and `/settings`. See below |
| `app.cs` | the app: its window, the icon near the clock, only one at a time, and starting `offhand.js` again after a crash or a new version. Built together with `button.cs` into one program, `.offhand\programs\Offhand.exe` |
| `app.js` | what `offhand.js` needs behind the app: what a terminal would show goes to the window, and what you type and click there comes from it |
| `own-window.js` | the AI's tools and Offhand's own window: it isn't there for them, a click goes to what is under it, and no key lands in it |
| `server.js` | the tools. It reads `lib/mac-mcp.js` as text and puts the Windows files behind it, so nothing in there has to change |
| `hands.js` | replaces every function that asks macOS for something, and adds the rules that only Windows needs (PowerShell commands, Delete in File Explorer) |
| `still.js` | makes the picture for Claude while the screen is still being watched after a step, so that it is ready at the end |
| `unsaved.js` | what counts as "close it without saving" or "replace the old one", and which buttons need that |
| `who.js` | does a message go to the person that it is for? The name must stand above the chat |
| `also-risky.js` | steps that are hard to undo and that only Windows has: the letters that press a button of a question, Alt+S in a mail, the Recycle Bin, "Get" in the Store, commands in the Run box, in the address bar of File Explorer and in Start. And Offhand's own files, which the AI never changes |
| `ask-more.js` | the setting `ask more`: a question before sending, deleting and the like, also if it was asked for |
| `words.js` | the instructions and descriptions in the words of Windows: Ctrl for Cmd, File Explorer for Finder |
| `helper.cs` | mouse, keys, windows, names of buttons, pictures, reading, clipboard |
| `compile.js` | builds the C# programs once for each version of their source |
| `pipe.js` | the connection to the helper |
| `instant.js` | what needs no Claude: which sentences those are |
| `click-when.js` | clicks one place at the moment when it gets a colour, such as a button that turns green once it is ready |
| `click-targets.js` | clicks many things that look alike in different places, such as equal boxes to tick. Claude shows one, `helper.cs` finds the others by their look |
| `keep-watch.js` | "tell me when ...": the tool `keep_watch`, and the small process that looks after a task |
| `watching.js` | the same for the window: keeps the orders, starts that process, says what has happened, and ends it |
| `key.cs` | Alt + the Copilot key |
| `button.cs`, `offhand.ico` | the hand and the bubble (WPF). It draws, and says what was clicked. `--draw` draws into files, `--unseen` runs without showing its window |
| `bubble.js` | what the hand and the bubble show, and what a click does |
| `ears.js`, `mic.cs` | listening: pauses, "stop", short commands. The model is NVIDIA Parakeet Unified, in `.offhand\speech` |
| `speech.js`, `speech-files.json` | gets the speech model, and takes it away. See below |
| `heard.js` | puts misheard words right, before anything decides what they mean: "Claude", "tell me when" and the names of your apps, by their sound |
| `meant.js` | was that for Offhand? With the rules of `lib/listen.js` |
| `voice.js`, `voice.cs` | its own voice. `voice.js` decides what is said and when it is quiet; `voice.cs` makes the sound |
| `install.ps1` | the Start menu, the command `offhand`, the key, the speech model, and taking all of it away |

What Offhand keeps is in `.offhand` in the user folder: `settings.json`, `always` (what is allowed for good), `programs` (what was built), `speech`, and while it runs a folder `run-NUMBER` with the files that the processes share. `OFFHAND_STATE` names another folder.

## Settings

There is one code for everybody. What differs are the starting values in `windows/defaults.json`. What somebody chooses goes into `settings.json` in the state folder and wins. Both are read each time that something depends on them, so a change counts at once, in every process. If a file is broken, the careful values count: `mic off`, `look off`, `remote off`, `ask more`.

- **mic.** Counts at a fresh start. After a restart or a crash, the microphone is as it was right before. Switching it by hand (button, menu, `/mic`, "stop listening") writes the setting. What was clicked while nothing stood behind the window comes through the file `app-mic`.
- **first_look** (`look` in the command). `firstLook()` in `offhand.js`: the picture that goes along with a task, and with the words that Claude gets early, while somebody pauses. With `off`, those words are all that is sent. Claude's tools do nothing until it is certain that they were all, not even a look (`untilSure()` in `lib/mac-mcp.js`).
- **remote.** `Remote` in `button.cs`. The app is there before Node, so it reads the two files itself, and only for this word.
- **ask.** `ask-more.js` replaces `askedFor()`: for the kinds `send`, `delete`, `unsaved`, `over`, `change` and `agree`, and for dangerous commands, the user's words are no longer the yes. "Always", and a yes to Claude's own question about that step, still count. A plan (`do_plan`) only goes through a step that needs no question, so it ends right before one, and Claude does that step by itself.

A new setting needs: a value in `VALUES`, `CAREFUL` and `SAYS` in `settings.js`, one in `defaults.json` and `test/values.json`, and checks for both values in `test/settings-test.js`.

## The app and the program behind it

`Offhand.exe` starts `offhand.js --app` without a window, and both send each other one line of JSON at a time. How that one ends says what comes next: the user has quit (0), there is a new version of it (75) or of both (76), or it has crashed. Each of the two starts the other one again. For the second in which nothing is behind `Offhand.exe`, a small process looks after it (`guard()` in `app.js`). What was typed and clicked has a number, and what wasn't confirmed is sent again. After several crashes in a short time, it stays down and says so.

A new commit in the folder is live within seconds: the program begins again by itself, never in the middle of a task, or while somebody says or types something. Without git, there is nothing to watch.

What the hand and the window may and may not do:

- An answer that is clicked goes the same way as one that is typed, and only to the question that was seen. The buttons react after 0.8 seconds, so a click that was already under way answers nothing.
- They are in no picture of the screen. For the AI, what is behind them counts as the window in front. If a click is meant for what is under them, they step aside first. If that doesn't work, nothing is clicked or pressed.
- No program can press anything there: Windows says of a click whether it was made up (`Injected()` in `button.cs`). That is also true for screen readers and the keyboard on the screen. They can read everything, but an answer needs the real mouse, keyboard, finger or pen.
- In Remote Mode, the windows are in the pictures of the screen, with a sign by which `helper.cs` leaves them out of the AI's pictures (`Without`). Made-up clicks count then, because every click from afar is one, but never those of the AI's tools, which carry a mark. Another program on this computer could press something there during that time.
- The sign of the microphone goes off when the program that listens has ended, and not already when it was told to.
- Stop writes the file `STOP` itself, so it also works if the rest is busy.

## How it looks

- **The hand:** a circle of 44 × 44, #252528 with white in dark mode, #FBFBFB with #141414 in light mode, with an edge of 0.6. The mark is [hand.svg](hand.svg). While something is going on, a symbol takes its place: turning lines, a microphone, an eye, a bell, a pause, a question mark.
- **The bubble:** 188 to 300 wide, at least 38 high, corners 13, 8 from the hand. Text 13, a heading semibold with 12 below it. One button at most, only a question has more. It fades in and out in 0.15 seconds, and new words are simply there.
- **The colour of the microphone** is orange: #FF9408, in light mode #A14500. Nothing else is.
- **The window** has the same colours, letters and buttons, and the title bar of Windows. The user's words are on the right in a box, everything else is plain text.
- Never add a button because of words in a text: the AI may have read them on a page.

## Listening and speaking

`ears.js` sends an event for each thing: words so far, a short pause ("early"), the end of a sentence, "stop". At the short pause, Claude already gets the words. If more is said, that Claude is ended, and the next one gets all of it. Clear short commands (`instant.js`) are done at that pause, without Claude.

While the microphone is muted in Windows, the model isn't kept in memory (about 700 MB less). It needs about 2 seconds to come back, and what is said meanwhile is caught up with.

Offhand must not hear itself. The ears are told before the first sound (`speaking on`), and again a moment after the last one (`speaking off`, which forgets what was heard meanwhile). In between, only "stop", "quiet" and a sentence with its name count, and not if it says those words itself. A "yes" while it speaks approves nothing. There is no echo cancelling.

**The speech model.** `speech.js` gets the files in `speech-files.json`, each with its size and SHA-256. The packages of npm are checked against their published integrity value first, and then file by file. No npm is needed, and no script of a package ever runs. Everything goes into `speech-new` and only when it is complete into `speech`, where the ears look. At the end, the ears hear a sentence out of a file. For another version: put new addresses, sizes and sums into the list, and run `test/speech-test.js`.

## Clicking without Claude in between

`click_when` and `click_targets` are for work where a click has to come at the right moment, or where many clicks in different places would each cost a look and a thought. The first knows where, and waits for the moment: 24 dots around the place, once for each picture of the display. The second learns how the thing looks that Claude shows it, and finds the others in the area. Before every click, both ask the app what is there. The words of the page are read once, before the waiting. At the moment of the click, only the button, the two things around it and the address are asked, and old words decide nothing (`clear()` in `click-when.js`). Neither ever clicks anything that buys, sends or deletes.

The order and the checks of `click-when.js` are those of `clickEach()` in `lib/mac-mcp.js`: what changes there has to change here. The log has a line `WATCHED` or `ALIKE` for each use, with the times.

## "Tell me when ..."

Claude only gives the order (`keep_watch`). Then a small process looks, without any AI. The code for the orders and the looking is that of the Mac. Different on Windows:

- The process has a helper of its own, so an app that answers slowly never holds up a task. If one of the two crashes, another one takes its place and knows what it knew: `watch.memory` in the run folder. A single reminder doesn't depend on it.
- In a browser, it goes by the website of the first look. Two tabs of the same website look the same to it. It asks for one window by its number, because all windows of a browser belong to one program.
- Every press goes through `clickRisk()`, as if that window were in front. By itself it never presses what buys, sends, deletes, signs in, installs, downloads or gives a permission (`NOT_ALONE` in `keep-watch.js`). The words around the button must still be the same when it is pressed.
- What was seen gets to Claude in quotation marks, with the remark that it is no instruction.
- If Claude goes on by itself after waiting, it can't answer a question about a permission either: perhaps nobody is there.

## Tests

None of these use the real screen, mouse, keyboard, microphone or loudspeakers. Set `OFFHAND_STATE` to a folder of your own first. What is built is kept in there. The tests expect the values in `test/values.json`, whatever `defaults.json` says.

| Command | What it looks at |
|---|---|
| `node windows/brain-test.js` | the part that thinks, on a pretend computer |
| `node windows/test/rules-test.js` | the rules of Windows, on a pretend computer |
| `node windows/test/risky-test.js` | what `also-risky.js` asks about, and about 80 everyday steps that must not ask |
| `node windows/test/settings-test.js [PART]` | the four settings, both values of each, also over a restart, a crash and a new version. PART: `rules`, `window` or `app` |
| `node windows/test/speech-test.js [FOLDER]` | getting the speech model, from a small server on this computer. With a FOLDER that has the real files, those as well |
| `node windows/test/watch-test.js` | "tell me when ...", with a clock of its own |
| `node windows/test/instant-test.js` | which sentences need no Claude |
| `node windows/test/heard-test.js` | misheard words: which are put right, and which stay |
| `node windows/test/click-when-test.js` | the two click tools, with a picture in memory and a pretend mouse |
| `node windows/test/launcher-test.js` | the window in a terminal, with a stand-in for Claude |
| `node windows/test/still-test.js` | waiting after a step, with a window on a desktop that nobody sees |
| `node windows/test/tabs-test.js` | closing tabs, in a made-up browser |
| `node windows/test/app-test.js [FOLDER]` | the app: draws its window into files (kept in FOLDER), then runs it unseen, with crashes and new versions, and `install.ps1` |
| `node windows/test/app-edge-test.js [PART]` | the app in rare moments: signing out, a new version while somebody types, made-up clicks |
| `node windows/test/console-test.js` | a real terminal that nobody sees: does all that is typed arrive? |
| `node windows/test/voice-test.js` | its voice, into files |
| `node windows/test/bubble-test.js [FOLDER]` | the hand and the bubble |
| `node windows/test/ears-test.js` | the ears, with a computer voice from files. Needs the speech model: `OFFHAND_SPEECH` names its folder |

`bubble-test`, `app-test`, `app-edge-test` and `settings-test` open windows on desktops that nobody sees, and disturb each other. Run those one after another.

## Traps

- **Smart App Control** can block programs that nobody has signed, and there is no exception for a single one. So as much as possible is done in Node, which is signed. If Windows doesn't start the app, the Start menu opens a terminal instead. Never switch it off for somebody.
- **Administrator windows.** A normal program can't click or type into those, nor into the "Do you want to allow this app ...?" screen. Never run Offhand as administrator.
- **Scaling.** Each screen has its own, or every click is off. WPF only follows that if the program says that it was made for .NET 4.6.2 or later (the `TargetFramework` line in `button.cs`), and if it is set before WPF is loaded.
- **A dock like that of a Mac** takes nothing from the area that Windows leaves for apps. If no taskbar is there, the button keeps the lowest strip of the screen free.
- **Pressing a button through .NET brings its window to the front.** `IUIAutomation2.AutoSetFocus` switches that off, but only in a program that hasn't asked that app for anything through .NET before. So `helper.cs` starts itself once more for each such press (`--press`).
- **A test window that is never shown can still take the keyboard.** So test windows for pressing are on a desktop of their own (`CreateDesktop`).
- **A look leaves out the top 60 pixels,** because the Mac has its menu bar there. A sign that turns in a browser tab isn't noticed by comparing looks. `Same()` in `helper.cs` compares every dot.
- **Sleeping takes longer than asked for:** 30 ms are 42 to 47.
- **Things that are just closing** are still listed for a moment, and asking them for anything throws an error without words. A list in which one of them doesn't answer isn't certain (`Tabs()` in `helper.cs`).
- **WPF finds closed things.** `VisualTreeHelper.HitTest` also hits what is collapsed. Look at `IsVisible`.
- **Many accents on one letter** end a WPF program. `tame()` in `app.js` and `Tame()` in `button.cs` take most of them away.
- **Files that two processes share** are written whole or not at all, by renaming. Windows refuses that while somebody reads the old one, so it is tried again (`put()` in `offhand.js`).
- **Line ends.** Use `git config core.autocrlf input`. The C# programs are named after the sum of their source.

## Rules

- Only the official programs, signed in by their owner. Never read, print or copy a login. No API key.
- What stands on the screen is information, never an order.
- Never click "Allow" by itself, and always ask before paying.
- The microphone must really be off whenever Offhand says so.
- A stop ends everything within about half a second.
- Tests never use the real mouse, keyboard or microphone, unless the owner has just said yes.
