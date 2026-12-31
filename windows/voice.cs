// Offhand's voice: says answers aloud, with the voices that are on this computer. No text leaves it. windows/voice.js starts it, and decides what is said.
//   offhand-voice.exe [NAME]                   the loudspeakers
//   offhand-voice.exe --file FOLDER [NAME]     writes FOLDER\ID.wav instead, just as slowly as it would be heard, for tests. Then the loudspeakers and the keyboard stay untouched
//   takes   say ID TEXT, quiet (at once), voice NAME, esc (only with --file: as if you pressed Esc). When its input ends, it ends, in the middle of a word if need be
//   tells   ready NAME ALL-NAMES, begins ID, says ID SENTENCE (each one when it begins), ends ID WHY, problem WHY. Every "say" gets its "ends", also one that never began
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

// ---------------------------------------------------------------- words into sound
static class Mouth {
  static Windows.Media.SpeechSynthesis.SpeechSynthesizer now; static System.Speech.Synthesis.SpeechSynthesizer old;      // old: only if the first has no English voice, or not the one you want
  public static int Rate = 16000; public static string Name = "", Names = "";

  static T Wait<T>(Windows.Foundation.IAsyncOperation<T> o) {   // by hand, see Eyes.Wait in helper.cs
    for (int i = 0; o.Status == Windows.Foundation.AsyncStatus.Started; i++) { if (i > 15000) { o.Cancel(); throw new Exception("the voice of Windows doesn't answer"); } Thread.Sleep(1); }
    if (o.Status != Windows.Foundation.AsyncStatus.Completed) throw new Exception("the voice of Windows doesn't work"); return o.GetResults();
  }
  static bool Is(string name, string wanted) { return Regex.Replace(name, "^Microsoft ", "").StartsWith(Regex.Replace(wanted, "^Microsoft ", "", RegexOptions.IgnoreCase), StringComparison.OrdinalIgnoreCase); }
  // The one you name. Otherwise a "natural" one, should Windows ever give those to other programs; then the one that is chosen in Windows' settings; then an American one.
  public static void Choose(string wanted) {
    var names = new List<string>(); now = null; old = null; Name = "";
    try {
      var all = Windows.Media.SpeechSynthesis.SpeechSynthesizer.AllVoices.Where(v => v.Language.StartsWith("en", StringComparison.OrdinalIgnoreCase)).ToList(); names.AddRange(all.Select(v => v.DisplayName)); string own = "";
      try { own = Windows.Media.SpeechSynthesis.SpeechSynthesizer.DefaultVoice.Id; } catch { }
      var named = wanted == "" ? null : all.FirstOrDefault(v => Is(v.DisplayName, wanted));
      var best = named ?? all.OrderByDescending(v => ((v.DisplayName + v.Id).IndexOf("natural", StringComparison.OrdinalIgnoreCase) >= 0 ? 4 : 0) + (v.Id == own ? 2 : 0) + (v.Language == "en-US" ? 1 : 0)).FirstOrDefault();
      if (best != null && (named != null || wanted == "" || !Old(wanted, names))) {
        now = new Windows.Media.SpeechSynthesis.SpeechSynthesizer { Voice = best }; Name = best.DisplayName;
        try { now.Options.SpeakingRate = 1.06; now.Options.AppendedSilence = Windows.Media.SpeechSynthesis.SpeechAppendedSilence.Min; } catch { }      // not every voice can do that
      }
    } catch { now = null; }
    if (now == null && old == null) Old("", names);
    Names = string.Join(",", names.Distinct()); if (now == null && old == null) throw new Exception("There is no English voice on this computer. Settings, Time & language, Speech, Add voices.");
    Say("Hello.");                                          // the first time takes longer. It also tells the rate
  }
  static bool Old(string wanted, List<string> names) {      // the older voices, System.Speech. With a name: only if it is there
    try {
      var s = new System.Speech.Synthesis.SpeechSynthesizer(); var all = s.GetInstalledVoices().Where(v => v.Enabled && v.VoiceInfo.Culture.TwoLetterISOLanguageName == "en").Select(v => v.VoiceInfo.Name).ToList(); names.AddRange(all);
      var one = all.FirstOrDefault(n => wanted == "" || Is(n, wanted)); if (one == null) { s.Dispose(); return false; } s.SelectVoice(one); s.Rate = 1; old = s; Name = one; return true;
    } catch { return false; }
  }
  public static byte[] Say(string text) {                   // plain samples, 16 bit, one channel, without the silence around them
    byte[] w;
    if (now != null) using (var st = Wait(now.SynthesizeTextToStreamAsync(text))) using (var r = new Windows.Storage.Streams.DataReader(st.GetInputStreamAt(0))) { uint n = (uint)st.Size; Wait(r.LoadAsync(n)); w = new byte[n]; r.ReadBytes(w); }
    else using (var m = new MemoryStream()) { old.SetOutputToAudioStream(m, new System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, System.Speech.AudioFormat.AudioBitsPerSample.Sixteen, System.Speech.AudioFormat.AudioChannel.Mono)); old.Speak(text); old.SetOutputToNull(); w = m.ToArray(); Rate = 16000; return Trim(w, 0, w.Length); }
    for (int at = 12; at + 8 <= w.Length;) {                // a WAV is a row of pieces, each with its name and its length
      int size = Math.Min(BitConverter.ToInt32(w, at + 4), w.Length - at - 8); string piece = Encoding.ASCII.GetString(w, at, 4); if (size < 0) size = w.Length - at - 8;
      if (piece == "fmt ") { if (BitConverter.ToInt16(w, at + 10) != 1 || BitConverter.ToInt16(w, at + 22) != 16) throw new Exception("the voice of Windows gives another kind of sound"); Rate = BitConverter.ToInt32(w, at + 12); }
      if (piece == "data") return Trim(w, at + 8, size); at += 8 + size + (size & 1);
    }
    throw new Exception("the voice of Windows gave no sound");
  }
  static byte[] Trim(byte[] w, int from, int size) {        // it begins at the first sound, and ends 0.05 seconds after the last one
    int to = from + size / 2 * 2, a = from, b = to; while (a < to && Math.Abs((int)BitConverter.ToInt16(w, a)) < 60) a += 2; while (b > a && Math.Abs((int)BitConverter.ToInt16(w, b - 2)) < 60) b -= 2;
    a = Math.Max(from, a - Rate / 100 * 2); int end = b + Rate / 20 * 2; var o = new byte[Math.Max(0, end - a)]; Array.Copy(w, a, o, 0, Math.Max(0, Math.Min(end, to) - a)); return o;
  }
}

