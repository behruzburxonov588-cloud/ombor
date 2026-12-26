// Ombor Pro Print Agent: sayt yuborgan chek va etiketkani oynasiz, to'g'ridan-to'g'ri printerga chiqaradi.
// Windows ichidagi .NET Framework 4.x bilan yig'iladi (build.cmd), qo'shimcha hech narsa kerak emas.
// Xavfsizlik: faqat 127.0.0.1, ruxsat berilgan sayt (Origin) + maxfiy kalit, buyruq bajarish yo'q.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Ombor Pro chop etish")]
[assembly: AssemblyProduct("Ombor Pro Print Agent")]
[assembly: AssemblyVersion("1.2.4.0")]
[assembly: AssemblyFileVersion("1.2.4.0")]

namespace OmborPrint
{
    static class App
    {
        public const string Version = "1.2.4";
        public static int Port = 17801;
        public static string Dir;
        public static string TestDir; // faqat sinov: virtual printerga faylga chiqaradi
        public static volatile bool Paused;
        static Mutex mutex;
        public static readonly EventWaitHandle Quit = new EventWaitHandle(false, EventResetMode.ManualReset, "OmborProPrintQuit");

        [STAThread]
        static void Main(string[] args)
        {
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--test" && i + 1 < args.Length) TestDir = Path.GetFullPath(args[++i]);
                else if (args[i] == "--port" && i + 1 < args.Length) int.TryParse(args[++i], out Port);
            }
            Dir = TestDir ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "OmborProPrint");
            Directory.CreateDirectory(Dir);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            bool first;
            mutex = new Mutex(true, "OmborProPrint" + Port, out first);
            if (!first)
            {
                // Yangi versiya o'rnatilayotganda eskisi yopilishini kutamiz
                bool got = false;
                if (TestDir == null && !Setup.AtHome)
                {
                    if (!Setup.AskUpdate()) return;
                    Quit.Set(); // eski nusxa o'zi yopiladi
                    try { got = mutex.WaitOne(10000); } catch (AbandonedMutexException) { got = true; }
                    if (got) { mutex.ReleaseMutex(); Setup.Install(); return; }
                }
                else try { got = mutex.WaitOne(Array.IndexOf(args, "--installed") >= 0 ? 6000 : 0); } catch (AbandonedMutexException) { got = true; }
                if (!got) { MessageBox.Show("Dastur allaqachon ishlab turibdi. Soat yonidagi printer belgisini bosing.", "Ombor Pro chop etish"); return; }
            }
            if (TestDir == null && Setup.OfferInstall()) { mutex.ReleaseMutex(); return; }

