// Reads a few sentences with you, to compare speech models: shows them, records while you read, and shows how loud you are.   read.exe MIC_PROGRAM FILE.wav
// The microphone is only on between Start and Done.
using System; using System.Diagnostics; using System.Drawing; using System.IO; using System.Runtime.InteropServices; using System.Threading; using System.Windows.Forms;
class Read : Form {
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
  static readonly string[] LINES = { "Open YouTube and search for sea otters.", "Scroll down a bit.", "Offhand, what does the left side say?", "Text Kim that I'll be ten minutes late.", "Go to Canvas and tell me what's due on Friday.", "Turn it down, please.",
    "Make a note that says buy eggs, oat milk and two lemons.", "Open the Silverline project in Claude and ask what's new.", "Stop.", "Play the reaction time test on Human Benchmark.", "Put the PDF from my downloads into the folder chemistry.", "Um, never mind, close this tab." };
  Process mic; readonly MemoryStream sound = new MemoryStream(); volatile int level; string file; DateTime began;
  Read(string program, string to) {
    file = to; Text = "Offhand: read these aloud"; ClientSize = new Size(1000, 860); StartPosition = FormStartPosition.CenterScreen; TopMost = true; BackColor = Color.FromArgb(24, 24, 27); ForeColor = Color.White; Font = new Font("Segoe UI", 15);
    Controls.Add(new Label { Text = "Click Start, then read these in your normal voice, with a short pause after each one. Click Done at the end.", Location = new Point(30, 20), Size = new Size(940, 70), ForeColor = Color.Silver });
    for (int i = 0; i < LINES.Length; i++) Controls.Add(new Label { Text = LINES[i], Location = new Point(30, 100 + i * 48), Size = new Size(940, 44) });
    var bar = new Panel { Location = new Point(30, 700), Size = new Size(940, 26), BackColor = Color.FromArgb(45, 45, 50) }; var now = new Panel { Location = new Point(0, 0), Size = new Size(0, 26), BackColor = Color.Orange }; bar.Controls.Add(now); Controls.Add(bar);
    var says = new Label { Text = "The microphone is off.", Location = new Point(30, 740), Size = new Size(600, 40), ForeColor = Color.Silver }; Controls.Add(says);
    var go = new Button { Text = "Start", Location = new Point(740, 760), Size = new Size(230, 74), BackColor = Color.Orange, ForeColor = Color.Black, FlatStyle = FlatStyle.Flat }; Controls.Add(go);
    go.Click += delegate {
      if (mic == null) {
        mic = Process.Start(new ProcessStartInfo(program) { UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true }); began = DateTime.Now; go.Text = "Done"; says.ForeColor = Color.Orange;
        new Thread(delegate() { var s = mic.StandardOutput.BaseStream; var b = new byte[1600]; int n; while ((n = s.Read(b, 0, b.Length)) > 0) { lock (sound) sound.Write(b, 0, n); int m = 0; for (int i = 0; i + 1 < n; i += 2) m = Math.Max(m, Math.Abs((int)BitConverter.ToInt16(b, i))); level = m; } }) { IsBackground = true }.Start();
      } else Finish();
    };
    var t = new System.Windows.Forms.Timer { Interval = 60 }; t.Tick += delegate { now.Width = (int)Math.Min(940, 940 * Math.Sqrt(level / 32768.0)); if (mic != null) { int s = (int)(DateTime.Now - began).TotalSeconds; says.Text = "Recording, " + s + " s." + (s > 4 && level < 20 ? " I hear nothing: is the microphone key switched off?" : ""); if (s > 180) Finish(); } }; t.Start();
    FormClosed += delegate { End(); };
  }
  void End() { if (mic != null && !mic.HasExited) { try { mic.StandardInput.Close(); if (!mic.WaitForExit(1500)) mic.Kill(); } catch { } } }
  void Finish() {
    End(); byte[] d; lock (sound) d = sound.ToArray();
    using (var w = new BinaryWriter(File.Create(file))) { w.Write(0x46464952); w.Write(36 + d.Length); w.Write(0x45564157); w.Write(0x20746D66); w.Write(16); w.Write((short)1); w.Write((short)1); w.Write(16000); w.Write(32000); w.Write((short)2); w.Write((short)16); w.Write(0x61746164); w.Write(d.Length); w.Write(d); }
    Close();
  }
  [STAThread] static void Main(string[] a) { SetProcessDpiAwarenessContext(new IntPtr(-4)); Application.EnableVisualStyles(); Application.Run(new Read(a[0], a[1])); }
}