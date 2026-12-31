// Offhand as an app of its own, without a terminal: its window, the icon near the clock, and what keeps the program behind it alive. It is built together with button.cs into one program,
// so the hand, the bubble and all of this are one process. What thinks is the same offhand.js as in a terminal, started as `offhand.js --app` without a window, see app.js.
//   Offhand.exe              starts it and opens its window. If it is there already, that one comes to the front: there is only ever one
//   Offhand.exe --field      the same, with the field at the hand instead (Alt + the Copilot key)
//   Offhand.exe --quiet      the same, with nothing but the hand (when Windows starts)          Offhand.exe --quit   ends all of it
//   Offhand.exe --paint BOARD.png [dark] [contrast]   draws states of the window into files     Offhand.exe --icon FILE.ico   draws the icon, or the icons near the clock into a FILE.png
// Between the two programs, one line of JSON each time:
//   from offhand.js   what the hand has to show, as for a terminal (button.cs), and {app: "run", folder, mic: what it has read in app-mic}, {app: "line", kind, text}, {app: "got", n}
//   to offhand.js     what you click and type, as from the hand, and {do: "mic", on}, {do: "quit"}. Each has a number n. What wasn't got is sent again after a restart, so nothing is lost
// How offhand.js ends says what comes next: 0 you have quit, 75 there is a new version of it, 76 there is a new version of this program as well. Anything else is a crash.
// As long as nothing is behind this program, a small process looks after it (guard() in app.js), so that a crash is never silent. If it crashes again and again, --gone says so.
// Files in the state folder: app (where Node and offhand.js are, from install.ps1), conversation (the lines of the window, as long as it runs), again-app, again-window and again-last (from one
// version to the next), guarded (for that small process), app-mic (what you have said about the microphone while nothing was there to hear it), app-blocked (a version that Windows didn't start), app-crashes, window-place. For tests: --unseen shows nothing at all, --tested only runs on a desktop that nobody sees. Then it takes orders from the file `orders`, and answers in `replies`.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;
using Dict = System.Collections.Generic.Dictionary<string, object>;

// ---------------------------------------------------------------- what Windows is asked for

static class Shell {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct TRAY {
    public int size; public IntPtr h; public uint id, flags, call; public IntPtr icon; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string tip; public uint state, mask;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string info; public uint version; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 64)] public string title; public uint more; public Guid guid; public IntPtr balloon;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct ENTRY { public int size, usage, pid; public IntPtr heap; public int module, threads, parent, prio, flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string exe; }
  delegate IntPtr HookProc(int code, IntPtr w, IntPtr l);
  [DllImport("shell32.dll", CharSet = CharSet.Unicode)] public static extern bool Shell_NotifyIcon(int what, ref TRAY d);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int RegisterWindowMessage(string s);
  [DllImport("user32.dll")] static extern IntPtr CreatePopupMenu();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool AppendMenu(IntPtr m, uint flags, UIntPtr id, string text);
  [DllImport("user32.dll")] static extern bool SetMenuDefaultItem(IntPtr m, uint item, uint byPlace);
  [DllImport("user32.dll")] static extern int TrackPopupMenuEx(IntPtr m, uint flags, int x, int y, IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool DestroyMenu(IntPtr m);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll", SetLastError = true)] static extern IntPtr CreateIconFromResourceEx(byte[] b, int n, bool icon, int version, int w, int h, int flags);
  [DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr LoadImage(IntPtr module, IntPtr name, int kind, int w, int h, int flags);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandle(string n);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int MessageBox(IntPtr h, string text, string title, int how);
  [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int size);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(Native.POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetActiveWindow();
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int pid);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern IntPtr GetThreadDesktop(uint thread);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h, int what, StringBuilder s, int size, out int need);
  [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int id, HookProc f, IntPtr module, uint thread);
  [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr h, int code, IntPtr w, IntPtr l);
  [DllImport("uxtheme.dll", EntryPoint = "#135")] static extern int AllowDark(int how);
  [DllImport("uxtheme.dll", EntryPoint = "#136")] static extern void FlushMenus();
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(int what, int pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32First(IntPtr s, ref ENTRY e);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32Next(IntPtr s, ref ENTRY e);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

  public static bool Tested;                           // then no key is made up: that would reach the real keyboard
  // Windows only lets a program take the keyboard that has just had some input. The key means nothing to anybody
  public static void Front(IntPtr h) {
    if (IsIconic(h)) Native.ShowWindow(h, 9);
    for (int i = 0; i < 6 && Native.GetForegroundWindow() != h; i++) {
      uint p, me = GetCurrentThreadId(), other = Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out p); if (!Tested) { keybd_event(0xE8, 0, 0, UIntPtr.Zero); keybd_event(0xE8, 0, 2, UIntPtr.Zero); }
      bool tied = other != 0 && other != me && !Tested && AttachThreadInput(me, other, true); BringWindowToTop(h); Native.SetForegroundWindow(h); if (tied) AttachThreadInput(me, other, false); if (Native.GetForegroundWindow() != h) Thread.Sleep(20);
    }
  }
  public static void Dwm(IntPtr h, int what, int v) { try { DwmSetWindowAttribute(h, what, ref v, 4); } catch (DllNotFoundException) { } }
  public static string Desktop() { var s = new StringBuilder(200); int n; return GetUserObjectInformation(GetThreadDesktop(GetCurrentThreadId()), 2, s, 400, out n) ? s.ToString() : "Default"; }
  public static string Id(string state) { using (var h = SHA256.Create()) return string.Concat(h.ComputeHash(Encoding.UTF8.GetBytes(state.ToLowerInvariant())).Take(6).Select(b => b.ToString("x2"))); }   // the same in key.cs
  public static IntPtr Icon(byte[] png, int size) { return CreateIconFromResourceEx(png, png.Length, true, 0x30000, size, size, 0); }
  public static IntPtr OwnIcon(int size) { return LoadImage(GetModuleHandle(null), new IntPtr(32512), 1, size, size, 0); }

  // The menu of Windows itself: it knows the keyboard and screen readers. Returns the number of what was chosen, or 0. A choice made by a program doesn't count, so the AI can't switch the microphone on
  public static int Menu(IntPtr h, List<string[]> items, int x, int y, bool dark) {
    try { AllowDark(dark ? 2 : 3); FlushMenus(); } catch (EntryPointNotFoundException) { } catch (DllNotFoundException) { }
    IntPtr m = CreatePopupMenu(); for (int i = 0; i < items.Count; i++) if (items[i] == null) AppendMenu(m, 0x800, UIntPtr.Zero, null); else AppendMenu(m, items[i][2] == "on" ? 8u : 0u, new UIntPtr((uint)i + 1), items[i][1]);
    SetMenuDefaultItem(m, 0, 1); bool madeUp = false, held = false; HookProc seen = delegate(int code, IntPtr w, IntPtr l) { int msg = Marshal.ReadInt32(l, 8); if (msg == 0x100) madeUp = Keeper.Injected(Marshal.ReadInt32(l, 16)); else if (msg == 0x201 || msg == 0x204) held = !Keeper.Injected(msg == 0x201 ? 1 : 2); else if (msg == 0x202 || msg == 0x205) madeUp = !held || Keeper.Injected(-1); return CallNextHookEx(IntPtr.Zero, code, w, l); };
    IntPtr hook = SetWindowsHookEx(-1, seen, IntPtr.Zero, GetCurrentThreadId()); Native.SetForegroundWindow(h);          // or it wouldn't close when you click somewhere else
    int n = TrackPopupMenuEx(m, 0x100 | 0x2 | (GetSystemMetrics(40) != 0 ? 8u : 0u), x, y, h, IntPtr.Zero); PostMessage(h, 0, IntPtr.Zero, IntPtr.Zero); if (hook != IntPtr.Zero) UnhookWindowsHookEx(hook); GC.KeepAlive(seen); DestroyMenu(m); return madeUp ? 0 : n;
  }

  // Ends what a program that is gone has left behind: what it had started itself, and what that had. Of the helper only itself, because the apps that it has opened are yours
  public static void Leftovers(int gone, DateTime since) {
    var all = new List<KeyValuePair<int, int>>(); IntPtr s = CreateToolhelp32Snapshot(2, 0); var e = new ENTRY { size = Marshal.SizeOf(typeof(ENTRY)) }; if (Process32First(s, ref e)) do all.Add(new KeyValuePair<int, int>(e.pid, e.parent)); while (Process32Next(s, ref e)); CloseHandle(s);
    var end = new List<Process>(); Action<int, DateTime> under = null; under = delegate(int parent, DateTime from) {
      foreach (var k in all.Where(x => x.Value == parent && x.Key != parent)) try {
        var p = Process.GetProcessById(k.Key); if (p.StartTime < from || !Regex.IsMatch(p.ProcessName, "^(node|claude|conhost|cmd|offhand-.*)$", RegexOptions.IgnoreCase)) continue;      // an old number may belong to somebody else by now
        end.Add(p); if (!p.ProcessName.StartsWith("offhand-helper", StringComparison.OrdinalIgnoreCase)) under(k.Key, p.StartTime);
      } catch (ArgumentException) { } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { }
    };
    under(gone, since); foreach (var p in end) try { p.Kill(); } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { } foreach (var p in end) try { p.WaitForExit(1000); } catch (System.ComponentModel.Win32Exception) { } catch (InvalidOperationException) { }
  }
}

// Something to click. For screen readers it is a button, but there is no way to press it through Windows (as the AI's tools can with other apps): "Yes" has to come from you
class Press : ContentControl {
  public Press(string act, string name, FrameworkElement look, Brush ring) {
    Tag = act; Content = look; AutomationProperties.SetName(this, name); Focusable = true; VerticalAlignment = VerticalAlignment.Center; var s = new Style(); var t = new ControlTemplate(); var r = new FrameworkElementFactory(typeof(Rectangle));
    r.SetValue(Shape.StrokeProperty, ring); r.SetValue(Shape.StrokeThicknessProperty, 1.6); r.SetValue(Rectangle.RadiusXProperty, 9.0); r.SetValue(Rectangle.RadiusYProperty, 9.0); r.SetValue(FrameworkElement.MarginProperty, new Thickness(-1, 1.5, -1, 1.5)); t.VisualTree = r; s.Setters.Add(new Setter(Control.TemplateProperty, t)); FocusVisualStyle = s;
  }
  protected override AutomationPeer OnCreateAutomationPeer() { return new Peer(this); }
  class Peer : FrameworkElementAutomationPeer { public Peer(Press p) : base(p) { } protected override AutomationControlType GetAutomationControlTypeCore() { return AutomationControlType.Button; } protected override bool IsControlElementCore() { return true; } protected override bool IsContentElementCore() { return true; } }
}