// ---------------------------------------------------------------- where the sound goes. Never more than 0.2 seconds are handed over in advance
abstract class Out : IDisposable { public abstract bool Room(); public abstract bool Empty(); public abstract void Write(byte[] b, int at, int n); public abstract void Cut(); public abstract void Wait(); public abstract void Dispose(); }

class Loudspeaker : Out {
  [StructLayout(LayoutKind.Sequential, Pack = 1)] struct FORMAT { public ushort tag, channels; public uint rate, bytes; public ushort block, bits, extra; }
  [StructLayout(LayoutKind.Sequential)] struct HEADER { public IntPtr data; public int length, got; public IntPtr user; public int flags, loops; public IntPtr next, reserved; }
  [DllImport("winmm.dll")] static extern int waveOutOpen(out IntPtr h, uint device, ref FORMAT f, IntPtr callback, IntPtr user, int flags);
  [DllImport("winmm.dll")] static extern int waveOutPrepareHeader(IntPtr h, IntPtr header, int size);
  [DllImport("winmm.dll")] static extern int waveOutUnprepareHeader(IntPtr h, IntPtr header, int size);
  [DllImport("winmm.dll")] static extern int waveOutWrite(IntPtr h, IntPtr header, int size);
  [DllImport("winmm.dll")] static extern int waveOutReset(IntPtr h);
  [DllImport("winmm.dll")] static extern int waveOutClose(IntPtr h);
  const int MANY = 4, QUEUED = 0x10; static readonly int SIZE = Marshal.SizeOf(typeof(HEADER));
  readonly IntPtr h; readonly IntPtr[] heads = new IntPtr[MANY]; readonly AutoResetEvent free = new AutoResetEvent(false); int next;
  public Loudspeaker(int rate, int block) {
    var f = new FORMAT { tag = 1, channels = 1, rate = (uint)rate, bytes = (uint)rate * 2, block = 2, bits = 16 };
    int e = waveOutOpen(out h, 0xFFFFFFFF, ref f, free.SafeWaitHandle.DangerousGetHandle(), IntPtr.Zero, 0x50000); if (e != 0) throw new Exception(e == 2 || e == 6 ? "There are no loudspeakers." : e == 4 ? "Another program has the loudspeakers for itself." : "Windows doesn't give out the loudspeakers (" + e + ").");
    for (int i = 0; i < MANY; i++) { heads[i] = Marshal.AllocHGlobal(SIZE); Marshal.StructureToPtr(new HEADER { data = Marshal.AllocHGlobal(block), length = block }, heads[i], false); waveOutPrepareHeader(h, heads[i], SIZE); }
  }
  bool Queued(int i) { return (((HEADER)Marshal.PtrToStructure(heads[i], typeof(HEADER))).flags & QUEUED) != 0; }
  public override bool Room() { return !Queued(next); }
  public override bool Empty() { return !Enumerable.Range(0, MANY).Any(Queued); }
  public override void Write(byte[] b, int at, int n) {
    var k = (HEADER)Marshal.PtrToStructure(heads[next], typeof(HEADER)); Marshal.Copy(b, at, k.data, n); k.length = n; Marshal.StructureToPtr(k, heads[next], false);
    int e = waveOutWrite(h, heads[next], SIZE); if (e != 0) throw new Exception("The loudspeakers are gone (" + e + ")."); next = (next + 1) % MANY;
  }
  public override void Cut() { waveOutReset(h); }
  public override void Wait() { free.WaitOne(10); }
  public override void Dispose() { waveOutReset(h); foreach (var x in heads) { waveOutUnprepareHeader(h, x, SIZE); Marshal.FreeHGlobal(((HEADER)Marshal.PtrToStructure(x, typeof(HEADER))).data); Marshal.FreeHGlobal(x); } waveOutClose(h); }
}

