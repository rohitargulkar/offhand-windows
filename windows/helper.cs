// Offhand's hands and eyes on Windows: mouse, keys, windows, the names of buttons, pictures, and the words in them.
// It stays while Offhand runs and answers one question per line, both in JSON, over a pipe that only this user can open:
//   helper.exe PIPE_NAME [PID [looks]]     ends when the pipe closes, or when the process PID (the launcher) is gone. looks: only for what is watched after a task
// windows/compile.js builds it with the compiler that every Windows has (C# 5, .NET Framework), so nothing needs installing.
// All positions are real pixels of the screen. The answers about buttons have the same form as those of lib/elements.swift on the Mac.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Automation.Text;
using Dict = System.Collections.Generic.Dictionary<string, object>;

static class Native {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy; public int data; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] public struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public UNION u; }
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint size, time; }
  [StructLayout(LayoutKind.Sequential)] public struct CURSORINFO { public int size, flags; public IntPtr cursor; public POINT at; }
  [StructLayout(LayoutKind.Sequential)] public struct ICONINFO { public bool icon; public int x, y; public IntPtr mask, color; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] i, int size);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO i);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint code, uint type);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr h, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsHungAppWindow(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetLastActivePopup(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint f);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtr")] public static extern IntPtr GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT v, int size);
  [DllImport("user32.dll")] public static extern bool GetCursorInfo(ref CURSORINFO c);
  [DllImport("user32.dll")] public static extern bool GetIconInfo(IntPtr h, out ICONINFO i);
  [DllImport("user32.dll")] public static extern bool DrawIconEx(IntPtr dc, int x, int y, IntPtr icon, int w, int h, int step, IntPtr brush, int flags);
  [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr h);
  [DllImport("user32.dll", SetLastError = true)] public static extern bool OpenClipboard(IntPtr h);
  [DllImport("user32.dll")] public static extern bool CloseClipboard();
  [DllImport("user32.dll")] public static extern bool EmptyClipboard();
  [DllImport("user32.dll")] public static extern uint EnumClipboardFormats(uint f);
  [DllImport("user32.dll")] public static extern IntPtr GetClipboardData(uint f);
  [DllImport("user32.dll")] public static extern IntPtr SetClipboardData(uint f, IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetClipboardOwner();
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern uint RegisterClipboardFormat(string s);
  [DllImport("kernel32.dll")] public static extern IntPtr GlobalAlloc(uint f, UIntPtr n);
  [DllImport("kernel32.dll")] public static extern IntPtr GlobalLock(IntPtr h);
  [DllImport("kernel32.dll")] public static extern bool GlobalUnlock(IntPtr h);
  [DllImport("kernel32.dll")] public static extern UIntPtr GlobalSize(IntPtr h);
  [DllImport("kernel32.dll")] public static extern IntPtr GlobalFree(IntPtr h);
}

// ---------------------------------------------------------------- windows

class Win {
  public IntPtr h; public string app, title; public int pid; public Rectangle at; public bool min;
  static readonly Dictionary<int, KeyValuePair<DateTime, string>> names = new Dictionary<int, KeyValuePair<DateTime, string>>();
  static readonly Dictionary<string, string> CALLED = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
    { "explorer", "File Explorer" }, { "WindowsTerminal", "Windows Terminal" }, { "powershell", "PowerShell" }, { "pwsh", "PowerShell" }, { "cmd", "Command Prompt" }, { "conhost", "Command Prompt" },
    { "msedge", "Microsoft Edge" }, { "chrome", "Google Chrome" }, { "firefox", "Firefox" }, { "SystemSettings", "Settings" }, { "Notepad", "Notepad" }, { "CalculatorApp", "Calculator" }, { "olk", "Outlook" },
    { "WINWORD", "Word" }, { "EXCEL", "Excel" }, { "POWERPNT", "PowerPoint" }, { "Code", "Visual Studio Code" }, { "mspaint", "Paint" }, { "Taskmgr", "Task Manager" } };
  public static string Text(IntPtr h) { var s = new StringBuilder(600); Native.GetWindowText(h, s, 600); return s.ToString(); }
  public static string Class(IntPtr h) { var s = new StringBuilder(260); Native.GetClassName(h, s, 260); return s.ToString(); }
  public static int Pid(IntPtr h) { uint p; Native.GetWindowThreadProcessId(h, out p); return (int)p; }
  // What a person would call the program: "Google Chrome", not "chrome".
  public static string Name(int pid) {
    KeyValuePair<DateTime, string> known; DateTime began = DateTime.MinValue; string name = "";
    try {
      using (var p = Process.GetProcessById(pid)) {
        try { began = p.StartTime; } catch { }
        if (names.TryGetValue(pid, out known) && known.Key == began) return known.Value;
        if (!CALLED.TryGetValue(p.ProcessName, out name)) {
          name = "";
          try { var v = p.MainModule.FileVersionInfo; name = (v.FileDescription ?? "").Trim(); if (name == "" || name.Length > 40) name = (v.ProductName ?? "").Trim(); } catch { }
          if (name == "" || name.Length > 60) name = p.ProcessName;
          name = Regex.Replace(name, @"\.exe$", "", RegexOptions.IgnoreCase);
        }
      }
    } catch { return "unknown"; }
    names[pid] = new KeyValuePair<DateTime, string>(began, name); return name;
  }
  static bool Cloaked(IntPtr h) { int v; return Native.DwmGetWindowAttribute(h, 14, out v, 4) == 0 && v != 0; }   // a Store app that sleeps, or a window on another desktop
  public static Rectangle Frame(IntPtr h) {   // without the invisible border for resizing
    Native.RECT r; if (Native.DwmGetWindowAttribute(h, 9, out r, 16) != 0) Native.GetWindowRect(h, out r);
    return Rectangle.FromLTRB(r.L, r.T, r.R, r.B);
  }
  public static Win Of(IntPtr h) {
    var w = new Win { h = h, pid = Pid(h), title = Text(h), at = Frame(h), min = Native.IsIconic(h) }; w.app = Name(w.pid);
    if (Class(h) == "ApplicationFrameWindow") {   // the frame of a Store app belongs to somebody else: the app itself is inside
      Native.EnumChildWindows(h, delegate(IntPtr c, IntPtr l) { int p = Pid(c); if (p == w.pid) return true; w.pid = p; w.app = Name(p); return false; }, IntPtr.Zero);
      if (w.app == "Application Frame Host" && w.title != "") w.app = w.title;
    }
    return w;
  }
  // The normal windows, the frontmost first. all: also the small helpers that other programs draw on top, and the taskbar.
  public static List<Win> List(bool all) {
    var out_ = new List<Win>(); IntPtr front = Native.GetForegroundWindow();
    Native.EnumWindows(delegate(IntPtr h, IntPtr l) {
      if (!Native.IsWindowVisible(h) || Cloaked(h)) return true;
      long ex = Native.GetWindowLong(h, -20).ToInt64(); string c = Class(h);
      bool shell = c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd", through = (ex & 0x20) != 0;
      if (through) return true;
      var r = Frame(h); bool tool = (ex & 0x80) != 0 && (ex & 0x40000) == 0;
      if (!all && h != front && (shell || tool || Text(h) == "" && Native.GetWindow(h, 4) == IntPtr.Zero)) return true;
      if (!Native.IsIconic(h) && (r.Width < 2 || r.Height < 2)) return true;
      out_.Add(Of(h)); return true;
    }, IntPtr.Zero);
    if (!all) { int i = out_.FindIndex(w => w.h == front); if (i > 0) { var f = out_[i]; out_.RemoveAt(i); out_.Insert(0, f); } }   // something may float above the one in use
    return out_;
  }
  public Dict Say() { return new Dict { { "app", app }, { "pid", pid }, { "title", title }, { "id", h.ToInt64() }, { "at", new[] { at.X, at.Y, at.Width, at.Height } }, { "min", min } }; }
  public static bool Front(IntPtr h) {
    if (Native.IsIconic(h)) Native.ShowWindow(h, 9);
    var box = Native.GetLastActivePopup(h); if (box != IntPtr.Zero && Native.IsWindowVisible(box)) h = box;   // a question in front of it: the window behind takes no input until that is answered
    for (int i = 0; i < 4; i++) {
      if (Native.GetForegroundWindow() == h) return true;
      uint a, me = Native.GetCurrentThreadId(), other = Native.GetWindowThreadProcessId(Native.GetForegroundWindow(), out a);
      if (i > 0) Hands.Key(0xE8, true, true);            // Windows only lets a program do this that has just had some input. This key means nothing
      bool tied = other != 0 && other != me && Native.AttachThreadInput(me, other, true);
      Native.BringWindowToTop(h); Native.SetForegroundWindow(h);
      if (tied) Native.AttachThreadInput(me, other, false);
      for (int k = 0; k < 10 && Native.GetForegroundWindow() != h; k++) Thread.Sleep(15);
    }
    return Native.GetForegroundWindow() == h;
  }
}

// ---------------------------------------------------------------- mouse and keyboard

static class Hands {
  public static uint LastOwn;                          // when this program has sent something, by the clock of GetLastInputInfo
  static readonly IntPtr OURS = new IntPtr(0x0FF4A2D1);   // on each click and key of the AI, so that Offhand's own windows never take one for yours, see Remote in button.cs
  static void Send(params Native.INPUT[] all) {
    for (int i = 0; i < all.Length; i++) if (all[i].type == 0) all[i].u.mi.extra = OURS; else all[i].u.ki.extra = OURS;
    if (Native.SendInput((uint)all.Length, all, Marshal.SizeOf(typeof(Native.INPUT))) != all.Length) throw new Exception("Windows refused it. The window in front may belong to an administrator, and Offhand can't use those.");
    LastOwn = (uint)Environment.TickCount;
  }
  static Native.INPUT Mouse(uint flags, int x, int y, int data) {
    int l = Native.GetSystemMetrics(76), t = Native.GetSystemMetrics(77), w = Native.GetSystemMetrics(78), h = Native.GetSystemMetrics(79);
    var i = new Native.INPUT { type = 0 };
    i.u.mi = new Native.MOUSEINPUT { dx = (int)(((x - l) * 65536L + w / 2) / w), dy = (int)(((y - t) * 65536L + h / 2) / h), data = data, flags = flags | 0x8000 | 0x4000 | 0x0001 };
    return i;
  }
  public static void Move(int x, int y) { Send(Mouse(0, x, y, 0)); }
  public static void Button(string which, bool down, int x, int y) {
    uint f = which == "right" ? (down ? 0x8u : 0x10u) : which == "middle" ? (down ? 0x20u : 0x40u) : (down ? 0x2u : 0x4u);
    Send(Mouse(f, x, y, 0));
  }
  public static void Wheel(int dx, int dy) {
    if (dy != 0) { var i = new Native.INPUT { type = 0 }; i.u.mi = new Native.MOUSEINPUT { data = dy, flags = 0x800 }; Send(i); }
    if (dx != 0) { var i = new Native.INPUT { type = 0 }; i.u.mi = new Native.MOUSEINPUT { data = dx, flags = 0x1000 }; Send(i); }
  }
  static readonly HashSet<int> FAR = new HashSet<int> { 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x2D, 0x2E, 0x5B, 0x5C, 0x5D, 0xA3, 0xA5 };   // the keys that a keyboard has twice
  static Native.INPUT KeyOf(int vk, bool down) {
    var i = new Native.INPUT { type = 1 };
    i.u.ki = new Native.KEYBDINPUT { vk = (ushort)vk, scan = (ushort)Native.MapVirtualKey((uint)vk, 0), flags = (down ? 0u : 2u) | (FAR.Contains(vk) ? 1u : 0u) };
    return i;
  }
  public static void Key(int vk, bool down, bool both) { if (both) Send(KeyOf(vk, true), KeyOf(vk, false)); else Send(KeyOf(vk, down)); }
  public static void Type(string s) {
    var all = new List<Native.INPUT>();
    foreach (char c in s) {
      if (c == '\r') continue;
      if (c == '\n') { all.Add(KeyOf(0x0D, true)); all.Add(KeyOf(0x0D, false)); continue; }
      foreach (uint up in new uint[] { 0, 2 }) { var i = new Native.INPUT { type = 1 }; i.u.ki = new Native.KEYBDINPUT { vk = 0, scan = c, flags = 4 | up }; all.Add(i); }
    }
    if (all.Count > 0) Send(all.ToArray());
  }
  static Native.POINT last = new Native.POINT { X = -1, Y = -1 };   // where the mouse was when it could be read last
  // While the screen is locked or asleep, Windows doesn't say where the mouse is. That came out as 0, 0, the corner that stops everything, and so all that was being waited for ended whenever the
  // screen went dark (30 December 2026). Now it is where it was, or in the middle
  public static Dict State() {
    var l = new Native.LASTINPUTINFO { size = 8 }; Native.GetLastInputInfo(ref l); Native.POINT p; if (Native.GetCursorPos(out p)) last = p; else p = last.X >= 0 || last.Y >= 0 ? last : new Native.POINT { X = Eyes.Main.Width / 2, Y = Eyes.Main.Height / 2 };
    var held = new[] { 0x10, 0x11, 0x12, 0x5B, 0x5C }.Where(k => (Native.GetAsyncKeyState(k) & 0x8000) != 0).ToArray();
    return new Dict { { "x", p.X }, { "y", p.Y }, { "idle", (double)unchecked((uint)Environment.TickCount - l.time) / 1000 }, { "held", held } };
  }
}

// Hold Esc for half a second: everything stops, whatever the AI is doing just then.
static class Esc {
  public static volatile string StopFile = "";
  public static void Watch() {
    int since = 0;
    for (;; Thread.Sleep(25)) {
      if ((Native.GetAsyncKeyState(0x1B) & 0x8000) == 0) { since = 0; continue; }
      if (since == 0) { since = Environment.TickCount | 1; continue; }
      if (unchecked(Environment.TickCount - since) < 500 || StopFile == "") continue;
      try { if (!File.Exists(StopFile)) File.WriteAllText(StopFile, "Esc held down"); } catch { }
    }
  }
}

// ---------------------------------------------------------------- pictures