class Said { public string kind = "note", text = ""; }

// ---------------------------------------------------------------- what is in the window. It is no window itself, so it can also be drawn into a file

class Page {
  public readonly Grid Root = new Grid { UseLayoutRounding = true, SnapsToDevicePixels = true };
  public readonly TextBox Box = new TextBox { FontSize = 13, BorderThickness = new Thickness(0), Background = Brushes.Transparent, Padding = new Thickness(0), TextWrapping = TextWrapping.Wrap, MaxHeight = 92, VerticalAlignment = VerticalAlignment.Center, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
  public Look look = new Look(); public bool dead, starting, ready = true; public string pressed = "";
  readonly Scene ink; readonly List<Said> all; Said held; string card_ = "", field_ = "", foot_ = "";
  readonly RichTextBox text = new RichTextBox { IsReadOnly = true, IsUndoEnabled = false, BorderThickness = new Thickness(0), Background = Brushes.Transparent, Padding = new Thickness(11, 0, 11, 4), VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled };
  readonly StackPanel empty = new StackPanel { VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Center, IsHitTestVisible = false, Margin = new Thickness(24, 0, 24, 0) };
  readonly Border card = new Border { CornerRadius = new CornerRadius(13), Margin = new Thickness(16, 4, 16, 6), Padding = new Thickness(12, 10, 10, 8), BorderThickness = new Thickness(1) }, field = new Border { CornerRadius = new CornerRadius(13), Margin = new Thickness(16, 6, 16, 0), Padding = new Thickness(12, 5, 6, 5), MinHeight = 40, BorderThickness = new Thickness(1) };
  readonly TextBlock wish = new TextBlock { FontSize = 13, IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(2, 0, 4, 0), TextTrimming = TextTrimming.CharacterEllipsis };
  readonly ContentControl send = new ContentControl { Focusable = false, VerticalAlignment = VerticalAlignment.Bottom, Margin = new Thickness(6, 0, 0, 0) }; readonly Grid foot = new Grid { Margin = new Thickness(18, 5, 16, 9), MinHeight = 28 };

  public Page(Scene ink, List<Said> all, Look look) {
    this.ink = ink; this.all = all; this.look = look; if (look.ask != "") held = all.LastOrDefault(l => l.kind == "question"); System.Windows.Documents.TextElement.SetFontFamily(Root, Scene.FONT); foreach (Control c in new Control[] { Box, text }) c.FontFamily = Scene.FONT;
    Root.Resources.Add(typeof(System.Windows.Controls.Primitives.ScrollBar), XamlReader.Parse(BAR));
    for (int i = 0; i < 4; i++) Root.RowDefinitions.Add(new RowDefinition { Height = i == 0 ? new GridLength(1, GridUnitType.Star) : GridLength.Auto });
    var line = new Grid(); line.ColumnDefinitions.Add(new ColumnDefinition()); line.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto }); Grid.SetColumn(send, 1); foreach (UIElement e in new UIElement[] { wish, Box, send }) line.Children.Add(e); field.Child = line;
    foreach (ColumnDefinition c in new[] { new ColumnDefinition { Width = GridLength.Auto }, new ColumnDefinition { Width = GridLength.Auto }, new ColumnDefinition { Width = GridLength.Auto }, new ColumnDefinition() }) foot.ColumnDefinitions.Add(c);
    UIElement[] rows = { text, card, field, foot }; for (int i = 0; i < 4; i++) { Grid.SetRow(rows[i], i); Root.Children.Add(rows[i]); } Root.Children.Add(empty);
    AutomationProperties.SetName(Box, "Tell Offhand what to do"); AutomationProperties.SetName(text, "What was said and done"); Box.TextChanged += delegate { Paint(); }; Box.GotKeyboardFocus += delegate { Edge(); }; Box.LostKeyboardFocus += delegate { Edge(); }; Theme();
  }
  const string BAR = "<Style xmlns=\"http://schemas.microsoft.com/winfx/2006/xaml/presentation\" xmlns:x=\"http://schemas.microsoft.com/winfx/2006/xaml\" TargetType=\"ScrollBar\"><Setter Property=\"Width\" Value=\"12\"/><Setter Property=\"MinWidth\" Value=\"12\"/><Setter Property=\"Template\"><Setter.Value><ControlTemplate TargetType=\"ScrollBar\"><Grid Background=\"Transparent\"><Track x:Name=\"PART_Track\" IsDirectionReversed=\"True\">" +
    "<Track.DecreaseRepeatButton><RepeatButton Command=\"ScrollBar.PageUpCommand\" Opacity=\"0\" Focusable=\"False\"/></Track.DecreaseRepeatButton><Track.IncreaseRepeatButton><RepeatButton Command=\"ScrollBar.PageDownCommand\" Opacity=\"0\" Focusable=\"False\"/></Track.IncreaseRepeatButton>" +
    "<Track.Thumb><Thumb><Thumb.Template><ControlTemplate TargetType=\"Thumb\"><Border Background=\"Transparent\"><Border CornerRadius=\"3\" Margin=\"3,2\" Background=\"#80808080\"/></Border></ControlTemplate></Thumb.Template></Thumb></Track.Thumb></Track></Grid></ControlTemplate></Setter.Value></Setter></Style>";
  Brush Ink(double a) { return Scene.B(ink.Ink, ink.strong && a >= 0.5 ? 1 : a); }
  Brush Line(double a) { return Scene.B(ink.Ink, ink.strong ? 0.65 : a); }
  static bool Same(ref string was, string now) { bool same = was == now; was = now; return same; }

  // ---- light and dark
  public void Theme() {
    Root.Background = Scene.B(ink.Tint, 1); Box.Foreground = Box.CaretBrush = Ink(1); Box.SelectionBrush = text.SelectionBrush = SystemColors.HighlightBrush; wish.Foreground = Ink(0.62); card.Background = field.Background = Ink(0.05); card.BorderBrush = Line(0.2); Edge();
    var doc = new FlowDocument { FontFamily = Scene.FONT, FontSize = 13, TextAlignment = TextAlignment.Left }; foreach (var l in all) if (l != held) doc.Blocks.Add(Block(l)); First(doc); text.Document = doc; card_ = field_ = foot_ = "\n";
    empty.Children.Clear(); empty.Children.Add(new Border { Width = 40, Height = 40, Child = new System.Windows.Shapes.Path { Data = Scene.HAND, Fill = Ink(0.85), Stretch = Stretch.Uniform }, Margin = new Thickness(0, 0, 0, 12) });
    empty.Children.Add(Words("Tell me what to do", 15, FontWeights.SemiBold, 1)); empty.Children.Add(Words("Type it here, or click the hand on your screen. For example: open YouTube and play jazz.", 12, FontWeights.Normal, 0.77)); empty.Children.Add(Words("To stop everything, hold Esc.", 12, FontWeights.Normal, 0.77)); Paint(); End();
  }
  void Edge() { field.BorderBrush = Line(Box.IsKeyboardFocused ? 0.5 : 0.2); }
  TextBlock Words(string s, double size, FontWeight w, double a) { return new TextBlock { Text = s, FontSize = size, FontWeight = w, Foreground = Ink(a), TextWrapping = TextWrapping.Wrap, TextAlignment = TextAlignment.Center, MaxWidth = 300, Margin = new Thickness(0, 0, 0, 5) }; }

  // ---- the conversation
  static readonly Dictionary<string, string> SIGNS = new Dictionary<string, string> { { "question", "question" }, { "problem", "alert" }, { "hitch", "alert" }, { "stopped", "stopped" }, { "quick", "flash" }, { "watch", "eye" }, { "bell", "bell" } };
  Block Block(Said l) {
    if (l.kind == "you" || l.kind == "voice") {
      var row = new DockPanel(); if (l.kind == "voice") { var m = new Border { Child = ink.Symbol("mic", 0.85), Margin = new Thickness(-2, 1.5, 5, 0), VerticalAlignment = VerticalAlignment.Top }; DockPanel.SetDock(m, Dock.Left); row.Children.Add(m); }
      row.Children.Add(new TextBlock { Text = l.text, FontSize = 13, Foreground = Ink(1), TextWrapping = TextWrapping.Wrap }); return new BlockUIContainer(new Border { Child = row, CornerRadius = new CornerRadius(13), Background = Ink(ink.dark ? 0.12 : 0.08), Padding = new Thickness(12, 7, 12, 8), Margin = new Thickness(48, 0, 0, 0), HorizontalAlignment = HorizontalAlignment.Right }) { Margin = new Thickness(0, 12, 0, 6) };
    }
    bool small = l.kind == "step" || l.kind == "hitch" || l.kind == "stopped" || l.kind == "watch", faint = l.kind == "done" || l.kind == "note", heavy = l.kind == "question" || l.kind == "bell"; double above = small || faint ? 2 : 6, left = 0; string sign;
    var p = new Paragraph { FontSize = small || faint ? 12 : 13, Foreground = Ink(small ? 0.77 : faint ? 0.62 : 1), FontWeight = heavy ? FontWeights.SemiBold : FontWeights.Normal };
    if (SIGNS.TryGetValue(l.kind, out sign)) { p.Inlines.Add(new InlineUIContainer(new Border { Child = ink.Symbol(sign, 0.8), Margin = new Thickness(0, 0, 6, 0), Width = 14.4 }) { BaselineAlignment = BaselineAlignment.Center }); left = 20.4; }
    p.TextIndent = -left; p.Margin = new Thickness(left, above, 0, l.kind == "done" || l.kind == "stopped" ? 6 : above / 2);
    var parts = l.kind == "answer" ? Regex.Split(l.text.Replace("`", ""), @"\*\*(.+?)\*\*", RegexOptions.Singleline) : new[] { l.text };   // Claude sometimes writes **like this**
    for (int i = 0; i < parts.Length; i++) { var lines = parts[i].Split('\n'); for (int k = 0; k < lines.Length; k++) { if (k > 0) p.Inlines.Add(new LineBreak()); if (lines[k] != "") p.Inlines.Add(new Run(lines[k]) { FontWeight = i % 2 == 1 ? FontWeights.SemiBold : p.FontWeight }); } } return p;
  }
  public void Add(Said l) {                           // it is in the list already
    if (l.kind == "question" && look.ask != "") { held = l; return; }                                       // it stands above its buttons, until it has been answered
    bool end = text.VerticalOffset + text.ViewportHeight >= text.ExtentHeight - 24 || l.kind == "you" || l.kind == "voice"; text.Document.Blocks.Add(Block(l)); First(text.Document); while (text.Document.Blocks.Count > all.Count) text.Document.Blocks.Remove(text.Document.Blocks.FirstBlock);
    empty.Visibility = Visibility.Collapsed; if (end) End();
  }
  static void First(FlowDocument d) { var b = d.Blocks.FirstBlock; if (b != null) b.Padding = new Thickness(0, 9, 0, 0); }   // some air above, which scrolls along. The margin of the first one doesn't count
  public void End() { text.ScrollToEnd(); text.Dispatcher.BeginInvoke(DispatcherPriority.Loaded, new Action(text.ScrollToEnd)); }

  // ---- all that is below it
  public void Paint() {
    if (held != null && look.ask == "") { var l = held; held = null; Add(l); } empty.Visibility = all.Count == 0 && look.ask == "" ? Visibility.Visible : Visibility.Collapsed; bool asks = look.ask != "", blank = Box.Text.Trim() == "", stops = look.busy || look.watch != "";
    if (!Same(ref card_, look.ask + "\n" + look.always + "\n" + look.hint + ready + pressed + dead)) {
      card.Visibility = asks ? Visibility.Visible : Visibility.Collapsed; card.Child = null; if (asks) {
        var c = new StackPanel(); var row = new DockPanel(); var m = new Border { Child = ink.Symbol("question", 0.85), Margin = new Thickness(0, 1.5, 7, 0), VerticalAlignment = VerticalAlignment.Top }; DockPanel.SetDock(m, Dock.Left); row.Children.Add(m); row.Children.Add(new TextBlock { Text = look.ask, FontSize = 13, Foreground = Ink(1), TextWrapping = TextWrapping.Wrap });
        c.Children.Add(new ScrollViewer { Content = row, MaxHeight = 220, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Focusable = false }); if (look.hint != "") c.Children.Add(new TextBlock { Text = look.hint, FontSize = 12, Foreground = Ink(0.77), TextWrapping = TextWrapping.Wrap, Margin = new Thickness(22, 5, 0, 0) });
        var b = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(22, 7, 0, 0), Opacity = ready ? 1 : 0.4 }; b.Children.Add(Button(look.always == "" ? "Yes" : "Just this time", "yes", 0)); if (look.always != "") b.Children.Add(Button("Always", "always", 6)); b.Children.Add(Button("No", "no", 6)); c.Children.Add(b); card.Child = c;
      }
    }
    wish.Text = asks ? "What should I do?" : dead ? "Offhand has stopped" : look.spoken && look.title != "" ? Scene.Fit(look.title, 13, FontWeights.Normal, Math.Max(150, field.ActualWidth - 70), 1, 0) : look.busy ? "Say something new" : "Ask Offhand"; wish.Visibility = Box.Text == "" ? Visibility.Visible : Visibility.Hidden;
    if (!Same(ref field_, (stops && blank) + "" + blank + pressed)) {
      if (stops && blank) send.Content = Button("Stop", "stop", 0); else {
        var g = new Grid { Width = 28, Height = 28, Background = Brushes.Transparent }; g.Children.Add(new Ellipse { Fill = Ink(blank ? 0.08 : pressed == "send" ? 0.3 : 0.175) }); g.Children.Add(new System.Windows.Shapes.Path { Data = Geometry.Parse("M 14 19.6 V 8.8 M 9.6 13 L 14 8.6 L 18.4 13"), Stroke = Ink(blank ? 0.4 : 1), StrokeThickness = 1.7, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round, StrokeLineJoin = PenLineJoin.Round }); send.Content = new Press("send", "Send", g, Ink(0.8));
      }
    }
    if (Same(ref foot_, look.mic + "" + look.starts + dead + look.watch + look.busy + starting + pressed)) return; foot.Children.Clear();
    Action<UIElement, int> put = delegate(UIElement e, int at) { Grid.SetColumn(e, at); foot.Children.Add(e); }; put(new Border { Child = ink.Symbol(look.mic ? "mic" : "quiet", 0.85), Margin = new Thickness(0, 0, 6, 0) }, 0);
    put(new TextBlock { Text = look.mic ? "Microphone on" : look.starts ? "Microphone is starting\u2026" : "Microphone off", FontSize = 12, Foreground = Ink(look.mic ? 1 : 0.77), VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, 0, 8, 0) }, 1);
    if (dead) put(Button("Start Again", "again", 0), 2); else if (look.mic || look.starts) put(Button("Turn Off", "off", 0), 2); else put(Button("Turn On", "mic", 0), 2);
    string doing = dead ? "" : look.watch != "" ? look.watch : starting ? "Starting\u2026" : look.busy ? "Working\u2026" : ""; if (doing == "") return;
    var d = new DockPanel { HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(12, 0, 0, 0), ToolTip = doing }; if (look.watch != "") { var eye = new Border { Child = ink.Symbol("eye", 0.8), Margin = new Thickness(0, 0, 6, 0) }; DockPanel.SetDock(eye, Dock.Left); d.Children.Add(eye); } d.Children.Add(new TextBlock { Text = doing, FontSize = 12, Foreground = Ink(0.77), VerticalAlignment = VerticalAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis }); put(d, 3);
  }
  FrameworkElement Button(string label, string act, double left) { var b = ink.Button(label, act, act == pressed); return new Press(act, label, b, Ink(0.8)) { Margin = new Thickness(left, 0, 0, 0) }; }

  // ---- what is where
  public string Hit(Point p) {
    string act = ""; Root.UpdateLayout(); VisualTreeHelper.HitTest(Root, null, delegate(HitTestResult r) { for (DependencyObject e = r.VisualHit; e != null; e = e is Visual ? VisualTreeHelper.GetParent(e) : null) { var f = e as Press; if (f != null) { if (!f.IsVisible) break; act = (string)f.Tag; return HitTestResultBehavior.Stop; } } return HitTestResultBehavior.Stop; }, new PointHitTestParameters(p)); return act;
  }
  public List<Press> Buttons() { var l = new List<Press>(); Action<DependencyObject> into = null; into = delegate(DependencyObject e) { var f = e as UIElement; if (f != null && f.Visibility != Visibility.Visible) return; if (e is Press) l.Add((Press)e); for (int i = 0; i < VisualTreeHelper.GetChildrenCount(e); i++) into(VisualTreeHelper.GetChild(e, i)); }; into(Root); return l; }
  public Point? Find(string act) { Root.UpdateLayout(); var b = Buttons().FirstOrDefault(x => (string)x.Tag == act); if (b == null) return null; return b.TransformToAncestor(Root).Transform(new Point(b.ActualWidth / 2, b.ActualHeight / 2)); }
  public string Shown() { return new TextRange(text.Document.ContentStart, text.Document.ContentEnd).Text; }
}