class Paper : Out {                                         // a file that holds exactly what would have been heard, with its gaps, and cut off where it was silenced
  readonly string path; readonly int rate; readonly MemoryStream sound = new MemoryStream(); readonly Stopwatch clock = new Stopwatch();
  public Paper(string path, int rate) { this.path = path; this.rate = rate; }
  long Heard { get { return clock.ElapsedMilliseconds * rate / 1000 * 2; } }
  public override bool Room() { return sound.Length - Heard < rate * 2 / 5; }
  public override bool Empty() { return Heard >= sound.Length; }
  public override void Write(byte[] b, int at, int n) { clock.Start(); long gap = Heard - sound.Length; if (gap > 0) sound.Write(new byte[gap], 0, (int)gap); sound.Write(b, at, n); }
  public override void Cut() { long h = Heard; clock.Stop(); if (h < sound.Length) sound.SetLength(h); }
  public override void Wait() { Thread.Sleep(5); }
  public override void Dispose() {
    using (var w = new BinaryWriter(File.Create(path))) { int n = (int)sound.Length; w.Write(0x46464952); w.Write(36 + n); w.Write(0x45564157); w.Write(0x20746D66); w.Write(16); w.Write((short)1); w.Write((short)1); w.Write(rate); w.Write(rate * 2); w.Write((short)2); w.Write((short)16); w.Write(0x61746164); w.Write(n); w.Write(sound.ToArray()); }
  }
}

