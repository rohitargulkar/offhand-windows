// The hand on the screen, and the bubble beside it. The look: "How it looks" in docs/windows-how-it-works.md, and lib/button.swift on the Mac.
//   offhand-button.exe RUN_FOLDER PID             the button of one Offhand window. It ends when its input closes, or when the process PID is gone
//   offhand-button.exe RUN_FOLDER PID --unseen    the same, for tests: its window is made and never shown, and never takes the keyboard
//   offhand-button.exe --draw BOARD.png [dark] [contrast]     draws states into files. There is no window at all
//   Offhand.exe                                   the same program, as an app of its own: no terminal, with its own window and an icon near the clock, see app.cs
// It decides nothing. windows/bubble.js tells it what to show, one line of JSON each time that something changes, and hears what was clicked:
//   in    {icon, voice, title, detail, spoken, tail, act, ask: {id, text, always, hint}, busy, mic, tip}
//   out   {do: "stop", file: it is in the file as well}, {do: "answer", id, text}, {do: "say", id, text}, {do: "off"} (the microphone), {do: "problem", why}; from the app also {do: "mic", on} and {do: "quit"}
//   files in the run folder: STOP (written here, so that Stop works even while the window is busy with something else), button (its process and place, for the AI's
//   tools), aside (from the tools: out of the way for a moment), typing (while you type here, the tools hold still). See makeWay() and userIsBusy() in lib/mac-mcp.js
// The eight lines only turn while Claude works. The one clock that runs all the time looks every 3 seconds whether somebody is connected with Moonlight (Remote).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;
using Dict = System.Collections.Generic.Dictionary<string, object>;
using Path = System.Windows.Shapes.Path;

[assembly: System.Reflection.AssemblyTitle("Offhand")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]   // without it, WPF scales everything as on the first screen

static class Native {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct SOURCE { public int device, origin; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct MONITOR { public int size; public RECT all, work; public uint flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string name; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  public delegate bool ScreenProc(IntPtr m, IntPtr dc, IntPtr r, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")] public static extern IntPtr GetLong(IntPtr h, int i);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")] public static extern IntPtr SetLong(IntPtr h, int i, IntPtr v);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll", SetLastError = true)] public static extern bool SetWindowDisplayAffinity(IntPtr h, uint a);
  [DllImport("user32.dll")] public static extern bool GetWindowDisplayAffinity(IntPtr h, out uint a);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern IntPtr SetCapture(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ReleaseCapture();
  [DllImport("user32.dll")] public static extern bool GetCurrentInputMessageSource(out SOURCE s);
  [DllImport("user32.dll")] public static extern int InSendMessageEx(IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr GetMessageExtraInfo();
  [DllImport("user32.dll")] public static extern short GetKeyState(int key);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromPoint(POINT p, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool GetMonitorInfo(IntPtr m, ref MONITOR i);
  [DllImport("user32.dll")] public static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr clip, ScreenProc f, IntPtr l);
  [DllImport("shcore.dll")] public static extern int GetDpiForMonitor(IntPtr m, int kind, out uint x, out uint y);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, ref RECT l);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern bool MoveFileEx(string from, string to, int flags);
  [DllImport("kernel32.dll")] public static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")] public static extern bool TerminateProcess(IntPtr p, uint code);
}

// Remote mode: Offhand can be seen and clicked from another device, with Moonlight. Usually its windows are in no picture of the screen, because the AI must not see them. But Moonlight shows
// such a picture. So while somebody is connected, they are in it, with a sign on each (SIGN) by which helper.cs leaves them out of the AI's pictures. And a click from there is made up by a program
// (Sunshine), as every click from afar. In remote mode those count, too, but never the ones of the AI's tools: helper.cs marks each of them (OURS).
// It goes on and off by itself with the connection. The menu can say otherwise, until the next time that a connection begins or ends.
// With the setting "remote: off" (settings.js), it only comes on through the menu. Then that also counts for a connection that begins later, and it goes off when that ends.
static class Remote {
  public const string SIGN = "OffhandRemote"; public const long OURS = 0x0FF4A2D1; public static bool On, Streaming; public static bool? Own; public static Func<bool> Look = Streams; public static Action Changed = delegate { };
  // The files with the settings. This program is there before Node, so it looks itself, and only for this one word. The one in the state folder is what you have chosen
  public static string State = "", Defaults = Environment.GetEnvironmentVariable("OFFHAND_DEFAULTS") ?? "";
  static string Set(string file) { try { return System.Text.RegularExpressions.Regex.Match(File.ReadAllText(file), "\"remote\"\\s*:\\s*\"(\\w+)\"").Groups[1].Value; } catch (Exception) { return ""; } }
  static bool Auto() { string s = State == "" ? "" : Set(System.IO.Path.Combine(State, "settings.json")); if (s == "" && Defaults != "") s = Set(Defaults); return s == "auto"; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool SetProp(IntPtr h, string n, IntPtr v);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr RemoveProp(IntPtr h, string n);
  [DllImport("iphlpapi.dll")] static extern int GetExtendedUdpTable(IntPtr to, ref int size, bool sorted, int family, int kind, int zero);
  [DllImport("iphlpapi.dll")] static extern int GetExtendedTcpTable(IntPtr to, ref int size, bool sorted, int family, int kind, int zero);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetProp(IntPtr h, string n);
  public static bool Signed(IntPtr h) { return GetProp(h, SIGN) != IntPtr.Zero; }
  static List<KeyValuePair<int, int>> Ports(bool tcp) { // {program, port}, of IPv4 and IPv6: Sunshine can be set to either
    var all = new List<KeyValuePair<int, int>>(); foreach (int family in new[] { 2, 23 }) {
      int size = 0, row = tcp ? family == 2 ? 24 : 56 : family == 2 ? 12 : 28, port = tcp ? family == 2 ? 8 : 20 : family == 2 ? 4 : 20, pid = row - 4;
      for (int i = 0; i < 4; i++) { IntPtr p = Marshal.AllocHGlobal(Math.Max(size, 4)); try { int e = tcp ? GetExtendedTcpTable(p, ref size, false, family, 3, 0) : GetExtendedUdpTable(p, ref size, false, family, 1, 0); if (e == 122) { size += 1000; continue; } if (e != 0) break;
        for (int k = 0, n = Marshal.ReadInt32(p); k < n; k++) { int at = 4 + k * row, v = Marshal.ReadInt32(p, at + port); all.Add(new KeyValuePair<int, int>(Marshal.ReadInt32(p, at + pid), (v & 0xFF) << 8 | v >> 8 & 0xFF)); } break; } finally { Marshal.FreeHGlobal(p); } } }
    return all;
  }
  // Is somebody connected? Sunshine waits at a port (47989, or another one that was chosen), and only during a connection, it also has the three for picture, control and sound, 9 to 11 further
  public static bool Streams() {
    try { var udp = new HashSet<KeyValuePair<int, int>>(Ports(false)); if (udp.Count == 0) return false; Func<int, int, bool> has = delegate(int pid, int port) { return udp.Contains(new KeyValuePair<int, int>(pid, port)); };
      return Ports(true).Any(t => has(t.Key, t.Value + 9) && has(t.Key, t.Value + 10) && has(t.Key, t.Value + 11)); } catch (Exception) { return false; }
  }
  public static void Check() { bool s = Look(), auto = s && Auto(); if (s != Streaming) { Streaming = s; if (!s || auto) Own = null; } bool on = Own ?? auto; if (on == On) return; On = on; Changed(); }
  public static bool Show(IntPtr h) {                  // the sign comes first and goes last, so that the AI doesn't see it in between, either
    if (On) { SetProp(h, SIGN, new IntPtr(1)); return Native.SetWindowDisplayAffinity(h, 0); } bool done = Native.SetWindowDisplayAffinity(h, 0x11); if (done) RemoveProp(h, SIGN); return done;
  }
}

// What is to be shown, as bubble.js says it.
class Look {
  public string icon = "", title = "", detail = "", act = "", tip = "Offhand is ready", ask = "", always = "", hint = "", watch = ""; public bool voice, spoken, tail, busy, mic, starts; public int id;
  // More than a few accents on one letter end the whole program: what draws the letters in Windows can't take them. 3,000 of them did, in one answer (found on 29 December 2026)
  public static string Tame(string s) { return System.Text.RegularExpressions.Regex.Replace(s, @"(\p{M}{8})\p{M}+", "$1"); }
  static string S(Dict d, string k) { object v; return d.TryGetValue(k, out v) && v != null ? Tame(v.ToString()) : ""; }
  static bool B(Dict d, string k) { object v; return d.TryGetValue(k, out v) && v is bool && (bool)v; }
  public static Look Of(Dict d) {
    var l = new Look { icon = S(d, "icon"), title = S(d, "title"), detail = S(d, "detail"), act = S(d, "act"), tip = S(d, "tip"), voice = B(d, "voice"), spoken = B(d, "spoken"), tail = B(d, "tail"), busy = B(d, "busy"), mic = B(d, "mic"), starts = B(d, "starts"), watch = S(d, "watch") };
    object a; if (d.TryGetValue("ask", out a) && a is Dict) { var q = (Dict)a; l.ask = S(q, "text"); l.always = S(q, "always"); l.hint = S(q, "hint"); int.TryParse(S(q, "id"), out l.id); }
    return l;
  }
  // The same after a click that hasn't been answered yet: what you have clicked is gone at once.
  public Look After(bool acted, bool answered) { var l = (Look)MemberwiseClone(); if (acted) l.act = ""; if (answered) { l.ask = ""; l.icon = "progress"; } return l; }
}

// ---------------------------------------------------------------- how it looks. All sizes are those of the Mac, in units of 1/96 inch

class Scene {
  public const double SIZE = 44, GAP = 8, ROOM = 18, LONG = 300, SHORT = 188, FIELD = 248, W = LONG + GAP + SIZE + 2 * ROOM, H = 248;
  public Look look = new Look(); public bool open, right, top, over, dark, strong, solid, still, ready = true; public string pressed = "";
  public readonly Grid Root = new Grid { Width = W, Height = H, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top, UseLayoutRounding = true };
  public readonly TextBox Box = new TextBox { Tag = "box", FontSize = 13, BorderThickness = new Thickness(0), Background = Brushes.Transparent, Padding = new Thickness(0), VerticalContentAlignment = VerticalAlignment.Center };
  public readonly Grid Beside = new Grid { Visibility = Visibility.Hidden }, Hand = new Grid { Width = SIZE, Height = SIZE, Tag = "hand" };
  readonly Path skin = new Path(), rim = new Path { StrokeThickness = 0.6 }; readonly StackPanel body = new StackPanel(); readonly Border frame = new Border();
  readonly Grid callout = new Grid(), typing = new Grid { Height = 28 }; readonly TextBlock question = new TextBlock { FontSize = 13, TextWrapping = TextWrapping.Wrap }, wish = new TextBlock { FontSize = 13, IsHitTestVisible = false, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(2, 0, 0, 0) };
  readonly StackPanel hint = new StackPanel { Orientation = Orientation.Horizontal }, answers = new StackPanel { Orientation = Orientation.Horizontal }; readonly ContentControl ear = new ContentControl { Focusable = false }, send = new ContentControl { Focusable = false };
  readonly Ellipse disc = new Ellipse(), shine = new Ellipse(), ring = new Ellipse { StrokeThickness = 0.6 }, glow = new Ellipse(); readonly ContentControl mark = new ContentControl { Focusable = false };
  RotateTransform wheel; bool shown; double wide, high;
  public static readonly FontFamily FONT = new FontFamily("Segoe UI");
  public static readonly Geometry HAND = Geometry.Parse("F1 M 10.8 38 C 13.2 38 15.1 39.7 15.4 42.2 C 15.9 48 20.2 51.9 25.5 51.9 C 31.4 51.9 36.2 47.4 36.2 41.5 C 36.2 35.5 31.3 31.2 25.5 31.2 C 21.7 31.2 18.8 32.8 17.1 35.1 C 15.3 37.5 12.8 37.6 11 36.1 C 9.2 34.6 9.3 32.1 10.9 30.1 C 15 24.8 21.6 22.1 29.7 23.2 L 24.5 8.3 C 22.5 2.6 30.4 0.1 32.2 5.3 L 38.4 23 L 39.4 6.9 C 39.7 1.3 47.9 1.9 47.4 7.6 L 45.8 27.2 L 50.6 16.3 C 52.7 11.4 60.2 14.1 57.8 19.7 L 45.9 47.1 C 41.9 56.4 35.4 61.4 25.6 61.4 C 14.9 61.4 6.5 52.5 6.5 42.7 C 6.5 40.1 8.3 38 10.8 38 Z");

