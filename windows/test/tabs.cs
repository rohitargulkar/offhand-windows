// For tabs-test.js: closing tabs in a window that looks like a browser to UI Automation. As in watched.cs, all of it is on a desktop of its own that is never switched to, so nothing of it is on
// your screen. What the tabs do when they are closed is what Chrome and Edge did there on 29 December 2026, and what an app might do that is busy or asks something.
using System; using System.Collections.Generic; using System.IO; using System.Linq; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows; using System.Windows.Automation; using System.Windows.Automation.Peers; using System.Windows.Automation.Provider; using System.Windows.Controls; using System.Windows.Interop; using System.Windows.Threading;
using Dict = System.Collections.Generic.Dictionary<string, object>;

static class Test {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUP { public int cb; public string r, desktop, title; public int x, y, w, h, cx, cy, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct INFO { public IntPtr process, thread; public int pid, tid; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string name, IntPtr d, IntPtr m, int flags, uint access, IntPtr sec);
  [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string app, StringBuilder cmd, IntPtr a, IntPtr b, bool inherit, int flags, IntPtr env, string dir, ref STARTUP s, out INFO i);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  static readonly string ME = System.Reflection.Assembly.GetExecutingAssembly().Location; static string dir; static string At(string n) { return System.IO.Path.Combine(dir, n); }

  [STAThread] static int Main(string[] a) {
    if (a.Length > 1) { dir = a[1]; if (a[0] == "window") { Show(a[2]); return 0; } try { Checks(); } catch (Exception e) { Check("the checks run", false, e.ToString()); } File.WriteAllText(At("checked"), text.ToString()); return 0; }
    dir = a[0]; string name = "offhand-tabs-" + System.Diagnostics.Process.GetCurrentProcess().Id; var d = CreateDesktop(name, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero); if (d == IntPtr.Zero) { Console.WriteLine("FAIL  there is no desktop of its own: " + Marshal.GetLastWin32Error()); return 1; }
    var s = new STARTUP { desktop = name }; s.cb = Marshal.SizeOf(s); INFO i; if (CreateProcess(ME, new StringBuilder("\"" + ME + "\" checks \"" + dir + "\""), IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref s, out i)) WaitForSingleObject(i.process, 50000); Console.Write(File.Exists(At("checked")) ? File.ReadAllText(At("checked")) : "FAIL  the checks never ended\r\n"); CloseDesktop(d); return 0;
  }