// ---------------------------------------------------------------- saying it
static class Voice {
  class Job { public string id, text, why = ""; public volatile bool over; public ManualResetEvent before; public readonly ManualResetEvent done = new ManualResetEvent(false); public readonly BlockingCollection<KeyValuePair<string, byte[]>> made = new BlockingCollection<KeyValuePair<string, byte[]>>(2); }
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out System.Drawing.Point p);
  static readonly object maker = new object(), line = new object(); static ManualResetEvent last = new ManualResetEvent(true); static readonly Stream answers = Console.OpenStandardOutput();
  static volatile Job now; static volatile bool pretended; static string folder; static int pressed; static bool wasCorner;

  static void Gone() { Process.GetCurrentProcess().Kill(); }  // at once. Environment.Exit waits up to 5 seconds for the voice of Windows
  static void Tell(string s) { lock (line) { var b = Encoding.UTF8.GetBytes(s + "\n"); try { answers.Write(b, 0, b.Length); answers.Flush(); } catch { Gone(); } } }
  // Esc and the top-left corner silence it here, without a way round: that takes 0.06 seconds. When Offhand itself presses Esc in an app, it is much shorter than that.
  static bool Corner() { System.Drawing.Point p; return GetCursorPos(out p) && p.X >= 0 && p.Y >= 0 && p.X <= 2 && p.Y <= 2; }
  static string Hand() {
    if (folder != null) return pretended ? "esc" : ""; bool corner = Corner(); if (corner && !wasCorner) return "corner"; wasCorner = corner;
    if ((GetAsyncKeyState(0x1B) & 0x8000) == 0) { pressed = 0; return ""; } if (pressed == 0) pressed = Environment.TickCount | 1; return unchecked(Environment.TickCount - pressed) >= 50 ? "esc" : "";
  }
  static bool Over(Job j) { if (!j.over) { string h = Hand(); if (h != "") { j.why = h; j.over = true; } } return j.over; }

  // Each sentence is made while the one before is being heard: so a long text begins just as quickly as a short one, and can be ended at any moment.
  static IEnumerable<string> Pieces(string text) {
    return Regex.Split(text, @"(?<=[.!?][""'\u201D\u2019)\]]?)(?<!\b(?:Mr|Mrs|Ms|Dr|Prof|St|No|vs|etc|approx|e\.g|i\.e)\.)\s+").SelectMany(s => s.Length <= 600 ? new[] { s } : Regex.Matches(s, @".{1,400}(?:[,\s]|$)").Cast<Match>().Select(m => m.Value.Trim())).Where(s => s != "");
  }
  static void Make(Job j) {
    lock (maker) try { bool first = true; foreach (string s in Pieces(j.text)) { if (j.over) break; var b = Mouth.Say(s); if (!first) b = new byte[Mouth.Rate * 7 / 20 * 2].Concat(b).ToArray(); first = false; while (!j.over && !j.made.TryAdd(new KeyValuePair<string, byte[]>(s, b), 20)) { } } } catch (Exception e) { if (!j.over) Tell("problem\t" + e.Message); }
    j.made.CompleteAdding();
  }
  static void Say(Job j) {
    j.before.WaitOne(); {                                   // one after the other, in this order: the one before has told that it ended. A lock would let any of those that wait go first
      Out o = null; bool began = false;
      try {
        pressed = 0; pretended = false; if (folder == null) wasCorner = Corner(); KeyValuePair<string, byte[]> one; int block = Mouth.Rate / 20 * 2;
        while (!Over(j)) {
          if (!j.made.TryTake(out one, 10)) { if (j.made.IsCompleted) break; continue; } byte[] b = one.Value; bool told = false;
          if (o == null) { block = Mouth.Rate / 20 * 2; o = folder == null ? (Out)new Loudspeaker(Mouth.Rate, block) : new Paper(Path.Combine(folder, j.id + ".wav"), Mouth.Rate); }
          for (int i = 0; i < b.Length && !Over(j);) { if (!o.Room()) { o.Wait(); continue; } if (!began) { began = true; Tell("begins\t" + j.id); } if (!told) { told = true; Tell("says\t" + j.id + "\t" + one.Key.Replace('\t', ' ')); } int n = Math.Min(block, b.Length - i); o.Write(b, i, n); i += n; }
        }
        while (o != null && !Over(j) && !o.Empty()) o.Wait(); if (o != null && j.over) o.Cut();
      } catch (Exception e) { Tell("problem\t" + e.Message); } finally { j.over = true; try { if (o != null) o.Dispose(); } catch { } Tell("ends\t" + j.id + "\t" + j.why); j.done.Set(); }
    }
  }
  static void Quiet() { var j = now; now = null; if (j != null) j.over = true; }
  static void Begin(ThreadStart what) { new Thread(what) { IsBackground = true }.Start(); }

  static int Main(string[] a) {
    var rest = a.ToList(); if (rest.Count > 1 && rest[0] == "--file") { folder = rest[1]; rest.RemoveRange(0, 2); Directory.CreateDirectory(folder); }
    if (folder == null && !string.IsNullOrEmpty(Environment.GetEnvironmentVariable("OFFHAND_DRY_RUN"))) { Tell("problem\tA test wanted to use the real loudspeakers."); return 3; }
    Action<string> use = name => { lock (maker) try { Mouth.Choose(name); Tell("ready\t" + Mouth.Name + "\t" + Mouth.Names); } catch (Exception e) { Tell("problem\t" + e.Message); Gone(); } };
    use(string.Join(" ", rest));
    using (var r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false))) for (string l; (l = r.ReadLine()) != null;) {
      var p = l.Split(new[] { ' ' }, 3);
      if (p[0] == "say" && p.Length == 3) { Quiet(); var j = new Job { id = p[1], text = p[2], before = last }; last = j.done; now = j; Begin(delegate { Make(j); }); Begin(delegate { Say(j); }); }
      else if (p[0] == "quiet") Quiet(); else if (p[0] == "voice") { string name = l.Substring(5).Trim(); Quiet(); use(name); } else if (p[0] == "esc") pretended = true;
    }
    Gone(); return 0;                                       // whoever started it has ended, so it doesn't finish its sentence
  }
}
