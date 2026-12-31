# Parts and ideas from other projects

## Open Skydive

https://github.com/Anil-matcha/open-skydive, version c8b7d2a9c4631a951a42b41f5e0f4f7d28779de5

Adapted from its code, and changed for Offhand:

- `lib/mac-mcp.js`: the first version of the words that count as risky, the list of shell commands that are refused, and how they are
  recognised in disguise (from `src/openskydive/decide/local.py` and `src/openskydive/safety/gate.py`)
- `lib/elements.swift`, in the Mac version: the lists of roles that can be pressed or typed into (from `app/Sources/OpenSkydiveClient/AX.swift`)
- `offhand`, in the Mac version, and `windows/instant.js`: some of the wording of the instant commands (from `src/openskydive/instant.py`)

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
before an app is used for the first time, and working in a window in the background. In `lib/mac-mcp.js`, and in `lib/elements.swift` in the Mac version.

Adapted from its code: `lib/background.swift` in the Mac version, the details of the events for a covered window and the pauses between them. DeepSeek Harness has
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

Two ideas come from there, written anew: closing a browser tab with its own close button and checking that only that one is gone, and waiting until Chrome has built the list of what is on a page (`lib/elements.swift`, in the Mac version).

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

One idea comes from there, with code of our own: keeping a feed of the screen open, so that the newest picture is always at hand (`lib/screen.swift`, in the Mac version).

## Dardo, Benson, Jiwa, localdive, iCode Dive and Wingsuit

https://github.com/manurueda/dardo, https://github.com/kenveroworks/benson, https://github.com/AryaBandhu/jiwa, https://github.com/EschatiaLabs/localdive, https://github.com/icodehq/icode-dive and https://github.com/loperdev/wingsuit, read on 26 December 2026.

Only ideas, with code of our own: menu commands by their path (Dardo, Benson), asking the browser whether a page has loaded and the media keys (Benson), and ending a short command that is whole sooner than a sentence (Dardo, Jiwa, localdive).

## For understanding speech on Windows: downloaded, and not included

These are no part of Offhand, and none of their files are in this repository. `windows\install.ps1 -Voice` downloads them from the places below, if you want to talk to Offhand. By using them, you agree to their licenses. `windows/speech-files.json` has the address and the SHA-256 of each file.

- **The speech model: NVIDIA Parakeet Unified EN 0.6B**, https://huggingface.co/nvidia/parakeet-unified-en-0.6b, by NVIDIA. NVIDIA Open Model License: https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/. Offhand uses it in the form for sherpa-onnx (int8, not streaming), which has been converted by the account csukuangfj2: https://huggingface.co/csukuangfj2/sherpa-onnx-nemo-parakeet-unified-en-0.6b-int8-non-streaming, version 8a99bd99ad2c56dae89215b4523bfa090521a173. That page names no license of its own. The releases of sherpa-onnx have an archive with the same name.
- **The program that runs it: sherpa-onnx 2.0.4**, https://github.com/k2-fsa/sherpa-onnx, by the next-gen Kaldi team. Apache License 2.0: https://github.com/k2-fsa/sherpa-onnx/blob/master/LICENSE. From npm: https://www.npmjs.com/package/sherpa-onnx-node and https://www.npmjs.com/package/sherpa-onnx-win-x64. The second one has ONNX Runtime in it, https://github.com/microsoft/onnxruntime, MIT License, Copyright (c) Microsoft Corporation.
- **What notices a voice: Silero VAD**, https://github.com/snakers4/silero-vad, MIT License, Copyright (c) 2020-present Silero Team. Offhand uses the file `silero_vad.onnx` from the releases of sherpa-onnx, https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models. It is smaller than the one in Silero's own repository, and not the same file.