// Remote mode (see Remote in button.cs): Offhand's own windows are on the screen for everybody then, also in pictures. Windows' magnifier can leave windows out, and shows what is behind them. It is used
// at its real size, and never seen. Measured on 30 December 2026: 17 ms for the whole screen, the usual way takes 38, and every dot is the same. Only used while such a window is in the picture.
static class Without {
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct HEAD { public uint w, h; public Guid format; public uint stride, offset; public UIntPtr size; }
  delegate bool Scaling(IntPtr h, IntPtr from, HEAD what, IntPtr to, HEAD wanted, RECT all, RECT part, IntPtr dirty); delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("Magnification.dll")] static extern bool MagInitialize();
  [DllImport("Magnification.dll")] static extern bool MagSetWindowSource(IntPtr h, RECT r);
  [DllImport("Magnification.dll")] static extern bool MagSetWindowFilterList(IntPtr h, int mode, int n, IntPtr[] list);
  [DllImport("Magnification.dll")] static extern bool MagSetImageScalingCallback(IntPtr h, Scaling f);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(int ex, string c, string n, int style, int x, int y, int w, int h, IntPtr p, IntPtr m, IntPtr i, IntPtr l);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint key, byte a, uint f);
  [DllImport("user32.dll")] static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool paint);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetProp(IntPtr h, string n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  static System.Windows.Forms.Control desk; static IntPtr host, glass; static Scaling keep; static Bitmap into; static bool came, broken; static readonly object one = new object();

  public static IntPtr[] Ours(Rectangle r) {
    var l = new List<IntPtr>(); RECT w; EnumWindows(delegate(IntPtr h, IntPtr z) { if (GetProp(h, "OffhandRemote") != IntPtr.Zero && IsWindowVisible(h) && GetWindowRect(h, out w) && r.IntersectsWith(Rectangle.FromLTRB(w.L, w.T, w.R, w.B))) l.Add(h); return true; }, IntPtr.Zero); return l.ToArray();
  }
  static bool Ready() {                                // its windows need a thread of their own that always answers, or other programs would wait for them
    if (desk != null || broken) return !broken; var up = new ManualResetEvent(false);
    var t = new Thread(delegate() {
      try {
        var d = new System.Windows.Forms.Control(); d.CreateControl(); var force = d.Handle; if (!MagInitialize()) throw new Exception();
        host = CreateWindowEx(0x80000 | 0x80 | 0x08000000, "Static", "", unchecked((int)0x80000000), 0, 0, 1, 1, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); SetLayeredWindowAttributes(host, 0, 255, 2);
        glass = CreateWindowEx(0, "Magnifier", "", 0x50000000, 0, 0, 1, 1, host, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); keep = Came; if (glass == IntPtr.Zero || !MagSetImageScalingCallback(glass, keep)) throw new Exception(); desk = d;
      } catch (Exception) { broken = true; } up.Set(); if (!broken) System.Windows.Forms.Application.Run();
    }) { IsBackground = true }; t.SetApartmentState(ApartmentState.STA); t.Start(); up.WaitOne(3000); return desk != null;
  }
  static bool Came(IntPtr h, IntPtr from, HEAD what, IntPtr to, HEAD wanted, RECT all, RECT part, IntPtr dirty) {
    if (into == null || what.w != into.Width || what.h != into.Height) return true; var d = into.LockBits(new Rectangle(0, 0, into.Width, into.Height), ImageLockMode.WriteOnly, PixelFormat.Format32bppRgb);
    try { var line = new byte[into.Width * 4]; for (int y = 0; y < into.Height; y++) { Marshal.Copy(new IntPtr(from.ToInt64() + what.offset + (long)y * what.stride), line, 0, line.Length); Marshal.Copy(line, 0, new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), line.Length); } came = true; } finally { into.UnlockBits(d); } return true;
  }
  // false: it didn't work, and the picture is taken as usual. Then Offhand is in it, which is better than no picture
  public static bool Take(Bitmap b, Rectangle r, IntPtr[] ours) {
    lock (one) try {
      Native.POINT p; if (!Native.GetCursorPos(out p)) return false;   // the screen is locked. The usual way says so, and this one might show something old
      if (!Ready()) return false; return (bool)desk.Invoke(new Func<bool>(delegate {
        into = b; came = false; try { MoveWindow(host, 0, 0, r.Width, r.Height, false); MoveWindow(glass, 0, 0, r.Width, r.Height, false); return MagSetWindowFilterList(glass, 0, ours.Length, ours) && MagSetWindowSource(glass, new RECT { L = r.X, T = r.Y, R = r.Right, B = r.Bottom }) && came; } finally { into = null; }
      }));
    } catch (Exception) { return false; }
  }
}

static class Eyes {
  static readonly Dictionary<string, Bitmap> kept = new Dictionary<string, Bitmap>(); static readonly Queue<string> order = new Queue<string>(); static int n;
  public static Rectangle Main { get { return new Rectangle(0, 0, Native.GetSystemMetrics(0), Native.GetSystemMetrics(1)); } }
  public static Func<Rectangle, bool, Bitmap> Take = Copy;   // a test puts pictures of a window of its own here, see test/still.cs
  static Bitmap Copy(Rectangle r, bool pointer) {
    var b = new Bitmap(r.Width, r.Height, PixelFormat.Format32bppRgb); var ours = Without.Ours(r);
    using (var g = Graphics.FromImage(b)) {
      if (ours.Length == 0 || !Without.Take(b, r, ours)) g.CopyFromScreen(r.Location, Point.Empty, r.Size, CopyPixelOperation.SourceCopy);
      if (pointer) {
        var c = new Native.CURSORINFO { size = Marshal.SizeOf(typeof(Native.CURSORINFO)) }; Native.ICONINFO i;
        if (Native.GetCursorInfo(ref c) && (c.flags & 1) != 0 && Native.GetIconInfo(c.cursor, out i)) {
          IntPtr dc = g.GetHdc(); Native.DrawIconEx(dc, c.at.X - i.x - r.X, c.at.Y - i.y - r.Y, c.cursor, 0, 0, 0, IntPtr.Zero, 3); g.ReleaseHdc(dc);
          if (i.mask != IntPtr.Zero) Native.DeleteObject(i.mask); if (i.color != IntPtr.Zero) Native.DeleteObject(i.color);
        }
      }
    }
    return b;
  }
  static Bitmap Small(Bitmap b, int w, int h, bool fine) {
    if (b.Width == w && b.Height == h) return b;
    var s = new Bitmap(w, h, PixelFormat.Format24bppRgb);
    using (var g = Graphics.FromImage(s)) using (var a = new ImageAttributes()) {
      g.InterpolationMode = fine ? InterpolationMode.HighQualityBicubic : InterpolationMode.HighQualityBilinear; g.PixelOffsetMode = PixelOffsetMode.HighQuality; a.SetWrapMode(WrapMode.TileFlipXY);
      g.DrawImage(b, new Rectangle(0, 0, w, h), 0, 0, b.Width, b.Height, GraphicsUnit.Pixel, a);
    }
    return s;
  }
  static byte[] Bytes(Bitmap b, PixelFormat f, out int stride) {
    var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, f); stride = d.Stride;
    try { var a = new byte[d.Stride * b.Height]; Marshal.Copy(d.Scan0, a, 0, a.Length); return a; } finally { b.UnlockBits(d); }
  }
  static int[] Look(Bitmap b) {                        // 64 x 40 squares in grey, without the two rows at the top: as greys() in lib/mac-mcp.js
    const int W = 64, H = 40; int stride; var a = Bytes(b, PixelFormat.Format32bppRgb, out stride); var out_ = new int[W * (H - 2)];
    for (int y = 2; y < H; y++) for (int x = 0; x < W; x++) {
      int x0 = x * b.Width / W, x1 = Math.Max(x0 + 1, (x + 1) * b.Width / W), y0 = y * b.Height / H, y1 = Math.Max(y0 + 1, (y + 1) * b.Height / H); long sum = 0, k = 0;
      for (int v = y0; v < y1; v += 2) for (int u = x0; u < x1; u += 2) { int i = v * stride + u * 4; sum += a[i] * 114 + a[i + 1] * 587 + a[i + 2] * 299; k += 1000; }
      out_[(y - 2) * W + x] = (int)(sum / k);
    }
    return out_;
  }
  static string Jpeg(Bitmap b, long quality) {
    using (var m = new MemoryStream()) using (var p = new EncoderParameters(1)) {
      p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
      b.Save(m, ImageCodecInfo.GetImageEncoders().First(c => c.MimeType == "image/jpeg"), p); return Convert.ToBase64String(m.ToArray());
    }
  }
  public static Dict Glance(bool pointer) {            // looks, and keeps the picture for a moment under a name
    var b = Take(Main, pointer); string id = "look-" + (++n); kept[id] = b; order.Enqueue(id);
    while (order.Count > 4) { var old = order.Dequeue(); kept[old].Dispose(); kept.Remove(old); }
    return new Dict { { "id", id }, { "look", Look(b) } };
  }
  // The picture for Claude, made while others still check that nothing moves any more (still.js): making it smaller takes 50 ms. It has a copy of the dots of its own, and counts only for a
  // picture with the very same dots. Whatever goes wrong with it, the picture is made as usual.
  static byte[] dots; static Size size; static System.Threading.Tasks.Task<string> made;
  [DllImport("msvcrt.dll", CallingConvention = CallingConvention.Cdecl)] static extern int memcmp(byte[] a, IntPtr b, UIntPtr n);
  public static Dict Ahead(string id, int w, int h) {
    made = null; var b = Get(id); int stride, bw = b.Width, bh = b.Height; var a = dots = Bytes(b, PixelFormat.Format32bppRgb, out stride); size = new Size(w, h);
    made = System.Threading.Tasks.Task.Factory.StartNew(delegate {
      var pin = GCHandle.Alloc(a, GCHandleType.Pinned); try { using (var own = new Bitmap(bw, bh, stride, PixelFormat.Format32bppRgb, pin.AddrOfPinnedObject())) { var s = Small(own, w, h, true); try { return Jpeg(s, 75); } finally { if (s != own) s.Dispose(); } } } catch (Exception) { return null; } finally { pin.Free(); }
    }); return new Dict { { "done", true } };
  }
  static bool Same(string id) {                 // has not one dot changed since then?
    var a = dots; var b = Get(id); if (a == null) return false; var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb); try { return d.Stride * b.Height == a.Length && memcmp(a, d.Scan0, new UIntPtr((uint)a.Length)) == 0; } finally { b.UnlockBits(d); }
  }
  static string Made(string id, int w, int h) { var m = made; try { return m != null && size == new Size(w, h) && Same(id) ? m.Result : null; } finally { dots = null; made = null; } }   // null: there is none, or it shows something else
  static Bitmap Get(string id) { Bitmap b; if (!kept.TryGetValue(id, out b)) throw new Exception("that picture is gone"); return b; }
  public static Dict Picture(string id, int[] region, int w, int h) {
    string soon = region == null ? Made(id, w, h) : null; if (soon != null) return new Dict { { "data", soon } };
    Bitmap b = region == null ? Get(id) : Take(new Rectangle(region[0], region[1], region[2], region[3]), false), s = Small(b, w, h, true);
    try { return new Dict { { "data", Jpeg(s, 75) } }; } finally { if (s != b) s.Dispose(); if (region != null) b.Dispose(); }
  }
  public static int[] Colour(int x, int y) { using (var b = Take(new Rectangle(x, y, 1, 1), false)) { var c = b.GetPixel(0, 0); return new[] { (int)c.R, c.G, c.B }; } }

  static Windows.Media.Ocr.OcrEngine reader; static bool tried;
  // By hand, and not with AsTask() and AsBuffer(): the compiler that comes with Windows can't match those with the parts of Windows itself.
  public static T Wait<T>(Windows.Foundation.IAsyncOperation<T> o) {
    for (int i = 0; o.Status == Windows.Foundation.AsyncStatus.Started; i++) { if (i > 4000) { o.Cancel(); throw new Exception("reading took too long"); } Thread.Sleep(2); }
    if (o.Status != Windows.Foundation.AsyncStatus.Completed) throw new Exception("the words can't be read"); return o.GetResults();
  }
  static Windows.Storage.Streams.IBuffer Buffer(byte[] a) { using (var w = new Windows.Storage.Streams.DataWriter()) { w.WriteBytes(a); return w.DetachBuffer(); } }
  public static Dict Words(string id, int way) {       // Windows reads the words itself, on this computer. way 1: colours turned round, 2: twice the size
    if (!tried) { tried = true; reader = Windows.Media.Ocr.OcrEngine.TryCreateFromUserProfileLanguages(); }
    if (reader == null) return new Dict { { "error", "no language" } };
    Bitmap b = Get(id), use = b; double k = 1; int most = (int)Windows.Media.Ocr.OcrEngine.MaxImageDimension;
    if (way == 2) k = Math.Min(2, (double)most / Math.Max(b.Width, b.Height)); else if (Math.Max(b.Width, b.Height) > most) k = (double)most / Math.Max(b.Width, b.Height);
    if (Math.Abs(k - 1) > 0.01) use = Small(b, (int)(b.Width * k), (int)(b.Height * k), true);
    try {
      int stride; var a = Bytes(use, PixelFormat.Format32bppRgb, out stride);
      for (int i = 0; i < a.Length; i++) if (i % 4 == 3) a[i] = 255; else if (way == 1) a[i] = (byte)(255 - a[i]);
      using (var soft = Windows.Graphics.Imaging.SoftwareBitmap.CreateCopyFromBuffer(Buffer(a), Windows.Graphics.Imaging.BitmapPixelFormat.Bgra8, use.Width, use.Height)) {
        var lines = new List<object>();
        foreach (var l in Wait(reader.RecognizeAsync(soft)).Lines) {
          double x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
          foreach (var w in l.Words) { var r = w.BoundingRect; x0 = Math.Min(x0, r.X); y0 = Math.Min(y0, r.Y); x1 = Math.Max(x1, r.X + r.Width); y1 = Math.Max(y1, r.Y + r.Height); }
          lines.Add(new Dict { { "text", l.Text }, { "x", x0 / k }, { "y", y0 / k }, { "w", (x1 - x0) / k }, { "h", (y1 - y0) / k } });
        }
        return new Dict { { "lines", lines } };
      }
    } finally { if (use != b) use.Dispose(); }
  }
}

// ---------------------------------------------------------------- the instant click
// click_when: click one place the moment it gets a colour. Only the waiting is here, next to the pixels: one question over the pipe, and one answer once it has
// happened, together with what is there at that moment. Nothing here clicks. Whether it may be clicked is decided in lib/mac-mcp.js, see click-when.js.

