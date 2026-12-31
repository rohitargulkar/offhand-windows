// A window to practise in. It writes down what arrives: every click with its place on the screen, and every key.   window.exe LOG
using System; using System.Drawing; using System.IO; using System.Runtime.InteropServices; using System.Windows.Forms;
class Practice : Form {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  static string log; static void Note(string s) { File.AppendAllText(log, s + "\n"); }
  Practice() {
    Text = "Offhand practice window"; StartPosition = FormStartPosition.Manual; Location = new Point(420, 220); ClientSize = new Size(900, 640); TopMost = true; BackColor = Color.White; Font = new Font("Segoe UI", 14);
    var big = new Label { Text = "Purple elephants dance", Font = new Font("Segoe UI", 26), AutoSize = true, Location = new Point(30, 20) }; Controls.Add(big);
    var name = new TextBox { AccessibleName = "Your name", Location = new Point(30, 110), Width = 380 }; Controls.Add(name);
    var secret = new TextBox { AccessibleName = "Password", UseSystemPasswordChar = true, Location = new Point(450, 110), Width = 380 }; Controls.Add(secret);
    var count = new Button { Text = "Count", Location = new Point(30, 180), Size = new Size(180, 60) }; int n = 0; var shown = new Label { Text = "Count: 0", Location = new Point(230, 195), AutoSize = true }; Controls.Add(shown);
    count.Click += delegate { n++; shown.Text = "Count: " + n; Note("count " + n); }; Controls.Add(count);
    var box = new CheckBox { Text = "Remember me", Location = new Point(450, 190), AutoSize = true }; box.CheckedChanged += delegate { Note("box " + box.Checked); }; Controls.Add(box);
    var late = new Button { Text = "Show more", Location = new Point(650, 180), Size = new Size(180, 60) }; late.Click += delegate { var t = new Timer { Interval = 900 }; t.Tick += delegate { t.Stop(); var b = new Button { Text = "Later button", Location = new Point(650, 250), Size = new Size(180, 50) }; b.Click += delegate { Note("later"); }; Controls.Add(b); }; t.Start(); }; Controls.Add(late);
    var text = new TextBox { AccessibleName = "Letter", Multiline = true, ScrollBars = ScrollBars.Vertical, Location = new Point(30, 320), Size = new Size(560, 280), AcceptsTab = false }; for (int i = 1; i <= 60; i++) text.AppendText("Line " + i + "\r\n"); text.SelectionStart = 0; text.ScrollToCaret(); Controls.Add(text);
    var pad = new Panel { BackColor = Color.Gainsboro, Location = new Point(630, 320), Size = new Size(230, 280), AccessibleName = "Pad" }; pad.MouseDown += delegate(object s, MouseEventArgs e) { var p = pad.PointToScreen(e.Location); Note("pad " + e.Button + " " + p.X + "," + p.Y + " " + Control.ModifierKeys + " " + e.Clicks); }; Controls.Add(pad);
    // A reaction test: a click makes it red, and after a while it turns green. It writes down how long the click on green took, from the moment when the green was drawn
    var light = new Panel { AccessibleName = "Traffic light", BackColor = Color.FromArgb(43, 135, 209), Location = new Point(30, 248), Size = new Size(560, 62) }; Controls.Add(light); var since = new System.Diagnostics.Stopwatch(); int phase = 0; var chance = new Random();
    light.MouseDown += delegate {
      if (phase == 2) { Note("light " + since.ElapsedMilliseconds + " ms"); phase = 0; light.BackColor = Color.FromArgb(43, 135, 209); return; } if (phase == 1) { Note("light too early"); return; }
      phase = 1; light.BackColor = Color.FromArgb(206, 38, 54); var t = new Timer { Interval = chance.Next(600, 1400) }; t.Tick += delegate { t.Stop(); phase = 2; light.BackColor = Color.FromArgb(75, 219, 106); light.Update(); since.Restart(); }; t.Start(); };
    var put = new Timer { Interval = 100 }; put.Tick += delegate { try { File.WriteAllText(log + ".state", name.Text + "\n" + secret.Text.Length + "\n" + text.Text.Replace("\r\n", "|") + "\n" + text.GetPositionFromCharIndex(0).Y + "\n" + pad.PointToScreen(new Point(100, 100)).X + "," + pad.PointToScreen(new Point(100, 100)).Y + "\n" + light.PointToScreen(new Point(280, 31)).X + "," + light.PointToScreen(new Point(280, 31)).Y); } catch { } }; put.Start();
    KeyPreview = true; KeyDown += delegate(object s, KeyEventArgs e) { Note("key " + e.KeyData); };
    Shown += delegate { var p = pad.PointToScreen(new Point(100, 100)); Note("ready " + p.X + "," + p.Y); name.Focus(); };
    var end = new Timer { Interval = 90000 }; end.Tick += delegate { Close(); }; end.Start();
  }
  [STAThread] static void Main(string[] a) { SetProcessDpiAwarenessContext(new IntPtr(-4)); log = a[0]; Application.EnableVisualStyles(); Application.Run(new Practice()); }
}
