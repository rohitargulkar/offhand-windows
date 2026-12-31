# How the hand and the bubble look

The design was approved on 26 December 2026, as a picture with six examples and a kit made by Codex. The code is in `lib/button.swift`. If something here and the picture disagree, the picture is right.

## The hand

- The mark is `docs/hand.svg`: an open OK hand with a small gap on the left, three fingers and one round palm. It is always upright.
- 44 × 44 circle, the hand in a 25 × 25 box, 0.75 to the right and 0.5 up, so that it looks centred. White in dark mode, black in light mode.
- While something is going on, a symbol takes the place of the hand (the user's wish, 27 December 2026): the wheel, the microphone, an eye, a bell, a question mark. Then the bubble has no symbol, and it isn't there at all if the symbol says everything: thinking, working, listening.
- Real glass from macOS 26 on, with a thin layer in the bubble's colour, so that both belong together on any background. A drawn surface on older systems, with "Reduce transparency" and with "Increase contrast".

## The bubble

| | |
| --- | --- |
| Size | 188 to 300 wide, at least 38 high, corners 13, 8 from the hand |
| Place | up to two lines are level with the middle of the hand; more lines grow away from the edge of the screen. At the left edge it goes to the right side, at the top it grows downwards |
| Colour | #252528 with white text, or #FBFBFB with #141414; 97 % solid, with an edge of 0.6 |
| Text | 13 regular; a heading 13 semibold with 12 regular below it |
| Button | 11 regular, at least 40 × 22, corners 8, 28 high to click. One in each bubble; only a question has more |
| Microphone | orange: #FF9408, in light mode #A14500 |
| Problem | a small tail points to the hand, in one line with the edge |
| Field | 248 × 38 |

Symbols: eight short lines (working), an outlined arrow (showing you something), and from macOS `mic.fill`, `eye`, `bell.fill`, `pause.fill`, `questionmark.circle` and `arrow.up`.

## Movement

The hand never moves by itself. The eight lines turn once a second, and macOS turns them, not Offhand: drawn by SwiftUI's own clock, they kept a whole processor core busy. The bubble fades in and out in 0.15 seconds; new words are simply there. With "Reduce motion", nothing moves.

## What the buttons may do

- **Stop** is the same as every other stop.
- **Done** only counts for the drawing that is there right now. It is no click and no permission: the AI looks for itself whether the step was right.
- **Resume** is "continue", and only after a pause to save AI usage. A stop, a new conversation or another task takes it away.
- **Turn Off** only ever switches off. It appears only if the listener itself says that hands-free mode is on (the file `hands-free`), and not because of a line of text.
- **Retry** only appears if the AI couldn't be reached, and its tools hadn't done or asked anything since the task began. So nothing can be sent, paid or deleted twice.
- Never add a button because of words in a text: the AI may have read them on a website.

## Looking at it

- `zsh test/button-demo.sh` shows every state on your screen, one after another.
- `zsh test/button-test.sh FOLDER` draws every state into files, light and dark. Nothing appears on the screen.
- `zsh test/button-clicks-test.sh` presses every button of the real window, without your mouse or keyboard.
