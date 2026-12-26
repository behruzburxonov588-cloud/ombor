// USB printerga drayversiz, to'g'ridan-to'g'ri yozish. Windows'ning o'z usbprint.sys'i orqali, administrator huquqi kerak emas.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32.SafeHandles;

namespace OmborPrint
{
    static class Usb
    {
        public class Dev { public string name, path, model, lang; public bool dead; }

        [StructLayout(LayoutKind.Sequential)] struct IFACE { public int cb; public Guid g; public int f; public IntPtr r; }
        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr SetupDiGetClassDevs(ref Guid g, string e, IntPtr h, int f);
        [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiEnumDeviceInterfaces(IntPtr s, IntPtr d, ref Guid g, int i, ref IFACE x);
        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr s, ref IFACE x, IntPtr d, int n, out int need, IntPtr i);
        [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern SafeFileHandle CreateFile(string n, uint a, int s, IntPtr p, int c, uint f, IntPtr t);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool WriteFile(SafeFileHandle h, IntPtr b, int n, IntPtr w, IntPtr o);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadFile(SafeFileHandle h, IntPtr b, int n, IntPtr w, IntPtr o);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(SafeFileHandle h, uint c, IntPtr i, int il, IntPtr o, int ol, IntPtr n, IntPtr ov);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetOverlappedResult(SafeFileHandle h, IntPtr o, out int n, bool wait);
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool CancelIoEx(SafeFileHandle h, IntPtr o);

        static readonly object L = new object(); // printer bilan bir vaqtda faqat bitta gaplashuv
        static readonly Dictionary<string, Dev> known = new Dictionary<string, Dev>();
        static readonly HashSet<string> silent = new HashSet<string>(); // holat so'roviga javob bermaydiganlar
        static readonly Dictionary<string, DateTime> probed = new Dictionary<string, DateTime>();
        const string Hung = "Printer qotib qoldi. Uni o'chiring, USB simini ham sug'uring, 10 soniyadan keyin qayta ulab yoqing";
        static readonly Dictionary<string, string> last = new Dictionary<string, string>();

        static SafeFileHandle Open(string path) { return CreateFile(path, 0xC0000000, 3, IntPtr.Zero, 3, 0x40000000, IntPtr.Zero); }

        // Vaqti chegaralangan amal: printer qotib qolsa dastur qotmaydi. Qaytadi: bayt soni yoki -1
        delegate bool Io(IntPtr ov);
        static int Run(SafeFileHandle h, int ms, Io f)
        {
            using (ManualResetEvent e = new ManualResetEvent(false))
            {
                NativeOverlapped o = new NativeOverlapped(); o.EventHandle = e.SafeWaitHandle.DangerousGetHandle();
                IntPtr p = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(NativeOverlapped)));
                try
                {
                    Marshal.StructureToPtr(o, p, false);
                    if (!f(p)) { int c = Marshal.GetLastWin32Error(); if (c != 997) { err = c; return -1; } }
                    int n;
                    if (!e.WaitOne(ms)) { CancelIoEx(h, p); GetOverlappedResult(h, p, out n, true); if (n <= 0) err = 1460; return n > 0 ? n : -1; }
                    if (GetOverlappedResult(h, p, out n, false)) return n;
                    err = Marshal.GetLastWin32Error(); return -1;
                }
                finally { Marshal.FreeHGlobal(p); }
            }
        }
        static int Write(SafeFileHandle h, byte[] data, int from, int len, int ms)
        {
            IntPtr b = Marshal.AllocHGlobal(len);
            try { Marshal.Copy(data, from, b, len); return Run(h, ms, delegate(IntPtr o) { return WriteFile(h, b, len, IntPtr.Zero, o); }); }
            finally { Marshal.FreeHGlobal(b); }
        }
        static byte[] Read(SafeFileHandle h, int ms)
        {
            IntPtr b = Marshal.AllocHGlobal(512);
            try { int n = Run(h, ms, delegate(IntPtr o) { return ReadFile(h, b, 512, IntPtr.Zero, o); }); byte[] r = new byte[Math.Max(0, n)]; Marshal.Copy(b, r, 0, r.Length); return r; }
            finally { Marshal.FreeHGlobal(b); }
        }
        static string Id(SafeFileHandle h) // IEEE 1284: MFG:Printer;MDL:POS-80;CMD:ESC/POS;
        {
            IntPtr b = Marshal.AllocHGlobal(1024);
            try
            {
                int n = Run(h, 1500, delegate(IntPtr o) { return DeviceIoControl(h, 0x220034, IntPtr.Zero, 0, b, 1024, IntPtr.Zero, o); });
                if (n <= 2) return "";
                byte[] r = new byte[n]; Marshal.Copy(b, r, 0, n); return Encoding.ASCII.GetString(r, 2, n - 2);
            }
            finally { Marshal.FreeHGlobal(b); }
        }
        public static string Field(string id, params string[] keys)
        {
            foreach (string part in id.Split(';'))
            {
                int k = part.IndexOf(':'); if (k < 0) continue;
                if (Array.IndexOf(keys, part.Substring(0, k).Trim().ToUpperInvariant()) >= 0) return part.Substring(k + 1).Trim().Trim('\0');
            }
            return "";
        }
        /// Printer qaysi tilda gaplashadi: escpos (chek), tspl yoki zpl (etiketka), "" noma'lum
        public static string Lang(string cmd, string model)
        {
            string c = cmd.ToUpperInvariant(), m = model.ToUpperInvariant();
            if (c.Contains("ESC/POS") || c.Contains("ESCPOS")) return "escpos";
            if (c.Contains("TSPL") || c.Contains("TSC") || c.Contains("XPP")) return "tspl";
            if (c.Contains("ZPL")) return "zpl";
            if (m.Contains("POS")) return "escpos";
            // Xprinter: uch xonali modellar (XP-365B, XP-T361U) etiketka, XP-80 / XP-58 / XP-Q200 chek
            if (System.Text.RegularExpressions.Regex.IsMatch(m, @"XP-?(T|D|H|TT|DT)?[34]\d\d")) return "tspl";
            if (System.Text.RegularExpressions.Regex.IsMatch(m, @"XP-?(58|76|80|90|Q|N|V|S|C)")) return "escpos";
            return "";
        }