// ---------------------------------------------------------------- the window around it. When it is closed, it is really gone, and only the lines are kept: a hidden window would keep its memory

class Talk {
  const double W = 420, H = 580, LEAST_W = 340, LEAST_H = 320; readonly HwndSource source; readonly Keeper hand; readonly string file; readonly bool unseen; readonly List<Said> all; string down, called = ""; int back; double downAt; IntPtr small, big; readonly Action far;
  public readonly Page page; public readonly IntPtr h; public Action Closed = delegate { }; public Action<string, double> Do = delegate { };
  public bool Active { get { return unseen || Native.GetForegroundWindow() == h; } }
  public bool Writes { get { return Active && page.Box.Text.Trim() != ""; } }

  public Talk(Keeper hand, List<Said> all, string state, bool unseen) {
    this.hand = hand; this.unseen = unseen; this.all = all; file = System.IO.Path.Combine(state, "window-place"); page = new Page(hand.scene, all, hand.scene.look); int[] at = Place(); bool most = at[4] == 1;
    var p = new HwndSourceParameters("Offhand") { WindowStyle = 0xCF0000, ExtendedWindowStyle = 0x40000, PositionX = at[0], PositionY = at[1], Width = at[2], Height = at[3], AcquireHwndFocusInMenuMode = false };
    source = new HwndSource(p); h = source.Handle; source.AddHook(Hook); source.CompositionTarget.RenderMode = RenderMode.SoftwareOnly; source.RootVisual = page.Root; Frame(); Native.SetWindowPos(h, IntPtr.Zero, at[0], at[1], at[2], at[3], 0x14);
    Remote.Show(h); Remote.Changed += far = delegate { Remote.Show(h); };   // in no picture of the screen, like the hand. So for the AI, there is only what is behind it (own-window.js)
    Native.SendMessage(h, 0x80, new IntPtr(0), small = Shell.OwnIcon(Shell.GetSystemMetrics(49))); Native.SendMessage(h, 0x80, new IntPtr(1), big = Shell.OwnIcon(Shell.GetSystemMetrics(11)));
    page.Box.PreviewKeyDown += delegate(object o, KeyEventArgs e) { if (e.Key == Key.Return) { e.Handled = true; if (!Keeper.Injected(13)) Do("send", hand.Now); } else if (e.Key == Key.Up && Recall(1) || e.Key == Key.Down && Recall(-1)) e.Handled = true; }; page.Box.TextChanged += delegate { if (page.Box.Text == "" && called != "") { called = ""; back = 0; } hand.Typing(); };
    page.Root.KeyDown += delegate(object o, KeyEventArgs e) { var b = Keyboard.FocusedElement as Press; if (b == null || e.IsRepeat || e.Key != Key.Return && e.Key != Key.Space) return; e.Handled = true; if (!Keeper.Injected(KeyInterop.VirtualKeyFromKey(e.Key))) Do((string)b.Tag, hand.Now); };
    if (!unseen) { Shell.Dwm(h, 13, 1); Native.ShowWindow(h, most ? 3 : 4); page.Root.Dispatcher.Invoke(DispatcherPriority.Loaded, new Action(delegate { })); Shell.Dwm(h, 13, 0); } page.End();   // drawn before it is there, or it would flash white
  }
  // What you have typed before, as in a terminal: the Up key in an empty field
  public bool Recall(int by) {
    if (page.Box.Text != called) return false; var l = all.Where(x => x.kind == "you").Select(x => x.text).ToList(); int now = Math.Max(0, Math.Min(l.Count, back + by)); if (now == back) return now > 0; string s = now == 0 ? "" : l[l.Count - now]; called = s; back = now; page.Box.Text = s; called = s; back = now; page.Box.CaretIndex = s.Length; return true;
  }
  void Frame() { Shell.Dwm(h, 20, hand.scene.dark ? 1 : 0); var t = hand.scene.Tint; Shell.Dwm(h, 35, t.R | t.G << 8 | t.B << 16); source.CompositionTarget.BackgroundColor = t; }   // the title bar of Windows, in the colour of the window
  public void Theme() { page.Theme(); Frame(); }
  public void Front() { if (unseen) return; if (Shell.IsIconic(h)) Native.ShowWindow(h, 9); foreach (int top in new[] { -1, -2 }) Native.SetWindowPos(h, new IntPtr(top), 0, 0, 0, 0, 0x13); Shell.Front(h);   // above all others for a moment, and then an ordinary window again: this also works if Windows doesn't give it the keyboard
    page.Root.Dispatcher.BeginInvoke(DispatcherPriority.Input, new Action(delegate { Keyboard.Focus(page.Box); })); }