static partial class Spot {
  [StructLayout(LayoutKind.Sequential)] struct MONITORINFO { public int size; public Native.RECT all, work; public int flags; }
  [StructLayout(LayoutKind.Sequential)] struct BITMAPINFO { public int size, w, h; public short planes, bits; public int packed, bytes, px, py, used, needed, first; }
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
  [DllImport("gdi32.dll")] static extern IntPtr CreateDIBSection(IntPtr dc, ref BITMAPINFO i, uint use, out IntPtr bits, IntPtr file, uint at);
  [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
  [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr to, int x, int y, int w, int h, IntPtr from, int fx, int fy, uint how);
  [DllImport("gdi32.dll")] static extern bool GdiFlush();
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Native.POINT p, uint or);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO i);
  [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr m, int kind, out uint x, out uint y);
  [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
  [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint ms);

  // What it asks of the computer. A test puts a picture in memory and a pretend mouse here (test/click-when.cs), so that it needs no screen.
  public static Func<IntPtr> Screen = delegate { return GetDC(IntPtr.Zero); };
  public static Func<Dict> State = Hands.State;
  public static Func<int, int, string, object> At = delegate(int x, int y, string how) { return Names.Answer(new[] { "at", "0", x.ToString(), y.ToString(), how }); };   // how: "keep" or "recent", see Names.Read
  public static Func<IntPtr> Window = Native.GetForegroundWindow;
  public static Func<IntPtr, int> Owner = delegate(IntPtr h) { return Win.Of(h).pid; };

  // The name of a colour, as a person would say it. The same as colourName() in lib/screen.swift.
  public static string Colour(int rgb) {
    int r = rgb >> 16 & 255, g = rgb >> 8 & 255, b = rgb & 255, high = Math.Max(r, Math.Max(g, b)), d = high - Math.Min(r, Math.Min(g, b));
    if (d < 30 || d * 100 < high * 18) return high > 200 ? "white" : high < 60 ? "black" : "grey";
    if (high < 50) return "black";
    double hue = high == r ? 60.0 * (g - b) / d : high == g ? 120 + 60.0 * (b - r) / d : 240 + 60.0 * (r - g) / d; if (hue < 0) hue += 360;
    return hue < 15 || hue >= 340 ? "red" : hue < 42 ? "orange" : hue < 70 ? "yellow" : hue < 170 ? "green" : hue < 255 ? "blue" : hue < 295 ? "purple" : "pink";
  }
  static int Within(int v, int from, int to) { return Math.Max(from, Math.Min(to - 1, v)); }
  // 24 dots around a place, as on the Mac: 10 points apart, and 6 from row to row, whatever the scaling of that screen. A word may be in the middle.
  public static Point[] Dots(int x, int y, double scale, Rectangle screen) {
    var all = new List<Point>();
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) if (i != 0 || j != 0) all.Add(new Point(Within(x + (int)Math.Round(i * 10 * scale), screen.Left, screen.Right), Within(y + (int)Math.Round(j * 6 * scale), screen.Top, screen.Bottom)));
    return all.ToArray();
  }
  public static bool Fits(int[] before, int[] now, string colour) {   // nearly half of the dots are enough
    int n = 0;
    for (int i = 0; i < now.Length; i++)
      if (colour != "change") { if (Colour(now[i]) == colour) n++; }
      else for (int s = 0; s <= 16; s += 8) if (Math.Abs((now[i] >> s & 255) - (before[i] >> s & 255)) > 50) { n++; break; }
    return n >= 11;
  }

  public class Piece : IDisposable {                   // the small piece of the screen with these dots, copied anew for each look
    readonly IntPtr from, dc, map, old, bits; readonly Rectangle r; readonly int[] at;
    public Piece(IntPtr from, Point[] dots) {
      this.from = from; r = Rectangle.FromLTRB(dots.Min(p => p.X), dots.Min(p => p.Y), dots.Max(p => p.X) + 1, dots.Max(p => p.Y) + 1); at = dots.Select(p => ((p.Y - r.Y) * r.Width + p.X - r.X) * 4).ToArray();
      var i = new BITMAPINFO { size = 40, w = r.Width, h = -r.Height, planes = 1, bits = 32 };
      dc = CreateCompatibleDC(from); map = CreateDIBSection(dc, ref i, 0, out bits, IntPtr.Zero, 0); if (map == IntPtr.Zero) { DeleteDC(dc); throw new Exception("no memory for a picture"); } old = SelectObject(dc, map);
    }
    public int[] Look() {                              // null if Windows doesn't show the screen
      if (!BitBlt(dc, 0, 0, r.Width, r.Height, from, r.X, r.Y, 0xCC0020)) return null; GdiFlush();
      var c = new int[at.Length]; for (int i = 0; i < c.Length; i++) c[i] = Marshal.ReadInt32(bits, at[i]) & 0xFFFFFF; return c;
    }
    public void Dispose() { SelectObject(dc, old); Native.DeleteObject(map); DeleteDC(dc); }
  }

  // Looks again and again, until it "fits", or until something else ends it. over() is asked every 20 ms. saw: when the look began that has seen it.
  public static string Watch(Func<int[]> look, Func<string> over, string colour, int ms, Stopwatch t, out int looks, out double saw) {
    int[] before = null; double next = 0; looks = 0;
    for (;; Thread.Sleep(1)) {
      saw = t.Elapsed.TotalMilliseconds; var now = look(); if (now == null) return "dark"; looks++; before = before ?? now;
      if (Fits(before, now, colour)) return "seen"; if (saw >= ms) return "late";
      if (saw >= next) { var why = over(); if (why != "") return why; next = saw + 20; }
    }
  }
  // Is somebody at the mouse or the keyboard? The pointer was put on the place, and has to stay there. after: how much later than the last thing that Offhand did, in ms
  public static string Hand(Point place, Point now, Point corner, bool share, int after, bool held) {
    if (now.X >= corner.X && now.Y >= corner.Y && now.X <= corner.X + 2 && now.Y <= corner.Y + 2) return "corner";
    return Math.Abs(now.X - place.X) + Math.Abs(now.Y - place.Y) > 4 || share && after > 300 || held ? "user" : "";
  }
  static Rectangle Monitor(int x, int y, out double scale) {
    var m = MonitorFromPoint(new Native.POINT { X = x, Y = y }, 2); var i = new MONITORINFO { size = Marshal.SizeOf(typeof(MONITORINFO)) }; uint dx, dy; scale = GetDpiForMonitor(m, 0, out dx, out dy) == 0 ? dx / 96.0 : 1;
    return GetMonitorInfo(m, ref i) ? Rectangle.FromLTRB(i.all.L, i.all.T, i.all.R, i.all.B) : Eyes.Main;
  }
  static long Size(string file) { try { return new FileInfo(file).Length; } catch { return -1; } }
  static object There(int x, int y, int ms, string how) {          // what is there now? Whoever takes longer than that to say it may mean something that has gone
    object said = null; var t = new Thread(delegate() { object s; try { lock (Program.turn) s = At(x, y, how); } catch (Exception e) { s = Names.Error(e); } said = s; }) { IsBackground = true };
    t.Start(); return t.Join(ms) && said != null ? said : Names.Error("too slow");
  }

  static int newest;                                   // a new one ends the last
  // All that ends the waiting. place: where the pointer has to stay. gone: has whoever asked ended? pid: the app in front, asked: the file with the words of the user, and how long it was.
  static Func<string> Ender(Dict q, Func<bool> gone, Point place) {
    int mine = Interlocked.Increment(ref newest), pid = Program.I(q, "pid"); string stop = Program.S(q, "stop"), asked = Program.S(q, "asked"); long size = Convert.ToInt64(q["size"]); bool share = Program.B(q, "share"), keys = Program.B(q, "keys"); IntPtr front = IntPtr.Zero; if (stop == "") stop = Esc.StopFile;
    return delegate {
      if (mine != newest || gone()) return "gone"; if (stop != "" && File.Exists(stop)) return "stop";
      uint tick = (uint)Environment.TickCount; var s = State(); double none; var now = new Point((int)s["x"], (int)s["y"]);
      var hand = Hand(place, now, Monitor(now.X, now.Y, out none).Location, share, unchecked((int)(tick - Hands.LastOwn)) - (int)((double)s["idle"] * 1000), keys && ((int[])s["held"]).Length > 0); if (hand != "") return hand;
      if (asked != "" && Size(asked) != size) return "said";
      var h = Window(); if (h != front && h != IntPtr.Zero) { int p; lock (Program.turn) p = Owner(h); if (p != pid) return "front"; front = h; } return "";
    };
  }
  // With a colour: waits until the place has it (click_when). like: "learn" how the thing at this place looks, or "find" another one (click_targets). Without both, it only says what is there.
  public static Dict Answer(Dict q, Func<bool> gone) {
    int x = Program.I(q, "x"), y = Program.I(q, "y"), looks; string colour = Program.S(q, "colour"), like = Program.S(q, "like"); if (like == "learn") return Learned(q, x, y); if (like == "end") { if (field != null) field.Dispose(); field = null; kind = null; return new Dict(); } if (like == "" && colour == "") return new Dict { { "there", There(x, y, Program.I(q, "ms"), "keep") } };
    double scale, saw; var screen = Monitor(x, y, out scale); var over = Ender(q, gone, new Point(x, y)); var t = Stopwatch.StartNew(); IntPtr dc = Screen(); string why; timeBeginPeriod(1);   // without this, a sleep of 1 ms takes up to 16
    try {
      if (like == "") using (var piece = new Piece(dc, Dots(x, y, scale, screen))) why = Watch(piece.Look, over, colour, Program.I(q, "ms"), t, out looks, out saw);
      else { var hit = Search(dc, over, Program.B(q, "real"), Program.I(q, "ms"), t, out why, out looks, out saw); if (why == "seen") { x = hit.X; y = hit.Y; } }
      var said = new Dict { { "why", why }, { "looks", looks }, { "each", Math.Round(t.Elapsed.TotalMilliseconds / Math.Max(1, looks), 1) }, { "x", x }, { "y", y } };
      if (why == "seen") { double was = t.Elapsed.TotalMilliseconds; said["there"] = There(x, y, 250, "recent"); said["check"] = Math.Round(t.Elapsed.TotalMilliseconds - was, 1); said["took"] = Math.Round(t.Elapsed.TotalMilliseconds - saw, 1); }
      return said;
    } finally { timeEndPeriod(1); ReleaseDC(IntPtr.Zero, dc); }
  }
}

// ---------------------------------------------------------------- things that look alike
// click_targets: the AI shows one of them, and the others are found here by their look, wherever they come up. Nothing here clicks.

static partial class Spot {
  public class Field : IDisposable {                   // a part of the screen, copied anew for each look, and the sums of its colours from the top left corner to each dot
    readonly IntPtr dc, map, old, bits; public readonly Rectangle r; public readonly int[] px, red, green, blue;
    public Field(Rectangle r) {
      this.r = r; var i = new BITMAPINFO { size = 40, w = r.Width, h = -r.Height, planes = 1, bits = 32 }; dc = CreateCompatibleDC(IntPtr.Zero); map = CreateDIBSection(dc, ref i, 0, out bits, IntPtr.Zero, 0); if (map == IntPtr.Zero) { DeleteDC(dc); throw new Exception("no memory for a picture"); } old = SelectObject(dc, map);
      px = new int[r.Width * r.Height]; int n = (r.Width + 1) * (r.Height + 1); red = new int[n]; green = new int[n]; blue = new int[n];
    }
    public bool Look(IntPtr from) { if (!BitBlt(dc, 0, 0, r.Width, r.Height, from, r.X, r.Y, 0xCC0020)) return false; GdiFlush(); Marshal.Copy(bits, px, 0, px.Length); return true; }
    public void Add() {
      int w = r.Width, s = w + 1;
      for (int y = 0, i = 0; y < r.Height; y++) { int a = 0, b = 0, c = 0, p = (y + 1) * s + 1; for (int x = 0; x < w; x++, i++, p++) { int v = px[i]; a += v >> 16 & 255; b += v >> 8 & 255; c += v & 255; red[p] = red[p - s] + a; green[p] = green[p - s] + b; blue[p] = blue[p - s] + c; } }
    }
    public void Dispose() { SelectObject(dc, old); Native.DeleteObject(map); DeleteDC(dc); }
  }
  // How a thing looks: a small picture of it, and the same in up to 100 squares, those first that stand out the most. middle: where to click
  public class Kind { public int w, h, cw, ch, step; public Point middle; public int[] px, x, y, red, green, blue; }

  static int Far(int a, int b) { return Math.Max(Math.Abs((a >> 16 & 255) - (b >> 16 & 255)), Math.Max(Math.Abs((a >> 8 & 255) - (b >> 8 & 255)), Math.Abs((a & 255) - (b & 255)))); }