  public Scene() {
    System.Windows.Documents.TextElement.SetFontFamily(Root, FONT); Box.FontFamily = FONT;
    foreach (UIElement e in new UIElement[] { disc, shine, ring, glow, mark }) Hand.Children.Add(e);
    typing.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto }); typing.ColumnDefinitions.Add(new ColumnDefinition()); typing.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
    Grid.SetColumn(Box, 1); Grid.SetColumn(wish, 1); Grid.SetColumn(send, 2); Box.VerticalAlignment = VerticalAlignment.Center; send.Margin = new Thickness(6, 0, 0, 0);
    foreach (UIElement e in new UIElement[] { ear, wish, Box, send }) typing.Children.Add(e);
    foreach (UIElement e in new UIElement[] { callout, question, hint, answers, typing }) body.Children.Add(e);
    frame.Child = body; body.VerticalAlignment = VerticalAlignment.Center; var back = new Canvas(); back.Children.Add(skin); back.Children.Add(rim); Beside.Children.Add(back); Beside.Children.Add(frame);   // on a canvas, nothing is cut off: the tail reaches out
    Root.Children.Add(Beside); Root.Children.Add(Hand); Box.TextChanged += delegate { if (open) Field(); };
    AutomationProperties.SetName(Box, "Tell Offhand what to do");
  }

  public static Color C(int rgb) { return Color.FromRgb((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb); }
  public static Brush B(Color c, double a) { var b = new SolidColorBrush(Color.FromArgb((byte)Math.Round(255 * a), c.R, c.G, c.B)); b.Freeze(); return b; }
  public Color Tint { get { return C(dark ? 0x252528 : 0xFBFBFB); } }
  public Color Ink { get { return C(dark ? 0xFFFFFF : 0x141414); } }
  public Brush Voice { get { return B(C(dark ? 0xFF9408 : 0xA14500), 1); } }
  public Brush Rim(bool round) {
    double[] a = strong ? new[] { 0.78, 0.65, 0.7 } : new[] { round ? 0.5 : 0.37, 0.14, 0.24 }; var g = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(0, 1) };
    for (int i = 0; i < 3; i++) g.GradientStops.Add(new GradientStop(((SolidColorBrush)B(Ink, a[i])).Color, i / 2.0)); g.Freeze(); return g;
  }
  Effect Shade() { return new DropShadowEffect { BlurRadius = 12, ShadowDepth = 3, Direction = 270, Color = Colors.Black, Opacity = dark ? 0.32 : 0.14 }; }

