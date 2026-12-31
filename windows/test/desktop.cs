// For app-test.js: runs a program on a desktop of its own, which is never switched to, and writes down every window that can be seen there. So a black console window that only flashes for a
// moment is found, too. Nothing of it is on your screen, and it has neither your mouse nor your keyboard.
//   desktop.exe FOLDER COMMAND LINE      until the file "desk-end" is in FOLDER. The windows are in "desk-seen": class, title, program, and whether it was in front
using System; using System.Collections.Generic; using System.Diagnostics; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows.Forms;

static class Desk {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUP { public int cb; public string r, desktop, title; public int x, y, w, h, cx, cy, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct INFO { public IntPtr process, thread; public int pid, tid; }
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string name, IntPtr d, IntPtr m, int flags, uint access, IntPtr sec);
  [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetThreadDesktop(IntPtr h);
  [DllImport("user32.dll")] static extern bool EnumDesktopWindows(IntPtr d, Each f, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, StringBuilder cmd, IntPtr a, IntPtr b, bool inherit, int flags, IntPtr env, string dir, ref STARTUP s, out INFO i);

  [DllImport("winmm.dll")] static extern int timeBeginPeriod(int ms);

  [STAThread] static int Main(string[] a) {
    string dir = a[0], name = "offhand-desk-" + Process.GetCurrentProcess().Id; IntPtr d = CreateDesktop(name, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero); if (d == IntPtr.Zero) return 9;
    var line = new StringBuilder(); for (int k = 1; k < a.Length; k++) line.Append(k > 1 ? " " : "").Append(a[k].StartsWith("--") ? a[k] : "\"" + a[k] + "\"");
    // another program's window, right behind: what the AI wants to click, and what comes to the front if you type into Offhand's window
    var behind = new Thread(delegate() { SetThreadDesktop(d); var f = new Form { Text = "Behind it", StartPosition = FormStartPosition.Manual, Left = 0, Top = 0, Width = 5000, Height = 4000, ShowInTaskbar = false }; f.Shown += delegate { File.WriteAllText(Path.Combine(dir, "desk-behind"), f.Handle.ToInt64().ToString()); }; Application.Run(f); }) { IsBackground = true }; behind.SetApartmentState(ApartmentState.STA); behind.Start(); for (int k = 0; k < 200 && !File.Exists(Path.Combine(dir, "desk-behind")); k++) Thread.Sleep(20);
    var s = new STARTUP { desktop = name }; s.cb = Marshal.SizeOf(s); INFO i; if (!CreateProcess(null, line, IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref s, out i)) return 8; var seen = new HashSet<string>(); var known = new HashSet<string>(); int looks = 0; timeBeginPeriod(1);
    for (; !File.Exists(Path.Combine(dir, "desk-end")); looks++) {
      EnumDesktopWindows(d, delegate(IntPtr h, IntPtr l) {
        if (!IsWindowVisible(h)) return true; int pid; GetWindowThreadProcessId(h, out pid); if (!known.Add(h + " " + pid)) return true; var c = new StringBuilder(200); GetClassName(h, c, 200); var t = new StringBuilder(200); GetWindowText(h, t, 200); string p = ""; try { using (var x = Process.GetProcessById(pid)) p = x.ProcessName; } catch (ArgumentException) { } catch (InvalidOperationException) { }
        string one = c.ToString().Split(';')[0] + "|" + t + "|" + p; if (seen.Add(one)) File.AppendAllText(Path.Combine(dir, "desk-seen"), one + "\n"); return true;
      }, IntPtr.Zero); Thread.Sleep(1);
    }
    File.WriteAllText(Path.Combine(dir, "desk-looks"), looks.ToString()); CloseDesktop(d); return 0;
  }
}
