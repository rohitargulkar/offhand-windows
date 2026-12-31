// The microphone, and nothing else: writes what it hears to its output, 16,000 samples a second, 16 bit, one channel.
//   offhand-mic.exe              until its input closes, so it can't outlive whoever has started it
//   offhand-mic.exe FILE SECONDS into a file, for a comparison of speech models
// The microphone is open exactly as long as this program runs. Windows shows its own microphone sign for that time.
// When Windows' own mute switch (the key with the microphone) goes on or off, it writes "mute on" or "mute off" to its error output. A level says nothing about that: Windows removes
// noise, so a quiet room sounds the same as a muted microphone.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Devices { }
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevices { void A(); [PreserveSig] int Default(int flow, int role, out IDevice d); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevice { [PreserveSig] int Activate(ref Guid id, int context, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IVolume { void A(); void B(); void C(); void D(); void E(); void F(); void G(); void H(); void I(); void J(); void K(); void L(); [PreserveSig] int GetMute(out int on); }

static class Mic {
  [StructLayout(LayoutKind.Sequential, Pack = 1)] struct FORMAT { public ushort tag, channels; public uint rate, bytes; public ushort block, bits, extra; }
  [StructLayout(LayoutKind.Sequential)] struct HEADER { public IntPtr data; public int length, got; public IntPtr user; public int flags, loops; public IntPtr next, reserved; }
  [DllImport("winmm.dll")] static extern int waveInOpen(out IntPtr h, uint device, ref FORMAT f, IntPtr callback, IntPtr user, int flags);
  [DllImport("winmm.dll")] static extern int waveInPrepareHeader(IntPtr h, IntPtr header, int size);
  [DllImport("winmm.dll")] static extern int waveInAddBuffer(IntPtr h, IntPtr header, int size);
  [DllImport("winmm.dll")] static extern int waveInStart(IntPtr h);
  [DllImport("winmm.dll")] static extern int waveInReset(IntPtr h);
  [DllImport("winmm.dll")] static extern int waveInClose(IntPtr h);
  const int RATE = 16000, BLOCK = 800 * 2, MANY = 12;     // a block is 0.05 seconds
  static volatile bool end;

  static void WatchMute() {                                // it only looks, it never switches
    try {
      IDevice d; object o; var id = typeof(IVolume).GUID; if (((IDevices)new Devices()).Default(1, 0, out d) != 0 || d.Activate(ref id, 23, IntPtr.Zero, out o) != 0) return;
      for (int on, was = 0; !end; Thread.Sleep(400)) if (((IVolume)o).GetMute(out on) == 0 && on != was) { was = on; Console.Error.WriteLine(on == 0 ? "mute off" : "mute on"); }
    } catch (Exception) { }
  }
  static int Main(string[] a) {
    var f = new FORMAT { tag = 1, channels = 1, rate = RATE, bytes = RATE * 2, block = 2, bits = 16 }; var ready = new AutoResetEvent(false); IntPtr h;
    int e = waveInOpen(out h, 0xFFFFFFFF, ref f, ready.SafeWaitHandle.DangerousGetHandle(), IntPtr.Zero, 0x50000);
    if (e != 0) { Console.Error.WriteLine(e == 2 || e == 6 ? "There is no microphone." : e == 4 ? "Another program has the microphone for itself." : "Windows doesn't let Offhand use the microphone (" + e + "). Settings, Privacy & security, Microphone: let desktop apps access your microphone."); return 1; }
    int size = Marshal.SizeOf(typeof(HEADER)); var heads = new IntPtr[MANY];
    for (int i = 0; i < MANY; i++) { heads[i] = Marshal.AllocHGlobal(size); Marshal.StructureToPtr(new HEADER { data = Marshal.AllocHGlobal(BLOCK), length = BLOCK }, heads[i], false); waveInPrepareHeader(h, heads[i], size); waveInAddBuffer(h, heads[i], size); }
    long left = long.MaxValue; Stream o;
    if (a.Length == 2) {
      int bytes = (int)(double.Parse(a[1], System.Globalization.CultureInfo.InvariantCulture) * RATE) * 2; left = bytes; o = File.Create(a[0]); var w = new BinaryWriter(o);
      w.Write(0x46464952); w.Write(36 + bytes); w.Write(0x45564157); w.Write(0x20746D66); w.Write(16); w.Write((short)1); w.Write((short)1); w.Write(RATE); w.Write(RATE * 2); w.Write((short)2); w.Write((short)16); w.Write(0x61746164); w.Write(bytes);
    } else { o = Console.OpenStandardOutput(); new Thread(delegate() { try { var i = Console.OpenStandardInput(); var b = new byte[64]; while (i.Read(b, 0, 64) > 0) { } } catch { } end = true; }) { IsBackground = true }.Start(); }
    if (a.Length != 2) new Thread(WatchMute) { IsBackground = true }.Start();
    waveInStart(h); var block = new byte[BLOCK];
    try {
      for (int n = 0; !end && left > 0;) {
        ready.WaitOne(200);
        for (;;) {
          var k = (HEADER)Marshal.PtrToStructure(heads[n], typeof(HEADER)); if ((k.flags & 1) == 0 || end || left <= 0) break;
          Marshal.Copy(k.data, block, 0, k.got); int write = (int)Math.Min(left, k.got); o.Write(block, 0, write); o.Flush(); left -= write;
          k.flags &= ~1; k.got = 0; Marshal.StructureToPtr(k, heads[n], false); waveInAddBuffer(h, heads[n], size); n = (n + 1) % MANY;
        }
      }
    } catch (IOException) { }                             // nobody listens any more
    waveInReset(h); waveInClose(h); if (a.Length == 2) o.Dispose(); return 0;
  }
}
