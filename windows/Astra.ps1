# Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
# Astra (Windows) : compagnon de l'extension. Icône dans la zone de notification, aucune fenêtre.
# - surveille l'appli Zoom (réunion, micro, webcam, partage d'écran) et le dit à l'extension ;
# - met en commun les appels vus par tous les navigateurs (Meet dans Chrome, connexion dans Edge…).
# Rien à installer : PowerShell 5.1 et .NET Framework 4 sont dans Windows 10 et 11.
#
#   powershell -ExecutionPolicy Bypass -File Astra.ps1 [-Diagnostic] [-SimulerZoom] [-Journal]
#
# NON TESTÉ SUR UN VRAI WINDOWS (écrit et relu sur Mac le 17/12/2026) : voir README.md, « Pas encore vérifié ».
param([switch]$Diagnostic, [switch]$SimulerZoom, [switch]$Journal)

$ErrorActionPreference = 'Stop'

# PowerShell 7 (pwsh) n'a pas System.Web.Extensions : on relance avec Windows PowerShell 5.1, en STA (WinForms).
$ps51 = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
if ($PSVersionTable.PSEdition -eq 'Core' -or [System.Threading.Thread]::CurrentThread.GetApartmentState() -ne 'STA') {
    $a = @('-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath)
    if ($Diagnostic) { $a += '-Diagnostic' }
    if ($SimulerZoom) { $a += '-SimulerZoom' }
    if ($Journal) { $a += '-Journal' }
    & $ps51 @a
    exit $LASTEXITCODE
}

$code = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace Astra
{
    public static class Journal
    {
        public static bool Detaille;
        static readonly object verrou = new object();
        static string fichier;

        public static void Ecrire(string message)
        {
            string ligne = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff") + " " + message;
            lock (verrou)
            {
                try
                {
                    if (fichier == null)
                    {
                        string dossier = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Astra");
                        Directory.CreateDirectory(dossier);
                        fichier = Path.Combine(dossier, "astra.log");
                    }
                    if (File.Exists(fichier) && new FileInfo(fichier).Length > 1000000) File.Delete(fichier);
                    File.AppendAllText(fichier, ligne + Environment.NewLine, Encoding.UTF8);
                }
                catch { }
                if (Detaille) Console.WriteLine(ligne);
            }
        }
    }

    public class EtatZoom
    {
        public bool Lance, EnAppel, MicOuvert, CameraAllumee, Partage;
        public List<string> Signaux = new List<string>();

        public string Cle()
        {
            return Lance + "|" + EnAppel + "|" + MicOuvert + "|" + CameraAllumee + "|" + Partage + "|" + string.Join(",", Signaux.ToArray());
        }
    }

    public static class Detection
    {
        // Processus de réunion de Zoom (Windows) : CptHost = partage d'écran ; aomhost = hôte de réunion.
        static readonly string[] Reunion = new string[] { "aomhost64", "aomhost", "CptHost", "zCCIMeetingHost", "ZoomMeeting" };

        public static EtatZoom Zoom(bool simuler)
        {
            EtatZoom e = new EtatZoom();
            if (simuler)
            {
                e.Lance = true; e.EnAppel = true; e.MicOuvert = true; e.CameraAllumee = true;
                e.Signaux.Add("simulation");
                return e;
            }
            Dictionary<string, bool> noms = new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
            foreach (Process p in Process.GetProcesses())
            {
                try { noms[p.ProcessName] = true; } catch { }
                p.Dispose();
            }
            e.Lance = noms.ContainsKey("Zoom");
            foreach (string n in Reunion) if (noms.ContainsKey(n)) e.Signaux.Add(n);
            if (!e.Lance && e.Signaux.Count == 0) return e;
            e.Partage = noms.ContainsKey("CptHost");
            e.MicOuvert = EnUsage("microphone");
            e.CameraAllumee = EnUsage("webcam");
            if (e.MicOuvert) e.Signaux.Add("micro");
            if (e.CameraAllumee) e.Signaux.Add("webcam");
            // En réunion = Zoom se sert du micro, de la webcam ou partage l'écran (ce qui peut faire fuiter un mot de passe).
            // Les autres processus ne servent qu'au diagnostic : on ne sait pas s'ils tournent aussi hors réunion sous Windows.
            e.EnAppel = e.MicOuvert || e.CameraAllumee || e.Partage;
            return e;
        }

        // Windows note chaque appli qui utilise le micro ou la webcam :
        // HKCU\...\CapabilityAccessManager\ConsentStore\<microphone|webcam>\NonPackaged\<chemin avec # à la place de \>
        // LastUsedTimeStop = 0 (et LastUsedTimeStart > 0) = en cours d'utilisation.
        public static bool EnUsage(string capacite)
        {
            string chemin = @"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\" + capacite + @"\NonPackaged";
            try
            {
                using (RegistryKey cle = Registry.CurrentUser.OpenSubKey(chemin))
                {
                    if (cle == null) return false;
                    foreach (string nom in cle.GetSubKeyNames())
                    {
                        if (nom.IndexOf("zoom", StringComparison.OrdinalIgnoreCase) < 0) continue;
                        using (RegistryKey sc = cle.OpenSubKey(nom))
                        {
                            if (sc == null) continue;
                            object debut = sc.GetValue("LastUsedTimeStart");
                            object fin = sc.GetValue("LastUsedTimeStop");
                            if (debut is long && fin is long && (long)fin == 0 && (long)debut > 0) return true;
                        }
                    }
                }
            }
            catch (Exception ex) { Journal.Ecrire("registre " + capacite + " : " + ex.Message); }
            return false;
        }

        public static List<string> EntreesRegistre(string capacite)
        {
            List<string> r = new List<string>();
            string chemin = @"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\" + capacite + @"\NonPackaged";
            try
            {
                using (RegistryKey cle = Registry.CurrentUser.OpenSubKey(chemin))
                {
                    if (cle == null) return r;
                    foreach (string nom in cle.GetSubKeyNames())
                    {
                        if (nom.IndexOf("zoom", StringComparison.OrdinalIgnoreCase) < 0) continue;
                        using (RegistryKey sc = cle.OpenSubKey(nom))
                        {
                            object fin = sc == null ? null : sc.GetValue("LastUsedTimeStop");
                            r.Add(nom + " (LastUsedTimeStop=" + (fin == null ? "?" : fin.ToString()) + ")");
                        }
                    }
                }
            }
            catch { }
            return r;
        }
    }

    public class ClientExtension
    {
        public int Id;
        public TcpClient Tcp;
        public NetworkStream Flux;
        public readonly object VerrouEnvoi = new object();
        public bool Ouvert;
        public bool Bonjour;
        public string Navigateur = "Navigateur";
        public List<Dictionary<string, object>> Appels = new List<Dictionary<string, object>>();
        public bool PageSensible;
        public string DernierEnvoi = "";
    }

    // Serveur WebSocket minimal (RFC 6455) sur 127.0.0.1:47823. Origine autre que l'extension Astra = 403 et coupure.
    public class Serveur
    {
        public const int Port = 47823;
        static readonly string[] Origines = new string[] {
            "chrome-extension://ibkhefnjicphhdjjdeahjacfacefbegd",
            "extension://ibkhefnjicphhdjjdeahjacfacefbegd"
        };
        const int TailleMax = 256 * 1024;

        public readonly object Verrou = new object();
        public readonly Dictionary<int, ClientExtension> Clients = new Dictionary<int, ClientExtension>();
        public Action SurChangement;
        public Func<ClientExtension, Dictionary<string, object>> EtatPour;
        TcpListener ecouteur;
        int prochainId = 1;
        // JavaScriptSerializer n'est pas sûr entre fils d'exécution : un par appel.
        static JavaScriptSerializer Json() { return new JavaScriptSerializer(); }

        public void Demarrer()
        {
            ecouteur = new TcpListener(IPAddress.Loopback, Port);
            ecouteur.Start();
            Thread t = new Thread(Accepter);
            t.IsBackground = true;
            t.Start();
            System.Threading.Timer ping = new System.Threading.Timer(delegate (object o)
            {
                foreach (ClientExtension c in Copie()) EnvoyerTexte(c, "{\"t\":\"ping\"}");
            }, null, 20000, 20000);
            GC.KeepAlive(ping);
            pingGarde = ping;
        }
        System.Threading.Timer pingGarde;

        public List<ClientExtension> Copie()
        {
            lock (Verrou) { return new List<ClientExtension>(Clients.Values); }
        }

        void Accepter()
        {
            while (true)
            {
                TcpClient tcp;
                try { tcp = ecouteur.AcceptTcpClient(); }
                catch (Exception ex) { Journal.Ecrire("accept : " + ex.Message); Thread.Sleep(500); continue; }
                ClientExtension c = new ClientExtension();
                c.Tcp = tcp;
                lock (Verrou) { c.Id = prochainId++; }
                Thread t = new Thread(delegate () { Lire(c); });
                t.IsBackground = true;
                t.Start();
            }
        }

        static bool LireExactement(NetworkStream f, byte[] tampon, int n)
        {
            int lu = 0;
            while (lu < n)
            {
                int r = f.Read(tampon, lu, n - lu);
                if (r <= 0) return false;
                lu += r;
            }
            return true;
        }

        void Lire(ClientExtension c)
        {
            try
            {
                c.Tcp.ReceiveTimeout = 3000;
                c.Flux = c.Tcp.GetStream();
                if (!PoigneeDeMain(c)) { c.Tcp.Close(); return; }
                c.Tcp.ReceiveTimeout = 0;
                MemoryStream fragments = new MemoryStream();
                byte[] tete = new byte[2];
                while (true)
                {
                    if (!LireExactement(c.Flux, tete, 2)) break;
                    bool fin = (tete[0] & 0x80) != 0;
                    int rsv = tete[0] & 0x70;
                    int opcode = tete[0] & 0x0F;
                    bool masque = (tete[1] & 0x80) != 0;
                    long longueur = tete[1] & 0x7F;
                    if (rsv != 0 || !masque) break;
                    if (longueur == 126)
                    {
                        byte[] l = new byte[2];
                        if (!LireExactement(c.Flux, l, 2)) break;
                        longueur = (l[0] << 8) | l[1];
                    }
                    else if (longueur == 127)
                    {
                        byte[] l = new byte[8];
                        if (!LireExactement(c.Flux, l, 8)) break;
                        longueur = 0;
                        for (int i = 0; i < 8; i++) longueur = (longueur << 8) | l[i];
                    }
                    if (longueur < 0 || longueur > TailleMax) break;
                    byte[] cle = new byte[4];
                    if (!LireExactement(c.Flux, cle, 4)) break;
                    byte[] charge = new byte[longueur];
                    if (longueur > 0 && !LireExactement(c.Flux, charge, (int)longueur)) break;
                    for (int i = 0; i < charge.Length; i++) charge[i] ^= cle[i % 4];

                    if (opcode == 0x8) { EnvoyerTrame(c, 0x8, new byte[0]); break; }
                    if (opcode == 0x9) { EnvoyerTrame(c, 0xA, charge); continue; }
                    if (opcode == 0xA) continue;
                    if (opcode == 0x1 || opcode == 0x0)
                    {
                        fragments.Write(charge, 0, charge.Length);
                        if (fragments.Length > TailleMax) break;
                        if (fin)
                        {
                            string texte = Encoding.UTF8.GetString(fragments.ToArray());
                            fragments.SetLength(0);
                            Traiter(c, texte);
                        }
                    }
                }
            }
            catch (Exception ex) { if (Journal.Detaille) Journal.Ecrire("connexion : " + ex.Message); }
            finally
            {
                bool etait;
                lock (Verrou) { etait = Clients.Remove(c.Id); }
                try { c.Tcp.Close(); } catch { }
                if (etait)
                {
                    Journal.Ecrire("extension déconnectée (" + c.Navigateur + ")");
                    if (SurChangement != null) SurChangement();
                }
            }
        }

        bool PoigneeDeMain(ClientExtension c)
        {
            // Lecture de l'en-tête HTTP jusqu'à \r\n\r\n (8 Ko au plus).
            MemoryStream m = new MemoryStream();
            byte[] un = new byte[1];
            while (m.Length < 8192)
            {
                if (c.Flux.Read(un, 0, 1) <= 0) return false;
                m.WriteByte(un[0]);
                long n = m.Length;
                if (n >= 4)
                {
                    byte[] b = m.GetBuffer();
                    if (b[n - 4] == 13 && b[n - 3] == 10 && b[n - 2] == 13 && b[n - 1] == 10) break;
                }
            }
            string requete = Encoding.UTF8.GetString(m.ToArray());
            string[] lignes = requete.Split(new string[] { "\r\n" }, StringSplitOptions.None);
            Dictionary<string, string> entetes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            for (int i = 1; i < lignes.Length; i++)
            {
                int p = lignes[i].IndexOf(':');
                if (p > 0) entetes[lignes[i].Substring(0, p).Trim()] = lignes[i].Substring(p + 1).Trim();
            }
            string origine, upgrade, version, cleWs;
            entetes.TryGetValue("Origin", out origine);
            entetes.TryGetValue("Upgrade", out upgrade);
            entetes.TryGetValue("Sec-WebSocket-Version", out version);
            entetes.TryGetValue("Sec-WebSocket-Key", out cleWs);
            bool origineOk = origine != null && Array.IndexOf(Origines, origine) >= 0;
            if (!lignes[0].StartsWith("GET ") || upgrade == null || upgrade.ToLowerInvariant() != "websocket" || version != "13" || string.IsNullOrEmpty(cleWs) || !origineOk)
            {
                Journal.Ecrire("connexion refusée (origine « " + (origine ?? "") + " »)");
                byte[] refus = Encoding.ASCII.GetBytes("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                try { c.Flux.Write(refus, 0, refus.Length); } catch { }
                return false;
            }
            string accept;
            using (SHA1 sha = SHA1.Create())
            {
                accept = Convert.ToBase64String(sha.ComputeHash(Encoding.ASCII.GetBytes(cleWs + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
            }
            byte[] ok = Encoding.ASCII.GetBytes("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
            lock (c.VerrouEnvoi) { c.Flux.Write(ok, 0, ok.Length); }
            c.Ouvert = true;
            return true;
        }

        void Traiter(ClientExtension c, string texte)
        {
            Dictionary<string, object> m;
            try { m = Json().Deserialize<Dictionary<string, object>>(texte); } catch { return; }
            if (m == null || !m.ContainsKey("t")) return;
            string t = m["t"] as string;
            if (t == "bonjour")
            {
                string nav = m.ContainsKey("navigateur") ? (m["navigateur"] as string) : null;
                c.Navigateur = Couper(nav ?? "Navigateur", 40);
                bool nouveau = false;
                lock (Verrou) { if (!Clients.ContainsKey(c.Id)) { Clients[c.Id] = c; nouveau = true; } }
                if (nouveau) { Journal.Ecrire("extension connectée (" + c.Navigateur + ")"); EnvoyerEtat(c, true); }
                if (SurChangement != null) SurChangement();
            }
            else if (t == "etat")
            {
                lock (Verrou) { if (!Clients.ContainsKey(c.Id)) return; }
                List<Dictionary<string, object>> appels = new List<Dictionary<string, object>>();
                object[] liste = m.ContainsKey("appels") ? m["appels"] as object[] : null;
                System.Collections.ArrayList liste2 = m.ContainsKey("appels") ? m["appels"] as System.Collections.ArrayList : null;
                List<object> elements = new List<object>();
                if (liste != null) elements.AddRange(liste);
                if (liste2 != null) foreach (object o in liste2) elements.Add(o);
                foreach (object o in elements)
                {
                    Dictionary<string, object> a = o as Dictionary<string, object>;
                    if (a == null || appels.Count >= 20) continue;
                    Dictionary<string, object> propre = new Dictionary<string, object>();
                    foreach (string k in new string[] { "cle", "app", "libelle", "navigateur" })
                        if (a.ContainsKey(k) && a[k] is string) propre[k] = Couper((string)a[k], 60);
                    foreach (string k in new string[] { "micro", "camera" })
                        propre[k] = (a.ContainsKey(k) && a[k] is bool) ? a[k] : null;
                    propre["partage"] = a.ContainsKey("partage") && a["partage"] is bool && (bool)a["partage"];
                    appels.Add(propre);
                }
                lock (Verrou)
                {
                    c.Appels = appels;
                    c.PageSensible = m.ContainsKey("pageSensible") && m["pageSensible"] is bool && (bool)m["pageSensible"];
                }
                if (SurChangement != null) SurChangement();
            }
        }

        static string Couper(string s, int n) { return s.Length > n ? s.Substring(0, n) : s; }

        public void EnvoyerEtat(ClientExtension c, bool force)
        {
            if (EtatPour == null) return;
            string texte = Json().Serialize(EtatPour(c));
            if (!force && texte == c.DernierEnvoi) return;
            c.DernierEnvoi = texte;
            EnvoyerTexte(c, texte);
        }

        public void Diffuser()
        {
            foreach (ClientExtension c in Copie()) EnvoyerEtat(c, false);
        }

        void EnvoyerTexte(ClientExtension c, string texte) { EnvoyerTrame(c, 0x1, Encoding.UTF8.GetBytes(texte)); }

        void EnvoyerTrame(ClientExtension c, int opcode, byte[] charge)
        {
            if (!c.Ouvert) return;
            MemoryStream t = new MemoryStream();
            t.WriteByte((byte)(0x80 | opcode));
            if (charge.Length < 126) t.WriteByte((byte)charge.Length);
            else if (charge.Length <= 0xFFFF) { t.WriteByte(126); t.WriteByte((byte)(charge.Length >> 8)); t.WriteByte((byte)(charge.Length & 0xFF)); }
            else { t.WriteByte(127); for (int i = 7; i >= 0; i--) t.WriteByte((byte)(((long)charge.Length >> (i * 8)) & 0xFF)); }
            t.Write(charge, 0, charge.Length);
            byte[] tout = t.ToArray();
            try { lock (c.VerrouEnvoi) { c.Flux.Write(tout, 0, tout.Length); } }
            catch { try { c.Tcp.Close(); } catch { } }
        }
    }

    public class Appli : ApplicationContext
    {
        readonly bool simuler;
        readonly Serveur serveur = new Serveur();
        readonly NotifyIcon icone = new NotifyIcon();
        readonly System.Windows.Forms.Timer minuteur = new System.Windows.Forms.Timer();
        readonly SynchronizationContext ui;
        EtatZoom zoom = new EtatZoom();

        public Appli(bool simulerZoom)
        {
            simuler = simulerZoom;
            ui = SynchronizationContext.Current ?? new WindowsFormsSynchronizationContext();
            serveur.EtatPour = EtatPour;
            serveur.SurChangement = delegate () { ui.Post(delegate (object o) { Changement(); }, null); };
            try { serveur.Demarrer(); }
            catch (Exception ex) { Journal.Ecrire("serveur impossible (Astra déjà lancé ?) : " + ex.Message); }

            icone.Icon = SystemIcons.Shield;
            icone.Text = "Astra : aucun appel";
            icone.Visible = true;
            icone.ContextMenuStrip = new ContextMenuStrip();
            icone.ContextMenuStrip.Opening += delegate (object s, System.ComponentModel.CancelEventArgs e) { ConstruireMenu(); e.Cancel = false; };
            ConstruireMenu();

            minuteur.Interval = 500;
            minuteur.Tick += delegate (object s, EventArgs e) { Boucle(); };
            minuteur.Start();
            Journal.Ecrire("Astra démarré (" + (simuler ? "Zoom simulé" : "surveillance réelle") + ")");
            Boucle();
        }

        void Boucle()
        {
            EtatZoom z;
            try { z = Detection.Zoom(simuler); } catch (Exception ex) { Journal.Ecrire("détection : " + ex.Message); return; }
            if (z.Cle() != zoom.Cle())
            {
                if (z.EnAppel != zoom.EnAppel || z.MicOuvert != zoom.MicOuvert || z.CameraAllumee != zoom.CameraAllumee || z.Partage != zoom.Partage)
                    Journal.Ecrire("Zoom : " + (z.EnAppel ? "en réunion" : "pas en réunion") + " micro=" + z.MicOuvert + " webcam=" + z.CameraAllumee + " partage=" + z.Partage + " [" + string.Join(",", z.Signaux.ToArray()) + "]");
                zoom = z;
                Changement();
            }
        }

        void Changement()
        {
            serveur.Diffuser();
            int appels = 0;
            foreach (ClientExtension c in serveur.Copie()) appels += c.Appels.Count;
            string t = zoom.EnAppel || appels > 0 ? "Astra : en appel" : "Astra : aucun appel";
            icone.Text = t;
        }

        Dictionary<string, object> EtatPour(ClientExtension client)
        {
            List<object> autres = new List<object>();
            foreach (ClientExtension c in serveur.Copie()) if (c.Id != client.Id) foreach (Dictionary<string, object> a in c.Appels) autres.Add(a);
            Dictionary<string, object> r = new Dictionary<string, object>();
            r["t"] = "etat";
            r["plateforme"] = "windows";
            r["appels"] = autres;
            if (zoom.Lance || zoom.EnAppel)
            {
                Dictionary<string, object> z = new Dictionary<string, object>();
                z["enAppel"] = zoom.EnAppel;
                z["micOuvert"] = zoom.MicOuvert;
                z["cameraAllumee"] = zoom.CameraAllumee;
                z["partage"] = zoom.Partage;
                r["zoom"] = z;
            }
            else r["zoom"] = null;
            return r;
        }

        void ConstruireMenu()
        {
            ContextMenuStrip m = icone.ContextMenuStrip;
            m.Items.Clear();
            Info(m, "Astra : protection en appel");
            m.Items.Add(new ToolStripSeparator());
            if (!zoom.Lance && !zoom.EnAppel) Info(m, "Appli Zoom : pas lancée");
            else if (zoom.EnAppel) Info(m, "Appli Zoom : en réunion" + (zoom.MicOuvert ? ", micro ouvert" : "") + (zoom.CameraAllumee ? ", webcam allumée" : "") + (zoom.Partage ? ", partage d'écran" : ""));
            else Info(m, "Appli Zoom : pas en réunion");
            List<ClientExtension> clients = serveur.Copie();
            if (clients.Count == 0) Info(m, "Extension : pas connectée");
            foreach (ClientExtension c in clients) Info(m, c.Navigateur + " : extension connectée" + (c.Appels.Count > 0 ? " (en appel)" : ""));
            m.Items.Add(new ToolStripSeparator());
            m.Items.Add("Ouvrir le journal", null, delegate (object s, EventArgs e)
            {
                string f = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Astra\astra.log");
                if (File.Exists(f)) Process.Start("notepad.exe", "\"" + f + "\"");
            });
            m.Items.Add("Quitter Astra", null, delegate (object s, EventArgs e)
            {
                Journal.Ecrire("quitté");
                icone.Visible = false;
                Environment.Exit(0);
            });
        }

        static void Info(ContextMenuStrip m, string texte)
        {
            ToolStripMenuItem i = new ToolStripMenuItem(texte);
            i.Enabled = false;
            m.Items.Add(i);
        }
    }

    public static class Programme
    {
        public static void Lancer(bool diagnostic, bool simulerZoom, bool journal)
        {
            Journal.Detaille = journal;
            if (diagnostic)
            {
                EtatZoom z = Detection.Zoom(simulerZoom);
                Console.WriteLine("Zoom lancé : " + z.Lance);
                Console.WriteLine("Zoom en réunion : " + z.EnAppel);
                Console.WriteLine("Micro utilisé par Zoom : " + z.MicOuvert);
                Console.WriteLine("Webcam utilisée par Zoom : " + z.CameraAllumee);
                Console.WriteLine("Partage d'écran (CptHost) : " + z.Partage);
                Console.WriteLine("Signaux : " + string.Join(", ", z.Signaux.ToArray()));
                foreach (string e in Detection.EntreesRegistre("microphone")) Console.WriteLine("Registre micro : " + e);
                foreach (string e in Detection.EntreesRegistre("webcam")) Console.WriteLine("Registre webcam : " + e);
                return;
            }
            bool seul;
            using (Mutex verrou = new Mutex(true, @"Local\AstraProtectionEnAppel", out seul))
            {
                if (!seul) { Journal.Ecrire("déjà lancé : on quitte"); return; }
                Application.EnableVisualStyles();
                try { Application.SetCompatibleTextRenderingDefault(false); } catch { }
                SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());
                Application.Run(new Appli(simulerZoom));
                GC.KeepAlive(verrou);
            }
        }
    }
}
'@

Add-Type -TypeDefinition $code -Language CSharp -ReferencedAssemblies 'System.Windows.Forms', 'System.Drawing', 'System.Web.Extensions'
[Astra.Programme]::Lancer($Diagnostic.IsPresent, $SimulerZoom.IsPresent, $Journal.IsPresent)