  int[] Place() {                                      // where you had it, if that is still on a screen. Otherwise above the hand
    IntPtr m = Keeper.Named(""); try { var v = File.ReadAllText(file).Trim().Split(' ').Select(int.Parse).ToArray(); m = Native.MonitorFromPoint(new Native.POINT { X = v[0] + v[2] / 2, Y = v[1] + 20 }, 0); if (v.Length == 5 && m != IntPtr.Zero) { var a = Keeper.Info(m).work; v[2] = Math.Min(v[2], a.R - a.L); v[3] = Math.Min(v[3], a.B - a.T); v[0] = Keeper.Between(v[0], a.L, a.R - v[2]); v[1] = Keeper.Between(v[1], a.T, a.B - v[3]); return v; } } catch (Exception) { }
    m = Keeper.Named(""); var w = Keeper.Info(m).work; double s = Keeper.Scale(m); int wide = (int)(W * s), high = Math.Min((int)(H * s), w.B - w.T - (int)(100 * s)); return new[] { w.R - wide - (int)(20 * s), Math.Max(w.T, w.B - high - (int)(80 * s)), wide, high, 0 };
  }
  public void KeepPlace() { Native.RECT r; if (Shell.IsIconic(h) || !Native.GetWindowRect(h, out r)) return; bool most = Shell.IsZoomed(h); try { if (most && File.Exists(file)) File.WriteAllText(file, Regex.Replace(File.ReadAllText(file), @"\d\s*$", "1")); else if (!most) File.WriteAllText(file, string.Join(" ", new[] { r.L, r.T, r.R - r.L, r.B - r.T, 0 })); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
  public void Close() { Remote.Changed -= far; KeepPlace(); source.Dispose(); Shell.DestroyIcon(small); Shell.DestroyIcon(big); }

  Point Spot(IntPtr l) { double s = source.CompositionTarget.TransformToDevice.M11; int v = unchecked((int)l.ToInt64()); return new Point((short)(v & 0xFFFF) / s, (short)(v >> 16) / s); }
  IntPtr Hook(IntPtr w, int msg, IntPtr wp, IntPtr lp, ref bool handled) {
    switch (msg) {
      case 0x10: handled = true; source.Dispatcher.BeginInvoke(Closed); break;                               // the cross only closes the window
      case 0x24: { double s = source == null ? 1 : source.CompositionTarget.TransformToDevice.M11; Marshal.WriteInt32(lp, 24, (int)(LEAST_W * s)); Marshal.WriteInt32(lp, 28, (int)(LEAST_H * s)); handled = true; break; }
      case 0x11: case 0x16: if (hand.Session != null) hand.Session(msg, wp != IntPtr.Zero); break;
      case 0x6: source.Dispatcher.BeginInvoke(new Action(hand.Typing)); break;
      case 0x201: case 0x203: {
        if (Keeper.Injected(1)) { handled = true; break; } down = page.Hit(Spot(lp)); downAt = hand.Now; if (down == "") { down = null; break; } handled = true; if (hand.scene.ready || !Answers(down)) { page.pressed = down; page.Paint(); } break;
      }
      case 0x202: { if (down == null) break; handled = true; string act = down; down = null; page.pressed = ""; page.Paint(); if (!Keeper.Injected(-1) && page.Hit(Spot(lp)) == act) Do(act, downAt); break; }
    }
    return IntPtr.Zero;
  }
  public static bool Answers(string act) { return act == "yes" || act == "always" || act == "no"; }
}

// ---------------------------------------------------------------- the icon near the clock

class Tray {
  const int CALL = 0x8001; static readonly int AGAIN = Shell.RegisterWindowMessage("TaskbarCreated"); readonly HwndSource source; Shell.TRAY d; string shown = ""; int tries; public string tip = "", sign = ""; public Action Open = delegate { }; public Action<Native.POINT> Menu = delegate { };
  public IntPtr Handle { get { return source.Handle; } }
  public Tray() {
    source = new HwndSource(new HwndSourceParameters("Offhand near the clock") { WindowStyle = unchecked((int)0x80000000), ExtendedWindowStyle = 0x80, Width = 1, Height = 1, PositionX = -5000, PositionY = -5000 }); source.AddHook(Hook);
    d = new Shell.TRAY { size = Marshal.SizeOf(typeof(Shell.TRAY)), h = source.Handle, id = 1, flags = 0x87, call = CALL, version = 4 };
  }
  IntPtr Hook(IntPtr w, int msg, IntPtr wp, IntPtr lp, ref bool handled) {
    if (msg == AGAIN) { shown = ""; tries = 0; Put(); } if (msg != CALL) return IntPtr.Zero; handled = true; int what = unchecked((int)lp.ToInt64()) & 0xFFFF, v = unchecked((int)wp.ToInt64());
    if (what == 0x400 || what == 0x401) source.Dispatcher.BeginInvoke(Open); else if (what == 0x7B) source.Dispatcher.BeginInvoke(new Action(delegate { Menu(new Native.POINT { X = (short)(v & 0xFFFF), Y = (short)(v >> 16) }); })); return IntPtr.Zero;
  }
  // The hand. While the microphone is on, with an orange dot: also if nothing else of Offhand can be seen
  public static byte[] Picture(int px, bool dark, bool mic, bool faint) {
    var v = new DrawingVisual(); double k = px / 64.0; Geometry g = Scene.HAND; double dot = px * 0.165; var at = new Point(px - dot, px - dot); if (mic) g = Geometry.Combine(new GeometryGroup { Children = { Scene.HAND } }, new EllipseGeometry(new Point(at.X / k, at.Y / k), dot / k * 1.28, dot / k * 1.28), GeometryCombineMode.Exclude, null, 0.05, ToleranceType.Absolute);
    using (var c = v.RenderOpen()) { c.PushTransform(new ScaleTransform(k, k)); c.DrawGeometry(Scene.B(dark ? Colors.White : Colors.Black, faint ? 0.45 : 1), null, g); c.Pop(); if (mic) c.DrawEllipse(Scene.B(Scene.C(dark ? 0xFF9408 : 0xD96A00), 1), null, at, dot, dot); } return Png(v, px);
  }
  public static byte[] Png(Visual v, int px) { var b = new RenderTargetBitmap(px, px, 96, 96, PixelFormats.Pbgra32); b.Render(v); var e = new PngBitmapEncoder(); e.Frames.Add(BitmapFrame.Create(b)); using (var m = new MemoryStream()) { e.Save(m); return m.ToArray(); } }
  static bool Dark() { try { var v = Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "SystemUsesLightTheme", 0); return !(v is int) || (int)v == 0; } catch (Exception) { return true; } }
  public void Update(Look l, bool dead) {
    tip = dead ? "Offhand has stopped" : l.tip.StartsWith("Offhand is starting") ? l.tip : "Offhand" + (l.ask != "" ? " has a question for you" : l.busy ? " is working" : l.watch != "" ? ": " + l.watch : " is ready") + (l.mic ? ". The microphone is on" : ""); if (tip.Length > 120) tip = tip.Substring(0, 119) + "\u2026"; sign = dead ? "stopped" : l.mic ? "mic" : "hand"; Put();
  }
  void Put() {
    bool dark = Dark(); string now = sign + dark + tip; if (now == shown || sign == "") return; bool first = shown == ""; shown = now; if (Shell.Tested) return;
    int px = Shell.GetSystemMetrics(49); IntPtr was = d.icon; d.icon = Shell.Icon(Picture(px, dark, sign == "mic", sign == "stopped"), px); d.tip = tip; bool done = Shell.Shell_NotifyIcon(first ? 0 : 1, ref d); if (first && done) Shell.Shell_NotifyIcon(4, ref d); if (was != IntPtr.Zero) Shell.DestroyIcon(was);
    if (!done) { shown = ""; if (++tries < 5) { var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3) }; t.Tick += delegate { t.Stop(); Put(); }; t.Start(); } }   // when Windows has only just started, there is no taskbar yet
  }
  public void Theme() { Put(); }
  public void Remove() { if (!Shell.Tested) Shell.Shell_NotifyIcon(2, ref d); shown = ""; sign = ""; }
}

