// A real terminal that nobody sees (a pseudo console of Windows), for console-test.js. What comes in on its input is typed there, and what the program shows comes out.
//   console.exe COLUMNS ROWS COMMAND LINE
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32.SafeHandles;

static class Terminal {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUPINFO { public int cb; public string a, b, c; public int x, y, w, h, cw, ch, fill, flags; public short show, more; public IntPtr more2, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct STARTUPINFOEX { public STARTUPINFO s; public IntPtr list; }
  [StructLayout(LayoutKind.Sequential)] struct PROCESS { public IntPtr process, thread; public int pid, tid; }
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool CreatePipe(out IntPtr read, out IntPtr write, IntPtr sa, int size);
  [DllImport("kernel32.dll")] static extern int CreatePseudoConsole(int size, IntPtr input, IntPtr output, int flags, out IntPtr console);
  [DllImport("kernel32.dll")] static extern void ClosePseudoConsole(IntPtr console);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool InitializeProcThreadAttributeList(IntPtr list, int n, int flags, ref IntPtr size);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool UpdateProcThreadAttribute(IntPtr list, int flags, IntPtr what, IntPtr value, IntPtr size, IntPtr a, IntPtr b);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool CreateProcess(string app, StringBuilder line, IntPtr a, IntPtr b, bool inherit, int flags, IntPtr env, string dir, ref STARTUPINFOEX s, out PROCESS p);
  [DllImport("kernel32.dll")] static extern int WaitForSingleObject(IntPtr h, int ms);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out int code);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

  static int Main(string[] a) {
    IntPtr inRead, inWrite, outRead, outWrite, console, size = IntPtr.Zero; CreatePipe(out inRead, out inWrite, IntPtr.Zero, 0); CreatePipe(out outRead, out outWrite, IntPtr.Zero, 0);
    int e = CreatePseudoConsole(int.Parse(a[1]) << 16 | int.Parse(a[0]), inRead, outWrite, 0, out console); if (e != 0) { Console.Error.WriteLine("no pseudo console: " + e); return 9; } CloseHandle(inRead); CloseHandle(outWrite);
    InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref size); var s = new STARTUPINFOEX { list = Marshal.AllocHGlobal(size) }; s.s.cb = Marshal.SizeOf(typeof(STARTUPINFOEX)); s.s.flags = 0x100;   // its own input and output are not those of this program
    InitializeProcThreadAttributeList(s.list, 1, 0, ref size); UpdateProcThreadAttribute(s.list, 0, new IntPtr(0x20016), console, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero);
    var line = new StringBuilder(); for (int i = 2; i < a.Length; i++) line.Append(i > 2 ? " " : "").Append('"').Append(a[i]).Append('"'); PROCESS p;
    if (!CreateProcess(null, line, IntPtr.Zero, IntPtr.Zero, false, 0x80000, IntPtr.Zero, null, ref s, out p)) { Console.Error.WriteLine("not started: " + Marshal.GetLastWin32Error()); return 8; }
    var shown = new Thread(delegate() { Pump(new FileStream(new SafeFileHandle(outRead, true), FileAccess.Read), Console.OpenStandardOutput()); }) { IsBackground = true }; shown.Start();
    new Thread(delegate() { Pump(Console.OpenStandardInput(), new FileStream(new SafeFileHandle(inWrite, true), FileAccess.Write)); }) { IsBackground = true }.Start();
    WaitForSingleObject(p.process, -1); int code; GetExitCodeProcess(p.process, out code); Thread.Sleep(200); ClosePseudoConsole(console); shown.Join(1000); return code;
  }
  static void Pump(Stream from, Stream to) { var b = new byte[4096]; try { for (int n; (n = from.Read(b, 0, b.Length)) > 0;) { to.Write(b, 0, n); to.Flush(); } } catch (IOException) { } }
}
