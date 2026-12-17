// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra (Mac) : compagnon de l'extension. Icône dans la barre des menus, aucune fenêtre.
// - surveille l'appli Zoom (réunion, micro, caméra, partage d'écran) et le dit à l'extension ;
// - met en commun les appels vus par tous les navigateurs (Meet dans Chrome, connexion dans Dia…) ;
// - alerte quand un champ mot de passe prend le clavier hors navigateur suivi (Safari, applis, macOS) pendant un appel.
//
// Options : --diagnostic (état en JSON puis quitte) · --debug (journal détaillé) · --simuler-zoom · --test-alerte · --sans-barre
import AppKit

let arguments = Set(CommandLine.arguments.dropFirst())

enum Journal {
  static let detaille = arguments.contains("--debug")
  static let fichier: URL = {
    let dossier = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/Astra")
    try? FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
    return dossier.appendingPathComponent("astra.log")
  }()
  static let format: DateFormatter = { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd HH:mm:ss.SSS"; return f }()

  static func ecrire(_ message: String) {
    let ligne = "\(format.string(from: Date())) \(message)\n"
    if detaille { FileHandle.standardError.write(Data(ligne.utf8)) }
    if let a = try? FileManager.default.attributesOfItem(atPath: fichier.path), (a[.size] as? Int ?? 0) > 1_000_000 {
      try? FileManager.default.removeItem(at: fichier)
    }
    if let h = try? FileHandle(forWritingTo: fichier) {
      h.seekToEndOfFile(); h.write(Data(ligne.utf8)); try? h.close()
    } else {
      try? Data(ligne.utf8).write(to: fichier)
    }
  }
}

// ─────────────── Diagnostic (sans interface) ───────────────

if arguments.contains("--diagnostic") {
  let z = Detection.zoom(simuler: arguments.contains("--simuler-zoom"))
  let s = Detection.saisieSecurisee()
  let etat: [String: Any] = [
    "zoom": ["lance": z.lance, "enAppel": z.enAppel, "micOuvert": z.micOuvert, "cameraAllumee": z.cameraAllumee, "partage": z.partage, "signaux": z.signaux],
    "processusMicro": Detection.processusMicro(),
    "cameraAllumee": Detection.cameraAllumee(),
    "saisieSecurisee": ["active": s.active, "appli": s.appli, "bundle": s.bundle, "pid": Int(s.pid)],
    "processusZoom": Detection.nomsProcessus().filter { $0.lowercased().contains("zoom") || Detection.processusReunion.contains($0) || $0 == "caphost" }.sorted(),
  ]
  let d = try! JSONSerialization.data(withJSONObject: etat, options: [.prettyPrinted, .sortedKeys])
  print(String(decoding: d, as: UTF8.self))
  exit(0)
}

// ─────────────── Application ───────────────

final class Controleur: NSObject, NSApplicationDelegate, NSMenuDelegate {
  // Navigateurs qui peuvent avoir l'extension (elle gère alors l'alerte dans la page).
  static let navigateurs: Set<String> = [
    "company.thebrowser.dia", "company.thebrowser.Browser", "com.google.Chrome", "com.google.Chrome.beta", "com.google.Chrome.canary",
    "com.microsoft.edgemac", "com.brave.Browser", "org.chromium.Chromium", "com.vivaldi.Vivaldi", "com.operasoftware.Opera",
    "com.google.chrome.for.testing",
  ]
  // Terminaux : leur « saisie sécurisée » est une option permanente, pas un mot de passe demandé.
  static let ignores: Set<String> = ["com.apple.Terminal", "com.googlecode.iterm2", "dev.warp.Warp-Stable", "com.mitchellh.ghostty", "net.kovidgoyal.kitty", "io.alacritty"]

  let simulerZoom = arguments.contains("--simuler-zoom")
  let serveur = Serveur()
  let alerte = PanneauAlerte()
  var element: NSStatusItem?
  var zoom = EtatZoom()
  var saisie = SaisieSecurisee()
  var saisieDepuis = Date.distantPast
  var saisieIgnoree = ""
  var testJusqua = Date.distantPast
  var tic = 0

  func applicationDidFinishLaunching(_ n: Notification) {
    let autres = NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? "com.jules.astra").filter { $0 != .current }
    if !autres.isEmpty && Bundle.main.bundleIdentifier != nil { Journal.ecrire("déjà lancé : on quitte"); exit(0) }