  // What belongs to the thing at x, y? All that isn't the colour of the ground and hangs together, with small gaps. If there is more on all four sides, those are its outer rings.
  static Rectangle Shape(int[] px, int W, Rectangle near, int x, int y, int ground, double scale) {
    int c = Math.Max(2, (int)Math.Round(2.4 * scale)), nx = (near.Width + c - 1) / c, ny = (near.Height + c - 1) / c; var on = new bool[nx * ny]; var mine = new bool[nx * ny];
    for (int j = near.Top; j < near.Bottom; j++) for (int i = near.Left; i < near.Right; i++) if (Far(px[j * W + i], ground) > 24) on[(j - near.Top) / c * nx + (i - near.Left) / c] = true;
    int sx = (x - near.Left) / c, sy = (y - near.Top) / c, best = -1; double least = 14 * scale / c; for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) if (on[j * nx + i]) { double d = Math.Sqrt((i - sx) * (i - sx) + (j - sy) * (j - sy)); if (d <= least) { least = d; best = j * nx + i; } }
    if (best < 0) return Rectangle.Empty; int l = nx, t = ny, r = -1, b = -1;
    Action<int> flood = delegate(int from) { var s = new Stack<int>(); if (!mine[from]) { mine[from] = true; s.Push(from); } while (s.Count > 0) { int p = s.Pop(), i = p % nx, j = p / nx; l = Math.Min(l, i); r = Math.Max(r, i); t = Math.Min(t, j); b = Math.Max(b, j); for (int v = Math.Max(0, j - 1); v <= Math.Min(ny - 1, j + 1); v++) for (int u = Math.Max(0, i - 1); u <= Math.Min(nx - 1, i + 1); u++) { int q = v * nx + u; if (on[q] && !mine[q]) { mine[q] = true; s.Push(q); } } } };
    flood(best); int reach = (int)(16 * scale / c);
    for (int ring = 0; ring < 5; ring++) {
      int mx = (l + r) / 2, my = (t + b) / 2; var out_ = new int[4]; for (int k = 0; k < 4; k++) { out_[k] = -1; for (int d = 1; d <= reach && out_[k] < 0; d++) { int i = k == 0 ? l - d : k == 1 ? r + d : mx, j = k == 2 ? t - d : k == 3 ? b + d : my; if (i < 0 || j < 0 || i >= nx || j >= ny) break; if (on[j * nx + i]) out_[k] = j * nx + i; } }
      if (out_.Any(o => o < 0)) break; foreach (int o in out_) flood(o);
    }
    int L = int.MaxValue, T = int.MaxValue, R = -1, B = -1; for (int j = near.Top; j < near.Bottom; j++) for (int i = near.Left; i < near.Right; i++) if (mine[(j - near.Top) / c * nx + (i - near.Left) / c] && Far(px[j * W + i], ground) > 24) { L = Math.Min(L, i); R = Math.Max(R, i); T = Math.Min(T, j); B = Math.Max(B, j); }
    return Rectangle.FromLTRB(L, T, R + 1, B + 1);
  }
  public static Kind Learn(int[] px, int W, int H, int x, int y, double scale, out string why) {
    why = ""; int far = (int)Math.Round(80 * scale), edge = far / 4; var all = new Rectangle(0, 0, W, H); var near = Rectangle.Intersect(all, new Rectangle(x - far, y - far, 2 * far + 1, 2 * far + 1)); var many = new Dictionary<int, int>(); int sum = 0;
    for (int j = near.Top; j < near.Bottom; j++) for (int i = near.Left; i < near.Right; i++) if (i < near.Left + edge || i >= near.Right - edge || j < near.Top + edge || j >= near.Bottom - edge) { int v = px[j * W + i] & 0xFFFFFF, n; many.TryGetValue(v, out n); many[v] = n + 1; sum++; }
    int ground = many.OrderByDescending(k => k.Value).First().Key; bool even = many.Where(k => Far(k.Key, ground) <= 12).Sum(k => k.Value) * 5 >= sum * 2; var box = even ? Shape(px, W, near, x, y, ground, scale) : Rectangle.Empty;
    if (even && box.IsEmpty) { why = "nothing stands out at that place"; return null; }
    bool cut = box.Left <= near.Left && near.Left > 0 || box.Top <= near.Top && near.Top > 0 || box.Right >= near.Right && near.Right < W || box.Bottom >= near.Bottom && near.Bottom < H; int half = (int)Math.Round(22 * scale);
    if (!even || cut) box = Rectangle.Intersect(all, new Rectangle(x - half, y - half, 2 * half, 2 * half));           // too large, or on a picture: then only the piece around that place counts
    if (box.Width < 6 || box.Height < 6) { why = "what is at that place is too small to be found again"; return null; }
    var m = new Point(box.X + box.Width / 2, box.Y + box.Height / 2); int air = Math.Max(2, (int)Math.Round(2 * scale)); var p = Rectangle.Intersect(all, Rectangle.Inflate(box, air, air)); var kind = new Kind { w = p.Width, h = p.Height, middle = new Point(m.X - p.X, m.Y - p.Y), px = new int[p.Width * p.Height] };
    for (int j = 0; j < p.Height; j++) for (int i = 0; i < p.Width; i++) kind.px[j * p.Width + i] = px[(p.Y + j) * W + p.X + i] & 0xFFFFFF;
    int mean = ground; if (!even) { long a = 0, b = 0, c = 0; foreach (int v in kind.px) { a += v >> 16 & 255; b += v >> 8 & 255; c += v & 255; } int z = kind.px.Length; mean = (int)(a / z) << 16 | (int)(b / z) << 8 | (int)(c / z); }
    if (kind.px.Count(v => Far(v, mean) > 24) * 100 < kind.px.Length * 8) { why = "nothing stands out at that place"; return null; }
    int side = Math.Max(2, Math.Min(p.Width, p.Height) / 6), nx = Math.Max(1, Math.Min(10, p.Width / side)), ny = Math.Max(1, Math.Min(10, p.Height / side)); kind.cw = p.Width / nx; kind.ch = p.Height / ny; kind.step = Math.Min(kind.cw, kind.ch) >= 8 ? 2 : 1;
    var cells = new List<int[]>(); for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { int a = 0, b = 0, c = 0, n = kind.cw * kind.ch; for (int v = 0; v < kind.ch; v++) for (int u = 0; u < kind.cw; u++) { int z = kind.px[(j * kind.ch + v) * p.Width + i * kind.cw + u]; a += z >> 16 & 255; b += z >> 8 & 255; c += z & 255; } cells.Add(new[] { i * kind.cw, j * kind.ch, a, b, c, Far((a / n) << 16 | (b / n) << 8 | (c / n), mean) }); }
    cells = cells.OrderByDescending(c => c[5]).ToList(); kind.x = cells.Select(c => c[0]).ToArray(); kind.y = cells.Select(c => c[1]).ToArray(); kind.red = cells.Select(c => c[2]).ToArray(); kind.green = cells.Select(c => c[3]).ToArray(); kind.blue = cells.Select(c => c[4]).ToArray(); return kind;
  }
  // Is it really the same picture at x, y? A few dots of 100 may be different: another ground at the edge, or letters drawn a little differently
  static int Unlike(int[] px, int W, int x, int y, Kind k, int s) {
    int sum = 0, bad = 0, n = 0; for (int j = s / 2; j < k.h; j += s) for (int i = s / 2; i < k.w; i += s) { int d = Far(px[(y + j) * W + x + i], k.px[j * k.w + i]); sum += d; n++; if (d > 56) bad++; } return sum >= 16 * n || bad * 100 >= 14 * n ? 9999 : 100 * sum / n;
  }
  static bool Near(Point a, Point b, Kind k) { return Math.Abs(a.X - b.X) * 2 < k.w && Math.Abs(a.Y - b.Y) * 2 < k.h; }
  public static List<Point> Find(Field f, Kind k) {      // the middles of all that look like it, from the top to the bottom and from the left to the right
    f.Add(); int W = f.r.Width, H = f.r.Height, s = W + 1, n = k.x.Length, cw = k.cw, down = k.ch * s, area = cw * k.ch, most = (k.step == 2 ? 56 : 72) * area; int[] R = f.red, G = f.green, B = f.blue; var maybe = new List<int[]>();
    for (int y = 0; y <= H - k.h; y += k.step) for (int x = 0; x <= W - k.w; x += k.step) {
      int sum = 0, i = 0; for (; i < n; i++) {
        int p = (y + k.y[i]) * s + x + k.x[i], q = p + down, d = Math.Abs(R[q + cw] - R[q] - R[p + cw] + R[p] - k.red[i]); if (d > most) break; int e = Math.Abs(G[q + cw] - G[q] - G[p + cw] + G[p] - k.green[i]); if (e > most) break; if (e > d) d = e; e = Math.Abs(B[q + cw] - B[q] - B[p + cw] + B[p] - k.blue[i]); if (e > most) break; if (e > d) d = e;
        sum += d / area; if (sum > 22 * (i + 1) + 40) break;
      }
      if (i == n) maybe.Add(new[] { sum, x, y });
    }
    var found = new List<Point>(); int tries = 0, dots = Math.Max(1, Math.Min(k.w, k.h) / 20);
    foreach (var c in maybe.OrderBy(c => c[0])) {
      if (found.Any(p => Near(p, new Point(c[1] + k.middle.X, c[2] + k.middle.Y), k))) continue; if (++tries > 200) break; int best = 9999, bx = 0, by = 0;
      for (int y = Math.Max(0, c[2] - 3); y <= Math.Min(H - k.h, c[2] + 3); y++) for (int x = Math.Max(0, c[1] - 3); x <= Math.Min(W - k.w, c[1] + 3); x++) { int u = Unlike(f.px, W, x, y, k, dots); if (u < best) { best = u; bx = x; by = y; } }
      if (best < 9999) found.Add(new Point(bx + k.middle.X, by + k.middle.Y));
    }
    return found.OrderBy(p => p.Y / Math.Max(1, k.h)).ThenBy(p => p.X).ToList();
  }

  static Field field; static Kind kind; static readonly List<Point> done = new List<Point>();   // done: where it has been clicked. Those count again once they have been gone in between
  static Dict Learned(Dict q, int x, int y) {
    var a = ((System.Collections.IEnumerable)q["area"]).Cast<object>().Select(Convert.ToInt32).ToArray(); double scale; Monitor(x, y, out scale); string why; if (field != null) field.Dispose(); field = null; kind = null; done.Clear(); var r = new Rectangle(a[0], a[1], a[2], a[3]); if (!r.Contains(x, y)) return Names.Error("that place isn't in the area");
    field = new Field(r); IntPtr dc = Screen(); try { if (!field.Look(dc)) return Names.Error("the screen can't be seen just now"); } finally { ReleaseDC(IntPtr.Zero, dc); }
    kind = Learn(field.px, r.Width, r.Height, x - r.X, y - r.Y, scale, out why); if (kind == null) return Names.Error(why); var all = Find(field, kind); var me = new Point(x - r.X, y - r.Y); var hit = all.Where(p => Near(p, me, kind)).ToList(); if (hit.Count == 0) return Names.Error("it can't be told from what is around it"); done.Add(hit[0]);
    return new Dict { { "x", hit[0].X + r.X }, { "y", hit[0].Y + r.Y }, { "w", kind.w }, { "h", kind.h }, { "all", all.Count } };
  }
  static Point Search(IntPtr dc, Func<string> over, bool real, int ms, Stopwatch t, out string why, out int looks, out double saw) {
    double next = 0; looks = 0; saw = 0; if (field == null || kind == null) { why = "gone"; return Point.Empty; }
    for (;; Thread.Sleep(1)) {
      saw = t.Elapsed.TotalMilliseconds; if (!field.Look(dc)) { why = "dark"; return Point.Empty; } looks++; var all = Find(field, kind); if (!real) done.RemoveAll(d => !all.Any(p => Near(p, d, kind)));   // real: a button looks different under the pointer, and like before once that has left. So each of those is clicked once, whatever it looks like in between
      var free = all.Where(p => !done.Any(d => Near(p, d, kind))).ToList();
      if (free.Count > 0) { done.Add(free[0]); why = "seen"; return new Point(free[0].X + field.r.X, free[0].Y + field.r.Y); }
      if (saw >= ms) { why = all.Count > 0 ? "same" : "late"; return Point.Empty; } if (saw >= next) { why = over(); if (why != "") return Point.Empty; next = saw + 20; }
    }
  }
}// ---------------------------------------------------------------- the clipboard is only lent
// The text is put there as a promise: Windows asks for it at the moment when an app pastes. So it is known when the app has taken it, and what the user had
// copied is back right after that. The history of the clipboard is told to leave it alone.

class Lender : System.Windows.Forms.NativeWindow {
  static Lender me; static readonly AutoResetEvent done = new AutoResetEvent(false); static Action job; static System.Windows.Forms.Control ui;
  static string text; static volatile bool taken; static uint number; static Dictionary<uint, byte[]> saved;
  public static void Start() {
    var ready = new ManualResetEvent(false);
    var t = new Thread(delegate() {
      ui = new System.Windows.Forms.Control(); var h = ui.Handle; me = new Lender(); me.CreateHandle(new System.Windows.Forms.CreateParams { Parent = new IntPtr(-3) });
      ready.Set(); System.Windows.Forms.Application.Run();
    });
    t.SetApartmentState(ApartmentState.STA); t.IsBackground = true; t.Start(); ready.WaitOne();
  }
  static bool Open() { for (int i = 0; i < 40; i++) { if (Native.OpenClipboard(me.Handle)) return true; Thread.Sleep(10); } return false; }
  static IntPtr Memory(byte[] b) { IntPtr h = Native.GlobalAlloc(2, new UIntPtr((uint)Math.Max(1, b.Length))), p = Native.GlobalLock(h); Marshal.Copy(b, 0, p, b.Length); Native.GlobalUnlock(h); return h; }
  static byte[] Copy(uint f) {
    IntPtr h = Native.GetClipboardData(f); if (h == IntPtr.Zero) return null; int n = (int)Native.GlobalSize(h).ToUInt32(); if (n <= 0 || n > 200000000) return null;
    IntPtr p = Native.GlobalLock(h); if (p == IntPtr.Zero) return null; var b = new byte[n]; Marshal.Copy(p, b, 0, n); Native.GlobalUnlock(h); return b;
  }
  protected override void WndProc(ref System.Windows.Forms.Message m) {
    if (m.Msg == 0x305 && text != null) {             // WM_RENDERFORMAT: an app wants it now
      if ((uint)m.WParam.ToInt64() == 13) { Native.SetClipboardData(13, Memory(Encoding.Unicode.GetBytes(text + "\0"))); taken = true; }
      return;
    }
    base.WndProc(ref m);
  }
  public static string Lend(string s) {
    return (string)ui.Invoke(new Func<string>(delegate() {
      if (!Open()) return "busy";
      try {
        saved = new Dictionary<uint, byte[]>();
        for (uint f = Native.EnumClipboardFormats(0); f != 0; f = Native.EnumClipboardFormats(f)) {
          if (f == 2 || f == 3 || f == 9 || f == 14 || f >= 0x80 && f <= 0x8E || f >= 0x300 && f <= 0x3FF) continue;   // these aren't plain memory. A picture is there as CF_DIB as well
          var b = Copy(f); if (b != null) saved[f] = b;
        }
        text = s; taken = false; Native.EmptyClipboard();
        foreach (var no in new[] { "ExcludeClipboardContentFromMonitorProcessing", "CanIncludeInClipboardHistory", "CanUploadToCloudClipboard" }) Native.SetClipboardData(Native.RegisterClipboardFormat(no), Memory(new byte[4]));
        Native.SetClipboardData(13, IntPtr.Zero);
      } finally { Native.CloseClipboard(); }
      number = Native.GetClipboardSequenceNumber(); return "ready";
    }));
  }
  public static bool Ours() { return text != null && Native.GetClipboardOwner() == me.Handle; }
  public static string Back(int wait) {                // gives the clipboard back, once the text has been taken or the time is over
    for (int i = 0; i < wait / 10 && !taken && Ours(); i++) Thread.Sleep(10);
    if (taken) Thread.Sleep(60);                       // some apps ask twice
    return (string)ui.Invoke(new Func<string>(delegate() {
      bool ours = Ours(), was = taken; text = null;
      if (!ours) return was ? "taken" : "replaced";    // what the user has copied meanwhile stays
      if (Open()) try { Native.EmptyClipboard(); foreach (var f in saved) { var h = Memory(f.Value); if (Native.SetClipboardData(f.Key, h) == IntPtr.Zero) Native.GlobalFree(h); } } finally { Native.CloseClipboard(); }
      saved = null; return was ? "taken" : "untouched";
    }));
  }
}

// ---------------------------------------------------------------- the names of buttons (UI Automation)