  // ---- symbols, in a box of 18 x 18. Drawn here, so that they don't depend on a font
  static Path Line(string d, Brush b, double w) { return new Path { Data = Geometry.Parse(d), Stroke = b, StrokeThickness = w, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round, StrokeLineJoin = PenLineJoin.Round }; }
  static Path Fill(string d, Brush b) { return new Path { Data = Geometry.Parse(d), Fill = b }; }
  public FrameworkElement Symbol(string name, double scale) {
    var c = new Canvas { Width = 18, Height = 18 }; Brush ink = B(Ink, 1);
    if (name == "mic") { c.Children.Add(Fill("M 6.3 4.5 A 2.7 2.7 0 0 1 11.7 4.5 V 8.7 A 2.7 2.7 0 0 1 6.3 8.7 Z", Voice)); c.Children.Add(Line("M 3.9 8 V 8.7 A 5.1 5.1 0 0 0 14.1 8.7 V 8 M 9 13.9 V 16.1 M 6.4 16.2 H 11.6", Voice, 1.3)); }
    else if (name == "pause") c.Children.Add(Fill("M 5.6 3.4 H 6.9 A 0.8 0.8 0 0 1 7.7 4.2 V 13.8 A 0.8 0.8 0 0 1 6.9 14.6 H 5.6 A 0.8 0.8 0 0 1 4.8 13.8 V 4.2 A 0.8 0.8 0 0 1 5.6 3.4 Z M 11.1 3.4 H 12.4 A 0.8 0.8 0 0 1 13.2 4.2 V 13.8 A 0.8 0.8 0 0 1 12.4 14.6 H 11.1 A 0.8 0.8 0 0 1 10.3 13.8 V 4.2 A 0.8 0.8 0 0 1 11.1 3.4 Z", ink));
    else if (name == "question") { c.Children.Add(new Ellipse { Width = 16.2, Height = 16.2, Stroke = ink, StrokeThickness = 1.3, Margin = new Thickness(0.9, 0.9, 0, 0) }); c.Children.Add(Line("M 6.9 7.1 C 6.9 4.3 11.2 4.3 11.2 7 C 11.2 8.7 9 8.7 9 10.4", ink, 1.35)); c.Children.Add(new Ellipse { Width = 1.8, Height = 1.8, Fill = ink, Margin = new Thickness(8.1, 12, 0, 0) }); }
    else if (name == "eye") { c.Children.Add(Line("M 1.2 9 C 4.4 3.6 13.6 3.6 16.8 9 C 13.6 14.4 4.4 14.4 1.2 9 Z", ink, 1.35)); c.Children.Add(new Ellipse { Width = 5, Height = 5, Fill = ink, Margin = new Thickness(6.5, 6.5, 0, 0) }); }
    else if (name == "bell") { c.Children.Add(Fill("M 9 1.4 A 1.1 1.1 0 0 1 10.1 2.5 V 3 C 12.4 3.5 13.9 5.4 13.9 7.8 V 10.4 L 15.2 12.3 A 0.8 0.8 0 0 1 14.5 13.5 H 3.5 A 0.8 0.8 0 0 1 2.8 12.3 L 4.1 10.4 V 7.8 C 4.1 5.4 5.6 3.5 7.9 3 V 2.5 A 1.1 1.1 0 0 1 9 1.4 Z M 6.9 14.6 H 11.1 A 2.1 2.1 0 0 1 6.9 14.6 Z", ink)); }
    else if (name == "quiet") c.Children.Add(Line("M 6.3 4.5 A 2.7 2.7 0 0 1 11.7 4.5 V 8.7 A 2.7 2.7 0 0 1 6.3 8.7 Z M 3.9 8 V 8.7 A 5.1 5.1 0 0 0 14.1 8.7 V 8 M 9 13.9 V 16.1 M 6.4 16.2 H 11.6 M 2.6 2.2 L 15.4 15.4", B(Ink, strong ? 1 : 0.62), 1.3));   // the microphone is off
    else if (name == "flash") c.Children.Add(Fill("M 10.6 1.4 L 4 10 H 8.2 L 7.2 16.6 L 14 7.6 H 9.6 Z", ink));
    else if (name == "alert") { c.Children.Add(new Ellipse { Width = 16.2, Height = 16.2, Stroke = ink, StrokeThickness = 1.3, Margin = new Thickness(0.9, 0.9, 0, 0) }); c.Children.Add(Line("M 9 5.2 V 9.8", ink, 1.5)); c.Children.Add(new Ellipse { Width = 1.8, Height = 1.8, Fill = ink, Margin = new Thickness(8.1, 11.9, 0, 0) }); }
    else if (name == "stopped") c.Children.Add(Fill("M 5.6 4.2 H 12.4 A 1.4 1.4 0 0 1 13.8 5.6 V 12.4 A 1.4 1.4 0 0 1 12.4 13.8 H 5.6 A 1.4 1.4 0 0 1 4.2 12.4 V 5.6 A 1.4 1.4 0 0 1 5.6 4.2 Z", ink));
    else if (name == "progress") {
      wheel = new RotateTransform(0, 9, 9); c.RenderTransform = wheel;
      for (int i = 0; i < 8; i++) { var l = new Line { X1 = 9, X2 = 9, Y1 = 1.9, Y2 = 4.3, StrokeThickness = 1.55, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round, Stroke = B(Ink, 1 - (8 - i) % 8 * 0.075), RenderTransform = new RotateTransform(45 * i, 9, 9) }; c.Children.Add(l); }
    }
    return new Border { Child = c, LayoutTransform = new ScaleTransform(scale, scale), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
  }
  public bool Turns { get { return look.icon == "progress" && !still; } }
  public void Turn() { if (wheel != null) wheel.Angle = (wheel.Angle + 45) % 360; }

  // ---- texts that are too long lose a piece: 0 their beginning (what you say: the end matters), 1 their middle, 2 their end
  static double Wide(string s, double size, FontWeight w) {
    var t = new FormattedText(s, System.Globalization.CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, new Typeface(FONT, FontStyles.Normal, w, FontStretches.Normal), size, Brushes.Black, 1.25); return Math.Ceiling(t.WidthIncludingTrailingWhitespace) + 1;
  }
  static readonly TextBlock probe = new TextBlock { FontFamily = FONT, TextWrapping = TextWrapping.Wrap, UseLayoutRounding = true };
  static double High(string s, double max) { probe.Text = s; probe.Measure(new Size(max, double.PositiveInfinity)); return probe.DesiredSize.Height; }
  static bool Fits(string s, double size, FontWeight w, double max, int lines) { if (lines == 1) return Wide(s, size, w) <= max; probe.FontSize = size; probe.FontWeight = w; return High(s, max - 2) <= High("x", max) * (lines + 0.4); }   // a little less: at another scaling, a word may just not fit
  public static string Fit(string s, double size, FontWeight w, double max, int lines, int where) {
    if (Fits(s, size, w, max, lines)) return s; int low = 0, most = s.Length; string best = "\u2026";
    while (low < most) {
      int n = (low + most + 1) / 2, a = where == 0 ? 0 : where == 2 ? n : n / 2, b = s.Length - (n - a); if (a > 0 && char.IsHighSurrogate(s[a - 1])) a--; if (b < s.Length && char.IsLowSurrogate(s[b])) b++;
      string t = s.Substring(0, a).TrimEnd() + (where == 1 ? " \u2026 " : "\u2026") + s.Substring(b).TrimStart(); if (Fits(t, size, w, max, lines)) { low = n; best = t; } else most = n - 1;
    }
    return best;
  }
  TextBlock Words(string s, double size, FontWeight w, double alpha, double max) { return new TextBlock { Text = s, FontSize = size, FontWeight = w, Foreground = B(Ink, alpha), TextWrapping = max > 0 ? TextWrapping.Wrap : TextWrapping.NoWrap, MaxWidth = max > 0 ? max : double.PositiveInfinity, VerticalAlignment = VerticalAlignment.Center }; }
  static double ButtonWidth(string label) { return Math.Max(40, Wide(label, 11, FontWeights.Normal) + 17); }
  public FrameworkElement Button(string label, string act, bool? down = null) {
    var b = new Border { Width = ButtonWidth(label), Height = 22, CornerRadius = new CornerRadius(8), Background = B(Ink, (dark ? 0.175 : 0.12) + (down ?? pressed == act ? 0.12 : 0)), Child = new TextBlock { Text = label, FontSize = 11, Foreground = B(Ink, 1), HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(0, -1.6, 0, 0) } };
    if (strong) { b.BorderThickness = new Thickness(1); b.BorderBrush = B(Ink, 0.65); }
    var all = new Grid { Height = 28, Background = Brushes.Transparent, Tag = act, VerticalAlignment = VerticalAlignment.Center }; all.Children.Add(b); AutomationProperties.SetName(all, label); return all;
  }

  // ---- everything as it has to look now
  public bool Asks { get { return look.ask != ""; } }
  public bool Presents { get { return open || Asks || look.title != ""; } }
  public void Paint() {
    // the hand, or what is going on instead of it
    disc.Fill = B(Tint, solid || strong ? 1 : 0.97); disc.Effect = Shade(); ring.Stroke = Rim(true); ring.StrokeThickness = rim.StrokeThickness = strong ? 1 : 0.6; glow.Fill = B(Ink, over ? 0.08 : 0);
    var light = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(0, 1) }; double[] a = { 0.14, 0.06, 0.02, 0, 0, 0.05 }, at = { 0, 0.13, 0.28, 0.45, 0.86, 1 };   // it comes from above, and is gone before the hand begins
    for (int i = 0; i < 6; i++) light.GradientStops.Add(new GradientStop(Color.FromArgb((byte)(255 * a[i]), 255, 255, 255), at[i])); shine.Fill = solid || strong ? null : light;
    double turned = wheel == null ? 0 : wheel.Angle; wheel = null;
    if (look.icon == "") { var c = new Canvas { Width = SIZE, Height = SIZE }; c.Children.Add(new Path { Data = HAND, Fill = B(dark ? Colors.White : Colors.Black, 1), RenderTransform = new MatrixTransform(25.0 / 64, 0, 0, 25.0 / 64, SIZE / 2 - 12.5 + 0.75, SIZE / 2 - 12.5 - 0.5) }); mark.Content = c; }   // for the eye, that is the middle
    else mark.Content = Symbol(look.icon, look.icon == "progress" ? 1.45 : 1.25); if (wheel != null) wheel.Angle = turned;
    AutomationProperties.SetName(Hand, "Offhand: " + look.tip);
    Hand.HorizontalAlignment = Beside.HorizontalAlignment = right ? HorizontalAlignment.Left : HorizontalAlignment.Right; Hand.VerticalAlignment = Beside.VerticalAlignment = top ? VerticalAlignment.Top : VerticalAlignment.Bottom; Hand.Margin = new Thickness(ROOM);
    if (Presents) { Bubble(); Fade(true); } else Fade(false);
  }
  void Fade(bool on) {                                 // in and out in 0.15 seconds. New words are simply there
    if (on == shown) return; shown = on; if (on) Beside.Visibility = Visibility.Visible;
    if (still) { Beside.BeginAnimation(UIElement.OpacityProperty, null); Beside.Opacity = 1; if (!on) Beside.Visibility = Visibility.Hidden; return; }
    var f = new DoubleAnimation(on ? 0 : 1, on ? 1 : 0, TimeSpan.FromSeconds(0.15)); f.Completed += delegate { if (!shown) Beside.Visibility = Visibility.Hidden; }; Beside.BeginAnimation(UIElement.OpacityProperty, f);
  }
  static void See(UIElement e, bool on) { e.Visibility = on ? Visibility.Visible : Visibility.Collapsed; }
  void Bubble() {
    bool two = look.detail != ""; double width; Brush ink = B(Ink, 1);
    See(callout, !Asks && !open); See(question, Asks); See(hint, false); See(answers, Asks && !open); See(typing, open); body.Margin = new Thickness(12, 5, 10, 5);
    if (Asks) {
      width = LONG; double inner = LONG - 22; body.Margin = new Thickness(12, 10, 10, 7);
      question.Foreground = ink; question.Text = Fit(look.ask, 13, FontWeights.Normal, inner, look.hint == "" ? 8 : 6, 1); question.Margin = new Thickness(0, 1, 0, 7);
      string also = look.hint; if (also == "" && question.Text != look.ask) { also = "The whole question is in Offhand\u2019s window."; question.Text = Fit(look.ask, 13, FontWeights.Normal, inner, 6, 1); }   // nobody should say yes to something that they can't read
      hint.Children.Clear(); See(hint, also != "" && !open); double ears = look.hint == "" ? 0 : 21; if (ears > 0) hint.Children.Add(new Border { Child = Symbol("mic", 0.85), Margin = new Thickness(0, 0, 6, 0) }); hint.Children.Add(Words(Fit(also, 12, FontWeights.Normal, inner - ears, 2, 2), 12, FontWeights.Normal, strong ? 1 : 0.77, inner - ears)); hint.Margin = new Thickness(0, 0, 0, 7);
      answers.Children.Clear(); answers.Opacity = ready ? 1 : 0.4; answers.Children.Add(Button(look.always == "" ? "Yes" : "Just this time", "yes")); if (look.always != "") answers.Children.Add(Button("Always", "always")); answers.Children.Add(Button("Other\u2026", "other"));
      for (int i = 1; i < answers.Children.Count; i++) ((FrameworkElement)answers.Children[i]).Margin = new Thickness(6, 0, 0, 0);
    } else if (open) { width = FIELD; body.Margin = new Thickness(12, 5, 6, 5); }
    else {
      string label = look.act == "stop" ? "Stop" : look.act == "off" ? "Turn Off" : look.act == "again" ? "Start Again" : ""; double button = label == "" ? 0 : 8 + ButtonWidth(label); var heavy = two ? FontWeights.SemiBold : FontWeights.Normal;
      double words = Math.Max(Wide(look.title, 13, heavy), two ? Wide(look.detail, 12, FontWeights.Normal) + (look.voice ? 20 : 0) : 0); width = Math.Min(LONG, Math.Max(SHORT, words + button + 22)); double inner = width - 22 - button;
      callout.Children.Clear(); callout.ColumnDefinitions.Clear(); callout.ColumnDefinitions.Add(new ColumnDefinition()); callout.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
      var column = new StackPanel { Margin = new Thickness(0, two ? 4 : 5, 0, two ? 4 : 5), VerticalAlignment = VerticalAlignment.Center }; callout.Children.Add(column);
      column.Children.Add(Words(Fit(look.title, 13, heavy, inner, look.spoken ? 1 : two ? 2 : 10, look.spoken ? 0 : 2), 13, heavy, 1, inner));
      if (two) {
        var row = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 3, 0, 0) }; double less = look.voice ? 20 : 0; if (look.voice) row.Children.Add(new Border { Child = Symbol("mic", 0.85), Margin = new Thickness(-1, 0, 5, 0) });
        row.Children.Add(Words(Fit(look.detail, 12, FontWeights.Normal, inner - less, 9, 2), 12, FontWeights.Normal, look.voice || strong ? 1 : 0.77, inner - less)); column.Children.Add(row);
      }
      if (label != "") { var b = Button(label, look.act); b.Margin = new Thickness(8, 0, 0, 0); Grid.SetColumn(b, 1); callout.Children.Add(b); }
    }
    if (open) Field();
    body.Measure(new Size(width, double.PositiveInfinity)); wide = Math.Ceiling(width); high = Math.Max(38, Math.Ceiling(body.DesiredSize.Height)); Beside.Width = wide; Beside.Height = high;
    double inset = Math.Max(-4.5, (SIZE - high) / 2), side = ROOM + SIZE + GAP; Beside.Margin = new Thickness(right ? side : 0, top ? ROOM + inset : 0, right ? 0 : side, top ? 0 : ROOM + inset);
    Geometry shape = new RectangleGeometry(new Rect(0, 0, wide, high), 13, 13);
    if (look.tail && !open && !Asks) {                 // something is wrong: it points to the middle of the hand
      double level = SIZE / 2 - inset, y = top ? level : high - level, x = right ? 0 : wide, o = right ? -1 : 1; Func<double, double, Point> p = delegate(double u, double v) { return new Point(x + o * u, y + v); };
      var tip = new PathFigure(p(-2, -8.2), new PathSegment[] { new LineSegment(p(0, -6.5), true), new LineSegment(p(5.6, -0.7), true), new QuadraticBezierSegment(p(6.4, 0), p(5.6, 0.7), true), new LineSegment(p(0, 6.5), true), new LineSegment(p(-2, 8.2), true) }, true);
      shape = Geometry.Combine(shape, new PathGeometry(new[] { tip }), GeometryCombineMode.Union, null, 0.02, ToleranceType.Absolute);
    }
    shape.Freeze(); skin.Data = rim.Data = shape; skin.Fill = B(Tint, solid || strong ? 1 : 0.97); skin.Effect = Shade(); rim.Stroke = Rim(false);
  }
  void Field() {                                       // what you type into, with Stop while it works and nothing is written yet
    bool empty = Box.Text.Trim() == ""; Box.Foreground = Box.CaretBrush = B(Ink, 1); Box.SelectionBrush = SystemColors.HighlightBrush;
    ear.Content = look.mic && !Asks ? new Border { Child = Symbol("mic", 0.95), Margin = new Thickness(-1, 0, 5, 0) } : null;
    wish.Text = Asks ? "What should I do?" : look.busy ? "Say something new" : "Ask Offhand"; wish.Foreground = B(Ink, strong ? 0.75 : 0.45); See(wish, Box.Text == "");
    if (look.busy && empty) { send.Content = Button("Stop", "stop"); return; }
    var g = new Grid { Width = 28, Height = 28, Background = Brushes.Transparent, Tag = "send" }; g.Children.Add(new Ellipse { Fill = B(Ink, empty ? 0.08 : pressed == "send" ? 0.3 : 0.175) }); g.Children.Add(Line("M 14 19.6 V 8.8 M 9.6 13 L 14 8.6 L 18.4 13", B(Ink, empty ? 0.4 : 1), 1.7)); AutomationProperties.SetName(g, "Send"); send.Content = g;
  }

  // ---- what is where. The rest of the window is only air
  public Rect[] Filled() {
    double y = top ? ROOM : H - ROOM - SIZE, x = right ? ROOM : W - ROOM - SIZE; var hand = new Rect(x, y, SIZE, SIZE); if (!Presents) return new[] { hand };
    double inset = Math.Max(-4.5, (SIZE - high) / 2); return new[] { hand, new Rect(right ? x + SIZE + GAP : x - GAP - wide, top ? y + inset : y + SIZE - inset - high, wide, high) };
  }
  // While Offhand only listens, your words come and go, and there is nothing to click. What is under them can still be clicked.
  public bool Solid(Point p) {
    var f = Filled(); if (Math.Pow(p.X - f[0].X - SIZE / 2, 2) + Math.Pow(p.Y - f[0].Y - SIZE / 2, 2) <= SIZE * SIZE / 4) return true;
    return f.Length > 1 && f[1].Contains(p) && (open || Asks || look.act != "" || look.icon != "mic");
  }
  public string Act(Point p) {                         // what a click there would do
    // The field that you type into keeps its place when it is closed. Once it had been open, it lay unseen above Stop, and a click there did nothing (until 29 December 2026)
    if (!Solid(p)) return ""; if (Filled()[0].Contains(p)) return "hand"; string act = ""; Root.UpdateLayout();   // something may have just been painted anew
    VisualTreeHelper.HitTest(Root, null, delegate(HitTestResult r) { for (DependencyObject e = r.VisualHit; e != null; e = VisualTreeHelper.GetParent(e)) { var f = e as FrameworkElement; if (f != null && f.Tag is string) { if (!f.IsVisible) break; act = (string)f.Tag; return HitTestResultBehavior.Stop; } } return HitTestResultBehavior.Continue; }, new PointHitTestParameters(p));
    return act == "hand" ? "" : act;
  }
  public Point? Find(string act) { FrameworkElement hit = null; Action<DependencyObject> into = null; into = delegate(DependencyObject e) { var f = e as FrameworkElement; if (f != null && f.Visibility != Visibility.Visible) return; if (f != null && f.Tag as string == act) hit = f; for (int i = 0; i < VisualTreeHelper.GetChildrenCount(e); i++) into(VisualTreeHelper.GetChild(e, i)); }; into(Root); if (hit == null) return null; return hit.TransformToAncestor(Root).Transform(new Point(hit.ActualWidth / 2, hit.ActualHeight / 2)); }
  public RenderTargetBitmap Picture(double k) {
    Root.Measure(new Size(W, H)); Root.Arrange(new Rect(0, 0, W, H)); Root.UpdateLayout(); var v = new DrawingVisual(); using (var c = v.RenderOpen()) { c.DrawRectangle(B(C(dark ? 0x131315 : 0xEDEDED), 1), null, new Rect(0, 0, W, H)); }
    var b = new RenderTargetBitmap((int)(W * k), (int)(H * k), 96 * k, 96 * k, PixelFormats.Pbgra32); b.Render(v); b.Render(Root); return b;
  }
  public static void Save(BitmapSource b, string file) { var e = new PngBitmapEncoder(); e.Frames.Add(BitmapFrame.Create(b)); using (var f = File.Create(file)) e.Save(f); }
}

