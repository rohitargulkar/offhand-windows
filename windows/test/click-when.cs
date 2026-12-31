// For click-when-test.js: the watching part of helper.cs, with a picture in memory for a screen, and a pretend mouse. Nothing here touches the real ones.
//   without arguments: checks. With PIPE PID: a pretend computer that is asked over a real pipe. On its screen is a game: a click makes it red, then it turns green, and the
//   click on green is measured.
using System; using System.Collections.Generic; using System.Diagnostics; using System.Drawing; using System.IO; using System.IO.Pipes; using System.Linq; using System.Runtime.InteropServices; using System.Security.AccessControl; using System.Security.Principal; using System.Threading;
using Dict = System.Collections.Generic.Dictionary<string, object>;

class Paper {                                          // a picture in memory. left, top: where its corner is, as for a second screen on the left
  [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32.dll")] static extern IntPtr CreateDIBSection(IntPtr dc, byte[] i, uint use, out IntPtr bits, IntPtr file, uint at);
  [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
  [DllImport("gdi32.dll")] static extern bool SetViewportOrgEx(IntPtr dc, int x, int y, IntPtr old);
  public readonly IntPtr dc, bits; readonly int w, left, top;
  public Paper(int w, int h, int left, int top) {
    this.w = w; this.left = left; this.top = top; var i = new byte[44]; BitConverter.GetBytes(40).CopyTo(i, 0); BitConverter.GetBytes(w).CopyTo(i, 4); BitConverter.GetBytes(-h).CopyTo(i, 8); i[12] = 1; i[14] = 32;
    dc = CreateCompatibleDC(IntPtr.Zero); SelectObject(dc, CreateDIBSection(dc, i, 0, out bits, IntPtr.Zero, 0)); SetViewportOrgEx(dc, -left, -top, IntPtr.Zero);
  }
  public void Dot(int x, int y, int rgb) { Marshal.WriteInt32(bits, ((y - top) * w + x - left) * 4, rgb); }
  public void Fill(int rgb, Rectangle r) { var row = Enumerable.Repeat(rgb, r.Width).ToArray(); for (int y = r.Top; y < r.Bottom; y++) Marshal.Copy(row, 0, new IntPtr(bits.ToInt64() + ((y - top) * w + r.X - left) * 4L), r.Width); }
}

static class Test {
  static int bad; static void Check(string name, bool good, object what) { Console.WriteLine((good ? "ok    " : "FAIL  ") + name + (good ? "" : "\n        " + what)); if (!good) bad++; }
  const int RED = 0xCE2636, GREEN = 0x4BDB6A, BLUE = 0x2B87D1;   // about those of the reaction test on Human Benchmark
  static int Main(string[] a) { if (a.Length > 1) { Serve(a[0], int.Parse(a[1])); return 0; } Checks(); return bad > 0 ? 1 : 0; }

  static void Checks() {
    var names = new Dictionary<int, string> { { RED, "red" }, { GREEN, "green" }, { BLUE, "blue" }, { 0xFF8800, "orange" }, { 0xFFD91E, "yellow" }, { 0x8E44CC, "purple" }, { 0xFF5FA8, "pink" }, { 0xFFFFFF, "white" }, { 0x101010, "black" }, { 0x808080, "grey" }, { 0x0F7B0F, "green" }, { 0xC42B1C, "red" }, { 0x0067C0, "blue" } };
    foreach (var n in names) Check("the name of #" + n.Key.ToString("X6") + " is " + n.Value, Spot.Colour(n.Key) == n.Value, Spot.Colour(n.Key));

    // Each dot of the picture has a colour of its own, which says where it is. So one that is read at the wrong place can't go unnoticed
    var main = new Rectangle(0, 0, 1920, 1200); var paper = new Paper(1920, 1200, 0, 0); for (int y = 0; y < 1200; y++) for (int x = 0; x < 1920; x++) paper.Dot(x, y, y << 12 | x);
    foreach (var k in new[] { 1.0, 1.25, 1.5, 2.0 }) {
      var d = Spot.Dots(960, 600, k, main); using (var p = new Spot.Piece(paper.dc, d)) { var c = p.Look(); Check("at " + k * 100 + " %, it reads the 24 dots around the place", c.Length == 24 && c.Select((v, i) => v == (d[i].Y << 12 | d[i].X)).All(v => v), string.Join(" ", c.Take(4))); }
      Check("  and they are " + 40 * k + " x " + 24 * k + " pixels wide", d.Max(p => p.X) - d.Min(p => p.X) == 40 * k && Math.Abs(d.Max(p => p.Y) - d.Min(p => p.Y) - 24 * k) < 2, d.Max(p => p.X) - d.Min(p => p.X));
    }
    var edge = Spot.Dots(1919, 1, 1.25, main); using (var p = new Spot.Piece(paper.dc, edge)) { var c = p.Look(); Check("at the edge, no dot is outside of the screen", edge.All(q => main.Contains(q)) && c.Select((v, i) => v == (edge[i].Y << 12 | edge[i].X)).All(v => v), string.Join(" ", edge)); }
    var second = new Rectangle(-1280, -200, 1280, 1024); var left = new Paper(1280, 1024, -1280, -200); for (int y = 0; y < 1024; y++) for (int x = 0; x < 1280; x++) left.Dot(x - 1280, y - 200, y << 12 | x);
    var there = Spot.Dots(-700, -150, 1, second); using (var p = new Spot.Piece(left.dc, there)) { var c = p.Look(); Check("a second screen to the left and higher up has negative positions", c.Select((v, i) => v == (there[i].Y + 200 << 12 | there[i].X + 1280)).All(v => v), string.Join(" ", c.Take(4))); }

    var whole = new int[24]; Func<int, int, int, int[]> mix = (n, one, other) => Enumerable.Range(0, 24).Select(i => i < n ? one : other).ToArray();
    Check("11 dots of 24 are enough, 10 aren't", Spot.Fits(whole, mix(11, GREEN, 0xFFFFFF), "green") && !Spot.Fits(whole, mix(10, GREEN, 0xFFFFFF), "green"), ""); Check("another colour isn't", !Spot.Fits(whole, mix(24, RED, 0), "green"), "");
    Check("a change is a change of any colour, but not a slight one", Spot.Fits(mix(24, RED, 0), mix(24, GREEN, 0), "change") && Spot.Fits(mix(24, 0x202020, 0), mix(24, 0x202060, 0), "change") && !Spot.Fits(mix(24, 0x202020, 0), mix(24, 0x404040, 0), "change"), "");

    // The waiting: with colours that change after a while
    var known = new Names.Read { h = new IntPtr(7), of = "Game|https://a.b|1.2", words = "Click when it is green", at = 1000 }; Func<int, string, int, string> recent = (h, of, now) => Names.Recent(known, new IntPtr(h), of, now);
    Check("the words that were read ahead count for the same window and page", recent(7, known.of, 1300) == known.words, recent(7, known.of, 1300)); Check("but not for another window, title, page or dialog, and not for long", recent(8, known.of, 1300) == null && recent(7, "Delete?|https://a.b|1.2", 1300) == null && recent(7, "Game|https://a.b|1.3", 1300) == null && recent(7, known.of, 90000) == null && Names.Recent(null, known.h, known.of, 1300) == null, "");
    int looks; double saw; Func<int, int, Func<int[]>> turns = (after, to) => { var t0 = Stopwatch.StartNew(); return () => mix(24, t0.ElapsedMilliseconds < after ? RED : to, 0); }; Func<string> no = () => ""; Stopwatch t;
    t = Stopwatch.StartNew(); string r = Spot.Watch(turns(150, GREEN), no, "green", 3000, t, out looks, out saw); Check("it sees that it is green: after " + Math.Round(saw - 150, 1) + " ms", r == "seen" && saw >= 149 && saw < 200, r + saw);
    t = Stopwatch.StartNew(); r = Spot.Watch(turns(100, BLUE), no, "change", 3000, t, out looks, out saw); Check("or that it has changed", r == "seen" && saw >= 99 && saw < 160, r + saw);
    t = Stopwatch.StartNew(); r = Spot.Watch(turns(0, GREEN), no, "green", 3000, t, out looks, out saw); Check("what is green already counts at once", r == "seen" && looks == 1, r + looks);
    t = Stopwatch.StartNew(); r = Spot.Watch(turns(9999, GREEN), no, "green", 200, t, out looks, out saw); Check("its time limit ends it", r == "late" && t.ElapsedMilliseconds < 300, r + t.ElapsedMilliseconds);
    t = Stopwatch.StartNew(); r = Spot.Watch(turns(9999, GREEN), () => t.ElapsedMilliseconds > 100 ? "stop" : "", "green", 3000, t, out looks, out saw); Check("a stop ends it, after " + (t.ElapsedMilliseconds - 100) + " ms", r == "stop" && t.ElapsedMilliseconds < 200, r + t.ElapsedMilliseconds);
    r = Spot.Watch(() => null, no, "green", 3000, t, out looks, out saw); Check("and so does a screen that can't be seen", r == "dark", r);

    var at = new Point(500, 400); Func<int, int, int, bool, string> hand = (x, y, after, held) => Spot.Hand(at, new Point(x, y), Point.Empty, true, after, held);
    Check("the pointer on its place is no reason to end", hand(500, 400, -20, false) == "" && hand(502, 401, 200, false) == "", ""); Check("your mouse is", hand(503, 402, 0, false) == "user", hand(503, 402, 0, false)); Check("and your keyboard", hand(500, 400, 400, false) == "user" && hand(500, 400, 0, true) == "user", "");
    Check("the corner is the stop", hand(1, 2, 0, false) == "corner" && hand(3, 1, 0, false) == "user", hand(1, 2, 0, false)); Check("also on a second screen", Spot.Hand(at, new Point(-1279, -199), second.Location, true, 0, false) == "corner", ""); Check("without sharing, only the pointer and a key that is held down count", Spot.Hand(at, at, Point.Empty, false, 9999, false) == "" && Spot.Hand(at, at, Point.Empty, false, 0, true) == "user" && Spot.Hand(at, new Point(900, 400), Point.Empty, false, 0, false) == "user", "");

    Unseen();
    using (var p = new Spot.Piece(paper.dc, Spot.Dots(960, 600, 1.25, main))) { t = Stopwatch.StartNew(); for (int i = 0; i < 20000; i++) Spot.Fits(whole, p.Look(), "green"); Console.WriteLine("measured: copying the piece and comparing it takes " + Math.Round(t.Elapsed.TotalMilliseconds / 20, 1) + " microseconds, from a picture in memory. From the real screen, copying takes longer"); }
  }

  // What is a thing in? Asked of Windows itself, for a window that is made and never shown
  static void Unseen() {
    var made = new ManualResetEvent(false); System.Windows.Forms.Form f = null; var hs = new List<IntPtr>(); System.Windows.Forms.Control last = null, box = null;
    var ui = new Thread(delegate() {
      f = new System.Windows.Forms.Form { Text = "Never shown", ShowInTaskbar = false }; System.Windows.Forms.Control into = f; hs.Add(f.Handle);
      for (int i = 0; i < 9; i++) { var p = new System.Windows.Forms.Panel { AccessibleName = "Layer " + i, Size = new Size(300 - i * 10, 300 - i * 10) }; into.Controls.Add(p); hs.Add(p.Handle); into = p; }
      last = new System.Windows.Forms.Button { Text = "Wait", Size = new Size(80, 30) }; into.Controls.Add(last); box = new System.Windows.Forms.TextBox { Text = "https://a.b/c", AccessibleName = "Address" }; into.Controls.Add(box); hs.Add(last.Handle); hs.Add(box.Handle); made.Set(); System.Windows.Forms.Application.Run();
    }) { IsBackground = true }; ui.SetApartmentState(ApartmentState.STA); ui.Start(); made.WaitOne();
    Func<IntPtr, System.Windows.Automation.AutomationElement> at = delegate(IntPtr h) { using (Names.AskWho().Activate()) return System.Windows.Automation.AutomationElement.FromHandle(h); };
    var before = Names.Way(at(last.Handle)); Check("a button in nine layers: all of them, up to the window", before.Count == 11 && before[0].Cached.Name == "Wait" && before[10].Cached.Name == "Never shown", string.Join(" < ", before.Select(e => e.Cached.Name)));
    Check("each has a number of its own", before.Select(Names.Who).Where(s => s != "").Distinct().Count() == 11, string.Join(" ", before.Select(Names.Who)));
    f.Invoke(new Action(delegate { last.Text = "Delete everything"; })); var t = Stopwatch.StartNew(); for (int i = 0; i < 20; i++) Names.Way(at(last.Handle)); double all = t.Elapsed.TotalMilliseconds / 20; t.Restart(); for (int i = 0; i < 20; i++) Names.Way(at(last.Handle), before); double some = t.Elapsed.TotalMilliseconds / 20;
    var now = Names.Way(at(last.Handle), before); Check("with what is known from before, it is the same way", now.Count == 11 && now.Skip(1).Select(e => e.Cached.Name).SequenceEqual(before.Skip(1).Select(e => e.Cached.Name)), string.Join(" < ", now.Select(e => e.Cached.Name))); Check("but the name of the button is the one of this moment", now[0].Cached.Name == "Delete everything", now[0].Cached.Name);
    Check("and it takes less time", some < all, some + " " + all); Console.WriteLine("measured: all layers " + Math.Round(all, 2) + " ms, with what is known " + Math.Round(some, 2) + " ms. A page in a browser has more layers, and answers more slowly");
    var d = new Dict(); Names.Address(d, at(box.Handle)); Check("name and address with one question", (string)d["url"] == "https://a.b/c" && ((string)d["page"]).EndsWith("https://a.b/c"), d["page"] + " | " + d["url"]); f.Invoke(new Action(delegate { box.Text = "https://pay.b/now"; })); Names.Address(d, at(box.Handle)); Check("the address is the one of this moment, too", (string)d["url"] == "https://pay.b/now", d["url"]);
    f.Invoke(new Action(delegate { System.Windows.Forms.Application.ExitThread(); }));
  }

  // ---- the pretend computer
  static readonly Paper screen = new Paper(1920, 1200, 0, 0); static readonly Rectangle GAME = new Rectangle(400, 300, 1000, 600); static readonly Stopwatch clock = Stopwatch.StartNew();
  static int x = 50, y = 700, colour = BLUE, wait = 300, front = 42, slow, game, asked, reads; static bool paying; static uint input = (uint)Environment.TickCount - 60000; static bool held; static string name = "Game"; static double green; static readonly List<object> times = new List<object>(), did = new List<object>();
  static void Paint(int c) { colour = c; if (c == GREEN) green = clock.Elapsed.TotalMilliseconds; screen.Fill(c, GAME); }
  static void Later(int ms, Action what) { int mine = game; new Thread(delegate() { Thread.Sleep(ms); if (mine == game) what(); }) { IsBackground = true }.Start(); }   // not in the next game any more
  static void Yours(int nx, int ny) { x = nx; y = ny; input = (uint)Environment.TickCount; }
  static Dict Window() { return new Dict { { "app", "Google Chrome" }, { "pid", front }, { "title", "Human Benchmark" }, { "id", 7 }, { "at", new[] { 0, 0, 1920, 1200 } }, { "min", false } }; }
  static object At(int px, int py, string how) {
    if (slow > 0) Thread.Sleep(slow); reads++; string role = "AXButton", its = name; int row = boxes.FindIndex(b => Rectangle.Inflate(b, 6, 6).Contains(px, py));
    if (mode == "aim") { role = "AXGroup"; its = name == "Game" ? "" : name; } else if (row >= 0) { role = row == other ? "AXLink" : "AXCheckBox"; its = row == deletes ? "Delete everything" : "Item " + (row + 1); }
    return new Dict { { "recent", how == "recent" }, { "chain", new[] { new Dict { { "role", role }, { "name", its } } } }, { "pid", front }, { "window", "Human Benchmark" }, { "words", how != "recent" && paying ? "Checkout | Total due $240" : "The sale begins soon" } };
  }
  static int Number(Dict q, int i) { return (int)double.Parse(((System.Collections.IEnumerable)q["args"]).Cast<object>().ElementAt(i).ToString(), System.Globalization.CultureInfo.InvariantCulture); }
  // ---- a target game like the aim trainer: rings with the ground between them. After a hit, the next one is somewhere else at once
  static string mode = ""; static readonly List<Rectangle> boxes = new List<Rectangle>(); static readonly List<bool> ticked = new List<bool>(); static int deletes = -1, other = -1, radius = 50, left, missed; static Point goal; static bool stuck, decoys, hover; static int last = -1; static Random chance = new Random(7);
  static void Rings(Point c, int r, int light) { for (int j = -r; j <= r; j++) for (int i = -r; i <= r; i++) { double d = Math.Sqrt(i * i + j * j) / r; if (d <= 1 && (int)(d * 5) % 2 == 0) screen.Dot(c.X + i, c.Y + j, light); } }
  static void Next() {
    screen.Fill(BLUE, GAME); if (decoys) { Rings(new Point(520, 420), radius, 0xE0B040); Rings(new Point(1280, 420), radius / 2, 0xDCEBF8); } if (left <= 0) return; var was = goal;
    do goal = new Point(chance.Next(GAME.Left + radius + 3, GAME.Right - radius - 3), chance.Next(GAME.Top + radius + 3, GAME.Bottom - radius - 3)); while (Math.Abs(goal.X - was.X) + Math.Abs(goal.Y - was.Y) < 2 * radius || decoys && goal.Y < 560); Rings(goal, radius, 0xDCEBF8); green = clock.Elapsed.TotalMilliseconds;
  }
  static void Box(int i) {
    var b = boxes[i]; screen.Fill(0xFFFFFF, Rectangle.Inflate(b, 4, 4)); screen.Fill(ticked[i] ? 0x0067C0 : 0x707070, b); if (!ticked[i]) screen.Fill(0xFFFFFF, Rectangle.Inflate(b, -2, -2)); else for (int k = 0; k < 9; k++) screen.Fill(0xFFFFFF, new Rectangle(b.X + 6 + k, b.Y + 14 - Math.Abs(k - 3), 2, 2));
  }
  static void Begin(string what, Dict q) {
    mode = what; boxes.Clear(); ticked.Clear(); missed = 0; deletes = q.ContainsKey("bad") ? Program.I(q, "bad") : -1; other = q.ContainsKey("other") ? Program.I(q, "other") : -1; stuck = Program.B(q, "stuck"); decoys = Program.B(q, "decoys"); radius = q.ContainsKey("radius") ? Program.I(q, "radius") : 50; left = q.ContainsKey("left") ? Program.I(q, "left") : 30; goal = new Point(0, 0);
    hover = Program.B(q, "hover"); last = -1; if (mode == "aim") Next(); if (mode != "boxes") return; screen.Fill(0xFFFFFF, GAME);
    for (int i = 0; i < 8; i++) { boxes.Add(new Rectangle(440, 330 + i * 64, 22, 22)); ticked.Add(false); Box(i); for (int k = 0, at = 474; k < 12 + i; k++) { int w = 3 + chance.Next(7); screen.Fill(0x202020, new Rectangle(at, 334 + i * 64 + chance.Next(4), w, 8 + chance.Next(8))); at += w + 3; } }
  }
  static void Hit() {
    if (mode == "aim") { if (Math.Sqrt((x - goal.X) * (x - goal.X) + (y - goal.Y) * (y - goal.Y)) > radius) { missed++; return; } times.Add(Math.Round(clock.Elapsed.TotalMilliseconds - green, 1)); left--; Next(); }
    else { int i = boxes.FindIndex(b => b.Contains(x, y)); if (i < 0) missed++; else if (!stuck) { ticked[i] = !ticked[i]; Box(i); } }
  }
  static object Do(Dict q) {
    switch (Program.S(q, "do")) {
      case "screen": return new Dict { { "w", 1920 }, { "h", 1200 } }; case "front": case "under": return Window(); case "windows": return new Dict { { "windows", new[] { Window() } } };
      case "state": return State(); case "look": return new Dict { { "id", "look-1" }, { "look", Enumerable.Repeat(100, 2432).ToArray() } }; case "picture": return new Dict { { "data", "AAAA" } };
      case "names": return ((System.Collections.IEnumerable)q["args"]).Cast<object>().First().ToString() == "at" ? At(Number(q, 2), Number(q, 3), "") : new Dict { { "role", "AXWebArea" }, { "name", "" }, { "window", "Human Benchmark" }, { "x", 5 }, { "y", 5 } };
      case "move": case "button": if (hover) { int i = boxes.FindIndex(b => b.Contains(Program.I(q, "x"), Program.I(q, "y"))); if (i != last) { if (last >= 0) Box(last); if (i >= 0) screen.Fill(0x0B5ED7, boxes[i]); last = i; } } if (q.ContainsKey("from")) { var f = ((System.Collections.IEnumerable)q["from"]).Cast<object>().Select(Convert.ToInt32).ToArray(); if (Math.Abs(x - f[0]) + Math.Abs(y - f[1]) > 4) return new Dict { { "pushed", true } }; } if (Program.S(q, "do") == "button") goto case "press"; x = Program.I(q, "x"); y = Program.I(q, "y"); Own(); return new Dict();
      case "press":
        x = Program.I(q, "x"); y = Program.I(q, "y"); Own(); if (!Program.B(q, "down")) return new Dict(); if (mode != "") { did.Add(x + "," + y); Hit(); return new Dict(); } did.Add(x + "," + y + (colour == GREEN ? " green" : colour == RED ? " red" : " blue"));
        if (colour == GREEN) { times.Add(Math.Round(clock.Elapsed.TotalMilliseconds - green, 1)); Paint(BLUE); } else if (colour == BLUE) { Paint(RED); Later(wait, delegate { Paint(GREEN); }); } return new Dict();
      case "game": {                                    // for the test: how it begins, and what happens after a while
        game++; wait = q.ContainsKey("wait") ? Program.I(q, "wait") : 300; front = 42; slow = 0; held = false; name = "Game"; paying = false; times.Clear(); did.Clear(); x = 50; y = 700; input = (uint)Environment.TickCount - 60000; Paint(Program.S(q, "begin") == "red" ? RED : BLUE); Begin(Program.S(q, "mode"), q); if (q.ContainsKey("green")) Later(Program.I(q, "green"), delegate { Paint(GREEN); });
        string what = Program.S(q, "what"), file = Program.S(q, "file"); if (what != "") Later(Program.I(q, "after"), delegate {
          switch (what) { case "corner": Yours(0, 0); break; case "mouse": Yours(x + 40, y); break; case "key": Yours(x, y); break; case "held": held = true; break; case "file": File.AppendAllText(file, "x\n"); break; case "front": front = 99; break; case "slow": slow = 700; break; case "name": name = "Delete"; break; case "pay": name = "Continue"; paying = true; break; case "next": name = "Continue"; break; case "other": name = "Click!"; paying = true; break; } }); return new Dict(); }
      case "did": return new Dict { { "did", did.ToArray() }, { "times", times.ToArray() }, { "asked", asked }, { "reads", reads }, { "missed", missed }, { "goal", new[] { goal.X, goal.Y } }, { "ticked", ticked.ToArray() } };
      default: return Names.Error("the pretend computer doesn't know " + Program.S(q, "do"));
    }
  }
  static void Own() { Hands.LastOwn = input = (uint)Environment.TickCount; }
  static Dict State() { asked++; return new Dict { { "x", x }, { "y", y }, { "idle", (double)unchecked((uint)Environment.TickCount - input) / 1000 }, { "held", held ? new[] { 17 } : new int[0] } }; }
  static void Serve(string pipe, int pid) {
    Spot.Screen = delegate { return screen.dc; }; Spot.State = State; Spot.At = At; Spot.Window = delegate { return new IntPtr(front); }; Spot.Owner = delegate(IntPtr h) { return h.ToInt32(); }; Program.Else = Do; Paint(BLUE);
    var only = new PipeSecurity(); only.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, AccessControlType.Allow));
    for (int i = 0; i < 4; i++) new Thread(delegate() { Program.Serve(pipe, only); }) { IsBackground = true }.Start(); try { Process.GetProcessById(pid).WaitForExit(); } catch { }
  }
}