static class Names {
  static readonly AutomationProperty[] WANTED = { AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.BoundingRectangleProperty, AutomationElement.IsEnabledProperty, AutomationElement.IsPasswordProperty,
    AutomationElement.IsOffscreenProperty, AutomationElement.HelpTextProperty, AutomationElement.IsKeyboardFocusableProperty, AutomationElement.IsValuePatternAvailableProperty, AutomationElement.IsTogglePatternAvailableProperty, AutomationElement.ClassNameProperty };
  static CacheRequest Ask(bool tree) {
    var c = new CacheRequest { AutomationElementMode = AutomationElementMode.Full, TreeScope = tree ? TreeScope.Element | TreeScope.Children : TreeScope.Element }; foreach (var p in WANTED) c.Add(p); return c;
  }
  static string Clean(string s) { return Regex.Replace(s ?? "", @"[\s\uFFFC\u200B\u200E\u200F]+", " ").Trim(); }
  static string Cut(string s, int n) { return s.Length > n ? s.Substring(0, n) : s; }
  static string Name(AutomationElement e) { try { return Cut(Clean(e.Cached.Name), 200); } catch { return ""; } }
  static string Value(AutomationElement e) { object p; try { return e.TryGetCurrentPattern(ValuePattern.Pattern, out p) ? ((ValuePattern)p).Current.Value ?? "" : ""; } catch { return ""; } }
  static string Written(AutomationElement e) { var v = Value(e); object t; if (v == "") try { if (e.TryGetCurrentPattern(TextPattern.Pattern, out t)) v = ((TextPattern)t).DocumentRange.GetText(200000); } catch { } return v ?? ""; }   // a large text often has no "value"
  static bool IsPage(AutomationElement e) { if (e.Cached.ControlType != ControlType.Document) return false; var c = e.Cached.ClassName ?? ""; return !Regex.IsMatch(c, "RichEdit|Scintilla|_WwG|Edit", RegexOptions.IgnoreCase); }
  // The names of the kinds are those of the Mac, because all the rules in lib/mac-mcp.js go by them.
  static string Role(AutomationElement e) {
    var t = e.Cached.ControlType;
    if (t == ControlType.Button) return (bool)e.GetCachedPropertyValue(AutomationElement.IsTogglePatternAvailableProperty) ? "AXSwitch" : "AXButton"; if (t == ControlType.CheckBox) return "AXCheckBox"; if (t == ControlType.RadioButton) return "AXRadioButton"; if (t == ControlType.Hyperlink) return "AXLink";
    if (t == ControlType.MenuItem) return "AXMenuItem"; if (t == ControlType.TabItem) return "AXTab"; if (t == ControlType.SplitButton) return "AXMenuButton"; if (t == ControlType.Edit) return "AXTextField";
    if (t == ControlType.ComboBox) return (bool)e.GetCachedPropertyValue(AutomationElement.IsValuePatternAvailableProperty) && e.Cached.IsKeyboardFocusable && Editable(e) ? "AXComboBox" : "AXPopUpButton";
    if (t == ControlType.ListItem || t == ControlType.TreeItem || t == ControlType.DataItem) return "AXRow"; if (t == ControlType.Document) return IsPage(e) ? "AXWebArea" : "AXTextArea";
    if (t == ControlType.Text) return "AXStaticText"; if (t == ControlType.Image) return "AXImage"; if (t == ControlType.Window) return "AXWindow"; if (t == ControlType.Slider) return "AXSlider"; if (t == ControlType.Header || t == ControlType.HeaderItem) return "AXHeading";
    return "AXGroup";
  }
  static bool Editable(AutomationElement e) { object p; try { return e.TryGetCurrentPattern(ValuePattern.Pattern, out p) && !((ValuePattern)p).Current.IsReadOnly; } catch { return false; } }
  static bool Field(string r) { return r == "AXTextField" || r == "AXTextArea" || r == "AXComboBox"; }
  static bool Press(string r) { return Regex.IsMatch(r, "^AX(Button|Switch|CheckBox|RadioButton|MenuItem|MenuButton|PopUpButton|Link|Tab|Row)$"); }
  static bool Seen(System.Windows.Rect r) { return !r.IsEmpty && r.Width > 0 && r.Height > 0 && !double.IsInfinity(r.X); }