        static List<string> Paths()
        {
            List<string> res = new List<string>();
            Guid g = new Guid("28d78fad-5a12-11d1-ae5b-0000f803a8c2");
            IntPtr s = SetupDiGetClassDevs(ref g, null, IntPtr.Zero, 0x12);
            if (s == new IntPtr(-1)) return res;
            try
            {
                for (int i = 0; i < 32; i++)
                {
                    IFACE x = new IFACE(); x.cb = Marshal.SizeOf(typeof(IFACE));
                    if (!SetupDiEnumDeviceInterfaces(s, IntPtr.Zero, ref g, i, ref x)) break;
                    int need; SetupDiGetDeviceInterfaceDetail(s, ref x, IntPtr.Zero, 0, out need, IntPtr.Zero);
                    if (need <= 4) continue;
                    IntPtr b = Marshal.AllocHGlobal(need);
                    try
                    {
                        Marshal.WriteInt32(b, IntPtr.Size == 8 ? 8 : 6);
                        if (SetupDiGetDeviceInterfaceDetail(s, ref x, b, need, out need, IntPtr.Zero)) res.Add(Marshal.PtrToStringUni(new IntPtr(b.ToInt64() + 4)));
                    }
                    finally { Marshal.FreeHGlobal(b); }
                }
            }
            finally { SetupDiDestroyDeviceInfoList(s); }
            return res;
        }

        public static List<Dev> List()
        {
            List<Dev> res = new List<Dev>();
            foreach (string path in Paths())
            {
                Dev d;
                lock (known) known.TryGetValue(path, out d);
                if (d == null)
                {
                    string id = "";
                    lock (L) using (SafeFileHandle h = Open(path)) { if (h.IsInvalid) continue; id = Id(h); }
                    // Qotib qolgan printer nomini aytmaydi: oldin eslab qolinganini olamiz, sozlama yo'qolmasin
                    bool told = id != "";
                    if (told) Remember(path, id); else id = Recall(path);
                    d = new Dev(); d.path = path; d.dead = !told;
                    d.model = Field(id, "MDL", "MODEL"); if (d.model == "") d.model = "Printer";
                    d.lang = Lang(Field(id, "CMD", "COMMAND SET"), d.model);
                    string was; lock (last) last.TryGetValue(path, out was);
                    if (told || was != Hung) Log.Write("USB printer: " + d.model + " (" + d.lang + ") " + (told ? id.Trim('\0', ' ') : "javob bermayapti"));
                    if (told) lock (known) known[path] = d; else lock (last) last[path] = Hung;
                }
                d.name = d.model + " (USB)";
                for (int k = 2; res.Exists(delegate(Dev q) { return q.name == d.name; }); k++) d.name = d.model + " (USB " + k + ")";
                res.Add(d);
            }
            return res;
        }
        static string Book { get { return System.IO.Path.Combine(App.Dir, "usb.txt"); } }
        static void Remember(string path, string id)
        {
            try { if (Recall(path) != id) System.IO.File.AppendAllText(Book, path + "\t" + id.Replace('\t', ' ').Replace('\r', ' ').Replace('\n', ' ') + "\r\n"); } catch (System.IO.IOException) { }
        }
        static string Recall(string path)
        {
            string r = "";
            try { if (System.IO.File.Exists(Book)) foreach (string x in System.IO.File.ReadAllLines(Book)) if (x.StartsWith(path + "\t")) r = x.Substring(path.Length + 1); } catch (System.IO.IOException) { }
            return r;
        }
        public static Dev Find(string name) { foreach (Dev d in List()) if (d.name == name) return d; return null; }

