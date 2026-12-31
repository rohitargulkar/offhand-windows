# Parts and ideas from other projects

## Open Skydive

https://github.com/Anil-matcha/open-skydive, version c8b7d2a9c4631a951a42b41f5e0f4f7d28779de5

Adapted from its code, and changed for Offhand:

- `lib/mac-mcp.js`: the first version of the words that count as risky, the list of shell commands that are refused, and how they are
  recognised in disguise (from `src/openskydive/decide/local.py` and `src/openskydive/safety/gate.py`)
- `lib/elements.swift`: the lists of roles that can be pressed or typed into (from `app/Sources/OpenSkydiveClient/AX.swift`)
- `offhand`: some of the wording of the instant commands (from `src/openskydive/instant.py`)

Only the idea, with code of our own: pressing a button by its name after checking it again, waiting for the screen to react, not clicking if
the picture has changed around the target, several commands in one turn, and keeping the conversation short.

Its license:

```
MIT License

Copyright (c) 2026 Freefall contributors (original work, https://github.com/walidboulanouar/freefall)
Copyright (c) 2026 Open Skydive contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## OpenSkydive (Mars)

https://github.com/Mars-CRM-Agent/OpenSkydive, version 23846b88191189e53ea63d40de6684d4c1fe5a44, MIT License, Copyright (c) 2026 OpenSkydive contributors

Only the idea, with code of our own: the AI writes down a whole row of steps at once, and each one is checked before the next (`do_plan` in
`lib/mac-mcp.js`).

## DeepSeek Harness

https://github.com/deepseek-ai/deepseek-harness, read on 24 December 2026

Ideas, with code of our own: lending the clipboard to a text until an app has taken it, asking for several details of a button at once, asking
before an app is used for the first time, and working in a window in the background. In `lib/elements.swift` and `lib/mac-mcp.js`.

Adapted from its code: `lib/background.swift`, the details of the events for a covered window and the pauses between them. DeepSeek Harness has
them from Cua Driver (https://github.com/trycua/cua, MIT License, Copyright (c) 2025 Cua AI, Inc.), whose license has the same words as this one.

Its license:

```
MIT License

Copyright (c) 2026 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Hover (Prompt Advisers), https://github.com/promptadvisers/hover

Two ideas come from there, written anew: closing a browser tab with its own close button and checking that only that one is gone, and waiting until Chrome has built the list of what is on a page (`lib/elements.swift`).

```
MIT License

Copyright (c) 2026 Prompt Advisers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## DeskDive, https://github.com/lymvista/DeskDive (MIT or Apache License 2.0), read on 26 December 2026

One idea comes from there, with code of our own: keeping a feed of the screen open, so that the newest picture is always at hand (`lib/screen.swift`).

## Dardo, Benson, Jiwa, localdive, iCode Dive and Wingsuit

https://github.com/manurueda/dardo, https://github.com/kenveroworks/benson, https://github.com/AryaBandhu/jiwa, https://github.com/EschatiaLabs/localdive, https://github.com/icodehq/icode-dive and https://github.com/loperdev/wingsuit, read on 26 December 2026.

Only ideas, with code of our own: menu commands by their path (Dardo, Benson), asking the browser whether a page has loaded and the media keys (Benson), and ending a short command that is whole sooner than a sentence (Dardo, Jiwa, localdive).