// ---------------------------------------------------------------- the window: where it is, what a click does, and out of the way of everybody

class Keeper {
  const int NOACTIVATE = 0x08000000, THROUGH = 0x20; const double DOCK = 96, REACT = 0.8;
  string run = ""; readonly string state; readonly bool unseen; public readonly Scene scene = new Scene(); readonly HwndSource source; readonly IntPtr h; readonly Stopwatch clock = Stopwatch.StartNew(); readonly JavaScriptSerializer json = new JavaScriptSerializer();
  readonly DispatcherTimer turn, react, back, again, watch, late, far; FileSystemWatcher asides;
  // For the app (app.cs): where all of this goes instead of the terminal, what a right click does, whether somebody types into its window, and what else changes with light and dark
  public Action<Dict> To; public Action<Native.POINT> Menu; public Func<bool> Writes = delegate { return false; }; public Action Themed = delegate { }, Painted = delegate { }; public Action<int, bool> Session;
  public static readonly int ME = Process.GetCurrentProcess().Id; static readonly Stream OUT = Console.OpenStandardOutput();
  public Look look = new Look(); double gapX = 20, gapY = 20, readyAt, downAt; string device = "", told = "", given = "", down; int asked, answered; bool aside, showing, dragged; Native.POINT? from; IntPtr before; Native.POINT anchor;

