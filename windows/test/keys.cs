// For risky-test.js: does Windows say with which letter a button can be pressed? Two questions, one of Windows itself and one of a program, on a desktop of their own that is never switched to (as in tabs.cs).
using System; using System.Collections.Generic; using System.IO; using System.Linq; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows.Forms;
using Dict = System.Collections.Generic.Dictionary<string, object>;

static class Test {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUP { public int cb; public string r, desktop, title; public int x, y, w, h, cx, cy, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct INFO { public IntPtr process, thread; public int pid, tid; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string name, IntPtr d, IntPtr m, int flags, uint access, IntPtr sec);
  [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int MessageBoxW(IntPtr h, string text, string title, int how);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, StringBuilder cmd, IntPtr a, IntPtr b, bool inherit, int flags, IntPtr env, string dir, ref STARTUP s, out INFO i);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms); [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr h, uint code);
  static readonly string ME = System.Reflection.Assembly.GetExecutingAssembly().Location;
  static INFO Begin(string desktop, string what) { var s = new STARTUP { desktop = desktop }; s.cb = Marshal.SizeOf(s); INFO i; CreateProcess(ME, new StringBuilder("\"" + ME + "\" " + what), IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref s, out i); return i; }

  [STAThread] static int Main(string[] a) {
    if (a[0] == "box") { MessageBoxW(IntPtr.Zero, "Do you want to delete it?", "A question", 3); return 0; }
    if (a[0] == "form") { var f = new Form { Text = "A program", Width = 400, Height = 200 }; int x = 10; foreach (string n in new[] { "&Save", "Do&n't Save", "Cancel" }) { f.Controls.Add(new Button { Text = n, Left = x, Top = 60, Width = 100 }); x += 110; } Application.Run(f); return 0; }
    if (a[0] == "look") { var said = new StringBuilder(); foreach (string what in new[] { "box", "form" }) { var p = Begin(null, what); string l = ""; for (int i = 0; i < 60 && l == ""; i++) { Thread.Sleep(100); try { var d = (Dict)Names.Answer(new[] { "keys", p.pid.ToString() }); object o; if (d.TryGetValue("items", out o)) l = string.Join(",", ((IEnumerable<Dict>)o).Select(k => k["name"] + "=" + k["key"])); if (!l.Contains("=Alt") && i < 59) l = ""; } catch (Exception e) { if (i == 59) l = e.Message; } } said.AppendLine(what + ": " + l); TerminateProcess(p.process, 0); } File.WriteAllText(a[1], said.ToString()); return 0; }
    string name = "offhand-keys-" + System.Diagnostics.Process.GetCurrentProcess().Id; var desk = CreateDesktop(name, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero); if (desk == IntPtr.Zero) return 1; var look = Begin(name, "look \"" + a[0] + "\""); if (WaitForSingleObject(look.process, 30000) != 0) TerminateProcess(look.process, 1); CloseDesktop(desk); return 0;
  }
}