        /// null: hammasi joyida. Sog'lom printerni bezovta qilmaymiz: tez-tez holat so'ralsa, arzon printerlar qotib qoladi.
        /// Holat faqat chop etishdan oldin yoki oldingi safar muammo bo'lgan bo'lsa so'raladi.
        public static string Trouble(Dev d, out bool busy)
        {
            string r; busy = false;
            if (d.dead) return Hung; // nomini ham aytmadi: "ulangan" deb ko'rsatmaymiz
            lock (last)
            {
                DateTime at;
                if (!last.TryGetValue(d.path, out r) || r == null) { if (Monitor.TryEnter(L)) Monitor.Exit(L); else busy = true; return null; }
                if (probed.TryGetValue(d.path, out at) && at > DateTime.Now.AddSeconds(-3)) return r;
                probed[d.path] = DateTime.Now;
            }
            if (!Monitor.TryEnter(L, 50)) { busy = true; lock (last) return last.TryGetValue(d.path, out r) ? r : null; }
            try
            {
                using (SafeFileHandle h = Open(d.path)) r = h.IsInvalid ? "Printer bilan aloqa o'rnatilmadi" : Ask(h, d);
                lock (last) last[d.path] = r;
                return r;
            }
            finally { Monitor.Exit(L); }
        }
        class Dead : Exception { }
        static byte? Query(SafeFileHandle h, params byte[] cmd)
        {
            if (Write(h, cmd, 0, cmd.Length, 3000) != cmd.Length) throw new Dead(); // buyruqni ham olmayapti
            byte[] r = Read(h, 600); return r.Length > 0 ? r[r.Length - 1] : (byte?)null;
        }
        static string Ask(SafeFileHandle h, Dev d) { try { return State(h, d); } catch (Dead) { return Hung; } }
        static string State(SafeFileHandle h, Dev d)
        {
            if (silent.Contains(d.path)) return null;
            if (d.lang == "escpos")
            {
                byte? off = Query(h, 0x10, 4, 2), paper = off == null ? Query(h, 0x10, 4, 4) : null; // DLE EOT. Bitta savol yetadi
                if (off == null && paper == null) { silent.Add(d.path); return null; }
                if (off != null && (off & 0x93) == 0x12)
                {
                    if ((off & 0x04) != 0) return "Printer qopqog'i ochiq";
                    if ((off & 0x20) != 0) return "Qog'oz tugagan";
                    if ((off & 0x40) != 0) return "Printerda xatolik. O'chirib yoqing.";
                }
                if (paper != null && (paper & 0x93) == 0x12 && (paper & 0x60) == 0x60) return "Qog'oz tugagan";
            }
            else if (d.lang == "tspl")
            {
                byte? s = Query(h, 0x1B, 0x21, 0x3F); // ESC ! ?
                if (s == null) { silent.Add(d.path); return null; }
                if ((s & 0x04) != 0) return "Qog'oz tugagan";
                if ((s & 0x01) != 0) return "Printer qopqog'i ochiq";
                if ((s & 0x02) != 0) return "Qog'oz tiqilib qolgan";
                if ((s & 0x08) != 0) return "Bo'yoq lentasi tugagan";
            }
            return null;
        }

        public static void Send(Dev d, byte[] data)
        {
            System.Diagnostics.Stopwatch w = System.Diagnostics.Stopwatch.StartNew();
            try { SendNow(d, data); lock (last) last[d.path] = null; Log.Write("USB: " + d.model + ", " + data.Length + " bayt, " + w.ElapsedMilliseconds + " ms"); }
            catch (PrintError e) { lock (last) last[d.path] = e.Message; Log.Write("USB xato: " + d.model + ", " + data.Length + " baytdan " + sent + " tasi ketdi, " + w.ElapsedMilliseconds + " ms, Windows xatosi " + err); throw; }
        }
        static int sent, err;
        static void SendNow(Dev d, byte[] data)
        {
            sent = 0; err = 0;
            if (d.dead) throw new PrintError(Hung);
            lock (L) using (SafeFileHandle h = Open(d.path))
            {
                if (h.IsInvalid) throw new PrintError("Printer bilan aloqa o'rnatilmadi. USB simini tekshiring.");
                string bad = Ask(h, d);
                if (bad != null) throw new PrintError(bad);
                for (int at = 0; at < data.Length; )
                {
                    int n = Write(h, data, at, Math.Min(4096, data.Length - at), 25000);
                    if (n <= 0)
                    {
                        string why = Ask(h, d) ?? Hung;
                        throw new PrintError(why + (at > 0 ? ". Bir qismi chiqqan bo'lishi mumkin." : ""));
                    }
                    at += n; sent = at;
                }
            }
        }
    }
}