            Quit.Reset();
            Config.Load();
            Jobs.Start();
            try { Server.Start(); }
            catch (SocketException)
            {
                MessageBox.Show("Dastur ishga tushmadi: " + Port + "-port boshqa dastur tomonidan band. Kompyuterni qayta yoqib ko'ring.", "Ombor Pro chop etish", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }
            Log.Write("Ishga tushdi, versiya " + Version + ", port " + Port);
            Tray tray = new Tray(Array.IndexOf(args, "--installed") >= 0);
            Application.Run(tray);
            Log.Write("To'xtadi");
        }
    }

    static class Log
    {
        static readonly object L = new object();
        public static string File { get { return Path.Combine(App.Dir, "jurnal.txt"); } }
        public static void Write(string s)
        {
            try
            {
                lock (L)
                {
                    FileInfo f = new FileInfo(File);
                    if (f.Exists && f.Length > 512 * 1024) f.Delete();
                    System.IO.File.AppendAllText(File, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + s + "\r\n", Encoding.UTF8);
                }
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    // ---------- O'rnatish va Windows bilan birga yoqilish ----------
    static class Setup
    {
        const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        static string Home { get { return Path.Combine(App.Dir, "OmborProPrint.exe"); } }

        public static bool AtHome { get { return string.Equals(Application.ExecutablePath, Home, StringComparison.OrdinalIgnoreCase); } }
        public static bool AskUpdate()
        {
            return MessageBox.Show("Ombor Pro chop etish dasturi yangilansinmi? Versiya " + App.Version + "\n\nSozlamalar va ruxsatlar joyida qoladi.", "Ombor Pro chop etish", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes;
        }
        public static bool OfferInstall()
        {
            if (AtHome) return false;
            DialogResult r = MessageBox.Show("Ombor Pro chop etish dasturi shu kompyuterga o'rnatilsinmi?\n\nHa: o'rnatiladi va Windows bilan birga o'zi yoqiladi.\nYo'q: faqat hozir ishlaydi.",
                "Ombor Pro chop etish", MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
            if (r == DialogResult.Cancel) return true;
            if (r == DialogResult.No) return false;
            return Install();
        }
        public static bool Install()
        {
            try
            {
                for (int i = 0; ; i++)
                {
                    try { File.Copy(Application.ExecutablePath, Home, true); break; }
                    catch (IOException) { if (i >= 20) throw; Thread.Sleep(250); } // eskisi yopilib ulgursin
                }
                SetAuto(true);
                Process.Start(Home, "--installed");
                return true;
            }
            catch (Exception e)
            {
                MessageBox.Show("O'rnatib bo'lmadi: " + e.Message + "\n\nDastur hozircha shu yerdan ishlaydi.", "Ombor Pro chop etish");
                return false;
            }
        }
        public static bool Auto
        {
            get { using (RegistryKey k = Registry.CurrentUser.OpenSubKey(RunKey)) return k != null && k.GetValue("OmborProPrint") != null; }
        }
        public static void SetAuto(bool on)
        {
            using (RegistryKey k = Registry.CurrentUser.CreateSubKey(RunKey))
            {
                if (on) k.SetValue("OmborProPrint", "\"" + (File.Exists(Home) ? Home : Application.ExecutablePath) + "\"");
                else k.DeleteValue("OmborProPrint", false);
            }
        }
    }

    // ---------- Ruxsat berilgan saytlar ----------
    static class Config
    {
        static readonly object L = new object();
        static Dictionary<string, string> sites = new Dictionary<string, string>(); // sayt -> kalitlarning SHA-256 izi, bo'sh joy bilan (har brauzerning o'z kaliti, oxirgi 5 tasi)
        static string FileName { get { return Path.Combine(App.Dir, "saytlar.json"); } }

        public static void Load()
        {
            try { if (File.Exists(FileName)) sites = new JavaScriptSerializer().Deserialize<Dictionary<string, string>>(File.ReadAllText(FileName)) ?? sites; }
            catch (Exception e) { Log.Write("Sozlama o'qilmadi: " + e.Message); }
        }
        static void Save() { File.WriteAllText(FileName, new JavaScriptSerializer().Serialize(sites)); }
        static string Hash(string s) { using (SHA256 h = SHA256.Create()) return Convert.ToBase64String(h.ComputeHash(Encoding.UTF8.GetBytes(s))); }

        public static string Grant(string origin)
        {
            byte[] b = new byte[32];
            using (RandomNumberGenerator r = RandomNumberGenerator.Create()) r.GetBytes(b);
            string token = Convert.ToBase64String(b).Replace('+', '-').Replace('/', '_').TrimEnd('=');
            lock (L)
            {
                string old; List<string> keys = new List<string>(sites.TryGetValue(origin, out old) ? old.Split(' ') : new string[0]);
                keys.Add(Hash(token)); if (keys.Count > 5) keys.RemoveRange(0, keys.Count - 5);
                sites[origin] = string.Join(" ", keys.ToArray()); Save();
            }
            return token;
        }
        public static bool Check(string origin, string token)
        {
            string all;
            lock (L) if (origin == null || !sites.TryGetValue(origin, out all)) return false;
            string got = Hash(token ?? ""); bool ok = false;
            foreach (string want in all.Split(' '))
            {
                int d = want.Length ^ got.Length;
                for (int i = 0; i < want.Length && i < got.Length; i++) d |= want[i] ^ got[i];
                if (d == 0) ok = true;
            }
            return ok;
        }
        public static string[] Sites() { lock (L) { string[] a = new string[sites.Count]; sites.Keys.CopyTo(a, 0); return a; } }
        public static void Clear() { lock (L) { sites.Clear(); Save(); } }
    }

    // ---------- Printerlar ----------
    static class Printers
    {
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        struct INFO_2
        {
            public string pServerName, pPrinterName, pShareName, pPortName, pDriverName, pComment, pLocation;
            public IntPtr pDevMode;
            public string pSepFile, pPrintProcessor, pDatatype, pParameters;
            public IntPtr pSecurityDescriptor;
            public uint Attributes, Priority, DefaultPriority, StartTime, UntilTime, Status, cJobs, AveragePPM;
        }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; }

        [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool EnumPrinters(uint flags, string name, uint level, IntPtr p, uint cb, out uint need, out uint count);
        [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern bool OpenPrinter(string name, out IntPtr h, IntPtr d);
        [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
        [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
        static extern int StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
        [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
        [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
        [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
        [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr h, byte[] b, int n, out int w);

        public class Info { public string name, driver, port, state, message; public bool isVirtual, isDefault, ready; public int dpi, jobs; public string lang = ""; public Usb.Dev usb; }

        // Drayveri yo'q USB printerlar ham ro'yxatda turadi
        static void AddUsb(List<Info> res)
        {
            foreach (Usb.Dev d in Usb.List())
            {
                bool busy; string bad = Usb.Trouble(d, out busy);
                Info x = new Info(); x.name = d.name; x.driver = "Drayversiz"; x.port = "USB"; x.usb = d; x.lang = d.lang; x.dpi = 203;
                x.ready = bad == null; x.state = bad != null ? "error" : busy ? "printing" : "ready"; x.message = bad ?? (busy ? "Chop etilmoqda" : "Printer ulangan");
                res.Add(x);
            }
        }

        static bool Virtual(string name, string driver, string port)
        {
            string s = (name + " " + driver).ToLowerInvariant(), p = (port ?? "").ToLowerInvariant();
            foreach (string x in new[] { "pdf", "xps", "onenote", "fax", "image writer", "send to", "remote desktop easy print" }) if (s.Contains(x)) return true;
            return p == "nul:" || p == "file:" || p == "portprompt:" || p.StartsWith("xpsport") || p.StartsWith("shrfax");
        }

        public static List<Info> List(bool withDpi)
        {
            List<Info> res = new List<Info>();
            try { AddUsb(res); } catch (Exception e) { Log.Write("USB tekshirilmadi: " + e.Message); }
            uint need, n;
            EnumPrinters(2 | 4, null, 2, IntPtr.Zero, 0, out need, out n);
            if (need == 0) return res;
            IntPtr buf = Marshal.AllocHGlobal((int)need);
            try
            {
                if (!EnumPrinters(2 | 4, null, 2, buf, need, out need, out n)) return res;
                string def = "";
                try { def = new PrinterSettings().PrinterName; } catch (Exception) { }
                int size = Marshal.SizeOf(typeof(INFO_2));
                for (int i = 0; i < n; i++)
                {
                    INFO_2 p = (INFO_2)Marshal.PtrToStructure(new IntPtr(buf.ToInt64() + i * size), typeof(INFO_2));
                    Info x = new Info();
                    x.name = p.pPrinterName; x.driver = p.pDriverName; x.port = p.pPortName; x.jobs = (int)p.cJobs;
                    x.isDefault = p.pPrinterName == def;
                    x.isVirtual = Virtual(p.pPrinterName, p.pDriverName, p.pPortName);
                    Status(p.Status, p.Attributes, x);
                    if (withDpi && !x.isVirtual) x.dpi = Dpi(x.name);
                    res.Add(x);
                }
            }
            finally { Marshal.FreeHGlobal(buf); }
            return res;
        }

        // Faqat Windows haqiqatan bergan holatni aytamiz. Ko'p USB printer "qog'oz tugadi"ni bildirmaydi.
        static void Status(uint s, uint attr, Info x)
        {
            x.ready = false; x.state = "error";
            if ((s & 0x10) != 0) x.message = "Qog'oz tugagan";
            else if ((s & 0x400000) != 0) x.message = "Printer qopqog'i ochiq";
            else if ((s & 0x8) != 0) x.message = "Qog'oz tiqilib qolgan";
            else if ((s & 0x80) != 0 || (attr & 0x400) != 0) { x.state = "offline"; x.message = "Printer ulanmagan"; }
            else if ((s & 0x1) != 0) x.message = "Printer to'xtatib qo'yilgan";
            else if ((s & (0x2 | 0x1000 | 0x40 | 0x100000)) != 0) x.message = "Printerda xatolik";
            else { x.ready = true; x.state = (s & (0x400 | 0x4000)) != 0 ? "printing" : "ready"; x.message = x.state == "printing" ? "Chop etilmoqda" : "Printer ulangan"; }
        }
        static int Dpi(string name)
        {
            try { PrinterSettings ps = new PrinterSettings(); ps.PrinterName = name; using (Graphics g = ps.CreateMeasurementGraphics()) return (int)Math.Round(g.DpiX); }
            catch (Exception) { return 0; }
        }
        public static Info Find(string name)
        {
            foreach (Info i in List(false)) if (i.name == name) return i;
            return null;
        }

        public static void Raw(string printer, string title, byte[] data)
        {
            if (App.TestDir != null) { File.WriteAllBytes(Path.Combine(App.TestDir, "xom-" + DateTime.Now.Ticks + ".bin"), data); return; }
            Usb.Dev u = Usb.Find(printer);
            if (u != null) { Usb.Send(u, data); return; }
            IntPtr h;
            if (!OpenPrinter(printer, out h, IntPtr.Zero)) throw new PrintError("Printer bilan aloqa o'rnatilmadi");
            try
            {
                DOCINFO d = new DOCINFO(); d.pDocName = title; d.pDataType = "RAW";
                if (StartDocPrinter(h, 1, d) == 0) throw new PrintError("Printer bilan aloqa o'rnatilmadi");
                bool ok = StartPagePrinter(h);
                int w = 0;
                ok = ok && WritePrinter(h, data, data.Length, out w) && w == data.Length;
                EndPagePrinter(h);
                if (!EndDocPrinter(h) || !ok) throw new PrintError("Chop etishda xatolik yuz berdi");
            }
            finally { ClosePrinter(h); }
        }
    }

    class PrintError : Exception { public PrintError(string m) : base(m) { } }

    // ---------- Chop etish ----------
    class Page { public Bitmap img; public int n; }
    class Job
    {
        public string id, printer, kind, mode, state = "queued", error, warn;
        public double w, h, gap, dx, dy; public int dpi, density; public bool cut;
        public List<Page> pages = new List<Page>();
        public DateTime at = DateTime.Now;
    }

    static class Jobs
    {
        static readonly object L = new object();
        static readonly Queue<Job> queue = new Queue<Job>();
        static readonly Dictionary<string, Job> all = new Dictionary<string, Job>();
        static readonly HashSet<string> old = new HashSet<string>(); // oldingi ishga tushishda qabul qilinganlar
        static string FileName { get { return Path.Combine(App.Dir, "ishlar.txt"); } }
        public static int Waiting { get { lock (L) return queue.Count; } }

        public static void Start()
        {
            try
            {
                if (File.Exists(FileName))
                {
                    string[] a = File.ReadAllLines(FileName);
                    int from = Math.Max(0, a.Length - 2000);
                    for (int i = from; i < a.Length; i++) old.Add(a[i]);
                    if (from > 0) { string[] keep = new string[a.Length - from]; Array.Copy(a, from, keep, 0, keep.Length); File.WriteAllLines(FileName, keep); }
                }
            }
            catch (IOException) { }
            Thread t = new Thread(Work); t.IsBackground = true; t.Name = "chop"; t.Start();
        }

        // Bir xil raqamli ish ikkinchi marta kelsa, qayta chiqarilmaydi, faqat holati qaytadi
        public static object Add(Job j)
        {
            lock (L)
            {
                Job was;
                if (all.TryGetValue(j.id, out was)) { Free(j); return View(was); }
                if (old.Contains(j.id)) { Free(j); return Unknown(j.id); }
                if (queue.Count >= 50) { Free(j); throw new PrintError("Navbat to'lib ketdi. Printerni tekshiring."); }
                File.AppendAllText(FileName, j.id + "\r\n"); // avval yozib qo'yamiz, keyin chiqaramiz
                all[j.id] = j; queue.Enqueue(j); Monitor.Pulse(L);
                if (all.Count > 1000) Trim();
                return View(j);
            }
        }
        static void Trim()
        {
            List<string> del = new List<string>();
            foreach (Job x in all.Values) if ((x.state == "sent" || x.state == "error") && x.at < DateTime.Now.AddHours(-1)) del.Add(x.id);
            foreach (string id in del) { all.Remove(id); old.Add(id); }
        }
        static object Unknown(string id) { return new Dictionary<string, object> { { "id", id }, { "state", "unknown" }, { "error", "Bu chop etish avval yuborilgan, natijasi noma'lum. Qog'oz chiqqan-chiqmaganini tekshiring." } }; }
        public static object View(Job j) { return new Dictionary<string, object> { { "id", j.id }, { "state", j.state }, { "error", j.error }, { "warn", j.warn } }; }
        public static object Get(string id) { lock (L) { Job j; if (id != null && all.TryGetValue(id, out j)) return View(j); return id != null && old.Contains(id) ? Unknown(id) : null; } }
        static void Free(Job j) { foreach (Page p in j.pages) if (p.img != null) { p.img.Dispose(); p.img = null; } }

        static void Work()
        {
            while (true)
            {
                Job j;
                lock (L) { while (queue.Count == 0 || App.Paused) Monitor.Wait(L, 500); j = queue.Dequeue(); j.state = "printing"; }
                try
                {
                    Printers.Info p = Printers.Find(j.printer);
                    if (p == null) throw new PrintError("Printer topilmadi. Yoqilgani va USB simi ulanganini tekshiring.");
                    if (p.isVirtual && App.TestDir == null) throw new PrintError("Bu haqiqiy printer emas. Xprinter'ni tanlang.");
                    if (!p.ready) throw new PrintError(p.message);
                    // Drayversiz printer faqat o'z tilini tushunadi
                    if (p.usb != null && (j.mode == "driver" || p.lang != "")) j.mode = p.lang != "" ? p.lang : j.kind == "chek" ? "escpos" : "tspl";
                    Print.Run(j);
                    lock (L) j.state = "sent";
                    Log.Write(j.kind + " yuborildi: " + j.printer);
                }
                catch (Exception e)
                {
                    lock (L) { j.state = "error"; j.error = e is PrintError ? e.Message : "Chop etishda xatolik yuz berdi: " + e.Message; }
                    Log.Write(j.kind + " chiqmadi: " + j.printer + " | " + e.Message);
                    Tray.Tell("Chop etilmadi", j.error);
                }
                finally { Free(j); }
            }
        }
    }

    static class Print
    {
        public static void Run(Job j)
        {
            if (j.mode == "escpos") Printers.Raw(j.printer, "Ombor Pro chek", EscPos(j));
            else if (j.mode == "tspl") Printers.Raw(j.printer, "Ombor Pro etiketka", Tspl(j));
            else if (j.mode == "zpl") Printers.Raw(j.printer, "Ombor Pro etiketka", Zpl(j));
            else Driver(j);
        }

        // Windows drayveri orqali, hech qanday oynasiz (StandardPrintController)
        static void Driver(Job j)
        {
            List<Page> list = new List<Page>();
            foreach (Page p in j.pages) for (int i = 0; i < p.n; i++) list.Add(p);
            using (PrintDocument d = new PrintDocument())
            {
                d.PrintController = new StandardPrintController();
                d.DocumentName = "Ombor Pro " + j.kind;
                d.PrinterSettings.PrinterName = j.printer;
                if (!d.PrinterSettings.IsValid) throw new PrintError("Printer drayveri topilmadi");
                if (App.TestDir != null) { d.PrinterSettings.PrintToFile = true; d.PrinterSettings.PrintFileName = Path.Combine(App.TestDir, j.kind + "-" + DateTime.Now.Ticks + ".pdf"); }
                d.DefaultPageSettings.Landscape = false;
                d.DefaultPageSettings.Margins = new Margins(0, 0, 0, 0);
                d.OriginAtMargins = false;
                int at = 0;
                d.DefaultPageSettings.PaperSize = Size(j, list[0].img);
                d.QueryPageSettings += delegate(object s, QueryPageSettingsEventArgs e)
                {
                    e.PageSettings.PaperSize = Size(j, list[at].img);
                };
                d.PrintPage += delegate(object s, PrintPageEventArgs e)
                {
                    Bitmap b = list[at].img;
                    Graphics g = e.Graphics;
                    // Drayver so'ralgan o'lchamni emas, o'zinikini olgan bo'lishi mumkin: haqiqiysini printerdan so'raymiz
                    IntPtr dc = g.GetHdc();
                    int printable = GetDeviceCaps(dc, 8), physW = GetDeviceCaps(dc, 110), physH = GetDeviceCaps(dc, 111), offX = GetDeviceCaps(dc, 112), offY = GetDeviceCaps(dc, 113);
                    g.ReleaseHdc(dc);
                    double gw = physW * 25.4 / g.DpiX, gh = physH * 25.4 / g.DpiY, wh = b.Height * 25.4 / j.dpi;
                    if (j.kind == "etiketka" ? Math.Abs(gw - j.w) > 4 || Math.Abs(gh - wh) > 4 : gw < j.w - 3 || gw > j.w + 15) j.warn = "Printer drayveridagi qog'oz o'lchami boshqa: " + Math.Round(gw) + " × " + Math.Round(gh) + " mm. Drayver sozlamasida " + Math.Round(j.w) + " × " + Math.Round(wh) + " mm ni tanlang.";
                    g.PageUnit = GraphicsUnit.Pixel;
                    g.InterpolationMode = InterpolationMode.NearestNeighbor;
                    g.PixelOffsetMode = PixelOffsetMode.Half;
                    float kx = g.DpiX / j.dpi, ky = g.DpiY / j.dpi;
                    // 203 va 203,2 dpi farqi shtrix-kodni buzmasin: deyarli teng bo'lsa nuqtama-nuqta
                    if (Math.Abs(kx - 1) < 0.02f) kx = 1; if (Math.Abs(ky - 1) < 0.02f) ky = 1;
                    float x = (float)(j.dx / 25.4 * g.DpiX), y = (float)(j.dy / 25.4 * g.DpiY);
                    if (j.kind == "etiketka") { x -= offX; y -= offY; }
                    // Chek: varaq o'rtasiga, lekin bosma chegarasidan chiqmasdan (80 mm qog'ozda bosma joyi 72 mm)
                    else x += Math.Max(0, Math.Min(printable - b.Width * kx, (physW - b.Width * kx) / 2 - offX));
                    g.DrawImage(b, new RectangleF((float)Math.Round(x), (float)Math.Round(y), b.Width * kx, b.Height * ky), new RectangleF(0, 0, b.Width, b.Height), GraphicsUnit.Pixel);
                    at++; e.HasMorePages = at < list.Count;
                };
                d.Print();
            }
        }
        // DMPAPER_USER (256): o'lcham drayverga aniq millimetrda boradi
        static PaperSize Size(Job j, Bitmap b) { double h = b.Height * 25.4 / j.dpi; PaperSize s = new PaperSize("Ombor " + (int)Math.Round(j.w) + "x" + (int)Math.Round(h), Hund(j.w), Hund(h)); s.RawKind = 256; return s; }
        [DllImport("gdi32.dll")] static extern int GetDeviceCaps(IntPtr dc, int i);
        static int Hund(double mm) { return (int)Math.Round(mm / 25.4 * 100); }

        // 1 = qora nuqta; siljish shu yerda hisobga olinadi
        static byte[] Bits(Bitmap b, int dx, int dy, out int rowBytes)
        {
            int w = b.Width, h = b.Height; rowBytes = (w + 7) / 8;
            byte[] res = new byte[rowBytes * h];
            using (Bitmap c = b.Clone(new Rectangle(0, 0, w, h), PixelFormat.Format24bppRgb))
            {
                BitmapData d = c.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
                byte[] row = new byte[d.Stride];
                for (int y = 0; y < h; y++)
                {
                    int ty = y + dy; if (ty < 0 || ty >= h) continue;
                    Marshal.Copy(new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), row, 0, d.Stride);
                    for (int x = 0; x < w; x++)
                    {
                        int tx = x + dx; if (tx < 0 || tx >= w) continue;
                        if (row[x * 3] + row[x * 3 + 1] + row[x * 3 + 2] < 384) res[ty * rowBytes + tx / 8] |= (byte)(0x80 >> (tx % 8));
                    }
                }
                c.UnlockBits(d);
            }
            return res;
        }
        static int Dots(double mm, int dpi) { return (int)Math.Round(mm / 25.4 * dpi); }
        static void Put(Stream s, string t) { byte[] b = Encoding.ASCII.GetBytes(t); s.Write(b, 0, b.Length); }
        static string N(double v) { return v.ToString("0.##", CultureInfo.InvariantCulture); }

        /// Rasm baytlari printerga darhol bajariladigan buyruq bo'lib ko'rinmasin (DLE EOT/ENQ/DC4, ESC !, ~!): bitta nuqta o'zgaradi, ko'zga ko'rinmaydi
        static void Guard(byte[] b)
        {
            for (int i = 0; i + 1 < b.Length; i++)
            {
                byte n = b[i + 1];
                if (b[i] == 0x10 && (n == 4 || n == 5 || n == 0x14)) b[i] = 0x18;
                else if (n == 0x21 && (b[i] == 0x1B || b[i] == 0x7E)) b[i] ^= 4;
            }
        }
        static byte[] EscPos(Job j)
        {
            MemoryStream m = new MemoryStream();
            foreach (Page p in j.pages) for (int c = 0; c < p.n; c++)
            {
                m.Write(new byte[] { 0x1B, 0x40 }, 0, 2);
                int rb; byte[] bits = Bits(p.img, Dots(j.dx, j.dpi), Dots(j.dy, j.dpi), out rb); Guard(bits);
                for (int y = 0; y < p.img.Height; y += 128)
                {
                    int h = Math.Min(128, p.img.Height - y);
                    m.Write(new byte[] { 0x1D, 0x76, 0x30, 0, (byte)rb, (byte)(rb >> 8), (byte)h, (byte)(h >> 8) }, 0, 8);
                    m.Write(bits, y * rb, h * rb);
                }
                if (j.cut) m.Write(new byte[] { 0x1D, 0x56, 66, 0 }, 0, 4);
                else m.Write(new byte[] { 0x1B, 0x64, 4 }, 0, 3);
            }
            return m.ToArray();
        }
        static byte[] Tspl(Job j)
        {
            MemoryStream m = new MemoryStream();
            Put(m, "SIZE " + N(j.w) + " mm," + N(j.h) + " mm\r\nGAP " + N(j.kind == "chek" ? 0 : j.gap) + " mm,0 mm\r\nDIRECTION 1\r\nREFERENCE 0,0\r\n" + (j.density > 0 ? "DENSITY " + j.density + "\r\n" : ""));
            foreach (Page p in j.pages)
            {
                int rb; byte[] bits = Bits(p.img, Dots(j.dx, j.dpi), Dots(j.dy, j.dpi), out rb);
                for (int i = 0; i < bits.Length; i++) bits[i] = (byte)~bits[i]; // TSPL'da 0 = qora
                Guard(bits);
                Put(m, "CLS\r\nBITMAP 0,0," + rb + "," + p.img.Height + ",0,");
                m.Write(bits, 0, bits.Length);
                Put(m, "\r\nPRINT 1," + p.n + "\r\n");
            }
            return m.ToArray();
        }
        static byte[] Zpl(Job j)
        {
            MemoryStream m = new MemoryStream();
            foreach (Page p in j.pages)
            {
                int rb; byte[] bits = Bits(p.img, Dots(j.dx, j.dpi), Dots(j.dy, j.dpi), out rb);
                Put(m, "^XA^PW" + p.img.Width + "^LL" + p.img.Height + "^FO0,0^GFA," + bits.Length + "," + bits.Length + "," + rb + "," + BitConverter.ToString(bits).Replace("-", "") + "^FS^PQ" + p.n + "^XZ\r\n");
            }
            return m.ToArray();
        }
    }

    // ---------- Ichki server: faqat 127.0.0.1 ----------
    static class Server
    {
        const int MaxBody = 24 * 1024 * 1024;
        static int active;
        static int asking;
        static readonly Dictionary<string, DateTime> refused = new Dictionary<string, DateTime>();

        public static void Start()
        {
            TcpListener l = new TcpListener(IPAddress.Loopback, App.Port);
            l.ExclusiveAddressUse = true;
            l.Start(32);
            Thread t = new Thread(delegate()
            {
                while (true)
                {
                    TcpClient c;
                    try { c = l.AcceptTcpClient(); } catch (SocketException) { Thread.Sleep(200); continue; }
                    if (Interlocked.Increment(ref active) > 24) { Interlocked.Decrement(ref active); c.Close(); continue; }
                    ThreadPool.QueueUserWorkItem(delegate { try { Handle(c); } catch (IOException) { } catch (Exception e) { Log.Write("So'rov xatosi: " + e.Message); } finally { c.Close(); Interlocked.Decrement(ref active); } });
                }
            });
            t.IsBackground = true; t.Name = "server"; t.Start();
        }

        static string ReadLine(Stream s, ref int left)
        {
            StringBuilder b = new StringBuilder(); int c;
            while ((c = s.ReadByte()) >= 0) { if (--left < 0) throw new IOException("sarlavha uzun"); if (c == 10) break; if (c != 13) b.Append((char)c); }
            if (c < 0 && b.Length == 0) throw new IOException("uzildi");
            return b.ToString();
        }

        static void Handle(TcpClient c)
        {
            c.ReceiveTimeout = 10000; c.SendTimeout = 10000; c.NoDelay = true;
            Stream s = new BufferedStream(c.GetStream(), 16384);
            int left = 16384;
            string[] first = ReadLine(s, ref left).Split(' ');
            if (first.Length < 2) return;
            Dictionary<string, string> h = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            string line;
            while ((line = ReadLine(s, ref left)) != "") { int k = line.IndexOf(':'); if (k > 0) h[line.Substring(0, k).Trim()] = line.Substring(k + 1).Trim(); }
            string origin = Get(h, "Origin"), host = Get(h, "Host");
            // DNS orqali aldashdan himoya: faqat o'z manzilimiz
            if (host != "127.0.0.1:" + App.Port && host != "localhost:" + App.Port) { Send(s, 403, null, Err("host")); return; }
            if (origin != null && !GoodOrigin(origin)) { Send(s, 403, null, Err("origin")); return; }
            if (first[0] == "OPTIONS") { Send(s, 204, origin, null); return; }

            string path = first[1], query = "";
            int q = path.IndexOf('?'); if (q >= 0) { query = path.Substring(q + 1); path = path.Substring(0, q); }
            string auth = Get(h, "Authorization") ?? "";
            bool ok = auth.StartsWith("Bearer ") && Config.Check(origin, auth.Substring(7));

            byte[] body = null;
            if (first[0] == "POST")
            {
                int len;
                if (!int.TryParse(Get(h, "Content-Length"), out len) || len < 0 || len > MaxBody) { Send(s, 413, origin, Err("Hujjat juda katta")); return; }
                if (!ok && len > 1024) { Send(s, 401, origin, Err("Ruxsat yo'q")); return; }
                body = new byte[len]; int got = 0;
                while (got < len) { int r = s.Read(body, got, len - got); if (r <= 0) return; got += r; }
            }

            if (path == "/status" && first[0] == "GET") { Send(s, 200, origin, D("app", "ombor-print", "version", App.Version, "paired", ok, "paused", App.Paused, "waiting", ok ? Jobs.Waiting : 0)); return; }
            if (path == "/pair" && first[0] == "POST") { Pair(s, origin); return; }
            if (!ok) { Send(s, 401, origin, Err("Ruxsat yo'q")); return; }
            if (path == "/printers" && first[0] == "GET")
            {
                ArrayList a = new ArrayList();
                foreach (Printers.Info p in Printers.List(true)) a.Add(D("name", p.name, "driver", p.driver, "port", p.port, "virtual", p.isVirtual, "isDefault", p.isDefault, "ready", p.ready, "state", p.state, "message", p.message, "dpi", p.dpi, "jobs", p.jobs, "direct", p.usb != null, "lang", p.lang));
                Send(s, 200, origin, D("printers", a, "test", App.TestDir != null)); return;
            }
            if (path == "/job" && first[0] == "GET")
            {
                object j = Jobs.Get(query.StartsWith("id=") ? Uri.UnescapeDataString(query.Substring(3)) : null);
                Send(s, j == null ? 404 : 200, origin, j ?? Err("Bunday ish yo'q")); return;
            }
            if (path == "/print" && first[0] == "POST")
            {
                try { Send(s, 200, origin, Jobs.Add(Parse(body))); }
                catch (PrintError e) { Send(s, 400, origin, Err(e.Message)); }
                return;
            }
            Send(s, 404, origin, Err("topilmadi"));
        }

        static bool GoodOrigin(string o)
        {
            Uri u;
            if (!Uri.TryCreate(o, UriKind.Absolute, out u) || o.Length > 200) return false;
            return u.Scheme == "https" || (u.Scheme == "http" && (u.Host == "localhost" || u.Host == "127.0.0.1"));
        }

        // Sayt birinchi marta ulanganda kompyuter egasidan so'raladi
        static void Pair(Stream s, string origin)
        {
            if (origin == null) { Send(s, 403, null, Err("origin")); return; }
            lock (refused) { DateTime t; if (refused.TryGetValue(origin, out t) && t > DateTime.Now) { Send(s, 429, origin, Err("Ruxsat rad etilgan. Yarim daqiqadan keyin qayta urinib ko'ring.")); return; } }
            if (Interlocked.CompareExchange(ref asking, 1, 0) != 0) { Send(s, 409, origin, Err("Ruxsat oynasi ochiq turibdi. Unga javob bering.")); return; }
            try
            {
                bool yes = App.TestDir != null || Tray.Ask(origin);
                if (!yes) { lock (refused) refused[origin] = DateTime.Now.AddSeconds(30); Send(s, 403, origin, Err("Ruxsat berilmadi")); return; }
                Log.Write("Ruxsat berildi: " + origin);
                Send(s, 200, origin, D("token", Config.Grant(origin)));
            }
            finally { Interlocked.Exchange(ref asking, 0); }
        }

        static double Num(IDictionary<string, object> o, string k, double min, double max, double def)
        {
            object v; if (!o.TryGetValue(k, out v) || v == null) return def;
            double d; try { d = Convert.ToDouble(v, CultureInfo.InvariantCulture); } catch (Exception) { throw new PrintError("Noto'g'ri qiymat: " + k); }
            if (double.IsNaN(d) || d < min || d > max) throw new PrintError("Noto'g'ri qiymat: " + k);
            return d;
        }
        static string Str(IDictionary<string, object> o, string k, int max)
        {
            object v; o.TryGetValue(k, out v); string s = v as string;
            if (string.IsNullOrEmpty(s) || s.Length > max) throw new PrintError("Noto'g'ri qiymat: " + k);
            return s;
        }
        static Job Parse(byte[] body)
        {
            JavaScriptSerializer js = new JavaScriptSerializer(); js.MaxJsonLength = MaxBody * 2;
            IDictionary<string, object> o;
            try { o = js.DeserializeObject(Encoding.UTF8.GetString(body)) as IDictionary<string, object>; } catch (Exception) { o = null; }
            if (o == null) throw new PrintError("So'rov buzilgan");
            Job j = new Job();
            j.id = Str(o, "id", 80); foreach (char ch in j.id) if (!char.IsLetterOrDigit(ch) && ch != '-' && ch != '_') throw new PrintError("Noto'g'ri qiymat: id");
            j.printer = Str(o, "printer", 260);
            j.kind = Str(o, "kind", 20); if (j.kind != "chek" && j.kind != "etiketka") throw new PrintError("Noto'g'ri qiymat: kind");
            j.mode = Str(o, "mode", 10); if (Array.IndexOf(new[] { "driver", "escpos", "tspl", "zpl" }, j.mode) < 0) throw new PrintError("Noto'g'ri qiymat: mode");
            j.dpi = (int)Num(o, "dpi", 100, 1200, 203);
            j.w = Num(o, "w", 10, 250, 58); j.h = Num(o, "h", 5, 3000, 30); j.gap = Num(o, "gap", 0, 30, 2);
            j.dx = Num(o, "dx", -50, 50, 0); j.dy = Num(o, "dy", -50, 50, 0);
            j.density = (int)Num(o, "density", 0, 15, 0);
            object cut; j.cut = o.TryGetValue("cut", out cut) && cut is bool && (bool)cut;
            object ps; o.TryGetValue("pages", out ps); object[] list = ps as object[];
            if (list == null || list.Length == 0 || list.Length > 500) throw new PrintError("Chop etiladigan varaq yo'q");
            int total = 0;
            foreach (object x in list)
            {
                IDictionary<string, object> p = x as IDictionary<string, object>;
                if (p == null) throw new PrintError("So'rov buzilgan");
                Page pg = new Page(); pg.n = (int)Num(p, "n", 1, 2000, 1); total += pg.n;
                if (total > 2000) throw new PrintError("Bir martada 2000 tadan ko'p chiqarib bo'lmaydi");
                try
                {
                    byte[] png = Convert.FromBase64String(Str(p, "png", MaxBody * 2));
                    if (png.Length < 24 || png[0] != 0x89 || png[1] != 0x50) throw new PrintError("Rasm buzilgan");
                    int iw = png[16] << 24 | png[17] << 16 | png[18] << 8 | png[19], ih = png[20] << 24 | png[21] << 16 | png[22] << 8 | png[23];
                    if (iw < 8 || ih < 8 || iw > 4000 || ih > 40000) throw new PrintError("Rasm o'lchami noto'g'ri");
                    using (Image im = Image.FromStream(new MemoryStream(png))) pg.img = new Bitmap(im);
                }
                catch (PrintError) { throw; }
                catch (Exception) { throw new PrintError("Rasm buzilgan"); }
                j.pages.Add(pg);
            }
            return j;
        }

        static string Get(Dictionary<string, string> h, string k) { string v; return h.TryGetValue(k, out v) ? v : null; }
        static Dictionary<string, object> D(params object[] kv) { Dictionary<string, object> d = new Dictionary<string, object>(); for (int i = 0; i < kv.Length; i += 2) d[(string)kv[i]] = kv[i + 1]; return d; }
        static object Err(string m) { return D("error", m); }
        static void Send(Stream s, int code, string origin, object o)
        {
            JavaScriptSerializer js = new JavaScriptSerializer(); js.MaxJsonLength = int.MaxValue;
            byte[] b = o == null ? new byte[0] : Encoding.UTF8.GetBytes(js.Serialize(o));
            StringBuilder t = new StringBuilder("HTTP/1.1 " + code + " X\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: " + b.Length + "\r\n");
            if (origin != null) t.Append("Access-Control-Allow-Origin: " + origin + "\r\nVary: Origin\r\nAccess-Control-Allow-Headers: authorization, content-type\r\nAccess-Control-Allow-Methods: GET, POST\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Max-Age: 600\r\n");
            byte[] head = Encoding.ASCII.GetBytes(t + "\r\n");
            s.Write(head, 0, head.Length); s.Write(b, 0, b.Length); s.Flush();
        }
    }

    // ---------- Soat yonidagi belgi va holat oynasi ----------
    class Tray : ApplicationContext
    {
        static Tray me;
        readonly NotifyIcon icon;
        readonly Control ui = new Control();
        StatusForm form;

        public Tray(bool showNow)
        {
            me = this; ui.CreateControl(); IntPtr force = ui.Handle;
            ContextMenuStrip m = new ContextMenuStrip();
            m.Items.Add("Holatini ko'rish", null, delegate { Show(); });
            ToolStripMenuItem pause = new ToolStripMenuItem("Chop etishni to'xtatib turish"); pause.CheckOnClick = true;
            pause.CheckedChanged += delegate { App.Paused = pause.Checked; }; m.Items.Add(pause);
            ToolStripMenuItem auto = new ToolStripMenuItem("Windows bilan birga yoqilsin"); auto.Checked = Setup.Auto;
            auto.Click += delegate { Setup.SetAuto(!auto.Checked); auto.Checked = Setup.Auto; }; m.Items.Add(auto);
            m.Items.Add("Printerlar oynasi (Windows)", null, delegate { Process.Start("control.exe", "printers"); });
            m.Items.Add("Jurnalni ochish", null, delegate { if (File.Exists(Log.File)) Process.Start("notepad.exe", "\"" + Log.File + "\""); });
            m.Items.Add("Saytlar ruxsatini bekor qilish", null, delegate { Config.Clear(); Tell("Ruxsatlar bekor qilindi", "Sayt keyingi safar yana ruxsat so'raydi."); });
            m.Items.Add(new ToolStripSeparator());
            m.Items.Add("Chiqish", null, delegate { icon.Visible = false; ExitThread(); });
            icon = new NotifyIcon(); icon.Icon = Draw(); icon.Text = "Ombor Pro chop etish"; icon.ContextMenuStrip = m; icon.Visible = true;
            icon.DoubleClick += delegate { Show(); };
            if (showNow) Show();
            if (App.TestDir == null) ThreadPool.RegisterWaitForSingleObject(App.Quit, delegate { try { ui.BeginInvoke((MethodInvoker)delegate { icon.Visible = false; ExitThread(); }); } catch (InvalidOperationException) { } }, null, -1, true);
        }
        void Show() { if (form == null || form.IsDisposed) form = new StatusForm(); form.Show(); form.Activate(); }
        public static void Tell(string t, string s)
        {
            if (me == null || App.TestDir != null) return;
            try { me.ui.BeginInvoke((MethodInvoker)delegate { me.icon.ShowBalloonTip(5000, t, s ?? "", ToolTipIcon.Info); }); } catch (InvalidOperationException) { }
        }
        public static bool Ask(string origin)
        {
            if (me == null) return false;
            return (bool)me.ui.Invoke((Func<bool>)delegate
            {
                using (Form top = new Form())
                {
                    top.TopMost = true; top.ShowInTaskbar = false; top.StartPosition = FormStartPosition.CenterScreen; top.Size = new Size(1, 1); top.Opacity = 0; top.Show(); top.Activate();
                    return MessageBox.Show(top, "Quyidagi sayt shu kompyuterdagi printerlardan foydalanmoqchi:\n\n" + origin + "\n\nBu sizning Ombor Pro saytingiz bo'lsa, \"Ha\" ni bosing.", "Ombor Pro chop etish: ruxsat", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.Yes;
                }
            });
        }
        static Icon Draw()
        {
            using (Bitmap b = new Bitmap(32, 32))
            using (Graphics g = Graphics.FromImage(b))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                using (Brush p = new SolidBrush(Color.FromArgb(79, 70, 229))) g.FillEllipse(p, 0, 0, 31, 31);
                g.FillRectangle(Brushes.White, 10, 6, 12, 7); g.FillRectangle(Brushes.White, 6, 13, 20, 9);
                using (Brush p = new SolidBrush(Color.FromArgb(79, 70, 229))) g.FillRectangle(p, 10, 18, 12, 1);
                g.FillRectangle(Brushes.White, 10, 20, 12, 6);
                return Icon.FromHandle(b.GetHicon());
            }
        }
    }

    class StatusForm : Form
    {
        readonly ListView list = new ListView();
        readonly Label head = new Label(), foot = new Label();
        public StatusForm()
        {
            Text = "Ombor Pro chop etish"; Size = new Size(620, 400); MinimumSize = new Size(480, 320); StartPosition = FormStartPosition.CenterScreen;
            Font = new Font("Segoe UI", 10f); BackColor = Color.White; Padding = new Padding(16);
            head.Dock = DockStyle.Top; head.Height = 60; foot.Dock = DockStyle.Bottom; foot.Height = 64; foot.ForeColor = Color.DimGray;
            list.Dock = DockStyle.Fill; list.View = View.Details; list.FullRowSelect = true; list.BorderStyle = BorderStyle.FixedSingle;
            list.Columns.Add("Printer", 250); list.Columns.Add("Holati", 170); list.Columns.Add("Port", 110);
            Button b = new Button(); b.Text = "Yangilash"; b.Dock = DockStyle.Bottom; b.Height = 36; b.Click += delegate { Fill(); };
            Controls.Add(list); Controls.Add(b); Controls.Add(foot); Controls.Add(head);
            Load += delegate { Fill(); };
        }
        void Fill()
        {
            list.Items.Clear(); int real = 0;
            foreach (Printers.Info p in Printers.List(false))
            {
                if (p.isVirtual) continue;
                real++;
                ListViewItem i = new ListViewItem(new[] { p.name, p.message, p.port }); i.ForeColor = p.ready ? Color.FromArgb(22, 130, 60) : Color.Firebrick; list.Items.Add(i);
            }
            head.Text = real > 0 ? "Dastur ishlayapti. " + real + " ta printer topildi." : "Dastur ishlayapti, lekin printer topilmadi.\nPrinter yoqilganini va USB simi ulanganini tekshiring.";
            head.ForeColor = real > 0 ? Color.FromArgb(17, 24, 39) : Color.Firebrick;
            string[] s = Config.Sites();
            foot.Text = "Ruxsat berilgan saytlar: " + (s.Length == 0 ? "hali yo'q" : string.Join(", ", s)) + "\nBu oynani yopsangiz ham dastur soat yonida ishlab turadi. Versiya " + App.Version;
        }
    }
}
