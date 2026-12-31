// For still-test.js: a window that changes as real ones do (at once, late, in stages, fading in, without end, with a cursor that blinks), on a desktop of its own that is never switched to:
// nothing of it is on your screen, and it has neither your mouse nor your keyboard. The looks are those of helper.cs, only that they show this window. Twice the same program: the first
// makes that desktop, the second is the window and answers the questions.
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.Drawing.Imaging; using System.IO.Pipes; using System.Linq; using System.Runtime.InteropServices; using System.Security.AccessControl; using System.Security.Principal; using System.Text; using System.Threading; using System.Windows.Forms;
using Dict = System.Collections.Generic.Dictionary<string, object>;

static class Test {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUP { public int cb; public string r, desktop, title; public int x, y, w, h, cx, cy, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct INFO { public IntPtr process, thread; public int pid, tid; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string name, IntPtr d, IntPtr m, int flags, uint access, IntPtr sec);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, StringBuilder cmd, IntPtr a, IntPtr b, bool inherit, int flags, IntPtr env, string dir, ref STARTUP s, out INFO i);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint how);

  // One thing that comes: {at, x, y, w, h, colour, fade}. at: ms after "play", fade: how long until it is fully there. what: "spin" turns for ever, "caret" blinks, "loading" and "loaded" are what the browser says, "stop" is the file that Esc writes
  class Piece { public string what; public int at, x, y, w, h, fade; public Color colour; }
  static List<Piece> all = new List<Piece>(); static Stopwatch clock = Stopwatch.StartNew(); static int turn, lookMs, askMs; static bool web; static readonly object key = new object();
  static double shown, drawn;                          // what the window shows just now, in ms after "play": it only changes when its own clock ticks, as in an app
  class Pane : Form {
    public Pane() { FormBorderStyle = FormBorderStyle.None; StartPosition = FormStartPosition.Manual; Location = new Point(0, 0); ClientSize = new Size(1500, 1000); ShowInTaskbar = false; DoubleBuffered = true; Text = "Target"; }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override void OnPaint(PaintEventArgs e) {
      e.Graphics.Clear(Color.White); using (var f = new Font("Segoe UI", 12)) for (int i = 0; i < 20; i++) e.Graphics.DrawString("Some words that are always there, line " + i, f, Brushes.Black, 900, 40 + i * 40);
      List<Piece> now; lock (key) now = all.ToList(); double shown = drawn = Test.shown;
      foreach (var p in now) {
        double t = shown - p.at; if (t < 0 || p.what.StartsWith("load") || p.what == "stop") continue; double part = p.fade > 0 ? Math.Min(1, t / p.fade) : 1; var r = new Rectangle(p.x, p.y, p.w, p.h);
        if (p.what == "caret") { if ((int)(t / 530) % 2 == 0) e.Graphics.FillRectangle(Brushes.Black, r); }
        else if (p.what == "spin") using (var b = new SolidBrush(p.colour)) e.Graphics.FillPie(b, r, (float)(t * 0.7 % 360), 120);
        else using (var b = new SolidBrush(Color.FromArgb((int)(255 * part), p.colour))) e.Graphics.FillRectangle(b, r);
      }
    }
  }
  static Pane pane;
  static Bitmap Take(Rectangle r, bool pointer) {       // as long as a look at the real screen takes. What is seen is how it was at the beginning
    var t = Stopwatch.StartNew(); var b = new Bitmap(1920, 1200, PixelFormat.Format32bppRgb); using (var g = Graphics.FromImage(b)) { IntPtr dc = g.GetHdc(); PrintWindow(pane.Handle, dc, 0); g.ReleaseHdc(dc); }
    lock (key) seen = all.Count(p => p.what == "" && drawn >= p.at + p.fade); int left = lookMs - 5 - (int)t.ElapsedMilliseconds; if (left > 0) Thread.Sleep(left); return b;
  }
  static int seen, questions; static string stop = "";
  static object Answer(Dict q) {
    switch (Program.S(q, "do")) {
      case "screen": return new Dict { { "w", 1920 }, { "h", 1200 } }; case "state": return new Dict { { "x", 700 }, { "y", 700 }, { "idle", 100.0 }, { "held", new int[0] } };
      case "front": return new Dict { { "app", web ? "Google Chrome" : "Notepad" }, { "pid", 42 }, { "title", "Target" }, { "id", 7 } };
      case "names": { string what = ((System.Collections.IEnumerable)q["args"]).Cast<object>().First().ToString(); if (what != "page") return Names.Error("nothing"); questions++; double t = clock.Elapsed.TotalMilliseconds; Thread.Sleep(askMs); Piece p; lock (key) p = all.Where(k => k.what.StartsWith("load") && t >= k.at).OrderBy(k => k.at).LastOrDefault(); return new Dict { { "url", p == null || p.what == "loading" ? "https://before.example/" : "https://after.example/" }, { "title", "A page" }, { "loaded", p == null || p.what == "loaded" } }; }
      case "play": {                                   // from now on. what: a list of things, each as "what,at,x,y,w,h,colour,fade"
        var made = Program.S(q, "what").Split(new[] { ';' }, StringSplitOptions.RemoveEmptyEntries).Select(k => k.Split(',')).Select(k => new Piece { what = k[0], at = int.Parse(k[1]), x = int.Parse(k[2]), y = int.Parse(k[3]), w = int.Parse(k[4]), h = int.Parse(k[5]), colour = ColorTranslator.FromHtml(k[6]), fade = int.Parse(k[7]) }).ToList();
        lock (key) { stop = Program.S(q, "stop"); all = made; web = Program.B(q, "web"); lookMs = Program.I(q, "look"); askMs = Program.I(q, "ask"); clock.Restart(); shown = 0; questions = 0; } pane.Invoke(new Action(pane.Invalidate)); return new Dict { { "done", true } };
      }
      case "asked": return new Dict { { "questions", questions } };
      case "look": { var r = Eyes.Glance(false); r["seen"] = seen; return r; } case "ahead": case "picture": return Real(q); default: return Names.Error("unknown");
    }
  }
  static Func<Dict, object> Real;

  [STAThread] static int Main(string[] a) {
    if (a.Length == 1) { string name = "offhand-still-" + Process.GetCurrentProcess().Id; var d = CreateDesktop(name, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero); if (d == IntPtr.Zero) return 1; var me = System.Reflection.Assembly.GetExecutingAssembly().Location;
      var s = new STARTUP { desktop = name }; s.cb = Marshal.SizeOf(s); INFO i; if (!CreateProcess(me, new StringBuilder("\"" + me + "\" " + a[0] + " " + Process.GetCurrentProcess().Id), IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref s, out i)) return 1; WaitForSingleObject(i.process, 180000); return 0; }
    int parent = int.Parse(a[1]); new Thread(delegate() { try { Process.GetProcessById(parent).WaitForExit(); } catch { } Environment.Exit(0); }) { IsBackground = true }.Start();
    Native.SetProcessDpiAwarenessContext(new IntPtr(-4)); Real = Program.Else; Program.Else = Answer; Eyes.Take = Take; pane = new Pane(); var tick = new System.Windows.Forms.Timer { Interval = 10 }; tick.Tick += delegate { shown = clock.Elapsed.TotalMilliseconds; pane.Invalidate(); if (all.Any(p => p.what == "stop" && shown >= p.at) && !System.IO.File.Exists(stop)) System.IO.File.WriteAllText(stop, "Esc held down"); }; pane.Shown += delegate { tick.Start(); };
    var only = new PipeSecurity(); only.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, AccessControlType.Allow)); pane.HandleCreated += delegate { new Thread(delegate() { Program.Serve(a[0], only); }) { IsBackground = true }.Start(); };
    Application.Run(pane); return 0;
  }
}
