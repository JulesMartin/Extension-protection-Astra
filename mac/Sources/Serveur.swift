// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra (Mac) : serveur WebSocket local pour l'extension (ws://127.0.0.1:47823).
// Poignée de main et trames écrites à la main (RFC 6455) : une origine autre que l'extension Astra reçoit
// « 403 » et la connexion est coupée sur-le-champ (le refus de Network.framework laissait passer les messages suivants).
// Un programme local peut mentir sur son origine : la connexion ne sert qu'à afficher ou cacher une alerte.
import CryptoKit
import Foundation
import Network

final class ClientExtension {
  let id = UUID()
  let connexion: NWConnection
  var tampon = Data()
  var ouvert = false          // poignée de main acceptée
  var refuse = false
  var fragments = Data()
  var navigateur = "Navigateur"
  var appels: [[String: Any]] = []
  var pageSensible = false
  var pageSensibleA = Date.distantPast
  var identifiants = true     // réglage « pages d'identifiants » de l'extension (désactivé : pas d'alerte de mot de passe)
  var dernierEnvoi = ""

  init(_ c: NWConnection) { connexion = c }
}

final class Serveur {
  static let port: UInt16 = 47823
  // Chrome, Dia, Brave… : chrome-extension:// ; Edge peut annoncer extension://
  static let originesPermises: Set<String> = ["chrome-extension://ibkhefnjicphhdjjdeahjacfacefbegd", "extension://ibkhefnjicphhdjjdeahjacfacefbegd"]
  static let tailleMax = 256 * 1024

  private var ecouteur: NWListener?
  private(set) var clients: [UUID: ClientExtension] = [:]   // extensions qui ont dit bonjour
  private var connexions: [UUID: ClientExtension] = [:]      // toutes les connexions ouvertes (référence forte)
  var surChangement: (() -> Void)?
  var etatPour: ((ClientExtension) -> [String: Any])?
  private var minuteurPing: Timer?