    serveur.etatPour = { [weak self] client in self?.etatPour(client) ?? [:] }
    serveur.surChangement = { [weak self] in self?.changement() }
    do { try serveur.demarrer() } catch { Journal.ecrire("serveur impossible : \(error)") }
    alerte.surFermer = { [weak self] in
      guard let self else { return }
      self.saisieIgnoree = self.cleSaisie()
      self.testJusqua = .distantPast
    }
    if !arguments.contains("--sans-barre") { creerBarre() }
    if arguments.contains("--test-alerte") { testJusqua = Date().addingTimeInterval(10) }
    Journal.ecrire("Astra démarré (\(simulerZoom ? "Zoom simulé" : "surveillance réelle"))")
    Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in self?.boucle() }
    boucle()
  }

  // Toutes les 250 ms : saisie sécurisée ; toutes les 500 ms : Zoom.
  func boucle() {
    tic += 1
    var change = false
    let s = Detection.saisieSecurisee()
    if s.active != saisie.active || s.pid != saisie.pid {
      if s.active { saisieDepuis = Date() }
      saisie = s
      change = true
      Journal.ecrire(s.active ? "saisie sécurisée : \(s.appli) (\(s.bundle))" : "saisie sécurisée terminée")
    }
    if tic % 2 == 1 {
      let z = Detection.zoom(simuler: simulerZoom)
      if z != zoom {
        if z.enAppel != zoom.enAppel || z.partage != zoom.partage || z.micOuvert != zoom.micOuvert || z.cameraAllumee != zoom.cameraAllumee {
          Journal.ecrire("Zoom : \(z.enAppel ? "en réunion" : "pas en réunion") micro=\(z.micOuvert) caméra=\(z.cameraAllumee) partage=\(z.partage) [\(z.signaux.joined(separator: ","))]")
        }
        zoom = z
        change = true
      }
    }
    if Journal.detaille && tic % 4 == 0 {
      Journal.ecrire("… zoom=\(zoom.enAppel) micro=\(zoom.micOuvert) caméra=\(zoom.cameraAllumee) partage=\(zoom.partage) saisie=\(saisie.active ? saisie.appli : "-") extensions=\(serveur.clients.count) appelsNav=\(serveur.clients.values.flatMap { $0.appels }.count)")
    }
    if change { changement() } else { evaluer() }
  }

  func changement() {
    serveur.diffuser()
    evaluer()
    majBarre()
  }

  func etatPour(_ client: ClientExtension) -> [String: Any] {
    let autres = serveur.clients.values.filter { $0.id != client.id }.flatMap { $0.appels }
    let z: Any = zoom.lance || zoom.enAppel
      ? ["enAppel": zoom.enAppel, "micOuvert": zoom.micOuvert, "cameraAllumee": zoom.cameraAllumee, "partage": zoom.partage] as [String: Any]
      : NSNull()
    return ["t": "etat", "plateforme": "mac", "zoom": z, "appels": autres]
  }

  func cleSaisie() -> String { "\(saisie.pid)-\(saisieDepuis.timeIntervalSince1970)" }

  var appelsNavigateurs: [[String: Any]] { serveur.clients.values.flatMap { $0.appels } }

  func evaluer() {
    if Date() < testJusqua {
      alerte.afficher(titre: "Stop, coupe ton micro et ta caméra", texte: "Test d'Astra : voilà ce que tu verras si un mot de passe est demandé pendant un appel.", details: "Zoom : micro ⌘⇧A · caméra ⌘⇧V", son: false)
      return
    }
    let enAppel = zoom.enAppel || !appelsNavigateurs.isEmpty
    guard enAppel, saisie.active, !Controleur.ignores.contains(saisie.bundle), saisie.pid != getpid() else { alerte.cacher(); majBarre(); return }
    // Alerte « mot de passe » désactivée dans les réglages de l'extension (par tous les navigateurs connectés).
    if !serveur.clients.isEmpty && serveur.clients.values.allSatisfy({ !$0.identifiants }) { alerte.cacher(); majBarre(); return }
    let age = Date().timeIntervalSince(saisieDepuis)
    if age > 120 || cleSaisie() == saisieIgnoree { alerte.cacher(); return }
    if Controleur.navigateurs.contains(saisie.bundle) {
      // L'extension a peut-être déjà mis l'alerte dans la page : on lui laisse 350 ms pour le dire.
      if age < 0.35 { return }
      let extensionGere = serveur.clients.values.contains { $0.pageSensible || Date().timeIntervalSince($0.pageSensibleA) < 3 }
      if extensionGere { alerte.cacher(); return }
    }
    alerte.afficher(titre: "Stop, coupe ton micro et ta caméra", texte: texteAlerte(), details: detailsAlerte(), son: true)
    majBarre()
  }

  func nomAppli() -> String {
    switch saisie.bundle {
    case "com.apple.SecurityAgent", "com.apple.loginwindow", "com.apple.coreservices.uiagent": return "macOS"
    default: return saisie.appli.isEmpty ? "Une appli" : saisie.appli
    }
  }

  func sourcesTexte() -> String {
    var s: [String] = []
    if zoom.enAppel { s.append("Zoom") }
    for a in appelsNavigateurs { if let l = a["libelle"] as? String, !s.contains(l) { s.append(l) } }
    return s.joined(separator: ", ")
  }

  func texteAlerte() -> String {
    "Tu es en appel (\(sourcesTexte())) et \(nomAppli()) attend un mot de passe. C'est dangereux : quelqu'un pourrait voir ou entendre tes identifiants."
  }

  func detailsAlerte() -> String {
    var d: [String] = []
    if zoom.enAppel {
      d.append("Zoom : micro ⌘⇧A · caméra ⌘⇧V" + (zoom.partage ? " · arrête le partage ⌘⇧S" : ""))
    }
    if appelsNavigateurs.contains(where: { ($0["app"] as? String) == "meet" }) { d.append("Meet : micro ⌘D · caméra ⌘E") }
    if appelsNavigateurs.contains(where: { ($0["partage"] as? Bool) == true }) { d.append("Tu partages ton écran") }
    return d.joined(separator: "   ·   ")
  }

  // ─────────────── Barre des menus ───────────────

  func creerBarre() {
    let e = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    let menu = NSMenu()
    menu.delegate = self
    e.menu = menu
    element = e
    majBarre()
  }

  func majBarre() {
    guard let bouton = element?.button else { return }
    let enAppel = zoom.enAppel || !appelsNavigateurs.isEmpty
    let nom = alerte.visible ? "exclamationmark.shield.fill" : enAppel ? "lock.shield.fill" : "lock.shield"
    if bouton.image?.accessibilityDescription != nom {
      let img = NSImage(systemSymbolName: nom, accessibilityDescription: nom)
      img?.isTemplate = !alerte.visible
      bouton.image = img
      bouton.contentTintColor = alerte.visible ? .systemRed : nil
    }
    bouton.toolTip = enAppel ? "Astra : en appel (\(sourcesTexte()))" : "Astra : aucun appel"
  }

  func menuNeedsUpdate(_ menu: NSMenu) {
    menu.removeAllItems()
    func info(_ t: String) { let i = NSMenuItem(title: t, action: nil, keyEquivalent: ""); i.isEnabled = false; menu.addItem(i) }
    info("Astra : protection en appel")
    menu.addItem(.separator())
    if !zoom.lance && !zoom.enAppel { info("Appli Zoom : pas lancée") }
    else if zoom.enAppel {
      info("Appli Zoom : en réunion" + (zoom.micOuvert ? ", micro ouvert" : ", micro fermé") + (zoom.cameraAllumee ? ", caméra allumée" : "") + (zoom.partage ? ", partage d'écran" : ""))
    } else { info("Appli Zoom : pas en réunion") }
    if serveur.clients.isEmpty {
      info("Extension : pas connectée (Meet et pages d'identifiants)")
    } else {
      for c in serveur.clients.values.sorted(by: { $0.navigateur < $1.navigateur }) {
        let appels = c.appels.compactMap { $0["libelle"] as? String }
        info("\(c.navigateur) : extension connectée" + (appels.isEmpty ? "" : ", en appel (\(appels.joined(separator: ", ")))"))
      }
    }
    menu.addItem(.separator())
    menu.addItem(withTitle: "Tester l'alerte", action: #selector(tester), keyEquivalent: "").target = self
    let demarrage = NSMenuItem(title: "Ouvrir au démarrage du Mac", action: #selector(basculerDemarrage), keyEquivalent: "")
    demarrage.target = self
    demarrage.state = FileManager.default.fileExists(atPath: Controleur.agent.path) ? .on : .off
    menu.addItem(demarrage)
    menu.addItem(withTitle: "Ouvrir le journal", action: #selector(ouvrirJournal), keyEquivalent: "").target = self
    menu.addItem(.separator())
    menu.addItem(withTitle: "Quitter Astra", action: #selector(quitter), keyEquivalent: "q").target = self
  }

  @objc func tester() { testJusqua = Date().addingTimeInterval(8); evaluer(); majBarre() }
  @objc func ouvrirJournal() { NSWorkspace.shared.open(Journal.fichier) }
  @objc func quitter() { Journal.ecrire("quitté par Jules"); exit(0) }

  static let agent = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/LaunchAgents/com.jules.astra.plist")

  @objc func basculerDemarrage() {
    if FileManager.default.fileExists(atPath: Controleur.agent.path) {
      try? FileManager.default.removeItem(at: Controleur.agent)
      Journal.ecrire("démarrage automatique retiré")
    } else {
      let plist: [String: Any] = [
        "Label": "com.jules.astra",
        "ProgramArguments": [Bundle.main.executablePath ?? CommandLine.arguments[0]],
        "RunAtLoad": true,
        "KeepAlive": ["SuccessfulExit": false],
        "LimitLoadToSessionType": "Aqua",
        "ProcessType": "Interactive",
      ]
      try? FileManager.default.createDirectory(at: Controleur.agent.deletingLastPathComponent(), withIntermediateDirectories: true)
      if let d = try? PropertyListSerialization.data(fromPropertyList: plist, format: .xml, options: 0) { try? d.write(to: Controleur.agent) }
      Journal.ecrire("démarrage automatique ajouté")
    }
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let controleur = Controleur()
app.delegate = controleur
app.run()