  static readonly string[] RELOAD = { "Reload", "Refresh", "Stop", "Reload this page", "Refresh this page", "Stop loading this page", "Stop loading" };
  // The window that belongs to this program and is in use, then menus and lists that it has opened.
  static List<IntPtr> Of(int pid) { return Win.List(true).Where(w => w.pid == pid && !w.min).Select(w => w.h).ToList(); }
  static IntPtr Main(int pid) {
    var f = Native.GetForegroundWindow(); if (f != IntPtr.Zero && Win.Of(f).pid == pid) return f;
    var w = Win.List(false).FirstOrDefault(x => x.pid == pid && !x.min); return w == null ? IntPtr.Zero : w.h;
  }
  static AutomationElement From(IntPtr h) { using (Ask(false).Activate()) return AutomationElement.FromHandle(h); }
  static List<AutomationElement> Children(AutomationElement e) {
    try { using (Ask(false).Activate()) return e.FindAll(TreeScope.Children, Condition.TrueCondition).Cast<AutomationElement>().ToList(); } catch { return new List<AutomationElement>(); }
  }
  static List<AutomationElement> All(IntPtr h, bool pagesToo) {
    using (Ask(false).Activate()) try { return AutomationElement.FromHandle(h).FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.IsControlElementProperty, true)).Cast<AutomationElement>().ToList(); } catch { return new List<AutomationElement>(); }
  }
  static Dict Say(AutomationElement e, string role, string name) {
    var r = e.Cached.BoundingRectangle; var d = new Dict { { "role", role }, { "name", name }, { "x", r.X + r.Width / 2 }, { "y", r.Y + r.Height / 2 }, { "w", r.Width }, { "h", r.Height }, { "enabled", e.Cached.IsEnabled } };
    if (e.Cached.IsPassword) d["secure"] = true;
    else if (Field(role) || role == "AXPopUpButton") { var v = Clean(Value(e)); if (v != "" && v != name) d["value"] = Cut(v, 60); }
    else if (role == "AXCheckBox" || role == "AXRadioButton" || role == "AXSwitch") { object p; try { if (e.TryGetCurrentPattern(TogglePattern.Pattern, out p)) d["value"] = ((TogglePattern)p).Current.ToggleState == ToggleState.On ? "1" : "0"; } catch { } }
    return d;
  }
  static List<KeyValuePair<AutomationElement, Dict>> Found(int pid, out string title, out bool cut) {
    var out_ = new List<KeyValuePair<AutomationElement, Dict>>(); cut = false; title = ""; var main = Main(pid); if (main == IntPtr.Zero) return out_;
    title = Win.Text(main); var hs = new List<IntPtr> { main }; hs.AddRange(Of(pid).Where(h => h != main && Regex.IsMatch(Win.Class(h), "#32768|Popup|DropDown|Chrome_WidgetWin|#32770|Flyout")));
    foreach (var h in hs.Distinct()) {
      var area = Win.Frame(h); if (h != main && !Overlaps(h, main)) continue;
      foreach (var e in All(h, true)) {
        if (out_.Count >= 300) { cut = true; return out_; }
        try {
          var r = e.Cached.BoundingRectangle; if (!Seen(r) || e.Cached.IsOffscreen) continue;
          string role = Role(e); if (!Field(role) && !Press(role)) continue;
          if (!area.Contains((int)(r.X + r.Width / 2), (int)(r.Y + r.Height / 2))) continue;
          string name = Name(e); if (name == "" && !Field(role)) { name = Cut(Clean(e.Cached.HelpText), 200); if (name == "" && Press(role)) name = Cut(string.Join(" ", Texts(e, 6)), 200); }
          if (name == "" && !Field(role)) continue;
          out_.Add(new KeyValuePair<AutomationElement, Dict>(e, Say(e, role, name)));
        } catch { }
      }
    }
    return out_;
  }
  static bool Overlaps(IntPtr h, IntPtr main) { return Native.GetWindow(h, 4) == main || Win.Class(h) == "#32768" || Win.Frame(h).IntersectsWith(Win.Frame(main)) && Win.Text(h) == ""; }
  static List<string> Texts(AutomationElement top, int most) {
    var out_ = new List<string>();
    try { using (Ask(false).Activate()) foreach (AutomationElement e in top.FindAll(TreeScope.Descendants, new OrCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Text), new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Image)))) { var s = Name(e); if (s != "") out_.Add(s); if (out_.Count >= most) break; } } catch { }
    return out_;
  }
  static AutomationElement Page(IntPtr h) {
    try { using (Ask(false).Activate()) return AutomationElement.FromHandle(h).FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document)).Cast<AutomationElement>().Where(d => IsPage(d) && Seen(d.Cached.BoundingRectangle)).OrderByDescending(d => d.Cached.BoundingRectangle.Width * d.Cached.BoundingRectangle.Height * (Value(d) == "" ? 0.01 : 1)).FirstOrDefault(); } catch { return null; }
  }
  // The words of a window take by far the longest, because all of it is searched. So click_when and click_targets have them read once, before they wait ("keep"). At the moment of
  // the click ("recent"), only the button is asked, the two things around it, what can be pressed further up, and the address of the page. If window, address and page are the same,
  // the words from before are given again, and "recent" says so: then they are old, and click-when.js lets them decide nothing.
  public class Read { public IntPtr h; public string of, words; public int at; public List<AutomationElement> way; }
  static volatile Read read;
  public static string Recent(Read k, IntPtr h, string of, int now) { return k != null && k.h == h && k.of == of && unchecked(now - k.at) < 70000 ? k.words : null; }
  public static CacheRequest AskWho() { var c = Ask(false); c.Add(AutomationElement.RuntimeIdProperty); return c; }
  public static string Who(AutomationElement e) { try { var id = e.GetCachedPropertyValue(AutomationElement.RuntimeIdProperty) as int[]; return id == null ? "" : string.Join(".", id); } catch { return ""; } }
  static string Which(Dict d, AutomationElement part) { object url; string who = part == null ? "" : Who(part); return d["window"] + "|" + (d.TryGetValue("url", out url) ? url : "") + "|" + (part == null || who != "" ? who : string.Join(".", part.GetRuntimeId())); }
  public static void Address(Dict d, AutomationElement page) {     // name and address of a page, with one question
    string url = "", name = Name(page); try { var c = new CacheRequest { TreeScope = TreeScope.Element }; c.Add(AutomationElement.NameProperty); c.Add(ValuePattern.ValueProperty); var p = page.GetUpdatedCache(c); name = Name(p); url = p.GetCachedPropertyValue(ValuePattern.ValueProperty) as string ?? ""; } catch (InvalidOperationException) { }
    if (url == "") url = Value(page); d["page"] = Cut(name + " " + url, 400); d["url"] = Cut(url, 2000);
  }
  static void About(Dict d, IntPtr h, List<AutomationElement> way, string how = "") {
    if (h == IntPtr.Zero) return; d["window"] = Cut(Win.Text(h), 200); AutomationElement page = way == null ? Page(h) : way.FirstOrDefault(IsPage), sheet = null;
    if (way != null) sheet = way.FirstOrDefault(e => e.Cached.ControlType == ControlType.Window && e.Cached.ClassName == "#32770" || Regex.IsMatch(e.Cached.ClassName ?? "", "Dialog"));
    if (sheet == null && Win.Class(h) == "#32770") sheet = From(h);
    if (page != null) Address(d, page);
    d["dialog"] = sheet != null; string of = how == "" ? "" : Which(d, sheet ?? page), words = how == "recent" ? Recent(read, h, of, Environment.TickCount) : null; int began = Environment.TickCount; if (words != null) d["recent"] = true;
    d["words"] = words = words ?? Cut(string.Join(" | ", Texts(sheet ?? page ?? From(h), 40)), 1500); if (how == "keep") read = new Read { h = h, of = of, words = words, at = began, way = way };
  }
  // All that a thing is in, up to its window. One question for each step up; #32769 is the desktop, above all windows. known: the same from a moment ago. As soon as the
  // two meet, the rest is taken from there, and only what can be pressed is asked again: those names count.
  public static List<AutomationElement> Way(AutomationElement e, List<AutomationElement> known = null) {
    var out_ = new List<AutomationElement>(); var ask = AskWho(); var ids = known == null ? null : known.Select(Who).ToList();
    for (int i = 0; i < 40 && e != null && e.Cached.ClassName != "#32769"; i++) {
      out_.Add(e); string who = ids == null || i < 2 ? "" : Who(e); int at = who == "" ? -1 : ids.IndexOf(who);
      if (at >= 0) { for (int k = at + 1; k < known.Count; k++) out_.Add(out_.Count < 6 && Press(Role(known[k])) ? known[k].GetUpdatedCache(ask) : known[k]); break; }
      e = TreeWalker.ControlViewWalker.GetParent(e, ask);
    }
    return out_;
  }  static AutomationElement Focused(int pid) {
    try { using (Ask(false).Activate()) { var f = AutomationElement.FocusedElement; if (f == null) return null; var front = Native.GetForegroundWindow(); return front != IntPtr.Zero && Win.Of(front).pid == pid ? f : null; } } catch { return null; }
  }

  public static object Answer(string[] a) {
    int pid = 0; if (a.Length > 1) int.TryParse(a[1], out pid); string title; bool cut;
    switch (a[0]) {
      case "at": {
        var p = new Native.POINT { X = (int)double.Parse(a[2]), Y = (int)double.Parse(a[3]) }; var h = Native.GetAncestor(Native.WindowFromPoint(p), 2); AutomationElement hit;
        using (AskWho().Activate()) hit = AutomationElement.FromPoint(new System.Windows.Point(p.X, p.Y)); if (hit == null) return Error("nothing there"); var k = a.Length > 4 && a[4] == "recent" ? read : null;
        var way = Way(hit, k != null && k.h == h ? k.way : null); var chain = new List<object>();
        for (int i = 0; i < way.Count && i < 6; i++) {
          string r = Role(way[i]), n = Name(way[i]); if (i > 0 && !Press(r) && !Field(r)) continue;
          if (n == "" && !Field(r) && r != "AXWindow" && (Press(r) || i == 0)) n = Cut(string.Join(" ", Texts(way[i], 6)), 200); chain.Add(new Dict { { "role", r }, { "name", n }, { "secure", way[i].Cached.IsPassword } });
        }
        var d = new Dict { { "chain", chain }, { "pid", pid == 0 ? Win.Of(h).pid : pid } }; About(d, h, way, a.Length > 4 ? a[4] : ""); return d;
      }
      case "focus": {
        var d = new Dict(); var f = Focused(pid); var h = Main(pid);
        if (f != null) { string r = Role(f); d["role"] = r; d["name"] = Name(f); d["secure"] = f.Cached.IsPassword; About(d, h, Way(f)); if (!d.ContainsKey("url")) { var p = Page(h); if (p != null) { d["url"] = Cut(Value(p), 2000); d["page"] = Cut(Name(p) + " " + Value(p), 400); } } } else About(d, h, null);
        if (h == IntPtr.Zero && f == null) return Error("nothing"); return d;
      }
      case "cursor": {
        var f = Focused(pid); if (f == null) return Error("nothing"); var r = f.Cached.BoundingRectangle; if (!Seen(r)) r = new System.Windows.Rect(0, 0, 0, 0);
        return new Dict { { "role", Role(f) }, { "name", Name(f) }, { "window", Win.Text(Native.GetForegroundWindow()) }, { "x", r.X + r.Width / 2 }, { "y", r.Y + r.Height / 2 } };
      }
      case "list": { var all = Found(pid, out title, out cut); if (title == "" && all.Count == 0 && Main(pid) == IntPtr.Zero) return Error("no window"); return new Dict { { "window", title }, { "items", all.Select(x => x.Value).ToList() }, { "cut", cut } }; }
      case "shown": return Shown(pid);
      case "keys": {                                    // what can be pressed in the window in use, and with which key: "Alt+n". Only few programs say that. For also-risky.js
        var all = Found(pid, out title, out cut); return new Dict { { "items", all.Select(x => { string key = ""; try { key = x.Key.GetCurrentPropertyValue(AutomationElement.AccessKeyProperty) as string ?? ""; } catch { } return new Dict { { "role", x.Value["role"] }, { "name", x.Value["name"] }, { "key", key } }; }).ToList() } };
      }
      case "press": {                                   // is it still there, under this name? Then where to click. The mouse does it, as a person would
        double x = double.Parse(a[4]), y = double.Parse(a[5]);
        var same = Found(pid, out title, out cut).Where(k => (string)k.Value["role"] == a[2] && (string)k.Value["name"] == a[3]).OrderBy(k => Math.Abs((double)k.Value["x"] - x) + Math.Abs((double)k.Value["y"] - y)).FirstOrDefault();
        if (same.Value == null || Math.Abs((double)same.Value["x"] - x) > 40 || Math.Abs((double)same.Value["y"] - y) > 40) return Error("changed");
        if (!(bool)same.Value["enabled"]) return Error("disabled"); double cx = (double)same.Value["x"], cy = (double)same.Value["y"]; System.Windows.Point c;
        var top = Native.GetAncestor(Native.WindowFromPoint(new Native.POINT { X = (int)cx, Y = (int)cy }), 2); if (Win.Of(top).pid != pid) return Error("covered");
        try { if ((string)same.Value["role"] == "AXLink" && same.Key.TryGetClickablePoint(out c)) { cx = c.X; cy = c.Y; } } catch { }   // a link over two lines has nothing in its middle
        return new Dict { { "click", true }, { "x", cx }, { "y", cy } };
      }
      case "front": { var h = Main(pid); if (h == IntPtr.Zero) { var w = Win.List(false).FirstOrDefault(k => k.pid == pid); if (w == null) return Error("gone"); h = w.h; } return new Dict { { "done", Win.Front(h) ? "front" : "asked" } }; }
      case "apps": return new Dict { { "apps", Win.List(false).Where(w => w.app != "unknown" && w.pid != Process.GetCurrentProcess().Id).GroupBy(w => w.pid).Select(g => new Dict { { "name", g.First().app }, { "pid", g.Key }, { "front", g.Any(w => w.h == Native.GetForegroundWindow()) } }).ToList() } };
      case "quit": {
        var pids = a.Skip(1).Select(int.Parse).ToList(); foreach (var w in Win.List(false).Where(w => pids.Contains(w.pid)).ToList()) Native.PostMessage(w.h, 0x10, IntPtr.Zero, IntPtr.Zero);   // as a click on the X
        for (int i = 0; i < 60 && Win.List(false).Any(w => pids.Contains(w.pid)); i++) Thread.Sleep(50);
        return new Dict { { "left", Win.List(false).Where(w => pids.Contains(w.pid)).Select(w => w.pid).Distinct().ToList() } };
      }
      case "tabs": { var t = Certain(Main(pid)); if (t == null) return Error("the tabs can't be read just now"); return new Dict { { "tabs", t.Select(k => k.name).ToList() }, { "selected", t.Where(k => IsOn(k.e)).Select(k => k.name).FirstOrDefault() ?? "" } }; }
      case "closetabs": return CloseTabs(Main(pid), a.Skip(2).ToList());
      case "page": {
        var h = Main(pid); var p = h == IntPtr.Zero ? null : Page(h); if (p == null) return Error("no page"); var d = new Dict { { "url", Cut(Value(p), 2000) }, { "title", Name(p) } };
        try { using (Ask(false).Activate()) { var b = AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button), new OrCondition(RELOAD.Select(n => (Condition)new PropertyCondition(AutomationElement.NameProperty, n)).ToArray()))); if (b != null) d["loaded"] = !Name(b).StartsWith("Stop"); } } catch { }
        return d;
      }
      case "text": return Text(pid, a.Length > 2 ? a[2] : "all", a.Length > 3 && a[3] == "end", a.Length > 4 ? int.Parse(a[4]) : 10000, Which(pid, a, 5));
      case "field": {
        var h = Which(pid, a, 3); if (h == IntPtr.Zero) return Error("no window"); var f = Found(pid, out title, out cut).Where(k => Field((string)k.Value["role"]) && Side(h, a.Length > 2 ? a[2] : "all", (double)k.Value["x"])).OrderByDescending(k => (double)k.Value["y"]).FirstOrDefault();
        return f.Value ?? Error("none");
      }
      default: return Error("usage");
    }
  }
  // All that has a name in the window in use and isn't scrolled away, with its place, also plain text and pictures, and fields with everything that is in them. For who.js.
  // Only one question for the whole window, as in "text"
  static object Shown(int pid) {
    var h = Main(pid); if (h == IntPtr.Zero) return Error("no window"); var all = All(h, true); if (all.Count == 0 || all.Count > 1500) return Error(all.Count == 0 ? "nothing" : "too much"); var out_ = new List<Dict>();
    foreach (var e in all) try {
      var r = e.Cached.BoundingRectangle; if (!Seen(r) || e.Cached.IsOffscreen) continue; string role = Role(e), n = Cut(Clean(e.Cached.Name), 4000), v = Field(role) && !e.Cached.IsPassword ? Cut(Clean(Written(e)), 4000) : "";
      if (n == "" && !Field(role)) continue; var d = new Dict { { "role", role }, { "name", n }, { "x", r.X + r.Width / 2 }, { "y", r.Y + r.Height / 2 }, { "w", r.Width }, { "h", r.Height } }; if (v != "" && v != n) d["value"] = v; out_.Add(d);
    } catch (Exception) { return Error("it is changing just now"); }   // something is missing then, and that could be the very thing that says it went wrong
    return new Dict { { "window", Win.Text(h) }, { "items", out_ } };
  }
  static bool IsOn(AutomationElement e) { object p; try { return e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p) && ((SelectionItemPattern)p).Current.IsSelected; } catch { return false; } }
  // The tabs of a browser. null: that isn't certain just now. While a tab closes, Windows still lists things that have gone already, and to ask those for anything throws an error without a
  // word. An empty list isn't certain either: an app that is busy has one, too. (Until 29 December 2026, the first was "It isn't certain which tabs are closed (undefined)", and the second counted as closed.)
  class Tab { public AutomationElement e; public string name, who; }
  static List<Tab> Tabs(IntPtr h) {
    try {
      var page = Page(h); double line = page == null ? Win.Frame(h).Bottom : page.Cached.BoundingRectangle.Top; var all = new List<Tab>();
      using (AskWho().Activate()) foreach (AutomationElement e in AutomationElement.FromHandle(h).FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem))) {
        var r = e.Cached.BoundingRectangle; if (Seen(r) && r.Bottom <= line + 2) all.Add(new Tab { e = e, name = Cut(Clean(e.Cached.Name), 200), who = Who(e) });   // not what a page calls tabs
      }
      return all.Count == 0 || all.Any(k => k.who == "") ? null : all;
    } catch (Exception) { return null; }                // whatever it is: then nobody knows
  }
  static List<Tab> Certain(IntPtr h) { for (int i = 0; i < 12 && h != IntPtr.Zero && Native.IsWindow(h); i++) { var t = Tabs(h); if (t != null) return t; Thread.Sleep(50); } return null; }
  static bool Stopped() { string f = Esc.StopFile; return f != "" && File.Exists(f); }
  // Each with its own close button, pressed once, whatever that answers. A tab only counts as closed if it is missing in a list that is certain, with another one still in there, or if the whole window has gone.
  static Dict CloseTabs(IntPtr h, List<string> wanted) {
    List<string> closed = new List<string>(), left = new List<string>(), by = new List<string>(); var now = Certain(h);
    foreach (var want in wanted) {
      if (Stopped()) return new Dict { { "error", "stopped" }, { "closed", closed } };
      var before = now = Certain(h) ?? now; var hit = before == null ? null : before.FirstOrDefault(k => k.name == want); if (hit == null) { if (before == null) left.Add(want); continue; }   // somebody else was quicker
      if (before.Count < 2) { left.Add(want); continue; }   // never the last one: that would close the window
      object p = null; try { var x = Children(hit.e).FirstOrDefault(b => b.Cached.ControlType == ControlType.Button); if (x != null) x.TryGetCurrentPattern(InvokePattern.Pattern, out p); } catch (Exception) { } if (p == null) { by.Add(want); continue; }
      try { ((InvokePattern)p).Invoke(); } catch (Exception) { }
      bool gone = false, there = false; for (var t = System.Diagnostics.Stopwatch.StartNew(); !gone && t.ElapsedMilliseconds < (there ? 2000 : 4000); ) {   // longer, if it can't be told
        if (Stopped()) return new Dict { { "error", "stopped" } }; if (!Native.IsWindow(h)) { gone = true; now = new List<Tab>(); break; }
        var t2 = Tabs(h); if (t2 != null) { there = t2.Any(k => k.who == hit.who); now = t2; gone = !there && t2.Any(k => before.Any(b => b.who == k.who)) && t2.Count(k => k.name == want) < before.Count(k => k.name == want); } if (!gone) Thread.Sleep(50);
      }
      if (gone) closed.Add(want); else if (there) { left.Add(want); break; }   // perhaps it asks something: then nothing more is closed
      else return Error("whether \"" + want + "\" is closed can't be read" + (closed.Count == 0 ? "" : "; surely closed: " + string.Join(", ", closed)));
    }
    return new Dict { { "closed", closed }, { "left", left }, { "noButton", by }, { "tabs", (now ?? new List<Tab>()).Select(k => k.name).ToList() } };
  }
  static IntPtr Which(int pid, string[] a, int from) {   // the window with this frame, or the one in use
    if (a.Length < from + 4) return Main(pid); var n = a.Skip(from).Take(4).Select(s => double.Parse(s)).ToArray();
    var w = Win.List(false).Where(k => k.pid == pid && !k.min).OrderBy(k => Math.Abs(k.at.X - n[0]) + Math.Abs(k.at.Y - n[1]) + Math.Abs(k.at.Width - n[2]) + Math.Abs(k.at.Height - n[3])).FirstOrDefault(); return w == null ? Main(pid) : w.h;
  }
  static string Written(TextPattern t, bool tail) {      // a terminal keeps thousands of lines, and what is new is at the end
    if (tail) try { var r = t.DocumentRange.Clone(); r.MoveEndpointByRange(TextPatternRangeEndpoint.Start, r, TextPatternRangeEndpoint.End); if (r.MoveEndpointByUnit(TextPatternRangeEndpoint.Start, TextUnit.Line, -400) < 0) return r.GetText(200000); } catch { }
    return t.DocumentRange.GetText(200000);
  }
  static bool Side(IntPtr h, string side, double x) { if (side != "left" && side != "right") return true; var r = Win.Frame(h); return side == "left" == x < r.X + r.Width / 2.0; }
  static object Text(int pid, string side, bool end, int most, IntPtr which, bool tail = false) {   // tail: the last lines are enough
    var h = which; if (h == IntPtr.Zero) return Error("no window"); var lines = new List<string>(); double y = double.MinValue, bottom = 0; bool stop = false; var now = new StringBuilder(); object t;
    var page = Page(h); var whole = side == "all" && page != null ? page : null; var b = new StringBuilder();
    if (side == "all" && page == null) {                // an editor: its whole text, also what is scrolled out of sight
      using (Ask(false).Activate()) { var d = AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants, new OrCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document), new AndCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit), new PropertyCondition(AutomationElement.IsPasswordProperty, false))));
        if (d != null && !d.Cached.IsPassword && d.Cached.BoundingRectangle.Height > Win.Frame(h).Height * 0.4 && d.TryGetCurrentPattern(TextPattern.Pattern, out t)) b.Append(Written((TextPattern)t, tail)); }
    }
    if (page == null && b.Length < 2) using (Ask(false).Activate())   // Windows Terminal calls its text neither a document nor a field. Two of them can stand side by side
      foreach (AutomationElement e in AutomationElement.FromHandle(h).FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ClassNameProperty, "TermControl"))) { var r = e.Cached.BoundingRectangle; if (Side(h, side, r.X + r.Width / 2) && e.TryGetCurrentPattern(TextPattern.Pattern, out t)) b.Append(Written((TextPattern)t, tail)).Append('\n'); }
    for (int round = 0; round < 2 && b.Length < 2; round++) {   // some apps have an empty page around the real one: then the whole window
      if (round == 1) { if (whole == null) break; whole = null; lines.Clear(); now.Clear(); b.Clear(); y = double.MinValue; }
      List<AutomationElement> all; using (Ask(false).Activate()) all = (whole ?? AutomationElement.FromHandle(h)).FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.IsControlElementProperty, true)).Cast<AutomationElement>().ToList();
      foreach (var e in all) try {
        string role = Role(e), n = Name(e); var r = e.Cached.BoundingRectangle; if (Seen(r) && !Side(h, side, r.X + r.Width / 2)) continue; if (role == "AXButton" && e.Cached.IsEnabled && Regex.IsMatch(n, @"^(stop|interrupt)\b(?! (sharing|recording|watching|following))", RegexOptions.IgnoreCase)) stop = true;
        string long_ = Field(role) && !e.Cached.IsPassword ? Written(e) : ""; if (long_.Length > 200) { if (now.Length > 0) { lines.Add(now.ToString()); now.Clear(); } lines.Add(long_); continue; }   // a text, and not a field in a form
        string s = role == "AXStaticText" ? n : Field(role) ? "[field" + (n == "" ? "" : " \"" + Cut(n, 80) + "\"") + (e.Cached.IsPassword ? "" : Clean(long_) == "" || Clean(long_) == n ? "" : ": " + Clean(long_)) + "]" : role == "AXButton" && n != "" && whole != null ? "[" + Cut(n, 160) + "]" : ""; if (s == "") continue;
        if (now.Length > 0 && (!Seen(r) || r.Y > y + Math.Max(4, bottom * 0.6) || r.Y < y - 4)) { lines.Add(now.ToString()); now.Clear(); } if (now.Length > 0) now.Append(' '); now.Append(s); if (Seen(r)) { y = r.Y; bottom = r.Height; }
      } catch { }
      if (now.Length > 0) lines.Add(now.ToString()); b.Append(string.Join("\n", lines));
    }
    string text = Regex.Replace(b.ToString().Replace("\r\n", "\n").Replace('\r', '\n'), "\n{3,}", "\n\n").Trim(); bool more = text.Length > most; if (more) text = end ? text.Substring(text.Length - most) : text.Substring(0, most);
    var out_ = new Dict { { "text", text }, { "more", more }, { "stop", stop }, { "window", Win.Text(h) } }; if (page != null) out_["url"] = Cut(Value(page), 2000); return out_;
  }
  public static Dict Error(string why) { return new Dict { { "error", why } }; }
  public static Dict Error(Exception e) { e = e.InnerException ?? e; return Error(string.IsNullOrWhiteSpace(e.Message) ? e.GetType().Name + " 0x" + e.HResult.ToString("X8") : e.Message); }   // some have no words, and an empty error is none to whoever asked

  // ---- for keep-watch.js: one window by its number, also while others cover it. Everything above goes by the window in use, and all windows of a browser belong to one program
  public static object Watched(Dict q) {
    var h = new IntPtr(Convert.ToInt64(q["window"])); string what = Program.S(q, "what"), side = Program.S(q, "side"); if (!Native.IsWindow(h)) return Error("gone"); if (!Native.IsWindowVisible(h)) return Error("hidden");
    if (what == "window") return Win.Of(h).Say(); if (Native.IsIconic(h)) return Error("minimized"); if (Native.IsHungAppWindow(h)) return Error("busy");   // it doesn't answer just now, and nobody should wait for it here
    return what == "text" ? Text(0, side, true, Program.I(q, "most"), h, true) : what == "button" ? Button(h, side, q) : Error("usage");
  }
  static readonly Condition BUTTONS = new AndCondition(new PropertyCondition(AutomationElement.IsEnabledProperty, true), new OrCondition(new[] { ControlType.Button, ControlType.CheckBox, ControlType.RadioButton, ControlType.Hyperlink, ControlType.MenuItem, ControlType.TabItem, ControlType.SplitButton }.Select(t => (Condition)new PropertyCondition(AutomationElement.ControlTypeProperty, t)).ToArray()));
  static readonly Condition READS = new OrCondition(new[] { ControlType.Text, ControlType.Button, ControlType.Hyperlink, ControlType.CheckBox, ControlType.RadioButton }.Select(t => (Condition)new PropertyCondition(AutomationElement.ControlTypeProperty, t)).ToArray());
  static string Plain(string s) { return Regex.Replace(Regex.Replace(Clean(s).ToLowerInvariant().Replace('\u2019', '\'').Replace("\u2026", "").Replace("...", ""), "[\u201C\u201D\"]", ""), @"\s+", " ").Trim(); }
  // What a button is about: the words and the other buttons beside it. "Continue" next to "Deny" is an answer to a question.
  // wider: the same further up, one step after the other, until it is a good part of the page. The heading of a question often stands above the box with the buttons.
  static string Near(List<AutomationElement> way, out string wider) {
    string best = "", last = ""; var steps = new List<string>(); for (int i = 1; i < way.Count && i <= 8 && last.Length <= 400; i++) {
      if (way[i].Cached.ControlType == ControlType.Window || IsPage(way[i])) break; var l = new List<string>();
      try { using (Ask(false).Activate()) foreach (AutomationElement e in way[i].FindAll(TreeScope.Descendants, READS)) { var s = Name(e); if (s != "" && (l.Count == 0 || l[l.Count - 1] != s)) l.Add(s); if (l.Count >= 60) break; } } catch { } var all = string.Join(" | ", l); if (all.Length > best.Length && best.Length <= 60) best = all; if (all.Length > last.Length) steps.Add(Cut(last = all, 1500));
    } wider = Cut(string.Join(" | ", steps), 4000); return Cut(best, 1500);
  }
  public static object Around(int x, int y) { AutomationElement hit; using (AskWho().Activate()) hit = AutomationElement.FromPoint(new System.Windows.Point(x, y)); if (hit == null) return Error("nothing there"); string wider, near = Near(Way(hit), out wider); return new Dict { { "words", near }, { "wider", wider } }; }
  // The one enabled button with this name, and all that the rules want to know about it. With "press", it is pressed, without the mouse: only if it is still at its place, with the same
  // words around it (a countdown may go on), and if none of the files in "unless" is there, such as the stop file.
  static object Button(IntPtr h, string side, Dict q) {
    string name = Plain(Program.S(q, "name")); var area = Win.Frame(h); AutomationElement root = Program.B(q, "web") ? Page(h) : From(h), hit = null; if (root == null || name == "") return Error("none"); int found = 0, asked = 0; var at = System.Windows.Rect.Empty;
    List<AutomationElement> all; using (Ask(false).Activate()) all = root.FindAll(TreeScope.Descendants, BUTTONS).Cast<AutomationElement>().ToList();
    foreach (var e in all) try {
      var r = e.Cached.BoundingRectangle; if (!Seen(r) || e.Cached.IsOffscreen || !area.Contains((int)(r.X + r.Width / 2), (int)(r.Y + r.Height / 2)) || !Side(h, side, r.X + r.Width / 2)) continue;
      string n = Name(e); if (n == "") n = Clean(e.Cached.HelpText); if (n == "" && asked++ < 60) n = string.Join(" ", Texts(e, 6)); if (Plain(n) != name || hit != null && at.Contains(r)) continue;   // the last: a button inside of a link is the same one
      hit = e; at = r; found++;
    } catch (ElementNotAvailableException) { }
    if (found != 1) return Error(found == 0 ? "none" : "several"); double x = at.X + at.Width / 2, y = at.Y + at.Height / 2; var way = Way(hit); string wider, near = Near(way, out wider);
    if (!Program.B(q, "press")) {
      var chain = new List<object>(); for (int i = 0; i < way.Count && i < 6; i++) { string k = Role(way[i]), n = Name(way[i]); if (i > 0 && !Press(k)) continue; if (n == "" && i == 0) n = Cut(string.Join(" ", Texts(hit, 6)), 200); chain.Add(new Dict { { "role", k }, { "name", n }, { "secure", false } }); }
      var d = Say(hit, Role(hit), (string)((Dict)chain[0])["name"]); About(d, h, way); d["chain"] = chain; d["around"] = near; d["wider"] = wider; return d;
    }
    if (Math.Abs(x - Convert.ToDouble(q["x"])) > 40 || Math.Abs(y - Convert.ToDouble(q["y"])) > 40 || Regex.Replace(near, @"\d+", "") != Regex.Replace(Program.S(q, "near"), @"\d+", "")) return Error("changed");
    return Presser.Start(h, hit.Cached.ControlType.Id, hit.Cached.Name, at, Program.S(q, "needs"), ((System.Collections.IEnumerable)q["unless"]).Cast<object>().Select(f => f.ToString()));
  }
}