// Start with Windows: a shortcut in the folder for that, where you can see it, too. If you have switched it off in Task Manager, that counts
static class Login {
  static readonly string OTHER = Environment.GetEnvironmentVariable("OFFHAND_STARTUP"), LINK = System.IO.Path.Combine(OTHER ?? Environment.GetFolderPath(Environment.SpecialFolder.Startup), "Offhand.lnk"); const string LIST = @"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder";
  static bool Off() { if (OTHER != null) return false; try { using (var k = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(LIST)) { var v = k == null ? null : k.GetValue("Offhand.lnk") as byte[]; return v != null && v.Length > 0 && (v[0] & 1) == 1; } } catch (Exception) { return false; } }
  public static bool On { get { return File.Exists(LINK) && !Off(); } }
  public static string Set(bool on, string exe) {      // "" or what went wrong
    try {
      if (!on) { File.Delete(LINK); return ""; }
      if (Off()) using (var k = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(LIST, true)) k.DeleteValue("Offhand.lnk", false);
      dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell")); dynamic s = shell.CreateShortcut(LINK); s.TargetPath = exe; s.Arguments = "--quiet"; s.WorkingDirectory = System.IO.Path.GetDirectoryName(exe); s.Description = "Offhand, when Windows starts"; s.Save(); return "";
    } catch (Exception e) { return e.Message; }
  }
}

// ---------------------------------------------------------------- the app: all of it together