  func demarrer() throws {
    let parametres = NWParameters.tcp
    parametres.allowLocalEndpointReuse = true
    parametres.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: Serveur.port)!)
    let e = try NWListener(using: parametres)
    e.newConnectionHandler = { [weak self] c in self?.accueillir(c) }
    e.stateUpdateHandler = { etat in
      if case .failed(let err) = etat { Journal.ecrire("serveur en échec : \(err) (Astra déjà lancé ?)") }
    }
    e.start(queue: .main)
    ecouteur = e
    minuteurPing = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { [weak self] _ in
      guard let self else { return }
      for c in self.clients.values { self.envoyerTexte(#"{"t":"ping"}"#, a: c) }
    }
  }

  private func accueillir(_ c: NWConnection) {
    if connexions.count >= 32 { c.cancel(); return }
    let client = ClientExtension(c)
    connexions[client.id] = client
    c.stateUpdateHandler = { [weak self] etat in
      guard let self else { return }
      switch etat {
      case .ready: self.lire(client)
      case .failed, .cancelled: self.oublier(client)
      default: break
      }
    }
    c.start(queue: .main)
    // Poignée de main en 3 s au plus.
    DispatchQueue.main.asyncAfter(deadline: .now() + 3) { if !client.ouvert { c.cancel() } }
  }

  private func oublier(_ client: ClientExtension) {
    connexions.removeValue(forKey: client.id)
    client.connexion.stateUpdateHandler = nil
    if clients.removeValue(forKey: client.id) != nil {
      Journal.ecrire("extension déconnectée (\(client.navigateur))")
      surChangement?()
    }
  }

  private func lire(_ client: ClientExtension) {
    client.connexion.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] donnees, _, fini, erreur in
      guard let self, !client.refuse else { return }
      if let donnees, !donnees.isEmpty {
        client.tampon.append(donnees)
        if client.tampon.count > Serveur.tailleMax + 16 { client.connexion.cancel(); return }
        if !self.traiterTampon(client) { client.connexion.cancel(); return }
        if client.refuse { return }
      }
      if fini || erreur != nil { client.connexion.cancel(); return }
      self.lire(client)
    }
  }

  /// false = couper la connexion.
  private func traiterTampon(_ c: ClientExtension) -> Bool {
    if !c.ouvert {
      guard let fin = c.tampon.range(of: Data("\r\n\r\n".utf8)) else { return c.tampon.count < 8192 }
      let requete = String(decoding: c.tampon[..<fin.lowerBound], as: UTF8.self)
      c.tampon.removeSubrange(..<fin.upperBound)
      return poigneeDeMain(requete, c)
    }
    while let trame = extraireTrame(c) {
      switch trame.opcode {
      case -1: return false
      case 0x1, 0x0:
        c.fragments.append(trame.charge)
        if c.fragments.count > Serveur.tailleMax { return false }
        if trame.fin {
          if let m = try? JSONSerialization.jsonObject(with: c.fragments) as? [String: Any] { traiter(m, de: c) }
          c.fragments = Data()
        }
      case 0x8: envoyerTrame(0x8, Data(), a: c); return false
      case 0x9: envoyerTrame(0xA, trame.charge, a: c)
      default: break
      }
    }
    return true
  }

  private func poigneeDeMain(_ requete: String, _ c: ClientExtension) -> Bool {
    var lignes = requete.components(separatedBy: "\r\n")
    let premiere = lignes.isEmpty ? "" : lignes.removeFirst()
    var entetes: [String: String] = [:]
    for l in lignes {
      guard let i = l.firstIndex(of: ":") else { continue }
      entetes[l[..<i].trimmingCharacters(in: .whitespaces).lowercased()] = l[l.index(after: i)...].trimmingCharacters(in: .whitespaces)
    }
    let origine = entetes["origin"] ?? ""
    guard premiere.hasPrefix("GET "),
          entetes["upgrade"]?.lowercased() == "websocket",
          entetes["sec-websocket-version"] == "13",
          let cle = entetes["sec-websocket-key"], !cle.isEmpty,
          Serveur.originesPermises.contains(origine)
    else {
      Journal.ecrire("connexion refusée (origine « \(origine.prefix(80)) »)")
      c.refuse = true
      c.tampon = Data()
      c.connexion.send(content: Data("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".utf8), completion: .contentProcessed { _ in c.connexion.cancel() })
      return true
    }
    let accept = Data(Insecure.SHA1.hash(data: Data((cle + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").utf8))).base64EncodedString()
    let reponse = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: \(accept)\r\n\r\n"
    c.connexion.send(content: Data(reponse.utf8), completion: .contentProcessed { _ in })
    c.ouvert = true
    return traiterTampon(c)
  }

  /// Trame client (toujours masquée). opcode -1 = trame invalide.
  private func extraireTrame(_ c: ClientExtension) -> (fin: Bool, opcode: Int, charge: Data)? {
    let o = [UInt8](c.tampon.prefix(14))
    guard o.count >= 2 else { return nil }
    let fin = o[0] & 0x80 != 0
    let rsv = o[0] & 0x70
    let opcode = Int(o[0] & 0x0F)
    let masque = o[1] & 0x80 != 0
    var longueur = Int(o[1] & 0x7F)
    var position = 2
    if rsv != 0 || !masque { return (fin, -1, Data()) }
    if longueur == 126 {
      guard o.count >= 4 else { return nil }
      longueur = Int(o[2]) << 8 | Int(o[3]); position = 4
    } else if longueur == 127 {
      guard o.count >= 10 else { return nil }
      var l: UInt64 = 0
      for i in 2..<10 { l = l << 8 | UInt64(o[i]) }
      if l > UInt64(Serveur.tailleMax) { return (fin, -1, Data()) }
      longueur = Int(l); position = 10
    }
    if longueur > Serveur.tailleMax { return (fin, -1, Data()) }
    guard c.tampon.count >= position + 4 + longueur else { return nil }
    let base = c.tampon.startIndex
    let cle = [UInt8](c.tampon[(base + position)..<(base + position + 4)])
    var charge = [UInt8](c.tampon[(base + position + 4)..<(base + position + 4 + longueur)])
    for i in 0..<charge.count { charge[i] ^= cle[i % 4] }
    c.tampon.removeSubrange(base..<(base + position + 4 + longueur))
    return (fin, opcode, Data(charge))
  }

  private func envoyerTrame(_ opcode: UInt8, _ charge: Data, a c: ClientExtension) {
    guard c.ouvert else { return }
    var t = Data([0x80 | opcode])
    if charge.count < 126 { t.append(UInt8(charge.count)) }
    else if charge.count <= 0xFFFF { t.append(126); t.append(UInt8(charge.count >> 8)); t.append(UInt8(charge.count & 0xFF)) }
    else { t.append(127); for i in (0..<8).reversed() { t.append(UInt8((UInt64(charge.count) >> (UInt64(i) * 8)) & 0xFF)) } }
    t.append(charge)
    c.connexion.send(content: t, completion: .contentProcessed { _ in })
  }

  private func envoyerTexte(_ texte: String, a c: ClientExtension) { envoyerTrame(0x1, Data(texte.utf8), a: c) }

  private func traiter(_ m: [String: Any], de client: ClientExtension) {
    switch m["t"] as? String {
    case "bonjour":
      client.navigateur = String((m["navigateur"] as? String ?? "Navigateur").prefix(40))
      if clients[client.id] == nil {
        clients[client.id] = client
        Journal.ecrire("extension connectée (\(client.navigateur))")
        envoyerEtat(a: client, force: true)
      }
      surChangement?()
    case "etat":
      guard clients[client.id] != nil else { return }
      client.appels = ((m["appels"] as? [[String: Any]]) ?? []).prefix(20).map { a in
        var propre: [String: Any] = [:]
        for cle in ["cle", "app", "libelle", "navigateur"] { if let v = a[cle] as? String { propre[cle] = String(v.prefix(60)) } }
        for cle in ["micro", "camera"] { propre[cle] = (a[cle] as? Bool).map { $0 as Any } ?? NSNull() }
        propre["partage"] = (a["partage"] as? Bool) ?? false
        return propre
      }
      let sensible = (m["pageSensible"] as? Bool) ?? false
      if sensible { client.pageSensibleA = Date() }
      client.pageSensible = sensible
      client.identifiants = (m["identifiants"] as? Bool) ?? true
      surChangement?()
    default:
      break
    }
  }

  func envoyerEtat(a client: ClientExtension, force: Bool = false) {
    guard clients[client.id] != nil, let etat = etatPour?(client),
          let donnees = try? JSONSerialization.data(withJSONObject: etat, options: [.sortedKeys]) else { return }
    let texte = String(decoding: donnees, as: UTF8.self)
    if !force && texte == client.dernierEnvoi { return }
    client.dernierEnvoi = texte
    envoyerTexte(texte, a: client)
  }

  func diffuser() { clients.values.forEach { envoyerEtat(a: $0) } }
}
