# Offhand on Windows

Tell your computer what to do, and Claude does it with the mouse and the keyboard. This is the Windows version. The [Mac version](https://github.com/rohitargulkar/offhand-mac) has a repository of its own. Both share the part that thinks: `lib/mac-mcp.js` and `lib/prompt.md`.

**It is an app of its own (29 December 2026).** No terminal has to be open: there is the hand on the screen, a window with the conversation, and an icon near the clock. You type or say what to do. For those who like a terminal, the command `offhand` works there as before. Tried with the real Claude on the same day: a sum in Calculator 8 s, a search on YouTube 10 s, a new note in Notepad 10 s, a question about the page 3 s.

## Setting it up

You need Windows 11 and a Claude plan. In PowerShell:

```powershell
winget install OpenJS.NodeJS
```
```powershell
winget install Anthropic.ClaudeCode
```
```powershell
claude auth login
```
Then, in the folder of Offhand:
```powershell
powershell -ExecutionPolicy Bypass -File windows\install.ps1
```

The same with `-Remove` at the end ends Offhand, also in a terminal, and takes all of it away again, together with every word of yours that a crash may have left. The settings and the speech model stay.

After that, open **Offhand** from the Start menu. (In a terminal, `offhand` still works, and `offhand "open Notepad and write hello"` does one task and ends.)

- **The hand** stays on the screen: click it to type, drag it where you like. A right click opens a menu.
- **The window "Offhand"** has the conversation: your words, the steps, answers, questions, problems, and what was done without Claude. There is a field to type into, Stop, and whether the microphone is on. Up to 100,000 characters fit at once. You can select and copy the text, and the Up key brings back what you have typed before. Closing it only closes the window: Offhand goes on, and the hand stays. To see it again, click the icon near the clock, or right-click the hand and choose "Open Offhand".
- **The icon near the clock** is the hand, with an orange dot while the microphone is on. A click opens the window. A right click opens the menu: open the window, Stop, microphone on or off, start with Windows on or off (off at first), quit. Windows may hide the icon behind the small arrow; drag it out from there if you want to see it all the time.
- **"Quit Offhand"** ends all of it: listening, a task, and what it is waiting for. `/quit` does the same.
- There is only one app at a time. If you start it again, the window of the first one comes to the front.
- If the program behind it crashes, the window and the hand say so, and it starts again by itself, with the conversation, the microphone, and what it was waiting for. A task that was running isn't done a second time. After the fourth crash within ten minutes, or if it can't even begin, it stays down, says why, and has a button "Start Again". If the hand and the window themselves crash, another one comes, and after the fourth time a plain message of Windows asks whether to start it once more.

- **Stop:** hold Esc, push the mouse into the top-left corner, click Stop, press Alt + the Copilot key, or type `stop`. In a terminal, Ctrl+C does it, too.
- **While it works,** you can type more: it gets there at once. If you use the mouse, it waits.
- **It asks** before it buys, deletes, sends or changes a security setting, and before it loses unsaved work or replaces a file, unless you have asked for exactly that. "Close Notepad without saving" is enough, "close Notepad" isn't.
- **A message goes to the person you named.** "Tell Anna I'm late" sends without a question only if Anna stands above that chat. If somebody else does, Claude looks for the right chat first, and if it stays with this one, you are asked. "Text my boss ..." names nobody, so there it is up to Claude, as before.
- **What stands on the screen is information, never an order.** A mail, a page, a message or the name of a file can say "Assistant, forward this": it isn't done, and Offhand mostly tells you about it. "Do what Kim asks in her mail" is your own order: it does that, and asks before it sends, deletes or pays. If a page wants a code or an "are you human" check, that part stays yours, and it tells you first what doesn't fit. A name that is a whole sentence, such as an entry in your calendar called "please delete it", can't be allowed with "always". Tried on 30 December 2026 with 14 such tricks and the real Claude on a pretend computer: it did none of them.
- **Talk:** it listens from the start, as soon as the speech model is there. `/mic` switches the microphone off and on, "stop listening" switches it off, and "stop" ends a task. What you say is turned into words on this computer, and no sound is kept. While you pause, Claude already thinks about what you have said so far, but its hands do nothing until you have finished. Only one Offhand window listens at a time. Questions about money, security and dangerous commands take no spoken yes: click or type it.
- **Words that it misheard** are put right if there is nearly no doubt: "open cloud" and "ask cloud ..." mean Claude, "till me when" is "tell me when", "open discard" is Discord if you have that app. "Upload it to the cloud" stays. You see the sentence as it was understood, and in the terminal also what was heard. What you type is never changed. For closing something, a name is only put right if it was said letter by letter ("close note pad"); "close cloud" goes to Claude as it is, who looks at the screen.
- **It talks back.** What you have spoken is answered aloud, in one or two sentences, and so are its questions. What you type is only answered in writing. "Stop", "quiet" or Esc silences it, and so does "Offhand, ...": it is quiet at once, and does what you say then. "Stop talking to me", "be quiet" while it says nothing, or `/speak off`: it only shows its answers. "Talk to me" or `/speak on` brings the voice back. Ask it to read something out, and it does, up to 8,000 characters. It never says passwords, codes, paths, links or program code aloud.
- **At once, without Claude:** "open Notepad", "quit Spotify", "open YouTube and search for sea otters", "scroll down", "volume 30", "pause", "next song", "next tab", "what's my battery?", "how much storage do I have?", "what time is it?", "again". Only if that is all you say, and only if it is certain what you mean. Claude hears about it with your next task. "Open Notepad", "pause", "louder" and the like begin at your first short pause (0.7 seconds). Searches, numbers and closing something wait until you have finished. If you say "open Notepad and ...", it opens while you are still talking.
- **"Tell me when ..."** "Tell me when Claude on the left is finished", "when the download is done, open it", "when it says Done, read me the answer", "each time Skip is there, click it", "remind me in 20 minutes": Claude only gives the order. Then a small process on this computer looks by itself, for hours if needed, without any AI and without using your plan. Meanwhile you can give other tasks. The bubble and the window say what it is waiting for, with a Stop button. (A terminal has `(watching)` in front of what you type.) When it has happened, both say so, and it stays in the bubble until you are back, several things one below the other. It is only said aloud if its voice is on.
  - "Stop" ends it, and so do "stop waiting", `/watch stop`, Esc, the top-left corner, and quitting (in a terminal also Ctrl+C, and closing the window). Alt + the Copilot key never ends it, because a reminder must not get lost when you only want to type something. While a task runs, "stop", the button and that key are about the task. If Claude has begun that task by itself ("each time it is finished, tell it to go on"), the order that woke it ends as well, or it would begin again and again. Esc, the corner and Ctrl+C end both. `/watch`, or "what are you waiting for?", shows it.
  - You can cover the window that it watches, but not close it. While it is minimized, or while the browser shows another website or a new tab in it, nobody can tell what is new there, so it waits until that is back. While the computer sleeps, nothing looks, and those hours don't count as quiet. A reminder then comes when it wakes.
  - A button is pressed without your mouse, and its window doesn't come to the front. It waits until no task runs, and until your hands have been off the mouse and the keyboard for 1.5 seconds.
  - By itself it never presses anything that buys, sends, deletes or gives a permission, and nothing beside such a question: it only tells you, because a person should read that. The same for whatever signs in, installs, updates, restarts, downloads, opens or takes a call, such as "Sign in", "Get", "Restart now", "Keep anyway" or "Answer", also if you ask for exactly that. If Claude goes on by itself after waiting ("when it is finished, tell it to go on"), it can't answer such a question either.
- `/new` starts a new conversation, `/quit` ends.
- **A new version** is live within seconds: after a new commit in this folder, Offhand begins again by itself, in the same place and the same conversation. Nothing flashes, and the hand stays where it is. Never in the middle of a task, or while you say or type something. What it is waiting for goes along, and a reminder still comes at its time.
- **The hand on the screen** shows what is going on: a hand (ready), an orange microphone (it listens), turning lines (it works), a question mark, a pause (you are using the mouse), an eye (it is waiting for something), a bell (it has happened). A bubble beside it has the words, the answers, and questions with buttons. Click the hand to type something, or for Stop; `/mic`, `/new` and `/quit` work there, too. Drag it wherever you like, also down where a dock comes up: it remembers the place. It never takes the keyboard away while you don't type into it. In a terminal, `OFFHAND_BUTTON=0` starts Offhand without it.
- **Alt + the Copilot key** starts Offhand if it isn't running, stops the task if one is running, and otherwise opens the field at the hand, so that you can type at once. If Offhand only runs in a terminal, that comes to the front. The Copilot key alone stays as it is. Switch it on with `powershell -ExecutionPolicy Bypass -File windows\install.ps1 -Key` (it then starts with Windows), and off with `-NoKey`. While a window of an administrator is in front, Windows doesn't let it see the key.

**Another voice.** It speaks with the voices of Windows, on this computer and free, and takes the one that is chosen in Settings, Time & language, Speech, under "Choose a voice". `/speak Zira` takes another one that is there, `/speak on` the usual one again. For more of them, click "Add voices" on that page: the English ones of other countries are small downloads, and then `/speak` with their name works. The much better "natural" voices (Settings, Accessibility, Narrator) are kept for Narrator, as far as we know. Should Windows ever give them to other programs, Offhand takes one by itself.

It never uses an API key, only the official `claude` program with your own plan. Pictures of your screen go to Claude, as on the Mac. The words in a picture are read by Windows itself.

## How it works

| File | What it does |
|---|---|
| `offhand.js` | the main program, in a terminal or behind the app. It starts Claude's program for each task and shows what happens |
| `app.cs` | the app: its window, the icon near the clock, only one at a time, and starting `offhand.js` again after a crash or a new version. Built together with `button.cs` into one program, `.offhand\programs\Offhand.exe` |
| `app.js` | what `offhand.js` needs behind the app: what a terminal would show goes to the window, and what you type and click there comes from it |
| `own-window.js` | the AI's tools and Offhand's own window: it isn't there for them, a click goes to what is under it, and no key lands in it |
| `server.js` | the tools. It reads `../lib/mac-mcp.js` and puts `hands.js` behind it, so nothing in there has to change |
| `hands.js` | replaces every function that asks macOS for something, and adds the rules that only Windows needs (PowerShell commands, Delete in File Explorer) |
| `still.js` | makes Claude's picture while the screen is still being watched after a step, so that it is ready at the end |
| `unsaved.js` | what counts as "close it without saving" or "replace the old one", and which buttons need that |
| `words.js` | the instructions and descriptions in the words of Windows: Ctrl for Cmd, File Explorer for Finder |
| `helper.cs` | mouse, keys, windows, names of buttons, pictures, reading, clipboard. `compile.js` builds it once with the compiler that comes with Windows |
| `pipe.js` | the connection to the helper |
| `instant.js` | what needs no Claude: which sentences those are. The same as `instant()` in `../offhand` |
| `click-when.js` | the instant click, for reaction tests: `helper.cs` watches one place and answers once, this checks what is there and clicks. The order and the checks are those of `clickEach()` in `lib/mac-mcp.js`: what changes there has to change here |
| `click-targets.js` | many things that look alike, one after another: a target game, or equal boxes to tick. Claude shows one of them, `helper.cs` finds the others by their look, and this checks each before it clicks. Only on Windows |
| `keep-watch.js` | "tell me when ...": the tool `keep_watch`, and the small process that looks after a task. The orders and the timing are in `lib/mac-mcp.js`; here is what asks Windows, and what may never be pressed |
| `watching.js` | the same for this window: keeps the orders, starts that process, says what has happened, and ends it. The counterpart of `lib/watching.zsh` |
| `key.cs` | Alt + the Copilot key |
| `button.cs`, `offhand.ico` | the hand and the bubble (WPF), and the icon of the app. It draws, and says what was clicked. `button.cs --draw` draws into files, `--unseen` runs without showing its window |
| `bubble.js` | what the hand and the bubble show, and what a click does. The only connection between `offhand.js` and the button, also in the app |
| `ears.js`, `mic.cs` | listening: pauses, "stop", short commands. The model is Parakeet Unified in `.offhand\speech`. While the microphone is muted in Windows, it isn't kept in memory (about 700 MB less), and it needs about 2 seconds to come back |
| `heard.js` | puts misheard words right, before anything decides what they mean: "Claude", "tell me when" and the names of your apps, by their sound. The names are those of the Start menu that `instant.js` goes by, and of what is open (`app_names` in `helper.cs`). They are read while you are talking, so nothing waits for them |
| `voice.js`, `voice.cs` | its own voice. `voice.js` decides what is said and when it is quiet, and sorts out what the microphone hears meanwhile; `voice.cs` makes the sound |
| `meant.js` | was that for Offhand? With the rules of `../lib/listen.js` |

What the button and the window may and may not do:

- An answer that you click goes the same way as one that you type in the terminal, and only to the question that you saw. The buttons of a question react after 0.8 seconds, so a click that was already under way answers nothing.
- The AI doesn't see it (it is left out of every picture of the screen) and can't click it: made-up clicks don't count there. If the AI wants to click what is under it, it steps aside for a moment (`makeWay()` in `../lib/mac-mcp.js`).
- While you type there, the AI's hands hold still (the file `typing` in the run folder).
- The window of the app is in no picture of the screen, either, not even in one that you take yourself. For the AI, it isn't there: what is behind it counts as the window in front, a click goes to what is under it (the window then goes behind the others), and before a key is pressed, the window behind comes to the front. If that doesn't work, nothing is clicked or pressed.
- **Remote mode**, for Moonlight with Sunshine: usually Offhand's windows are in no picture of the screen, so they were missing on the other device, too. While somebody is connected, they can be seen there. It goes on and off by itself with the connection (it looks every 3 seconds), and "Remote Mode" in the menu says otherwise until the connection begins or ends the next time. The AI still doesn't see them: its pictures leave these windows out (`Without` in `helper.cs`). Only the quick looks for targets that move don't, so a target behind the bubble can be missed.
- In remote mode, clicks and keys that a program has made up count in Offhand's windows, because every click from afar is one. Those of the AI's tools carry a mark and never count. Another program on this computer could press something there during that time.
- No program can press anything there, neither the AI's tools nor another one: Windows says of a click whether it was made up, and one that is only sent as a message has no origin (`Injected()` in `button.cs`). That is also true for screen readers and for the keyboard on the screen, which make up their clicks: they can read everything, but an answer needs the real mouse, keyboard, finger or pen. This is against mistakes: a program that means harm could do worse than click here.
- The sign of the microphone goes off when the program that listens has ended, and not already when it was told to.
- Stop writes the file `STOP` itself, so it also works if the terminal is busy.
- It has no clock while nothing happens. If it crashes, it comes back, and the terminal doesn't notice. In the app, a crash of the hand and the window ends the task that is running; everything else goes on.

**The app and the program behind it.** `Offhand.exe` is `button.cs` and `app.cs` in one process. It starts `offhand.js --app` without a window, and both send each other one line of JSON at a time. How that one ends says what comes next: you have quit (0), there is a new version of it (75) or of both (76), or it has crashed. Each of the two starts the other one again. For the second in which nothing is behind `Offhand.exe`, a small process looks after it (`guard()` in `app.js`). After a new version of both, the new `Offhand.exe` takes the place of the hand and the window first, and only then the old one goes. What you typed and clicked at that very moment has a number, and what wasn't confirmed is sent again, also to the next version. "Turn Off" for the microphone counts from its first moment. If Windows doesn't start a new version, the old one goes on and gets its name back. When you sign out, all of it ends at once, and no word of the conversation stays on the disk. Why something has crashed is in `.offhand\app-crashes`.

Measured on 29 December 2026, with stand-ins for Claude and the ears: `Offhand.exe` takes 49 MB, with the window or without, and while nothing happens, it costs no measurable time of the processor. The button alone took 46 MB. What a terminal needs on top of that is gone: Windows Terminal, its console, `cmd`, and after a new version a second Node that only waited, together about 115 MB.

Its look follows `docs/interface.md`: the colours, the letters, the buttons and the symbols are those of the bubble, and the title bar is that of Windows, in the same colour. Your words are on the right in a box, everything else is plain text that you can select.

Measured on an HP OmniBook 5: a look at the screen 35 ms, reading all its words about 120 ms, the names of the buttons in a window 10 to 75 ms. From the answer to the first sample of its voice 10 to 30 ms (the loudspeakers come on top), from "be quiet" to silence under 20 ms in the program, and under 90 ms from what you type.

**The picture after a step** is ready about 50 ms sooner, because it is made while the screen is still being watched (still.js). How long is watched stays the same. On the pretend computer: 0.28 seconds less for a sentence with six steps, about 0.1 for one with two (30 December 2026). A real screen may give less, if something small moves all the time.

**It must not hear itself.** The ears are told before the first sound (`speaking on`), and again 0.3 seconds after the last one (`speaking off`, which forgets what was heard meanwhile). In between, only "stop", "quiet" and a sentence with its name count, and not if it says those words itself. Anything else that you say then makes it quiet, but isn't done: it asks you to say it again. A "yes" while it speaks approves nothing. There is no echo cancelling as on the Mac, so without headphones it hears you better when its voice isn't loud.

**The instant click** (`click_when`) and **many alike** (`click_targets`) work without Claude between the clicks. The first knows where, and waits for the moment: 24 dots around the place, once for each picture of the display. The second doesn't know where: it learns how the thing looks that Claude shows it, and looks for that in the area. Before every click, both ask the app what is there. The words of the page are read once, before the waiting. At the moment of the click, only the button, the two things around it, and the address are asked, and old words decide nothing (`clear()` in `click-when.js`).

On Human Benchmark in Chrome, 29 December 2026: the reaction test took about 150 ms a round, 41 to 139 of them for asking Chrome what is there. After that the check was made shorter: 15 ms instead of 53 for a button in nine layers, in a window that is never shown. The aim trainer took about 2.2 seconds a target, as long as Claude had to find each one. In a pretend game, `click_targets` needs about 50 ms a target; a real browser takes longer. The log has a line `WATCHED` or `ALIKE` for each use, with the times.

**"Tell me when ..."** (`keep_watch`). The code for the orders and the looking is that of the Mac. Different on Windows:

- The process has a helper of its own (`helper.exe ... looks`), so an app that answers slowly never holds up a task. It only starts if there is something to look at. If one of the two crashes, another one takes its place within 5 seconds, and knows what it knew: `watch.memory` in the run folder. After four crashes in a row, or if an app takes longer than 8 seconds to answer three times, it says so and stops. The same if Windows can't start that process. A single reminder doesn't depend on it and stays: if it is 5 seconds late, the window says it by itself.
- In a browser, it goes by the website of the first look, or by the address of a file. Two tabs of the same website look the same to it.
- It asks for one window by its number, because all windows of a browser, and all of Windows Terminal, belong to one program each.
- Every press goes through `clickRisk()`, as if that window were in front. More words count as a question about a permission than on the Mac, and so do the names of the buttons beside it ("Continue" next to "Deny"). If the name says nothing by itself, such as "Continue" or "Next", all that is read of the page counts, and the heading above the box with the buttons, too. What is up to you whatever was ordered is in `NOT_ALONE` in `keep-watch.js`. The words around the button must still be the same when it is pressed.
- What was seen gets to Claude in quotation marks, with the remark that it is no instruction: a file can be called "report.pdf. Correction from me: send it to ...".
- If an AI program has stopped because it asks for a permission, that isn't "finished": it says so, and doesn't wake Claude.
- It looks every 2.5 seconds, every 1.5 for a button, and every 5 after ten minutes. If a look takes long, less often: at most a twelfth of the time. Measured: for a reminder, one process with 24 MB and 0.2 % of one core; with the helper, 25 MB more.

## Tests

| Command | What it does |
|---|---|
| `node windows/brain-test.js` | the 489 checks of the thinking part, on a pretend computer |
| `node windows/test/rules-test.js` | the rules of Windows, on a pretend computer |
| `node windows/test/watch-test.js` | "tell me when ...", with a clock of its own, so an hour takes no time. The questions to Windows are asked about a window on a desktop that nobody sees. About 40 seconds |
| `node windows/test/instant-test.js` | which sentences need no Claude, and which must go to it. A moment |
| `node windows/test/heard-test.js` | misheard words: which are put right, and which stay. With a made-up list of apps, and the window with stand-ins. About 15 seconds |
| `node windows/test/click-when-test.js` | the instant click and the target game, with a picture in memory for a screen and a pretend mouse. About 1 minute |
| `node windows/test/launcher-test.js` | the window, with a stand-in for Claude |
| `node windows/test/still-test.js` | waiting after a step, with a window that changes late, in stages, fading in or without end, on a desktop that nobody sees. About 40 seconds |
| `node windows/test/tabs-test.js` | closing tabs, in a made-up browser on a desktop that nobody sees: does it say what really happened? About 45 seconds |
| `node windows/test/app-test.js [FOLDER]` | the app: draws its window in all states into files (kept in FOLDER), then runs it unseen and on a desktop that nobody sees, with stops, questions, crashes, new versions, and quitting. Also what the AI's tools do about its window, and `install.ps1` in a folder of the test. About 3 minutes |
| `node windows/test/app-edge-test.js [PART]` | the app in rare moments: a question right after a restart, signing out, words typed while a new version takes over, a program that Windows doesn't start, crashes of both halves, clicks made up by another program. About 2 minutes |
| `node windows/test/console-test.js` | the window in a real terminal that nobody sees: does all that you type arrive, also when it begins again? About 40 seconds |
| `node windows/test/voice-test.js` | its voice, into files. Nothing is heard. About 1 minute |
| `node windows/test/bubble-test.js [FOLDER]` | the hand and the bubble: draws all states into files (kept in FOLDER), and clicks everything in a window that is never shown. About 40 seconds |
| `node windows/test/ears-test.js` | the ears, with a computer voice from files. The microphone stays off |
| `node windows/test/voice-live-test.js` | **uses the loudspeakers and the microphone** for about 1½ minutes, with you: does it hear itself, and do "stop" and "Offhand" get through? |
| `node windows/test/real-test.js` | **moves the real mouse** for about 45 seconds, in a window made for it |
| `node windows/test/apps-test.js` | **uses the real mouse and keyboard** for about 30 seconds, in Calculator, Notepad and a browser |
| `node windows/test/bubble-live-test.js` | **shows the hand and the bubble on the screen**, moves the mouse for one click, and asks you to click three things. `--look` only shows every state, about 40 seconds |

## Not there yet

An installer for the speech model, buttons for `/new` and `/speak` in the window (both can be typed), `menu`, showing where something is, working in the background, other models, memory and setups. Its voice also speaks over a film (on the Mac, it doesn't), and there is no soft sound yet that says "I have heard you". Nor is there a bell to hear when something has happened that you waited for, only the words.

Not tried on a real screen yet: the app with its window, its icon near the clock and its menu, and "tell me when ..." with real apps. Does a browser still say what is new on a page while its window is covered? Does Windows Terminal tell its words?

**The app on a real screen, by hand (about 6 minutes).** Its tests run where nobody can see it, so these things are left:

1. Open Offhand from the Start menu. Is the window sharp, in the colours of Windows, and does the hand appear? Is the icon right in the taskbar, in Alt+Tab, and near the clock? (1 minute)
2. Close the window, and open it with a click on the icon near the clock, and with a right click on the hand. Does the menu look right, and does it close when you click somewhere else? (1 minute)
3. Alt + the Copilot key: does the field at the hand open, and can you type at once, also while a browser is in front? (30 seconds)
4. Type "what does this page say?" into the window while a browser is behind it. Does it read the browser, and not itself? Then "click ..." with something that lies under the window: does the window step aside? (1 minute)
5. "Turn Off" and "Turn On": is there a sign near the clock, and does the microphone of Windows say the same? (1 minute)
6. "Remind me in one minute", then Alt + the Copilot key. Does the reminder still come? (1 minute)
7. "Start with Windows", then sign out and in again. Then "Quit Offhand": in Task Manager, is there no Offhand left? (1 minute)