static class App {
  const int AGAIN = 75, NEWER = 76, MOST = 400, FALLS = 3; const double SOON = 600;       // so many crashes in so many seconds, and it doesn't begin again by itself any more
  static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }; static readonly string EXE = System.Reflection.Assembly.GetExecutingAssembly().Location;
  static string state, id, sum = "", node = "", js = "", errors = "", last = "", orders = ""; static bool unseen, quitting, dead, fell, leaving, taking, guarded; static int sent, begun, answers; static readonly List<Said> lines = new List<Said>(); static readonly List<KeyValuePair<int, string>> waiting = new List<KeyValuePair<int, string>>(); static List<double> falls = new List<double>(), own = new List<double>(); static Process next; static DateTime since;   // falls: when it has crashed; own: when this program itself has
  static Keeper hand; static Talk talk; static Tray tray; static Process child; static Stream to; static bool there; static FileSystemWatcher asides; static Dispatcher ui; static Mutex one; static DispatcherTimer poll;
  static readonly string[] EVENTS = { "window", "field", "quit" }; static double Unix { get { return (DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalSeconds; } }
  static string At(string name) { return System.IO.Path.Combine(state, name); } static string Read(string file) { try { return File.ReadAllText(file); } catch (IOException) { return ""; } catch (UnauthorizedAccessException) { return ""; } } static void Delete(string file) { try { File.Delete(file); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
  static string S(Dict d, string k) { object v; return d.TryGetValue(k, out v) && v != null ? v.ToString() : ""; }
  static EventWaitHandle Event(string name) { return new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\offhand-app-" + name + "-" + id); }
  static bool Signal(string name, int ms) { for (int t0 = Environment.TickCount; ;) { try { using (var e = EventWaitHandle.OpenExisting("Local\\offhand-app-" + name + "-" + id)) return e.Set(); } catch (WaitHandleCannotBeOpenedException) { } if (Environment.TickCount - t0 >= ms) return false; Thread.Sleep(30); } }
  static bool Mine(int ms) { try { return one.WaitOne(ms); } catch (AbandonedMutexException) { return true; } }

  // Why it has crashed, for whoever has to find out. No words of yours are in there
  static void Crashed(string why) { try { var f = At("app-crashes"); if (File.Exists(f) && new FileInfo(f).Length > 100000) File.Delete(f); File.AppendAllText(f, DateTime.Now.ToString("s") + " " + why.Trim() + "\n"); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
  const string FELL = "Offhand has stopped unexpectedly, and starts again by itself. If it was in the middle of a task, please look how far it got.";
  public static int Go(string[] a) {
    if (a.Contains("--paint")) return Paint(a); if (a.Contains("--icon")) return Icon(a[1]); state = System.IO.Path.GetFullPath(Environment.GetEnvironmentVariable("OFFHAND_STATE") ?? System.IO.Path.GetDirectoryName(System.IO.Path.GetDirectoryName(EXE))).TrimEnd('\\'); id = Shell.Id(state);
    unseen = a.Contains("--unseen"); Shell.Tested = unseen || a.Contains("--tested"); if (Shell.Tested && !unseen && Shell.Desktop() == "Default") return 4;
    if (Shell.Tested && string.Equals(state, System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".offhand"), StringComparison.OrdinalIgnoreCase)) return 4;   // a test takes orders from a file. Nobody may do that with the real one
    if (a.Contains("--check")) return 0; if (a.Contains("--gone")) return Gone(); one = new Mutex(false, "Local\\offhand-app-" + id); int before = After(a, "--after") == "" ? 0 : int.Parse(After(a, "--after"));
    if (a.Contains("--quit")) { if (Mine(0)) return 0; Signal("quit", 2000); return Mine(8000) ? 0 : 1; }
    if (before == 0 && !Mine(a.Contains("--fallen") ? 3000 : 0)) { if (a.Contains("--fallen")) Crashed("Another Offhand.exe was quicker."); Shell.AllowSetForegroundWindow(-1); if (!a.Contains("--quiet")) Signal(a.Contains("--field") ? "field" : "window", 3000); return 0; }   // it is there already
    if (a.Contains("--fallen") && Shell.GetSystemMetrics(0x2000) != 0) { End(true); return 0; }                                                                          // Windows is just being shut down
    AppDomain.CurrentDomain.UnhandledException += delegate(object o, UnhandledExceptionEventArgs e) { Crashed("Offhand.exe: " + e.ExceptionObject); Native.TerminateProcess(Native.GetCurrentProcess(), 1); }; sum = Sum(EXE); ui = Dispatcher.CurrentDispatcher; Where(); foreach (var x in After(a, "--fallen").Split(',').Where(x => x != "")) { double t; if (!double.TryParse(x.TrimEnd('x'), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out t)) continue; falls.Add(t); if (x.EndsWith("x")) own.Add(t); } fell = falls.Count > 0; if (fell || before != 0) Guard();
    Dict w = null; if (before != 0) { try { w = json.Deserialize<Dict>(Read(At("again-window"))); } catch (Exception) { } Delete(At("again-window")); } bool open = !a.Contains("--quiet") && !a.Contains("--field"); if (before != 0 || fell) open = Lines(); else { Delete(At("conversation")); Delete(At("again-app")); Delete(At("app-mic")); } if (fell) Add("problem", FELL);
    if (own.Count > 1 && own[own.Count - 1] - own[own.Count - 2] < 60) { lines.Clear(); Delete(At("conversation")); Add("problem", FELL); Add("note", "The lines from before aren\u2019t shown any more, because one of them may be the reason."); }
    hand = new Keeper("", unseen, state, before == 0 ? null : w == null ? "" : S(w, "place")) { To = To, Writes = delegate { return talk != null && talk.Writes; }, Themed = delegate { if (talk != null) talk.Theme(); if (tray != null) tray.Theme(); }, Painted = delegate { Update(); }, Session = Session }; hand.Menu = delegate(Native.POINT p) { Menu(p, hand.scene.dark); };
    Look(w == null ? "" : S(w, "look")); if (open) Open(before == 0 && !fell || w != null && S(w, "front") == "True"); if (w != null) { if (talk != null) talk.page.Box.Text = S(w, "text"); hand.scene.Box.Text = S(w, "field"); }
    if (Shell.Tested) { orders = At("orders"); answers = Orders().Length; poll = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(15) }; poll.Tick += delegate { poll.Interval = TimeSpan.FromMilliseconds(15); var l = Orders(); while (answers < l.Length) Test(l[answers++]); }; poll.Start(); }
    if (before == 0) Ready(); else { taking = true; Signal("shown", 0); new Thread(delegate() { try { Process.GetProcessById(before).WaitForExit(10000); } catch (ArgumentException) { } ui.BeginInvoke(new Action(delegate { if (quitting) { End(true); return; } taking = false; Last(w == null ? "" : S(w, "text"), w == null ? "" : S(w, "field")); if (Mine(5000)) Ready(); else End(false); })); }) { IsBackground = true }.Start(); }
    if (a.Contains("--field")) hand.Field(); Dispatcher.Run(); return 0;
  }
  // Where Node and offhand.js are. It is read each time, because install.ps1 may have written it anew after the folder has moved
  static void Where() { var where = Read(At("app")).Split('\n'); if (where.Length > 1) { node = where[0].Trim(); js = where[1].Trim(); } else node = js = ""; if (Environment.GetEnvironmentVariable("OFFHAND_DEFAULTS") == null) Remote.Defaults = js == "" ? "" : System.IO.Path.Combine(System.IO.Path.GetDirectoryName(js), "defaults.json"); }
  // What you have typed and clicked while the old one was still there, up to its very end. From there on, it is sent like everything else, only with new numbers
  static void Last(string text, string field) {
    Dict d; try { d = json.Deserialize<Dict>(Read(At("again-last"))); } catch (Exception) { d = null; } Delete(At("again-last")); if (d == null) return; object o; var all = d.TryGetValue("waiting", out o) && o is System.Collections.IEnumerable ? ((System.Collections.IEnumerable)o).Cast<object>().Select(x => x.ToString()).ToList() : new List<string>();
    all.AddRange(waiting.Select(k => k.Value)); waiting.Clear(); sent = 0; foreach (var l in all) { var m = json.Deserialize<Dict>(l); m["n"] = ++sent; waiting.Add(new KeyValuePair<int, string>(sent, json.Serialize(m))); }
    if (talk != null && talk.page.Box.Text == text) talk.page.Box.Text = S(d, "text"); if (hand.scene.Box.Text == field) hand.scene.Box.Text = S(d, "field"); if (Read(At("app-mic")) == "off") Starts(false);
  }
  // As long as nothing is behind this program, nobody would notice if it crashed. So for that second, a small process looks after it, see guard() in app.js
  static void Guard() {
    if (guarded || js == "") return; string app = System.IO.Path.Combine(System.IO.Path.GetDirectoryName(js), "app.js"); if (!File.Exists(app)) return;
    try { File.WriteAllText(At("guarded"), json.Serialize(new Dict { { "pid", Keeper.ME }, { "at", Unix }, { "exe", EXE }, { "args", Flags() }, { "falls", Falls() } })); Process.Start(new ProcessStartInfo(node, "\"" + app + "\" --guard \"" + state + "\"") { UseShellExecute = false, CreateNoWindow = true }).Dispose(); guarded = true; } catch (IOException) { } catch (System.ComponentModel.Win32Exception) { }
  }
  static void Unguard() { if (guarded) Delete(At("guarded")); guarded = false; }
  static string Flags() { return unseen ? "--unseen" : Shell.Tested ? "--tested" : ""; }
  static string Falls() { return string.Join(",", falls.Select(x => x.ToString("0", System.Globalization.CultureInfo.InvariantCulture) + (own.Contains(x) ? "x" : ""))); }
  // It has crashed so often that nobody starts it any more. A plain message of Windows says so: if the hand or the window is the reason, they can't
  static int Gone() {
    foreach (var f in new[] { "conversation", "again-app", "again-window", "again-last", "guarded", "app-mic" }) Delete(At(f)); string text = "Offhand has stopped several times in a row, so it doesn\u2019t start again by itself any more. Nothing is running now, and the microphone is off.\n\nWhy it stopped is in " + At("app-crashes") + ".\n\nStart it once more?";
    if (unseen) { Reply(new Dict { { "test", "gone" }, { "text", text } }); return 0; } if (Shell.MessageBox(IntPtr.Zero, text, "Offhand", 0x40034) == 6) Process.Start(new ProcessStartInfo(EXE, Flags()) { UseShellExecute = false }); return 0;
  }
  static string After(string[] a, string name) { int i = Array.IndexOf(a, name); return i >= 0 && i + 1 < a.Length ? a[i + 1] : ""; }
  static string[] Orders() { return Read(orders).Split('\n').Reverse().Skip(1).Reverse().ToArray(); }

  static void Ready() {                                // from here on, this is the one
    tray = new Tray { Open = delegate { Open(true); }, Menu = delegate(Native.POINT p) { Menu(p, hand.scene.dark); } }; tray.Update(hand.look, dead); var all = EVENTS.Select(Event).ToArray();
    new Thread(delegate() { for (;;) { int i = WaitHandle.WaitAny(all); ui.BeginInvoke(new Action(delegate { if (i == 2) Quit(); else { if (dead) Again(); if (i == 0) Open(true); else if (talk != null && Shell.Tested == false && talk.Active) talk.Front(); else hand.Field(); } })); } }) { IsBackground = true }.Start(); Begin();
  }

  // ---- the program behind it
  static void Begin() {
    there = false; errors = ""; Where(); Guard(); if (js == "" || !File.Exists(js)) { Dead(js == "" ? "Offhand doesn\u2019t know where its folder is. In that folder, run once:  powershell -ExecutionPolicy Bypass -File windows\\install.ps1" : "The folder of Offhand isn\u2019t there any more: " + js + ". If you have moved it, run windows\\install.ps1 there once more."); return; }
    var i = new ProcessStartInfo(node, "\"" + js + "\" --app") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = new UTF8Encoding(false), StandardErrorEncoding = new UTF8Encoding(false), WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) };
    var e = i.EnvironmentVariables; e["OFFHAND_STATE"] = state; e["OFFHAND_AGAIN"] = At("again-app"); e["OFFHAND_APP_EXE"] = EXE; e["OFFHAND_APP_IS"] = sum; e["OFFHAND_APP_ARGS"] = Flags(); e["OFFHAND_FELL"] = fell ? "1" : ""; e["OFFHAND_FALLS"] = Falls();
    var from = since = DateTime.Now.AddSeconds(-1); Process c; try { c = child = Process.Start(i); } catch (System.ComponentModel.Win32Exception x) { Dead("Node couldn\u2019t be started (" + x.Message.TrimEnd('.') + "). It is what Offhand runs on:  winget install OpenJS.NodeJS"); return; }
    to = c.StandardInput.BaseStream; begun++; fell = false;
    var heard = new Thread(delegate() { try { string l; while ((l = c.StandardOutput.ReadLine()) != null) { string line = l; ui.BeginInvoke(new Action(delegate { if (child == c) Heard(line); })); } } catch (IOException) { } }) { IsBackground = true }; heard.Start();
    var wrong = new Thread(delegate() { try { string l; while ((l = c.StandardError.ReadLine()) != null) { string line = l; ui.BeginInvoke(new Action(delegate { errors = (errors + line + "\n"); if (errors.Length > 4000) errors = errors.Substring(errors.Length - 4000); })); } } catch (IOException) { } }) { IsBackground = true }; wrong.Start();
    new Thread(delegate() { c.WaitForExit(); int code = c.ExitCode; if (code != 0 && code != AGAIN && code != NEWER || quitting) Shell.Leftovers(c.Id, from); heard.Join(600); wrong.Join(200); ui.BeginInvoke(new Action(delegate { if (child == c) Ended(code); })); }) { IsBackground = true }.Start();
  }
  static void Heard(string line) {
    Dict d; try { d = json.Deserialize<Dict>(line); } catch (ArgumentException) { return; } catch (InvalidOperationException) { return; } if (d == null) return; string what = S(d, "app");
    if (what == "") { Look(line); return; } if (what == "line") Add(S(d, "kind"), S(d, "text")); if (what == "got") { int n = int.Parse(S(d, "n")); waiting.RemoveAll(k => k.Key <= n); } if (what != "run") return;
    Unguard(); hand.Attach(S(d, "folder")); hand.Fit(); there = true; Own(); string now = Read(At("app-mic")); Delete(At("app-mic")); if (now != S(d, "mic") && now != "") Say("do", now == "off" ? "off" : "mic"); if (asides != null) asides.Dispose(); asides = new FileSystemWatcher(S(d, "folder"), "own-aside"); asides.Renamed += delegate { ui.BeginInvoke(new Action(Aside)); }; asides.Created += delegate { ui.BeginInvoke(new Action(Aside)); }; asides.EnableRaisingEvents = true; foreach (var k in waiting.ToArray()) Write(k.Value);
  }
  static void Look(string line) {                      // what the hand shows, the window and the icon show as well
    if (line == "") line = "{\"icon\":\"progress\",\"tip\":\"Offhand is starting\"}"; Dict d; try { d = json.Deserialize<Dict>(line); } catch (Exception) { return; } last = line; hand.Show(d);
  }
  static void Update() { if (talk != null) { var p = talk.page; p.look = hand.scene.look; p.dead = dead; p.starting = !there && !dead; p.ready = hand.scene.ready; p.Paint(); } if (tray != null) tray.Update(hand.look, dead); }
  static void Add(string kind, string text) {
    if (text.Trim() == "") return; text = global::Look.Tame(text); var l = new Said { kind = kind, text = text }; lines.Add(l); if (lines.Count > MOST) lines.RemoveAt(0); Note("t", kind, text); if (talk != null) talk.page.Add(l);
  }
  // The lines are also in a file as long as Offhand runs, so that the window isn't empty after a new version or a crash. It goes when you quit
  static void Note(string what, string kind, string text) { try { File.AppendAllText(At("conversation"), json.Serialize(new Dict { { "k", kind }, { what, text } }) + "\n"); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
  static bool Lines() {                                // true: the window was open
    bool open = false; var all = new List<string>(); foreach (var l in Read(At("conversation")).Split('\n')) { Dict d; try { d = json.Deserialize<Dict>(l); } catch (Exception) { continue; } if (d == null) continue; if (d.ContainsKey("open")) open = S(d, "open") == "yes"; else { lines.Add(new Said { kind = S(d, "k"), text = global::Look.Tame(S(d, "t")) }); all.Add(l); } }
    if (lines.Count > MOST) { lines.RemoveRange(0, lines.Count - MOST); all.RemoveRange(0, all.Count - MOST); } try { File.WriteAllText(At("conversation"), string.Concat(all.Select(l => l + "\n"))); } catch (IOException) { } return open;
  }

  // ---- what you click and type, on its way to offhand.js
  static void To(Dict d) {
    if (d.ContainsKey("test")) { Reply(d); return; } string what = S(d, "do"); if (what == "again") { Again(); return; } if (what == "problem" && !there) { Add("problem", S(d, "why")); return; }
    if (!there && (what == "off" || what == "mic")) { Mic(what); Starts(what == "mic"); if (dead && what == "mic") Again(); return; } if (dead) { if (what == "stop") return; Again(); } d["n"] = ++sent; string text = json.Serialize(d); waiting.Add(new KeyValuePair<int, string>(sent, text)); if (there) Write(text);
  }
  // It is in a file, because the next one that asks for it may be another Offhand.exe: a new version, or the one after a crash. Whatever happens in between, off stays off
  static void Mic(string what) { for (int i = 0; i < 20; i++) try { File.WriteAllText(At("app-mic"), what == "off" ? "off" : "on"); return; } catch (IOException) { Thread.Sleep(5); } catch (UnauthorizedAccessException) { return; } }
  // Nothing listens just now, and this is what will be: the sign says "starting", with a way to switch it off, or that it is off
  static void Starts(bool on) { Dict d; try { d = json.Deserialize<Dict>(last); } catch (Exception) { return; } d["mic"] = false; d["starts"] = on; if (S(d, "icon") == "mic") d["icon"] = ""; Look(json.Serialize(d)); }
  static void Say(params object[] more) { var d = new Dict(); for (int i = 0; i < more.Length; i += 2) d[(string)more[i]] = more[i + 1]; To(d); }
  static void Write(string text) { var b = Encoding.UTF8.GetBytes(text + "\n"); try { to.Write(b, 0, b.Length); to.Flush(); } catch (IOException) { } catch (ObjectDisposedException) { } }
  static void Do(string act, double since) {           // in the window
    if (act == "send") { if (hand.Send(talk.page.Box.Text)) { talk.page.Box.Text = ""; Update(); } } else if (act == "mic") Microphone(true); else { hand.Act(act, since); Update(); } if (Talk.Answers(act) || act == "again") talk.Front();
  }
  static void Microphone(bool on) { Say("do", on ? "mic" : "off", "on", on); }

  // ---- the window
  static void Open(bool front) {
    if (talk == null) { talk = new Talk(hand, lines, state, unseen) { Closed = Close, Do = Do }; Note("open", "", "yes"); Update(); Own(); talk.page.End(); } if (front) talk.Front();
  }
  static void Close() { if (talk == null) return; var t = talk; talk = null; t.Close(); Note("open", "", "no"); Own(); hand.Typing(); GC.Collect(); }
  static void Own() { if (talk != null) hand.Put("own-window", talk.h.ToInt64().ToString()); else hand.Drop("own-window"); }                                                                // for the AI's tools, see own-window.js
  static void Aside() {                                // a click of the AI is meant for what is under the window. So it goes behind the others, and if it is still there then, down into the taskbar
    if (!File.Exists(hand.At("own-aside"))) return; var p = Read(hand.At("own-aside")).Trim().Split(' '); hand.Drop("own-aside"); if (talk == null || unseen) { if (unseen) Reply(new Dict { { "test", "aside" } }); return; } Native.SetWindowPos(talk.h, new IntPtr(1), 0, 0, 0, 0, 0x13);
    int x, y; if (p.Length < 2 || !int.TryParse(p[0], out x) || !int.TryParse(p[1], out y) || Shell.GetAncestor(Shell.WindowFromPoint(new Native.POINT { X = x, Y = y }), 2) == talk.h) Native.ShowWindow(talk.h, 7);
  }

  // ---- the menu, near the clock and on the hand
  static List<string[]> Items() {
    var l = new List<string[]> { new[] { "open", "Open Offhand", "" } }; if (!dead && (File.Exists(hand.At("busy")) || File.Exists(hand.At("watching")))) l.Add(new[] { "stop", "Stop", "" }); if (dead) l.Add(new[] { "again", "Start Again", "" });
    l.Add(null); if (!dead) l.Add(new[] { "mic", hand.look.starts ? "Microphone (starting\u2026)" : "Microphone", hand.look.mic ? "on" : "" }); l.Add(new[] { "remote", "Remote Mode", Remote.On ? "on" : "" }); l.Add(new[] { "login", "Start with Windows", Login.On ? "on" : "" }); l.Add(null); l.Add(new[] { "quit", "Quit Offhand", "" }); return l;
  }
  static void Menu(Native.POINT p, bool dark) { var l = Items(); int n = unseen ? 0 : Shell.Menu(tray == null ? hand.Handle : tray.Handle, l, p.X, p.Y, dark); if (unseen) Reply(new Dict { { "test", "menu" } }); if (n > 0 && n <= l.Count && l[n - 1] != null) Pick(l[n - 1][0]); }
  static void Pick(string what) {
    if (what == "open") Open(true); else if (what == "stop") hand.Act("stop", hand.Now); else if (what == "again") Again(); else if (what == "mic") Microphone(!hand.look.mic && !hand.look.starts); else if (what == "quit") Quit(); else if (what == "remote") { Remote.Own = !Remote.On; Remote.Check(); }
    else if (what == "login") { string bad = Login.Set(!Login.On, EXE); if (bad != "") { Add("problem", "That couldn\u2019t be changed: " + bad); Open(true); } }
  }

  // ---- how it ends, and how it begins again
  static void Ended(int code) {
    bool came = there; there = false; if (asides != null) asides.Dispose(); asides = null;   // a stop was meant for what is over now, so it isn't sent again
    foreach (var k in waiting) if (k.Value.Contains("\"do\":\"off\"")) Mic("off"); else if (k.Value.Contains("\"do\":\"mic\"")) Mic("mic"); waiting.RemoveAll(k => k.Value.Contains("\"do\":\"off\"") || k.Value.Contains("\"do\":\"mic\""));
    waiting.RemoveAll(k => k.Value.Contains("\"do\":\"stop\"")); if (quitting || code == 0) { End(true); return; } if (leaving) return; if (code == AGAIN) { Begin(); return; } if (code == NEWER) { Newer(); return; }
    // A crash. What it knew is in its folder: the conversation, and what it was waiting for
    string kept = hand.At("kept"), why = Why(); Crashed("offhand.js ended with " + code + ". " + why); try { var k = json.Deserialize<Dict>(File.ReadAllText(kept)); object w; if (k.TryGetValue("watching", out w) && w is Dict) { string memory = Read(hand.At("watch.memory")); if (memory != "") ((Dict)w)["memory"] = memory; } File.WriteAllText(At("again-app"), json.Serialize(k)); } catch (Exception) { }
    bool listens = hand.look.mic || hand.look.starts; double now = Unix; falls.RemoveAll(x => now - x > SOON); falls.Add(now); Guard(); hand.Attach(""); if (falls.Count > FALLS || !came && falls.Count > 1) { Dead(why); return; } fell = true;   // if it doesn't even begin, one more try is enough: something is missing, and it says what
    Add("problem", FELL); Look(json.Serialize(new Dict { { "title", "Offhand has stopped" }, { "detail", "It starts again by itself." }, { "tail", true }, { "starts", listens && Read(At("app-mic")) != "off" }, { "tip", "Offhand is starting again" } }));
    var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) }; t.Tick += delegate { t.Stop(); if (!quitting && !dead && !leaving) Begin(); }; t.Start();
  }
  static string Why() { var l = errors.Split('\n').Select(x => x.Trim()).Where(x => x != "").ToList(); var hit = l.FirstOrDefault(x => x.StartsWith("\u2716")) ?? l.FirstOrDefault(x => Regex.IsMatch(x, "^[A-Za-z]*Error")) ?? l.LastOrDefault() ?? ""; hit = hit.TrimStart('\u2716', ' '); return hit.Length > 300 ? hit.Substring(0, 299) + "\u2026" : hit; }
  static void Dead(string why) {
    dead = true; child = null; Unguard(); string more = why == "" ? "It ended several times in a row." : why; Add("problem", "Offhand has stopped. " + more); Look(json.Serialize(new Dict { { "title", "Offhand has stopped" }, { "detail", more }, { "tail", true }, { "act", "again" }, { "tip", "Offhand has stopped" } }));
  }
  static void Again() { if (!dead) return; dead = false; falls.Clear(); own.Clear(); Look(""); Begin(); }
  // A new version of this program, too: that one takes the same place, with the same lines, and only then this one goes. So nothing flashes, and the hand is always there
  static void Newer() {
    if (talk != null) talk.KeepPlace(); try { File.WriteAllText(At("again-window"), json.Serialize(new Dict { { "look", last }, { "place", hand.Place }, { "front", talk != null && !unseen && talk.Active }, { "text", talk == null ? "" : talk.page.Box.Text }, { "field", hand.scene.Box.Text } })); } catch (IOException) { }
    var shown = Event("shown"); shown.Reset(); Process p = null; try { p = next = Process.Start(new ProcessStartInfo(EXE, "--after " + Keeper.ME + " " + Flags()) { UseShellExecute = false }); } catch (System.ComponentModel.Win32Exception) { }
    new Thread(delegate() { bool good = p != null && shown.WaitOne(10000); ui.BeginInvoke(new Action(delegate {
      if (quitting) return; if (good) { try { File.WriteAllText(At("again-last"), json.Serialize(new Dict { { "waiting", waiting.Select(k => k.Value).ToArray() }, { "text", talk == null ? "" : talk.page.Box.Text }, { "field", hand.scene.Box.Text } })); } catch (IOException) { } End(false); return; }
      Kill(p); next = null; Delete(At("again-window")); Restore(); sum = ""; Add("note", "There is a new version of Offhand\u2019s window, but Windows didn\u2019t start it. So the old one goes on."); Begin(); })); }) { IsBackground = true }.Start();
  }
  static void Kill(Process p) { try { if (p != null && !p.HasExited) { p.Kill(); p.WaitForExit(2000); } } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { } }
  // Windows doesn't start the new version, for example because it doesn't know it. By then, that has the name of the good one, and after "Quit" nothing would start any more. So the good one gets
  // its name back, and that version isn't tried again: not by this one (sum), and not by the next (app-blocked)
  static void Restore() {
    try { string bad = Sum(EXE); if (bad == sum) return; File.WriteAllText(At("app-blocked"), bad); foreach (var f in Directory.GetFiles(System.IO.Path.GetDirectoryName(EXE), "Offhand-*.old.exe")) if (Sum(f) == sum) { File.Delete(EXE); File.Move(f, EXE); return; } } catch (IOException) { } catch (UnauthorizedAccessException) { }
  }
  static string Sum(string file) { using (var s = SHA256.Create()) return string.Concat(s.ComputeHash(File.ReadAllBytes(file)).Select(b => b.ToString("x2"))); }
  // Windows signs you out, or shuts down. It asks first (0x11), and somebody may still say no. After the second message (0x16), it ends everything within seconds, so all of it happens here and now
  static void Session(int msg, bool yes) {
    if (msg == 0x11) { leaving = true; return; } if (!yes) { leaving = false; if (!quitting && !dead && !there && child != null && child.HasExited && next == null) Begin(); return; }
    leaving = quitting = true; Kill(next); var c = child; if (c != null && !c.HasExited) { if (File.Exists(hand.At("busy"))) hand.Put("STOP", "Windows signs you out"); Write("{\"do\":\"quit\"}"); if (!c.WaitForExit(2500)) Kill(c); Shell.Leftovers(c.Id, since); } End(true);
  }
  static void Quit() {                                 // all of it: ears, helper, Claude, and what looks for something
    if (quitting) return; quitting = true; if (taking) return; if (talk != null) Close(); Kill(next); if (child == null || dead || child.HasExited) { End(true); return; } if (File.Exists(hand.At("busy"))) hand.Put("STOP", "you quit Offhand"); Write("{\"do\":\"quit\"}"); var c = child;
    new Thread(delegate() { if (!c.WaitForExit(2500)) { try { c.Kill(); } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { } } Thread.Sleep(3000); ui.BeginInvoke(new Action(delegate { End(true); })); }) { IsBackground = true }.Start();   // usually Ended() comes long before that
  }
  static void End(bool over) { if (over) foreach (var f in new[] { "conversation", "again-app", "again-window", "again-last", "app-mic" }) Delete(At(f)); Unguard(); if (talk != null) talk.KeepPlace(); if (tray != null) tray.Remove(); Native.TerminateProcess(Native.GetCurrentProcess(), 0); }

  // ---- for tests: clicks and keys made up inside this program
  static void Reply(Dict d) { for (int i = 0; i < 40; i++) try { File.AppendAllText(At("replies"), json.Serialize(d) + "\n"); return; } catch (IOException) { Thread.Sleep(5); } }
  static void Test(string line) { Keeper.Making = true; try { Try(line); } finally { Keeper.Making = false; } }
  static void Try(string line) {
    var d = json.Deserialize<Dict>(line); string what = S(d, "test"), on = S(d, "on"); if (S(d, "of") != "app") { hand.Test(d); return; } ui.Invoke(DispatcherPriority.Loaded, new Action(delegate { }));
    if (what == "open") Open(true); else if (what == "close") { if (talk != null) Native.SendMessage(talk.h, 0x10, IntPtr.Zero, IntPtr.Zero); } else if (what == "pick") Pick(on); else if (what == "write") talk.page.Box.Text = S(d, "text"); else if (what == "enter") Do("send", hand.Now); else if (what == "say") { var m = new Dict { { "do", S(d, "do") } }; if (d.ContainsKey("file")) m["file"] = d["file"]; if (d.ContainsKey("id")) { m["id"] = d["id"]; m["text"] = S(d, "text"); } To(m); } else if (what == "recall") talk.Recall(Convert.ToInt32(d["by"])); else if (what == "sleep") poll.Interval = TimeSpan.FromMilliseconds(Convert.ToInt32(d["ms"]));
    else if (what == "click" || what == "down" || what == "up") { var p = talk == null ? null : talk.page.Find(on); if (p == null) { Reply(new Dict { { "test", "nothing" } }); return; } double s = PresentationSource.FromVisual(talk.page.Root).CompositionTarget.TransformToDevice.M11; var l = new IntPtr((int)Math.Round(p.Value.Y * s) << 16 | (int)Math.Round(p.Value.X * s) & 0xFFFF); if (what != "up") Native.SendMessage(talk.h, 0x201, new IntPtr(1), l); if (what != "down") Native.SendMessage(talk.h, 0x202, IntPtr.Zero, l); }
    else if (what == "facts") {
      uint a = 0; Native.RECT r = new Native.RECT(); if (talk != null) { Native.GetWindowDisplayAffinity(talk.h, out a); Native.GetWindowRect(talk.h, out r); }
      Reply(new Dict { { "test", "facts" }, { "pid", Keeper.ME }, { "child", child == null || child.HasExited ? 0 : child.Id }, { "begun", begun }, { "there", there }, { "dead", dead }, { "lines", lines.Select(l => l.kind + " " + l.text).ToArray() }, { "open", talk != null }, { "handle", talk == null ? 0 : talk.h.ToInt64() }, { "affinity", a }, { "signed", talk != null && Remote.Signed(talk.h) }, { "visible", talk != null && Native.IsWindowVisible(talk.h) }, { "low", talk != null && Shell.IsIconic(talk.h) }, { "front", talk != null && Native.GetForegroundWindow() == talk.h }, { "active", talk != null && Shell.GetActiveWindow() == talk.h && talk.page.Box.IsKeyboardFocused }, { "top", talk != null && Shell.GetAncestor(Shell.WindowFromPoint(new Native.POINT { X = (r.L + r.R) / 2, Y = (r.T + r.B) / 2 }), 2) == talk.h },
        { "rect", new[] { r.L, r.T, r.R, r.B } }, { "shown", talk == null ? "" : talk.page.Shown() }, { "buttons", talk == null ? new string[0] : talk.page.Buttons().Select(b => (string)b.Tag).ToArray() }, { "text", talk == null ? "" : talk.page.Box.Text }, { "waiting", waiting.Count }, { "menu", Items().Select(i => i == null ? "-" : i[0] + (i[2] == "on" ? "+" : "")).ToArray() }, { "tip", tray == null ? "" : tray.tip }, { "sign", tray == null ? "" : tray.sign }, { "mic", hand.look.mic }, { "turning", hand.look.starts } }); return;
    }
    Reply(new Dict { { "test", what }, { "pid", Keeper.ME } });
  }

  // ---- drawn into files
  static int Paint(string[] a) {                       // one line of JSON for each state: {name, file, w, h, lines: [[kind, text]], look, text, dead, starting, waits}
    string l; var r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)); const double K = 2; var all = new List<KeyValuePair<string, RenderTargetBitmap>>(); double wide = 0, high = 0; bool dark = a.Contains("dark"); string board = a[Array.IndexOf(a, "--paint") + 1];
    while ((l = r.ReadLine()) != null) {
      if (l.Trim() == "") continue; var d = json.Deserialize<Dict>(l); Func<string, bool> on = k => S(d, k) == "True"; double w = d.ContainsKey("w") ? Convert.ToDouble(d["w"]) : 420, h = d.ContainsKey("h") ? Convert.ToDouble(d["h"]) : 540;
      var ink = new Scene { dark = dark, strong = a.Contains("contrast"), still = true }; var said = d.ContainsKey("lines") ? ((System.Collections.IEnumerable)d["lines"]).Cast<System.Collections.IEnumerable>().Select(x => x.Cast<object>().ToArray()).Select(x => new Said { kind = x[0].ToString(), text = x[1].ToString() }).ToList() : new List<Said>();
      var p = new Page(ink, said, d.ContainsKey("look") ? global::Look.Of((Dict)d["look"]) : new Look()) { dead = on("dead"), starting = on("starting"), ready = !on("waits") }; p.Box.Text = S(d, "text"); p.Theme();
      using (var s = new HwndSource(new HwndSourceParameters("Offhand") { WindowStyle = unchecked((int)0x80000000), PositionX = -5000, PositionY = -5000, Width = (int)w, Height = (int)h })) {   // never shown. A long text only gets its lines in a real window
        s.RootVisual = p.Root; p.Root.Measure(new Size(w, h)); p.Root.Arrange(new Rect(0, 0, w, h)); p.Root.UpdateLayout(); p.End(); p.Root.Dispatcher.Invoke(DispatcherPriority.ContextIdle, new Action(delegate { })); p.Root.UpdateLayout(); var b = new RenderTargetBitmap((int)(w * K), (int)(h * K), 96 * K, 96 * K, PixelFormats.Pbgra32); b.Render(p.Root); all.Add(new KeyValuePair<string, RenderTargetBitmap>(S(d, "name"), b)); if (d.ContainsKey("file")) Scene.Save(b, S(d, "file")); s.RootVisual = null;
      }
      wide = Math.Max(wide, w); high = Math.Max(high, h);
    }
    int columns = Math.Min(4, all.Count), rows = (all.Count + columns - 1) / columns; const double AIR = 24, TOP = 26; var v = new DrawingVisual(); double W = columns * (wide + AIR) + AIR, H = rows * (high + AIR + TOP) + AIR;
    using (var c = v.RenderOpen()) { c.DrawRectangle(new SolidColorBrush(dark ? Color.FromRgb(8, 8, 9) : Color.FromRgb(0xD8, 0xD8, 0xDA)), null, new Rect(0, 0, W, H)); for (int i = 0; i < all.Count; i++) { double x = AIR + i % columns * (wide + AIR), y = AIR + i / columns * (high + AIR + TOP); c.DrawText(new FormattedText(all[i].Key, System.Globalization.CultureInfo.InvariantCulture, FlowDirection.LeftToRight, new Typeface("Segoe UI"), 13, Brushes.Gray, K), new Point(x, y)); c.DrawImage(all[i].Value, new Rect(x, y + TOP - 4, all[i].Value.PixelWidth / K, all[i].Value.PixelHeight / K)); } }
    var o = new RenderTargetBitmap((int)W, (int)H, 96, 96, PixelFormats.Pbgra32); o.Render(v); Scene.Save(o, board); return 0;
  }
  // The hand on a dark disc, so that it can be seen on any taskbar. The small ones have a larger hand. offhand.ico is made with this
  static int Icon(string file) {
    if (file.EndsWith(".png")) {
      var b = new DrawingVisual(); using (var c = b.RenderOpen()) for (int d = 0; d < 2; d++) { c.DrawRectangle(new SolidColorBrush(d == 0 ? Color.FromRgb(0x1C, 0x1C, 0x1E) : Color.FromRgb(0xEE, 0xEE, 0xF0)), null, new Rect(0, d * 60, 560, 60)); int x = 14; foreach (int n in new[] { 16, 20, 24, 32 }) for (int k = 0; k < 3; k++, x += n + 14) c.DrawImage(BitmapFrame.Create(new MemoryStream(Tray.Picture(n, d == 0, k == 1, k == 2))), new Rect(x, d * 60 + 14, n, n)); }
      File.WriteAllBytes(file, Tray.Png(b, 560)); return 0;
    }
    int[] sizes = { 16, 20, 24, 32, 40, 48, 64, 128, 256 }; var all = new List<byte[]>();
    foreach (int n in sizes) {
      var v = new DrawingVisual(); double part = n < 32 ? 0.74 : n < 64 ? 0.68 : 0.62, k = n * part / 64; using (var c = v.RenderOpen()) { var rim = new Pen(Scene.B(Colors.White, 0.28), Math.Max(1, n / 64.0)); c.DrawEllipse(Scene.B(Scene.C(0x252528), 1), rim, new Point(n / 2.0, n / 2.0), n / 2.0 - rim.Thickness / 2, n / 2.0 - rim.Thickness / 2); c.PushTransform(new MatrixTransform(k, 0, 0, k, n / 2.0 - 32 * k + n * 0.017, n / 2.0 - 32 * k - n * 0.011)); c.DrawGeometry(Brushes.White, null, Scene.HAND); c.Pop(); } all.Add(Tray.Png(v, n));
    }
    using (var w = new BinaryWriter(File.Create(file))) { w.Write((short)0); w.Write((short)1); w.Write((short)sizes.Length); int at = 6 + 16 * sizes.Length; for (int i = 0; i < sizes.Length; i++) { w.Write((byte)(sizes[i] & 255)); w.Write((byte)(sizes[i] & 255)); w.Write((short)0); w.Write((short)1); w.Write((short)32); w.Write(all[i].Length); w.Write(at); at += all[i].Length; } foreach (var b in all) w.Write(b); } return 0;
  }
}