  // state: for the app, which is there before the program behind it, and stays when that begins again. place: another one is at that very place, and goes in a moment
  public Keeper(string run, bool unseen, string state = null, string place = null) {
    this.state = state ?? System.IO.Path.GetDirectoryName(run.TrimEnd('\\', '/')); this.unseen = unseen; Remote.State = this.state; Theme(); LoadPlace(); Paint();
    var p = new HwndSourceParameters("Offhand button") { WindowStyle = unchecked((int)0x80000000), ExtendedWindowStyle = NOACTIVATE | 0x80 | 0x8, UsesPerPixelOpacity = true, PositionX = -5000, PositionY = -5000, Width = (int)Scene.W, Height = (int)Scene.H, RestoreFocusMode = RestoreFocusMode.None, AcquireHwndFocusInMenuMode = false };
    source = new HwndSource(p); h = source.Handle; source.AddHook(Hook); source.CompositionTarget.RenderMode = RenderMode.SoftwareOnly; source.RootVisual = scene.Root;   // so small a picture needs no graphics card
    // The AI must neither see it nor click it: it isn't in any picture of the screen. Better no button than one that is.
    if (!unseen) Remote.Check(); else Remote.Look = delegate { return Remote.Streaming; };   // a test doesn't depend on whether somebody is connected
    if (!Remote.Show(h)) { Say("problem", "why", "Windows doesn't let it hide from pictures of the screen (" + Marshal.GetLastWin32Error() + ")."); Environment.Exit(3); }
    turn = Timer(0.125, delegate { scene.Turn(); }); react = Timer(REACT, delegate { react.Stop(); scene.ready = true; Paint(); }); back = Timer(1.5, delegate { back.Stop(); aside = false; if (scene.Asks) Wait(); Fit(); }); again = Timer(3, delegate { again.Stop(); given = ""; Paint(); Fit(); }); watch = Timer(0.03, delegate { Pointer(); }); late = Timer(0.3, delegate { late.Stop(); Fit(); });
    Remote.Changed += delegate { Remote.Show(h); }; far = Timer(3, delegate { Remote.Check(); }); if (!unseen) far.Start();
    scene.Box.PreviewKeyDown += delegate(object o, KeyEventArgs e) { if (e.Key == Key.Escape) { e.Handled = true; Close(true); } else if (e.Key == Key.Return) { e.Handled = true; if (!Injected(13)) Submit(); } };
    scene.Hand.MouseEnter += delegate { scene.over = true; Paint(); }; scene.Hand.MouseLeave += delegate { scene.over = false; Paint(); };
    Attach(run); if (place == null) Elsewhere(); else Place = place; Fit();
  }
  public string Place { get { return gapX.ToString("R", System.Globalization.CultureInfo.InvariantCulture) + " " + gapY.ToString("R", System.Globalization.CultureInfo.InvariantCulture); } set { var c = System.Globalization.CultureInfo.InvariantCulture; var p = value.Split(' '); double x, y; if (p.Length == 2 && double.TryParse(p[0], System.Globalization.NumberStyles.Float, c, out x) && double.TryParse(p[1], System.Globalization.NumberStyles.Float, c, out y)) { gapX = x; gapY = y; } } }
  public void Attach(string folder) {                  // the run folder of the window or the program that this belongs to
    if (asides != null) asides.Dispose(); asides = null; run = folder.TrimEnd('\\', '/'); told = given = ""; asked = answered = 0; if (run == "") return;   // the questions of the program before are over, and each new one waits its 0.8 seconds
    asides = new FileSystemWatcher(run, "aside"); asides.Created += delegate { Soon(Aside); }; asides.Renamed += delegate { Soon(Aside); }; asides.EnableRaisingEvents = true; Drop("aside"); Typing();
  }
  static DispatcherTimer Timer(double s, Action f) { var t = new DispatcherTimer(DispatcherPriority.Normal) { Interval = TimeSpan.FromSeconds(s) }; t.Tick += delegate { f(); }; return t; }
  void Soon(Action f) { source.Dispatcher.BeginInvoke(f); }
  public IntPtr Handle { get { return h; } }
  public double Now { get { return clock.Elapsed.TotalSeconds; } }

