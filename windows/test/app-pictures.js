// The states of the window of the app that are drawn into files, for app-test.js. Everything in them is made up
'use strict';
const talk = [['you', 'Open YouTube and play jazz'], ['step', 'Open youtube.com'], ['step', 'Click \u201CSearch\u201D'], ['step', 'Type \u201Cjazz\u201D and Enter'], ['hitch', 'Nothing was clicked: the page looks different now. This is how it looks.'], ['step', 'Click \u201CRelaxing Jazz \u2013 3 hours\u201D'], ['answer', 'YouTube is playing **Relaxing Jazz \u2013 3 hours**.'], ['done', 'Done in 10.2 s · 5 steps'],
  ['voice', 'What does this page say about otters?'], ['step', 'Read the words'], ['answer', 'Sea otters hold hands while they sleep, so that they don\u2019t drift apart. They also have the densest fur of any animal:\n- up to 150,000 hairs on a square centimetre\n- no layer of fat below it'], ['done', 'Done in 3.1 s · 1 step']];
const states = [
  { name: 'Nothing yet', lines: [], look: { mic: true } },
  { name: 'A conversation, and it is ready', lines: talk, look: { mic: true } },
  { name: 'It works', lines: talk.slice(0, 4), look: { busy: true, icon: 'progress' } },
  { name: 'A question', lines: [['you', 'Send this to Kim'], ['step', 'Click \u201CNew message\u201D'], ['step', 'Type \u201CHello Kim, see you at eight.\u201D']], look: { busy: true, ask: { id: 1, text: 'Can I send this message to Kim? \u201CHello Kim, see you at eight.\u201D', always: '', hint: '' } } },
  { name: 'The first 0.8 seconds', waits: true, lines: [['you', 'What time does PowerShell say?']], look: { busy: true, mic: true, ask: { id: 1, text: 'Can I run \u201CGet-Date\u201D in PowerShell?', always: 'normal commands in PowerShell', hint: 'Please click the answer for this one.' } } },
  { name: 'It waits for something', lines: [['voice', 'Tell me when the download is done'], ['step', 'Keep watching for the download'], ['watch', 'Waiting for the download. \u201CStop\u201D ends it.'], ['answer', 'I\u2019ll tell you when the download is done.'], ['done', 'Done in 2.4 s · 1 step']], look: { mic: true, watch: 'Waiting for the download' } },
  { name: 'It has happened, and more', text: 'open it and show me the second pa', lines: [['bell', 'The download is done: lecture.pdf.'], ['quick', 'Opened Notepad'], ['note', '\u201CAnd then we went home\u201D  Was that for me? Say it again.'], ['you', 'Delete the old ones'], ['step', 'Look for files'], ['stopped', 'Stopped: you clicked Stop'], ['problem', 'No connection to Claude. Check the internet, then try again.'], ['note', 'Now I can hear you.']], look: {} },
  { name: 'It has stopped by itself', dead: true, lines: [['you', 'Open YouTube'], ['problem', 'Offhand has stopped unexpectedly, and starts again by itself. If it was in the middle of a task, please look how far it got.'], ['problem', 'Offhand has stopped. Error: Cannot find module \u2018./words.js\u2019']], look: {} },
  { name: 'Small, with your words while you speak', w: 340, h: 320, lines: talk, look: { mic: true, spoken: true, title: 'and then turn it a bit louder, and also' } },
  { name: 'The microphone is starting', w: 340, h: 320, lines: talk.slice(0, 2), look: { busy: true, starts: true } }
];
module.exports = { states };