// ---------------------------------------------------------------- pressing a button without the mouse, and without taking your keyboard

// .NET's own way to do this (InvokePattern) also brings the window to the front, in the middle of what you type somewhere else. The newer way of Windows can be told not to, but only
// by a program that hasn't asked that app for anything else before (tried on 29 December 2026, see test/watched.cs). So this program starts itself once more for each press. If the app
// doesn't answer before you have closed what the button opens, only that one waits.
[ComImport, Guid("E22AD333-B25F-460C-83D0-0581107395C9")] class Automation8 { }
[ComImport, Guid("352FFBA8-0973-437C-A61F-F64CAFD81DF9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ICondition { }
[ComImport, Guid("34723AFF-0C9D-49D0-9896-7AB52DF8CD8A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAutomation2 {   // _VtblGap: so many functions that aren't needed here
  void _VtblGap1_3(); IElement FromHandle(IntPtr h); void _VtblGap2_16(); ICondition Property(int id, [MarshalAs(UnmanagedType.Struct)] object value); void _VtblGap3_1(); ICondition And(ICondition a, ICondition b); void _VtblGap4_32(); [return: MarshalAs(UnmanagedType.Bool)] bool TakesFocus(); void TakeFocus([MarshalAs(UnmanagedType.Bool)] bool on);
}
[ComImport, Guid("D22108AA-8AC5-49A5-837B-37BBB3D7591E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IElement { void _VtblGap1_3(); IElements FindAll(int scope, ICondition c); void _VtblGap2_3(); [return: MarshalAs(UnmanagedType.Struct)] object Value(int id); void _VtblGap3_5(); [return: MarshalAs(UnmanagedType.IUnknown)] object Pattern(int id); }
[ComImport, Guid("14314595-B4BC-4055-95F2-58F2E42C9855"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IElements { int Length(); IElement At(int i); }
[ComImport, Guid("FB377FBE-8EA6-46D5-9C73-6499642D3059"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IInvoke { void Do(); }
[ComImport, Guid("94CF8058-9B8D-4AB9-8BFD-4CD0A33C8C70"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IToggle { void Do(); }
[ComImport, Guid("A8EFA66A-0FDA-421A-9194-38021F3578EA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ISelect { void Do(); }

static class Presser {
  static readonly string[] SAID = { "press", "unsure", "changed", "several", "no press", "stopped" };
  static string Pack(string s) { return "=" + Convert.ToBase64String(Encoding.UTF8.GetBytes(s ?? "")); } static string Unpack(string s) { return Encoding.UTF8.GetString(Convert.FromBase64String(s.Substring(1))); }
  public static Dict Start(IntPtr h, int kind, string name, System.Windows.Rect at, string needs, IEnumerable<string> unless) {
    var a = new List<string> { "--press", h.ToInt64().ToString(), kind.ToString(), Pack(name) }; a.AddRange(new[] { at.X, at.Y, at.Width, at.Height }.Select(v => v.ToString(System.Globalization.CultureInfo.InvariantCulture))); a.Add(Pack(needs)); a.AddRange(unless.Select(Pack)); string said = "unsure";
    using (var p = Process.Start(new ProcessStartInfo(System.Reflection.Assembly.GetExecutingAssembly().Location, string.Join(" ", a)) { UseShellExecute = false, CreateNoWindow = true })) { if (p.WaitForExit(4000)) said = p.ExitCode >= 0 && p.ExitCode < SAID.Length ? SAID[p.ExitCode] : "changed"; else try { p.Kill(); } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { } }
    return said == "press" || said == "unsure" ? new Dict { { "done", said } } : Names.Error(said);   // unsure: nobody knows, so it counts as done. Never twice
  }
  public static int Run(string[] a) { sent = false; try { return Array.IndexOf(SAID, Press(new IntPtr(long.Parse(a[1])), int.Parse(a[2]), Unpack(a[3]), a.Skip(4).Take(4).Select(v => double.Parse(v, System.Globalization.CultureInfo.InvariantCulture)).ToArray(), Unpack(a[8]), a.Skip(9).Select(Unpack).ToList())); } catch { return sent ? 1 : 2; } }
  static bool sent;
  // The thing of this kind and name at this place in the window. Not if one of the files in "unless" is there, such as the stop file, or if the file with the orders is gone.
  static string Press(IntPtr h, int kind, string name, double[] at, string needs, List<string> unless) {
    var a = (IAutomation2)new Automation8(); a.TakeFocus(false); if (a.TakesFocus()) return "no press"; var all = a.FromHandle(h).FindAll(4, a.And(a.Property(30003, kind), a.Property(30005, name))); IElement hit = null;
    for (int i = 0; i < all.Length(); i++) { var e = all.At(i); var r = e.Value(30001) as double[]; if (r == null || r.Length < 4 || r.Zip(at, (x, y) => Math.Abs(x - y)).Sum() > 4) continue; if (hit != null) return "several"; hit = e; } if (hit == null) return "changed";
    object p; Action press; if ((p = hit.Pattern(10000)) != null) press = ((IInvoke)p).Do; else if ((p = hit.Pattern(10015)) != null) press = ((IToggle)p).Do; else if ((p = hit.Pattern(10010)) != null) press = ((ISelect)p).Do; else return "no press";
    if (unless.Any(File.Exists) || needs != "" && !File.Exists(needs)) return "stopped"; sent = true; press(); return "press";
  }
}

// ---------------------------------------------------------------- opening things

static class Opener {
  // The names in the Start menu, and what Windows calls them: programs and Store apps alike. Reading them takes 1 to 5 seconds. So it is done once in advance, and after
  // 10 minutes again, both in the background. Only for a name that isn't in the old list, a new one is waited for.
  static volatile List<string[]> start; static DateTime at; static Thread reading; static readonly object one = new object();
  public static void Read() {
    lock (one) { if (reading != null) return; reading = new Thread(delegate() {
      var l = new List<string[]>(); try { dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application")); foreach (dynamic i in shell.NameSpace("shell:AppsFolder").Items()) l.Add(new[] { (string)i.Name, (string)i.Path }); } catch { }
      lock (one) { if (l.Count > 0 || start == null) start = l; at = DateTime.Now; reading = null; }
    }) { IsBackground = true }; reading.SetApartmentState(ApartmentState.STA); reading.Start(); }
  }
  static List<string[]> Start(bool fresh = false) { if (fresh || start == null) { Read(); var t = reading; if (t != null) t.Join(8000); } else if ((DateTime.Now - at).TotalMinutes >= 10) Read(); return start ?? new List<string[]>(); }
  static string Plain(string s) { return Regex.Replace((s ?? "").ToLowerInvariant(), @"[^\p{L}\p{N}+#]+", " ").Trim(); }
  static bool Within(string a, string b) { return b != "" && (" " + a + " ").Contains(" " + b + " "); }
  static readonly Dictionary<string, string> ALSO = new Dictionary<string, string> { { "explorer", "file explorer" }, { "files", "file explorer" }, { "finder", "file explorer" }, { "terminal", "terminal" }, { "chrome", "google chrome" }, { "edge", "microsoft edge" }, { "system settings", "settings" }, { "vs code", "visual studio code" }, { "cmd", "command prompt" }, { "powershell", "windows powershell" } };
  public static string[] Find(string name) { return Find(name, false) ?? ((DateTime.Now - at).TotalSeconds > 20 ? Find(name, true) : null); }   // not there: perhaps it has just been installed
  // The one app with exactly this name, or with "Google" or "Microsoft" before it. Nothing if that isn't certain: then Claude has to find out what is meant
  public static string Exactly(string name) {
    string w = Plain(name), other; if (w == "") return ""; if (ALSO.TryGetValue(w, out other)) w = other; var all = Start().Select(i => i[0]).Where(n => Plain(n) == w).Distinct().ToList(); if (all.Count == 0) all = Start().Select(i => i[0]).Where(n => Plain(n) == "google " + w || Plain(n) == "microsoft " + w).Distinct().ToList();
    if (all.Count > 0) return all.Count == 1 ? all[0] : ""; var run = Win.List(false).Where(k => Plain(k.app) == w && Win.Class(k.h) != "Progman").Select(k => k.app).Distinct().ToList(); return run.Count == 1 ? run[0] : "";
  }
  // The names of all of them, and of what is open, for heard.js. It never waits: while the list is read for the first time, there is none yet
  public static string[] All() { if (start == null) { Read(); return null; } return Start().Select(i => i[0]).Concat(Win.List(false).Where(k => Win.Class(k.h) != "Progman").Select(k => k.app)).Where(n => !string.IsNullOrEmpty(n)).Distinct().ToArray(); }
  static string[] Find(string name, bool fresh) {
    string w = Plain(name), other; if (ALSO.TryGetValue(w, out other)) w = other; var all = Start(fresh).Where(i => !Regex.IsMatch(i[0], @"\b(uninstall|readme|help|website|documentation)\b", RegexOptions.IgnoreCase)).ToList();
    return all.FirstOrDefault(i => Plain(i[0]) == w) ?? all.Where(i => Within(Plain(i[0]), w)).OrderBy(i => i[0].Length).FirstOrDefault() ?? all.Where(i => Within(w, Plain(i[0]))).OrderByDescending(i => i[0].Length).FirstOrDefault();
  }
  public static Win Running(string name) {
    string w = Plain(name), other; if (ALSO.TryGetValue(w, out other)) w = other;
    var all = Win.List(false).Where(k => k.h != IntPtr.Zero && Win.Class(k.h) != "Progman" && Win.Class(k.h) != "WorkerW" && Win.Class(k.h) != "Shell_TrayWnd").ToList();
    return all.FirstOrDefault(k => Plain(k.app) == w) ?? all.FirstOrDefault(k => Within(Plain(k.app), w) || Within(w, Plain(k.app)));
  }
  public static Dict App(string name, bool front) {
    var run = Running(name); if (run != null) { if (front) Win.Front(run.h); return new Dict { { "done", "front" }, { "app", run.app } }; }
    var hit = Find(name); if (hit == null) return Names.Error("There is no app with that name in the Start menu.");
    Process.Start(new ProcessStartInfo("explorer.exe", "\"shell:AppsFolder\\" + hit[1] + "\"") { UseShellExecute = false }); return new Dict { { "done", "started" }, { "app", hit[0] } };
  }
  public static Dict Open(string what) { using (Process.Start(new ProcessStartInfo(what) { UseShellExecute = true })) { } return new Dict { { "done", true } }; }
  [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] static extern int AssocQueryString(int flags, int str, string assoc, string extra, StringBuilder o, ref int n);
  public static string For(string assoc) { var s = new StringBuilder(400); int n = 400; string exe = AssocQueryString(0, 2, assoc, null, s, ref n) == 0 ? Path.GetFileNameWithoutExtension(s.ToString()) : ""; n = 400; s = new StringBuilder(400); if (exe == "msedge") return "Microsoft Edge"; if (exe == "chrome") return "Google Chrome"; return AssocQueryString(0, 4, assoc, null, s, ref n) == 0 ? s.ToString() : exe; }
}

// ---------------------------------------------------------------- ending a program and all that it has started. taskkill does the same, but takes 0.2 to 1.3 seconds

static class End {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct ENTRY { public int size, usage, pid; public IntPtr heap; public int module, threads, parent, prio, flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string exe; }
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(int what, int pid);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32First(IntPtr s, ref ENTRY e);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32Next(IntPtr s, ref ENTRY e);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  public static bool Tree(int root) {                    // true: all of them are gone
    var parents = new Dictionary<int, int>(); IntPtr s = CreateToolhelp32Snapshot(2, 0); var e = new ENTRY { size = Marshal.SizeOf(typeof(ENTRY)) }; if (Process32First(s, ref e)) do parents[e.pid] = e.parent; while (Process32Next(s, ref e)); CloseHandle(s);
    var all = new List<Process>(); Action<int, DateTime> add = null; add = delegate(int pid, DateTime since) { try { var p = Process.GetProcessById(pid); if (p.StartTime < since) return; all.Add(p); foreach (var c in parents.Where(k => k.Value == pid && k.Key != pid).ToList()) add(c.Key, p.StartTime); } catch (ArgumentException) { } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { } };   // an old number may belong to somebody else by now: a child is never older than its parent
    add(root, DateTime.MinValue); foreach (var p in all) try { p.Kill(); } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { } bool gone = true; foreach (var p in all) { try { gone &= p.WaitForExit(1000); } catch (System.ComponentModel.Win32Exception) { gone = false; } p.Dispose(); } return gone;
  }
}

// ---------------------------------------------------------------- what the computer does or knows by itself, for instant.js

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class AudioDevices { }
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioDevices { void A(); [PreserveSig] int Default(int flow, int role, out IAudioDevice d); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioDevice { [PreserveSig] int Activate(ref Guid id, int context, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IAudioVolume { void A(); void B(); void C(); void D(); [PreserveSig] int Set(float v, ref Guid by); void F(); [PreserveSig] int Get(out float v); void H(); void I(); void J(); void K(); [PreserveSig] int SetMute(int on, ref Guid by); [PreserveSig] int GetMute(out int on); }

static class Own {
  public static Dict Volume(string how, int by) {        // "+", "-", "=", "mute", "unmute", or "" for how it is
    IAudioDevice d; object o; var id = typeof(IAudioVolume).GUID; if (((IAudioDevices)new AudioDevices()).Default(0, 1, out d) != 0 || d.Activate(ref id, 23, IntPtr.Zero, out o) != 0) return Names.Error("There are no loudspeakers."); var v = (IAudioVolume)o; var me = Guid.Empty; float now; int off; v.Get(out now); int n = (int)Math.Round(now * 100);
    if (how == "mute" || how == "unmute") v.SetMute(how == "mute" ? 1 : 0, ref me); else if (how != "") { n = Math.Max(0, Math.Min(100, how == "+" ? n + by : how == "-" ? n - by : by)); v.Set(n / 100f, ref me); if (how != "-" && n > 0) v.SetMute(0, ref me); }
    v.Get(out now); v.GetMute(out off); return new Dict { { "level", (int)Math.Round(now * 100) }, { "muted", off != 0 } };
  }
  public static Dict Media(string what) {               // whatever is playing just now, in any app. If nothing is, or it already does that, Claude has to look what is meant
    var s = Eyes.Wait(Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager.RequestAsync()).GetCurrentSession(); if (s == null) return Names.Error("nothing is playing"); bool on = s.GetPlaybackInfo().PlaybackStatus == Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
    if (what == "pause" ? !on : what == "play" ? on : false) return Names.Error("it already does that"); bool done = Eyes.Wait(what == "pause" ? s.TryPauseAsync() : what == "play" ? s.TryPlayAsync() : what == "next" ? s.TrySkipNextAsync() : s.TrySkipPreviousAsync()); return done ? new Dict { { "done", true } } : Names.Error("the app didn't do it");
  }
  public static Dict Fact(string about) {
    string said = "";
    if (about == "battery") {
      var p = System.Windows.Forms.SystemInformation.PowerStatus; int n = (int)Math.Round(p.BatteryLifePercent * 100); if ((p.BatteryChargeStatus & System.Windows.Forms.BatteryChargeStatus.NoSystemBattery) != 0 || n > 100) return Names.Error("no battery"); bool plugged = p.PowerLineStatus == System.Windows.Forms.PowerLineStatus.Online; int left = p.BatteryLifeRemaining / 60;
      said = "Your battery is at " + n + " percent" + (plugged ? (p.BatteryChargeStatus & System.Windows.Forms.BatteryChargeStatus.Charging) != 0 ? ", and it is charging" : ", plugged in" : left >= 60 ? ". That is enough for about " + left / 60 + (left / 60 == 1 ? " hour" : " hours") : left > 0 ? ". That is enough for about " + left + " minutes" : "");
    } else if (about == "storage") { var d = new DriveInfo(Path.GetPathRoot(Environment.SystemDirectory)); said = "You have " + d.AvailableFreeSpace / 1073741824 + " of " + d.TotalSize / 1073741824 + " gigabytes free"; }   // as File Explorer counts them
    else if (about == "wifi") {
      var w = System.Net.NetworkInformation.NetworkInterface.GetAllNetworkInterfaces().Where(i => i.NetworkInterfaceType == System.Net.NetworkInformation.NetworkInterfaceType.Wireless80211 && !Regex.IsMatch(i.Description, "Virtual|Direct")).ToList(); bool on = w.Any(i => i.OperationalStatus == System.Net.NetworkInformation.OperationalStatus.Up), net = false; try { dynamic m = Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("DCB00C01-570F-4A9B-8D69-199FDBA5723B"))); net = m.IsConnectedToInternet; } catch { return Names.Error("unknown"); }
      said = on ? net ? "Wi-Fi is on, and you are online" : "You are connected to Wi-Fi, but there is no internet" : net ? "You aren't connected to Wi-Fi, but you are online another way" : "You aren't connected to Wi-Fi, and there is no internet";
    }
    return said == "" ? Names.Error("unknown") : new Dict { { "said", said } };
  }
}

// ---------------------------------------------------------------- the pipe

static class Program {
  static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 50 };
  public static int I(Dict d, string k) { return Convert.ToInt32(d[k]); }
  public static string S(Dict d, string k) { object v; return d.TryGetValue(k, out v) && v != null ? v.ToString() : ""; }
  public static bool B(Dict d, string k) { object v; return d.TryGetValue(k, out v) && v is bool && (bool)v; }
  public static Func<Dict, object> Else = Do;          // a test puts a pretend computer here
  static bool Pushed(Dict q) { object o; if (!q.TryGetValue("from", out o)) return false; var f = ((System.Collections.IEnumerable)o).Cast<object>().Select(Convert.ToInt32).ToArray(); Native.POINT p; return Native.GetCursorPos(out p) && Math.Abs(p.X - f[0]) + Math.Abs(p.Y - f[1]) > 4; }
  static object Do(Dict q) {
    switch (S(q, "do")) {
      case "state": return Hands.State();
      case "screen": { var m = Eyes.Main; return new Dict { { "w", m.Width }, { "h", m.Height } }; }
      case "windows": return new Dict { { "windows", Win.List(B(q, "all")).Select(w => w.Say()).ToList() } };
      case "under": { var h = Native.GetAncestor(Native.WindowFromPoint(new Native.POINT { X = I(q, "x"), Y = I(q, "y") }), 2); return h == IntPtr.Zero ? Names.Error("nothing") : Win.Of(h).Say(); }
      case "front": { var h = Native.GetForegroundWindow(); return h == IntPtr.Zero ? Names.Error("nothing") : Win.Of(h).Say(); }
      // from: only if the pointer is still where it was put. If you have moved it meanwhile, nothing is done, and a button that is down is let go where you are
      case "move": if (Pushed(q)) return new Dict { { "pushed", true } }; Hands.Move(I(q, "x"), I(q, "y")); return Done();
      case "button": if (Pushed(q)) { if (!B(q, "down")) { Native.POINT p; Native.GetCursorPos(out p); Hands.Button(S(q, "which"), false, p.X, p.Y); } return new Dict { { "pushed", true } }; } Hands.Button(S(q, "which"), B(q, "down"), I(q, "x"), I(q, "y")); return Done();
      case "wheel": Hands.Wheel(I(q, "dx"), I(q, "dy")); return Done();
      case "key": Hands.Key(I(q, "vk"), B(q, "down"), false); return Done();
      case "type": Hands.Type(S(q, "text")); return Done();
      case "look": return Eyes.Glance(B(q, "pointer"));
      case "picture": { object r; q.TryGetValue("region", out r); return Eyes.Picture(S(q, "id"), r == null ? null : ((System.Collections.IEnumerable)r).Cast<object>().Select(Convert.ToInt32).ToArray(), I(q, "w"), I(q, "h")); }
      case "ahead": return Eyes.Ahead(S(q, "id"), I(q, "w"), I(q, "h"));
      case "words": return Eyes.Words(S(q, "id"), I(q, "way"));
      case "colour": return new Dict { { "rgb", Eyes.Colour(I(q, "x"), I(q, "y")) } };
      case "names": return Names.Answer(((System.Collections.IEnumerable)q["args"]).Cast<object>().Select(x => x.ToString()).ToArray());
      case "watched": {                                 // an app that never answers must not hold this up for ever. If this is the helper that only looks, another one takes its place (server.js)
        object said = null; var t = new Thread(delegate() { try { said = Names.Watched(q); } catch (Exception e) { said = Names.Error(e); } }) { IsBackground = true }; t.Start(); if (t.Join(8000)) return said;
        if (only_looks) new Thread(delegate() { Thread.Sleep(200); Environment.Exit(2); }) { IsBackground = true }.Start(); return Names.Error("too slow");
      }
      case "around": return Names.Around(I(q, "x"), I(q, "y"));
      case "lend": return new Dict { { "said", Lender.Lend(S(q, "text")) } };
      case "ours": return new Dict { { "said", Lender.Ours() } };
      case "back": return new Dict { { "said", Lender.Back(I(q, "wait")) } };
      case "open_app": return Opener.App(S(q, "name"), !B(q, "behind"));
      case "find_app": { var f = Opener.Find(S(q, "name")); var r = Opener.Running(S(q, "name")); return new Dict { { "installed", f != null || r != null }, { "running", r != null } }; }
      case "end": return End.Tree(I(q, "pid")) ? Done() : Names.Error("it didn't end");
      case "app_names": return new Dict { { "apps", Opener.All() } };
      case "which_app": return new Dict { { "app", Opener.Exactly(S(q, "name")) } };
      case "volume": return Own.Volume(S(q, "how"), I(q, "by"));
      case "media": return Own.Media(S(q, "what"));
      case "fact": return Own.Fact(S(q, "about"));
      case "open": return Opener.Open(S(q, "what"));
      case "opens": return new Dict { { "app", Opener.For(S(q, "what")) } };
      case "folder": return new Dict { { "path", Folder(S(q, "name")) } };
      case "stop_file": Esc.StopFile = S(q, "path"); return Done();
      case "ping": return Done();
      default: return Names.Error("unknown");
    }
  }
  static string Folder(string n) {
    switch (n) { case "Desktop": return Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory); case "Documents": return Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments); case "Pictures": return Environment.GetFolderPath(Environment.SpecialFolder.MyPictures); case "Music": return Environment.GetFolderPath(Environment.SpecialFolder.MyMusic); case "Videos": return Environment.GetFolderPath(Environment.SpecialFolder.MyVideos); }
    return "";
  }
  static bool only_looks;
  static Dict Done() { return new Dict { { "done", true } }; }
  static int Main(string[] a) {
    Native.SetProcessDpiAwarenessContext(new IntPtr(-4)); if (a[0] == "--press") return Presser.Run(a); System.Threading.Thread.CurrentThread.CurrentCulture = System.Globalization.CultureInfo.InvariantCulture;   // real pixels, on every screen
    if (a.Length > 1) { int pid = int.Parse(a[1]); new Thread(delegate() { try { Process.GetProcessById(pid).WaitForExit(); } catch { } Environment.Exit(0); }) { IsBackground = true }.Start(); }
    only_looks = a.Length > 2;                         // for what goes on after a task, see watching.js: it needs no keys, no clipboard and no list of apps
    if (!only_looks) { Lender.Start(); new Thread(Esc.Watch) { IsBackground = true }.Start(); }
    var only = new PipeSecurity(); only.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, AccessControlType.Allow));
    if (!only_looks) Opener.Read();
    for (int i = 0; i < 4; i++) { var t = new Thread(delegate() { Serve(a[0], only); }); t.IsBackground = i > 0; t.Start(); }   // the launcher and the tools may ask at the same time
    return 0;
  }
  public static readonly object turn = new object();
  [DllImport("kernel32.dll")] static extern bool PeekNamedPipe(IntPtr pipe, IntPtr to, uint size, IntPtr read, IntPtr there, IntPtr left);
  public static void Serve(string name, PipeSecurity only) {
    System.Threading.Thread.CurrentThread.CurrentCulture = System.Globalization.CultureInfo.InvariantCulture;
    for (;;) using (var pipe = new NamedPipeServerStream(name, PipeDirection.InOut, 4, PipeTransmissionMode.Byte, PipeOptions.None, 65536, 65536, only)) {
      try {
        pipe.WaitForConnection(); var r = new StreamReader(pipe, new UTF8Encoding(false)); string line;
        while ((line = r.ReadLine()) != null) {
          object said; try {
            Dict q; lock (turn) q = json.Deserialize<Dict>(line);
            if (S(q, "do") == "watch") said = Spot.Answer(q, delegate { return !PeekNamedPipe(pipe.SafePipeHandle.DangerousGetHandle(), IntPtr.Zero, 0, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero); });   // may take a minute, and the others need their answers
            else lock (turn) said = Else(q);
          } catch (Exception e) { said = Names.Error(e); }
          var b = Encoding.UTF8.GetBytes(json.Serialize(said) + "\n"); pipe.Write(b, 0, b.Length); pipe.Flush();
        }
      } catch (IOException) { }
    }
  }
}