  // ---- the window. A tab whose name begins with "Going" is in the list for a moment after it was closed, and has no answers any more
  class Tab : UserControl {
    public string Name_; public bool Going; public Action Pressed;
    protected override AutomationPeer OnCreateAutomationPeer() { return new Peer(this); }
    class Peer : UserControlAutomationPeer {
      readonly Tab t; public Peer(Tab t) : base(t) { this.t = t; } void Still() { if (t.Going) throw new ElementNotAvailableException(""); }
      protected override AutomationControlType GetAutomationControlTypeCore() { return AutomationControlType.TabItem; } protected override bool IsControlElementCore() { return true; }
      protected override string GetNameCore() { Still(); return t.Name_; } protected override string GetHelpTextCore() { Still(); return ""; } protected override bool IsEnabledCore() { Still(); return true; }
      protected override Rect GetBoundingRectangleCore() { Still(); return base.GetBoundingRectangleCore(); }
    }
  }
  class Cross : Button {
    public Action Press_; protected override AutomationPeer OnCreateAutomationPeer() { return new Peer(this); }
    class Peer : ButtonAutomationPeer, IInvokeProvider { readonly Cross c; public Peer(Cross c) : base(c) { this.c = c; } public override object GetPattern(PatternInterface p) { return p == PatternInterface.Invoke ? this : base.GetPattern(p); } void IInvokeProvider.Invoke() { c.Dispatcher.Invoke(c.Press_); } }
  }
  static void Show(string names) {
    var f = new Window { Title = "Pages", Left = 50, Top = 50, Width = 1000, Height = 500, ShowActivated = false, WindowStartupLocation = WindowStartupLocation.Manual }; var strip = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Top }; f.Content = strip;
    foreach (var name in names.Split('|')) {
      var t = new Tab { Name_ = name, Width = 150, Height = 40 }; var x = new Cross { Content = "Close", Width = 50 }; var in_ = new StackPanel { Orientation = Orientation.Horizontal }; in_.Children.Add(new TextBlock { Text = name }); if (!name.StartsWith("Fixed")) in_.Children.Add(x); t.Content = in_; strip.Children.Add(t);
      Action away = delegate { strip.Children.Remove(t); strip.UpdateLayout(); };
      x.Press_ = delegate {
        File.AppendAllText(At("pressed"), name + "\n");
        if (name.StartsWith("Going")) { t.Going = true; var c = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(400) }; c.Tick += delegate { c.Stop(); away(); }; c.Start(); }
        else if (name.StartsWith("Stuck")) t.Going = true; else if (name.StartsWith("Asks")) { } else if (name.StartsWith("Error")) { away(); throw new ElementNotAvailableException(""); } else if (name.StartsWith("All")) f.Dispatcher.BeginInvoke(new Action(f.Close));
        else if (name.StartsWith("Busy")) f.Dispatcher.BeginInvoke(new Action(delegate { strip.Children.Clear(); strip.UpdateLayout(); })); else away();
      };
    }
    f.Show(); File.WriteAllText(At("window.new"), "1"); File.Move(At("window.new"), At("window")); new Thread(delegate() { Thread.Sleep(20000); Environment.Exit(0); }) { IsBackground = true }.Start(); f.Closed += delegate { new Thread(delegate() { Thread.Sleep(3000); Environment.Exit(0); }) { IsBackground = true }.Start(); }; Dispatcher.Run();
  }

  // ---- the questions, as closeTabs() in lib/mac-mcp.js asks them
  static readonly StringBuilder text = new StringBuilder(); static void Check(string name, bool good, object what) { text.AppendLine((good ? "ok    " : "FAIL  ") + name + (good ? "" : "\n        " + what)); }
  static string Json(object o) { return new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(o); }
  static string With(string names, params string[] close) {   // the answer, as it goes to the tools
    foreach (var n in new[] { "window", "pressed" }) File.Delete(At(n)); var p = System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(ME, "window \"" + dir + "\" \"" + names + "\"") { UseShellExecute = false }); for (int i = 0; i < 200 && !File.Exists(At("window")); i++) Thread.Sleep(50); Thread.Sleep(300);
    try { return Json(Program.Else(new Dict { { "do", "names" }, { "args", new[] { "closetabs", p.Id.ToString() }.Concat(close).ToArray() } })); } catch (Exception e) { return Json(new Dict { { "error", (e.InnerException ?? e).Message } }) + " thrown: " + e.GetType().Name; } finally { try { p.Kill(); p.WaitForExit(3000); } catch (InvalidOperationException) { } }
  }
  static string Pressed { get { return File.Exists(At("pressed")) ? File.ReadAllText(At("pressed")).Replace("\n", ",") : ""; } }
  static void Checks() {
    Native.SetProcessDpiAwarenessContext(new IntPtr(-4)); string r;
    r = With("News|Chess|Otters", "Chess"); Check("a tab is closed, and the others are still there", r.Contains("\"closed\":[\"Chess\"]") && r.Contains("\"tabs\":[\"News\",\"Otters\"]") && Pressed == "Chess,", r + Pressed);
    r = With("News|Going chess|Otters", "Going chess"); Check("one that is still in the list for a moment, and answers nothing any more", r.Contains("\"closed\":[\"Going chess\"]") && r.Contains("\"tabs\":[\"News\",\"Otters\"]") && Pressed == "Going chess,", r);
    r = With("News|Error chess|Otters", "Error chess"); Check("one that has gone before its button has answered", r.Contains("\"closed\":[\"Error chess\"]") && Pressed == "Error chess,", r);
    r = With("News|Going chess|Going sea|Otters", "Going chess", "Going sea"); Check("two, one after the other", r.Contains("\"closed\":[\"Going chess\",\"Going sea\"]") && Pressed == "Going chess,Going sea,", r + Pressed);
    r = With("Chess|Chess|Otters", "Chess"); Check("one of two with the same name", r.Contains("\"closed\":[\"Chess\"]") && r.Contains("\"tabs\":[\"Chess\",\"Otters\"]") && Pressed == "Chess,", r + Pressed);
    r = With("News|Asks chess|Otters", "Asks chess", "Otters"); Check("one that asks something first is still open, and then nothing more is closed", r.Contains("\"closed\":[]") && r.Contains("\"left\":[\"Asks chess\"]") && Pressed == "Asks chess,", r + Pressed);
    r = With("News|Stuck chess|Otters", "Otters", "Stuck chess"); Check("if it can't be read afterwards, it doesn't count as closed, and the answer says why, and which one surely is", !r.Contains("\"closed\"") && r.Contains("Stuck chess") && r.Contains("can\\u0027t be read; surely closed: Otters"), r);
    r = With("News|Busy chess|Otters", "Busy chess"); Check("nor if there is suddenly no tab at all in its window", !r.Contains("\"closed\"") && r.Contains("can\\u0027t be read"), r);
    r = With("News|Fixed chess|Otters", "Fixed chess"); Check("one without a button of its own", r.Contains("\"closed\":[]") && r.Contains("\"noButton\":[\"Fixed chess\"]") && Pressed == "", r + Pressed);
    r = With("Chess", "Chess"); Check("never the last one, that would close the window", r.Contains("\"closed\":[]") && r.Contains("\"left\":[\"Chess\"]") && Pressed == "", r + Pressed);
    r = With("News|All chess", "All chess"); Check("if the whole window has gone, it is closed", r.Contains("\"closed\":[\"All chess\"]") && r.Contains("\"tabs\":[]"), r);
    r = With("News|Otters", "Chess"); Check("one that somebody else has closed already is neither", r.Contains("\"closed\":[]") && r.Contains("\"left\":[]") && r.Contains("\"tabs\":[\"News\",\"Otters\"]"), r);
    Esc.StopFile = At("STOP"); File.WriteAllText(At("STOP"), "Esc"); r = With("News|Chess|Otters", "Chess"); Check("after a stop, nothing is closed", r.Contains("\"error\":\"stopped\"") && Pressed == "", r + Pressed); File.Delete(At("STOP"));
  }
}