  // ---- files, and the conversation with bubble.js
  public string At(string name) { return System.IO.Path.Combine(run == "" ? System.IO.Path.Combine(state, "run-none") : run, name); }
  public bool Put(string name, string text) {                  // whole or not at all. Somebody may be reading the old one at that very moment, or a virus scanner the new one
    for (int i = 0; i < 12 && run != "" && Directory.Exists(run); i++) { try { File.WriteAllText(At(name + ".half"), text); if (Native.MoveFileEx(At(name + ".half"), At(name), 1)) return true; } catch (IOException) { } catch (UnauthorizedAccessException) { } Thread.Sleep(8); } return false;
  }
  public void Drop(string name) { try { File.Delete(At(name)); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
  public void Typing() { if (scene.open || Writes()) Put("typing", ME.ToString()); else Drop("typing"); }   // while you type, the AI's hands hold still
  void Out(Dict d) { if (To != null) { To(d); return; } var b = Encoding.UTF8.GetBytes(json.Serialize(d) + "\n"); try { OUT.Write(b, 0, b.Length); OUT.Flush(); } catch (IOException) { } }
  void Say(string what, params object[] more) { var d = new Dict { { "do", what } }; for (int i = 0; i < more.Length; i += 2) d[(string)more[i]] = more[i + 1]; Out(d); }
  public void Heard(string text) {
    Dict d; try { d = json.Deserialize<Dict>(text); } catch (ArgumentException) { return; } catch (InvalidOperationException) { return; } if (d == null) return;
    if (d.ContainsKey("test")) { if (unseen) Test(d); return; } Show(d);
  }
  public void Show(Dict d) {
    var l = Look.Of(d); if (l.act != given) { given = ""; again.Stop(); } bool later = l.ask != "" && l.id != asked; look = l; if (later) { asked = l.id; Wait(); } Paint(); Fit();
  }
  // A question may appear right where you are about to click. So its buttons only react after a moment.
  void Wait() { scene.ready = false; readyAt = Now + REACT; react.Stop(); react.Start(); }
  void Paint() {
    scene.look = look.After(given != "" && given == look.act, look.ask != "" && look.id == answered); scene.Paint(); if (turn != null) turn.IsEnabled = scene.Turns && showing; Painted();
  }
  void Theme() {
    Func<string, int, int> read = delegate(string n, int other) { try { var v = Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", n, other); return v is int ? (int)v : other; } catch (Exception) { return other; } };
    scene.dark = read("AppsUseLightTheme", 1) == 0; scene.solid = read("EnableTransparency", 1) == 0; scene.strong = SystemParameters.HighContrast; scene.still = !SystemParameters.ClientAreaAnimation;
  }

  // ---- where it is. The place is kept as the distance from the bottom right corner of a screen, so that it survives another size or scaling
  public static Native.MONITOR Info(IntPtr m) { var i = new Native.MONITOR { size = Marshal.SizeOf(typeof(Native.MONITOR)) }; Native.GetMonitorInfo(m, ref i); return i; }
  public static IntPtr Named(string name) { IntPtr hit = IntPtr.Zero; Native.EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, delegate(IntPtr m, IntPtr dc, IntPtr r, IntPtr l) { if (Info(m).name == name) hit = m; return true; }, IntPtr.Zero); return hit != IntPtr.Zero ? hit : Native.MonitorFromPoint(new Native.POINT(), 1); }
  public static double Scale(IntPtr m) { uint x, y; return Native.GetDpiForMonitor(m, 0, out x, out y) == 0 && x > 0 ? x / 96.0 : 1; }
  // Where it may be: inside of what Windows leaves for apps. A dock like that of a Mac takes nothing from it, though. So if no taskbar is there, the lowest strip stays free.
  static Native.RECT Free(IntPtr m, double s) {
    var i = Info(m); var r = i.work; if (r.B < i.all.B - 2) return r; int low = i.all.B - (int)(DOCK * s);
    Native.EnumWindows(delegate(IntPtr w, IntPtr l) {
      long ex = Native.GetLong(w, -20).ToInt64(); Native.RECT a; uint pid; if ((ex & 0x88) != 0x88 || !Native.IsWindowVisible(w) || !Native.GetWindowRect(w, out a) || Native.GetWindowThreadProcessId(w, out pid) == 0 || pid == ME) return true;
      if (a.B >= i.all.B - 2 && a.L >= i.all.L && a.R <= i.all.R && a.R - a.L >= 200 * s && a.B - a.T >= 40 * s && a.B - a.T <= 200 * s && a.T < low) low = a.T; return true;
    }, IntPtr.Zero); r.B = low; return r;
  }
  // Where you have put it yourself, it may be anywhere on the screen, also where a dock comes up. Only as long as nobody has moved it, it keeps clear of that.
  bool own; Native.RECT Room(IntPtr m, double s) { return own ? Info(m).work : Free(m, s); }
  void LoadPlace() { try { var p = File.ReadAllText(PlaceFile).Split(new[] { '\t', '\n' }); var c = System.Globalization.CultureInfo.InvariantCulture; double x = double.Parse(p[0], c), y = double.Parse(p[1], c); gapX = x; gapY = y; device = p[2].Trim(); own = p.Length > 3 && p[3].Trim() == "own"; } catch (Exception) { } }
  string PlaceFile { get { return System.IO.Path.Combine(state, "button-place"); } }
  // Another Offhand window may have its button at the same place: then this one goes above it, or Stop would reach the wrong one.
  void Elsewhere() {
    string all = state; var others = new List<int[]>(); IntPtr m = Named(device); double s = Scale(m); var a = Room(m, s);
    foreach (var d in Directory.GetDirectories(all, "run-*")) try { if (System.IO.Path.GetFullPath(d) == run) continue; var n = File.ReadAllText(System.IO.Path.Combine(d, "button")).Trim().Split(' ').Select(int.Parse).ToArray(); if (n.Length == 5) using (Process.GetProcessById(n[0])) others.Add(n); } catch (IOException) { } catch (ArgumentException) { } catch (FormatException) { } catch (UnauthorizedAccessException) { }
    for (int i = 0; i < 6 && others.Any(n => Math.Abs(a.R - gapX * s - n[1] - n[3]) < 40 * s && Math.Abs(a.B - gapY * s - n[2] - n[4]) < 40 * s); i++) gapY += 52;
  }
  public static int Between(double v, double low, double most) { return (int)Math.Round(Math.Max(low, Math.Min(v, Math.Max(low, most)))); }
  public void Fit() {
    IntPtr m = Named(device); double s = Scale(m); var a = Room(m, s); double e = Scene.SIZE, r = Scene.ROOM;
    anchor = new Native.POINT { X = Between(a.R - gapX * s, a.L + (e + 4) * s, a.R - 4 * s), Y = Between(a.B - gapY * s, a.T + (e + 4) * s, a.B - 4 * s) };   // always whole on the screen
    bool right = anchor.X - (e + Scene.GAP + Scene.LONG) * s < a.L, top = anchor.Y - (Scene.H - r) * s < a.T; if (right != scene.right || top != scene.top) { scene.right = right; scene.top = top; Paint(); }
    double x = right ? anchor.X - (e + r) * s : anchor.X + (r - Scene.W) * s, y = top ? anchor.Y - (e + r) * s : anchor.Y + (r - Scene.H) * s;
    bool on = !aside; Native.SetWindowPos(h, new IntPtr(-1), (int)Math.Round(x), (int)Math.Round(y), (int)Math.Round(Scene.W * s), (int)Math.Round(Scene.H * s), 0x10u | (on && !unseen ? 0x40u : 0u));
    if (!on && !unseen) Native.ShowWindow(h, 0); showing = on; turn.IsEnabled = scene.Turns && showing;
    // The AI's tools read this, so that a click there goes to what is underneath: process, x, y, width, height, in pixels of the screen.
    var f = scene.Filled(); var all = f[0]; if (f.Length > 1) all.Union(f[1]); string now = ME + (on ? " " + string.Join(" ", new[] { x + all.X * s, y + all.Y * s, all.Width * s, all.Height * s }.Select(v => ((int)Math.Round(v)).ToString())) : ""); if (now != told && run != "") { if (Put("button", now)) told = now; else { late.Stop(); late.Start(); } }
  }
  void Aside() { if (!File.Exists(At("aside"))) return; Drop("aside"); aside = true; Close(false); from = null; down = null; Fit(); back.Stop(); back.Start(); }

  // ---- the mouse. A click that a program has made up never counts here, neither the AI's nor anybody else's. There are three ways to make one up:
  //   with SendInput, as the AI's tools do: Windows says so (2). Screen readers and the keyboard on the screen do the same, so they can't answer a question here, either: that needs the real keyboard
  //   with a message that is sent from another program: real input never comes that way
  //   with a message that is posted: that has no origin (0). A finger or a pen may have none, too. But those have the sign of Windows for touch, or the button really counts as held down
  // key: what has to be held down then; -1 when it is let go, because what counts was the moment before. Making: a test of this program itself, only possible if it was started for that
  public static bool Making;
  public static bool Injected(int key) {
    if (Making) return false; if (Native.InSendMessageEx(IntPtr.Zero) != 0) return true; Native.SOURCE s; if (!Native.GetCurrentInputMessageSource(out s)) s.origin = 0; if (s.origin != 0) return s.origin == 2 && !(Remote.On && Native.GetMessageExtraInfo().ToInt64() != Remote.OURS);   // in remote mode, it may be you from afar
    return key >= 0 && (Native.GetMessageExtraInfo().ToInt64() & 0xFFFFFF00) != 0xFF515700 && (key == 0 || Native.GetKeyState(key) >= 0);
  }
  Point Spot(IntPtr l) { double s = source.CompositionTarget.TransformToDevice.M11; int v = unchecked((int)l.ToInt64()); return new Point((short)(v & 0xFFFF) / s, (short)(v >> 16) / s); }
  Native.POINT OnScreen(IntPtr l) { int v = unchecked((int)l.ToInt64()); var p = new Native.POINT { X = (short)(v & 0xFFFF), Y = (short)(v >> 16) }; Native.ClientToScreen(h, ref p); return p; }
  void Style(int bit, bool on) { long was = Native.GetLong(h, -20).ToInt64(), now = on ? was | (uint)bit : was & ~(long)(uint)bit; if (now != was) Native.SetLong(h, -20, new IntPtr(now)); }
  void Pointer() {                                     // runs only while the pointer is over a shadow, or over words that you can click through
    Native.POINT p; Native.RECT r; Native.GetCursorPos(out p); Native.GetWindowRect(h, out r); double s = source.CompositionTarget.TransformToDevice.M11;
    if (p.X >= r.L && p.X < r.R && p.Y >= r.T && p.Y < r.B && !scene.Solid(new Point((p.X - r.L) / s, (p.Y - r.T) / s))) return; Style(THROUGH, false); watch.Stop();
  }
  IntPtr Hook(IntPtr w, int msg, IntPtr wp, IntPtr lp, ref bool handled) {
    switch (msg) {
      case 0x84: { int v = unchecked((int)lp.ToInt64()); Native.RECT r; Native.GetWindowRect(h, out r); double s = source.CompositionTarget.TransformToDevice.M11; if (scene.Solid(new Point(((short)(v & 0xFFFF) - r.L) / s, ((short)(v >> 16) - r.T) / s))) break; Style(THROUGH, true); watch.Start(); handled = true; return new IntPtr(-1); }
      case 0x21: handled = true; return new IntPtr(scene.open ? 1 : 3);                                    // it comes to the front only while you type
      case 0x6: if ((wp.ToInt64() & 0xFFFF) == 0 && scene.open && !unseen) Soon(delegate { if (Native.GetForegroundWindow() != h) Close(false); }); break;   // you clicked somewhere else. What you typed is kept
      case 0x201: case 0x203: {
        if (Injected(1)) { handled = true; break; } var p = Spot(lp); string act = scene.Act(p); if (act == "box") break; handled = true; down = act; downAt = Now; dragged = false;
        if (act == "hand") { from = OnScreen(lp); if (!unseen) Native.SetCapture(h); } else if (act != "" && (scene.ready || act == "stop")) { scene.pressed = act; Paint(); } break;
      }
      case 0x200: {
        if (from == null) break; handled = true; var n = OnScreen(lp); var f = from.Value; IntPtr m = Native.MonitorFromPoint(n, 2); double s = Scale(m); if (!dragged && Math.Abs(n.X - f.X) + Math.Abs(n.Y - f.Y) < 5 * s) break;
        dragged = own = true; var a = Room(m, s); device = Info(m).name; gapX = (a.R - anchor.X - (n.X - f.X)) / s; gapY = (a.B - anchor.Y - (n.Y - f.Y)) / s; var was = anchor; Fit(); from = new Native.POINT { X = f.X + anchor.X - was.X, Y = f.Y + anchor.Y - was.Y }; break;   // at an edge it stays behind, and is taken along again when the pointer comes back
      }
      case 0x202: {
        if (down == null) break; handled = true; string act = down; down = null; bool moved = dragged; if (from != null) { from = null; dragged = false; if (!unseen) Native.ReleaseCapture(); } if (scene.pressed != "") { scene.pressed = ""; Paint(); }
        if (moved) { IntPtr m = Named(device); double s = Scale(m); var a = Room(m, s); gapX = (a.R - anchor.X) / s; gapY = (a.B - anchor.Y) / s; KeepPlace(); } else if (act != "" && !Injected(-1) && scene.Act(Spot(lp)) == act) Do(act); break;
      }
      case 0x204: handled = true; break;
      case 0x10: handled = true; Close(true); break;                               // Alt+F4 (or Alt+Q) in the field closes the field. It took the whole hand away, and nothing brought it back (31 December 2026)
      case 0x205: handled = true; if (Menu != null && !Injected(-1) && scene.Solid(Spot(lp))) { var at = OnScreen(lp); Soon(delegate { Menu(at); }); } break;
      case 0x215: if (from != null && lp != h) { from = null; down = null; } break;
      case 0x11: case 0x16: if (Session != null) Session(msg, wp != IntPtr.Zero); break;                    // Windows signs you out, see app.cs
      case 0x1A: case 0x7E: Soon(delegate { Theme(); Paint(); Fit(); Themed(); }); break;                              // light or dark, another screen, a taskbar that has come or gone
      case 0x2E0: Soon(Fit); break;                                                                        // another scaling: WPF has taken it over already, and now the size is right again
    }
    return IntPtr.Zero;
  }
  void KeepPlace() { try { File.WriteAllText(PlaceFile, string.Join("\t", new[] { gapX, gapY }.Select(v => v.ToString("0.#", System.Globalization.CultureInfo.InvariantCulture))) + "\t" + device + "\town\n"); } catch (IOException) { } catch (UnauthorizedAccessException) { } }

  // ---- what a click does
  public void Act(string act, double since) { downAt = since; Do(act); }   // the same buttons in the window of the app. since: when the click began
  void Do(string act) {
    if (act == "again") { Say("again"); return; } if (act == "hand") { if (scene.open) Close(true); else Open(); return; } if (act == "send") { Submit(); return; }
    if (act == "stop") { bool file = (File.Exists(At("busy")) || File.Exists(At("watching"))) && (File.Exists(At("STOP")) || Put("STOP", "you clicked Stop")); Say("stop", "file", file); given = look.act; again.Stop(); again.Start(); Close(true); Paint(); Fit(); return; }   // like every other stop
    if (act == "off") { given = act; again.Stop(); again.Start(); Paint(); Fit(); Say("off"); return; }
    if (!scene.Asks || downAt < readyAt) return; if (act == "other") { Open(); return; }
    answered = look.id; Close(true); Paint(); Fit(); Say("answer", "id", answered, "text", act);
  }
  void Submit() {
    string words = scene.Box.Text; if (!May(words)) return; scene.Box.Text = ""; Close(true); Send(words);
  }
  const int LONGEST = 100000;
  bool May(string text) {
    if (text.Length > LONGEST) { Say("problem", "why", "That is too long: " + text.Length.ToString("N0", System.Globalization.CultureInfo.InvariantCulture) + " characters. At most " + LONGEST.ToString("N0", System.Globalization.CultureInfo.InvariantCulture) + " fit at once, so nothing was sent."); return false; }
    return text.Trim() != "" && !(scene.Asks && Now < readyAt);                                         // the question has only just appeared: these words may not be about it
  }
  public bool Send(string text) {                      // also from the window of the app
    if (!May(text)) return false; int id = scene.Asks ? look.id : 0; if (id != 0) answered = id; Paint(); Fit(); Say("say", "id", id, "text", string.Join(" ", text.Split((char[])null, StringSplitOptions.RemoveEmptyEntries))); return true;
  }
  public void Field() { if (!scene.open) Open(); if (!unseen) Shell.Front(h); }                             // from the key: nothing has been clicked, so Windows has to be asked for the keyboard
  void Open() {
    if (scene.open) return; before = Native.GetForegroundWindow(); scene.open = true; Typing(); Paint(); Fit(); if (unseen) return;
    Style(NOACTIVATE, false); Native.SetForegroundWindow(h); source.Dispatcher.BeginInvoke(DispatcherPriority.Input, new Action(delegate { Keyboard.Focus(scene.Box); scene.Box.CaretIndex = scene.Box.Text.Length; }));
  }
  void Close(bool giveBack) {                          // the app that you were in gets the keyboard back
    if (!scene.open) return; scene.open = false; Typing(); Paint(); Fit(); if (unseen) return; Style(NOACTIVATE, true); if (!giveBack || Native.GetForegroundWindow() != h) return;
    if (before != IntPtr.Zero && before != h && Native.IsWindow(before)) Native.SetForegroundWindow(before); if (Native.GetForegroundWindow() == h) { Native.ShowWindow(h, 0); Fit(); }
  }

  // ---- for tests, and only if nothing can be seen: clicks and keys made up inside this program
  public void Test(Dict d) { Making = true; try { Try(d); } finally { Making = false; } }
  void Try(Dict d) {
    string what = d["test"].ToString(); source.RootVisual.Dispatcher.Invoke(DispatcherPriority.Loaded, new Action(delegate { })); double s = source.CompositionTarget.TransformToDevice.M11;
    Func<Point, IntPtr> spot = delegate(Point q) { return new IntPtr((int)Math.Round(q.Y * s) << 16 | (int)Math.Round(q.X * s) & 0xFFFF); };
    if (what == "click" || what == "down" || what == "up") { var p = d.ContainsKey("x") ? new Point(Convert.ToDouble(d["x"]), Convert.ToDouble(d["y"])) : scene.Find(d["on"].ToString()); if (p == null) { Out(new Dict { { "test", "nothing" } }); return; } if (what != "up") Native.SendMessage(h, 0x201, new IntPtr(1), spot(p.Value)); if (what != "down") Native.SendMessage(h, 0x202, IntPtr.Zero, spot(p.Value)); }
    else if (what == "drag") { var p = scene.Find("hand").Value; Native.SendMessage(h, 0x201, new IntPtr(1), spot(p)); for (int i = 0; i < 4; i++) { Native.SendMessage(h, 0x200, new IntPtr(1), spot(new Point(p.X + Convert.ToDouble(d["x"]) / 4, p.Y + Convert.ToDouble(d["y"]) / 4))); } Native.SendMessage(h, 0x202, IntPtr.Zero, spot(p)); }
    else if (what == "write") scene.Box.Text = d["text"].ToString(); else if (what == "enter") Submit(); else if (what == "esc") Close(true); else if (what == "altf4") Native.SendMessage(h, 0x10, IntPtr.Zero, IntPtr.Zero); else if (what == "menu" && Menu != null) { var p = scene.Find("hand").Value; Native.SendMessage(h, 0x205, IntPtr.Zero, spot(p)); }
    else if (what == "streams") { Out(new Dict { { "test", "streams" }, { "real", Remote.Streams() } }); return; } else if (what == "remote") { bool on = (bool)d["on"]; Remote.Look = delegate { return on; }; Remote.Check(); }
    else if (what == "scale") { var r = new Native.RECT { L = 100, T = 100, R = 100 + (int)Scene.W, B = 100 + (int)Scene.H }; int n = Convert.ToInt32(d["to"]); Native.SendMessage(h, 0x2E0, new IntPtr(n << 16 | n), ref r); }
    else if (what == "facts") { uint a; Native.RECT r; Native.GetWindowDisplayAffinity(h, out a); Native.GetWindowRect(h, out r); var f = Named(device); var free = Free(f, Scale(f)); var all = Info(f);
      Out(new Dict { { "test", "facts" }, { "style", Native.GetLong(h, -20).ToInt64() }, { "affinity", a }, { "signed", Remote.Signed(h) }, { "visible", Native.IsWindowVisible(h) }, { "front", Native.GetForegroundWindow() == h }, { "scale", s }, { "screen", Scale(f) }, { "window", new[] { r.L, r.T, r.R, r.B } }, { "anchor", new[] { anchor.X, anchor.Y } }, { "free", new[] { free.L, free.T, free.R, free.B } }, { "all", new[] { all.all.L, all.all.T, all.all.R, all.all.B } }, { "work", new[] { all.work.L, all.work.T, all.work.R, all.work.B } },
        { "right", scene.right }, { "top", scene.top }, { "open", scene.open }, { "turns", turn.IsEnabled }, { "ready", scene.ready }, { "asked", asked }, { "text", scene.Box.Text }, { "there", new[] { "hand", "stop", "off", "again", "yes", "always", "other", "send", "box" }.Where(k => scene.Find(k) != null && (k == "hand" || scene.Beside.Visibility == Visibility.Visible)).ToArray() }, { "hits", new[] { "hand", "stop", "off", "again", "yes", "always", "other", "send", "box" }.Where(k => scene.Find(k) != null && scene.Act(scene.Find(k).Value) == k).ToArray() } }); return; }
    Out(new Dict { { "test", what } });
  }
}

static class Program {
  [STAThread] static int Main(string[] a) {
    Native.SetProcessDpiAwarenessContext(new IntPtr(-4)); return Go(a);   // real pixels, on every screen. Before anything of WPF is loaded, which would decide otherwise
  }
  static void End() { Native.TerminateProcess(Native.GetCurrentProcess(), 0); }   // at once. Environment.Exit waits for the window, and the hand stayed on the screen for more than half a second
  [MethodImpl(MethodImplOptions.NoInlining)] static int Go(string[] a) {
    RenderOptions.ProcessRenderMode = RenderMode.SoftwareOnly; if (a.Length > 1 && a[0] == "--draw") return Draw(a); if (a.Length == 0 || a[0].StartsWith("--")) return App.Go(a); if (a.Length < 2) return 2; int pid; if (!int.TryParse(a[1], out pid) || !Directory.Exists(a[0])) return 2;
    new Thread(delegate() { try { Process.GetProcessById(pid).WaitForExit(); } catch (Exception) { } End(); }) { IsBackground = true }.Start();   // whatever way the window ends, this ends with it
    var k = new Keeper(System.IO.Path.GetFullPath(a[0]), a.Contains("--unseen")); var ui = Dispatcher.CurrentDispatcher;
    new Thread(delegate() { try { var r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)); string l; while ((l = r.ReadLine()) != null) { string one = l; ui.BeginInvoke(new Action(delegate { k.Heard(one); })); } } catch (IOException) { } End(); }) { IsBackground = true }.Start();
    Dispatcher.Run(); return 0;
  }
  // One line of JSON for each state: {name, file, look, open, right, top, over, waits, text}. Each goes into its own file, and all of them onto one board.
  static int Draw(string[] a) {
    var json = new JavaScriptSerializer(); var all = new List<KeyValuePair<string, BitmapSource>>(); var tops = new List<bool>(); string l; var r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)); const double K = 2;
    while ((l = r.ReadLine()) != null) {
      if (l.Trim() == "") continue; var d = json.Deserialize<Dict>(l); Func<string, bool> on = delegate(string k) { object z; return d.TryGetValue(k, out z) && z is bool && (bool)z; };
      var s = new Scene { dark = a.Contains("dark"), strong = a.Contains("contrast"), still = true, look = Look.Of((Dict)d["look"]), open = on("open"), right = on("right"), top = on("top"), over = on("over"), ready = !on("waits") }; if (d.ContainsKey("text")) s.Box.Text = d["text"].ToString();
      s.Paint(); var b = s.Picture(K); if (d.ContainsKey("file")) Scene.Save(b, d["file"].ToString()); all.Add(new KeyValuePair<string, BitmapSource>(d["name"].ToString(), b)); tops.Add(on("top"));
    }
    int columns = Math.Min(3, all.Count), rows = (all.Count + columns - 1) / columns; bool dark = a.Contains("dark"); double w = Scene.W, h = Scene.H + 4; var v = new DrawingVisual();
    using (var c = v.RenderOpen()) {
      c.DrawRectangle(new SolidColorBrush(dark ? Color.FromRgb(0x13, 0x13, 0x15) : Color.FromRgb(0xED, 0xED, 0xED)), null, new Rect(0, 0, w * columns, h * rows));
      for (int i = 0; i < all.Count; i++) { double x = i % columns * w, y = i / columns * h; c.PushClip(new RectangleGeometry(new Rect(x, y, w, h))); c.DrawImage(all[i].Value, new Rect(x, tops[i] ? y : y + 4, w, Scene.H)); c.Pop();
        c.DrawText(new FormattedText(all[i].Key, System.Globalization.CultureInfo.InvariantCulture, FlowDirection.LeftToRight, new Typeface("Segoe UI"), 11, new SolidColorBrush(Color.FromRgb(0x88, 0x88, 0x8C)), K), new Point(x + 18, tops[i] ? y + h - 24 : y + 10)); }
    }
    var board = new RenderTargetBitmap((int)(w * columns * K), (int)(h * rows * K), 96 * K, 96 * K, PixelFormats.Pbgra32); board.Render(v); Scene.Save(board, a[1]); return 0;
  }
}
