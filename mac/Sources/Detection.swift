// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra (Mac) : ce que le système dit, sans aucune autorisation à donner.
// - processus (libproc) : appli Zoom, processus de réunion, partage d'écran ;
// - micro par processus (CoreAudio, macOS 14+) ;
// - caméra allumée (CoreMediaIO) ;
// - Secure Input (un champ mot de passe a le focus, dans n'importe quelle appli) et son propriétaire.
import AppKit
import Carbon
import CoreAudio
import CoreMediaIO
import Darwin

struct EtatZoom: Equatable {
  var lance = false        // zoom.us tourne
  var enAppel = false
  var micOuvert = false    // un processus us.zoom.* capte le micro (même coupé dans Zoom, souvent)
  var cameraAllumee = false
  var partage = false      // CptHost : partage d'écran
  var signaux: [String] = []
}

struct SaisieSecurisee: Equatable {
  var active = false
  var pid: pid_t = 0
  var appli = ""
  var bundle = ""
}

enum Detection {
  // Processus qu'on ne voit qu'en réunion (relevé le 17/12/2026 sur Zoom 7.2.5 : au repos, seuls zoom.us et caphost tournent).
  static let processusReunion: Set<String> = ["ZoomMeeting", "aomhost", "CptHost", "zCCIMeetingHost"]

  static func nomsProcessus() -> Set<String> {
    let n = proc_listallpids(nil, 0)
    guard n > 0 else { return [] }
    var pids = [pid_t](repeating: 0, count: Int(n) + 128)
    let lus = proc_listallpids(&pids, Int32(pids.count * MemoryLayout<pid_t>.size))
    var noms = Set<String>()
    var tampon = [CChar](repeating: 0, count: 256)
    for pid in pids.prefix(Int(max(lus, 0))) where pid > 0 {
      if proc_name(pid, &tampon, UInt32(tampon.count)) > 0 { noms.insert(String(cString: tampon)) }
    }
    return noms
  }

  /// Bundle IDs des processus qui captent le micro en ce moment.
  static func processusMicro() -> [String] {
    guard #available(macOS 14.0, *) else { return [] }
    var adresse = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyProcessObjectList, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    var taille: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &adresse, 0, nil, &taille) == noErr, taille > 0 else { return [] }
    var objets = [AudioObjectID](repeating: 0, count: Int(taille) / MemoryLayout<AudioObjectID>.size)
    guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &adresse, 0, nil, &taille, &objets) == noErr else { return [] }
    var resultat: [String] = []
    for objet in objets {
      var a = AudioObjectPropertyAddress(mSelector: kAudioProcessPropertyIsRunningInput, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
      var entree: UInt32 = 0
      var t = UInt32(MemoryLayout<UInt32>.size)
      guard AudioObjectGetPropertyData(objet, &a, 0, nil, &t, &entree) == noErr, entree != 0 else { continue }
      var b = AudioObjectPropertyAddress(mSelector: kAudioProcessPropertyBundleID, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
      var cf: Unmanaged<CFString>?
      var tb = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
      var bundle = ""
      if AudioObjectGetPropertyData(objet, &b, 0, nil, &tb, &cf) == noErr, let s = cf?.takeRetainedValue() { bundle = s as String }
      if bundle.isEmpty {
        var p = AudioObjectPropertyAddress(mSelector: kAudioProcessPropertyPID, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
        var pid: pid_t = 0
        var tp = UInt32(MemoryLayout<pid_t>.size)
        if AudioObjectGetPropertyData(objet, &p, 0, nil, &tp, &pid) == noErr {
          var tampon = [CChar](repeating: 0, count: 256)
          if proc_name(pid, &tampon, 256) > 0 { bundle = "pid:\(String(cString: tampon))" }
        }
      }
      resultat.append(bundle)
    }
    return resultat
  }

  static func cameraAllumee() -> Bool {
    var adresse = CMIOObjectPropertyAddress(
      mSelector: CMIOObjectPropertySelector(kCMIOHardwarePropertyDevices),
      mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeGlobal),
      mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementMain))
    var taille: UInt32 = 0
    guard CMIOObjectGetPropertyDataSize(CMIOObjectID(kCMIOObjectSystemObject), &adresse, 0, nil, &taille) == noErr, taille > 0 else { return false }
    var appareils = [CMIOObjectID](repeating: 0, count: Int(taille) / MemoryLayout<CMIOObjectID>.size)
    var lus: UInt32 = 0
    guard CMIOObjectGetPropertyData(CMIOObjectID(kCMIOObjectSystemObject), &adresse, 0, nil, taille, &lus, &appareils) == noErr else { return false }
    for appareil in appareils {
      var a = CMIOObjectPropertyAddress(
        mSelector: CMIOObjectPropertySelector(kCMIODevicePropertyDeviceIsRunningSomewhere),
        mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeWildcard),
        mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementWildcard))
      var marche: UInt32 = 0
      var t = UInt32(MemoryLayout<UInt32>.size)
      if CMIOObjectGetPropertyData(appareil, &a, 0, nil, t, &t, &marche) == noErr, marche != 0 { return true }
    }
    return false
  }

  static func zoom(simuler: Bool) -> EtatZoom {
    if simuler {
      return EtatZoom(lance: true, enAppel: true, micOuvert: true, cameraAllumee: true, partage: false, signaux: ["simulation"])
    }
    let noms = nomsProcessus()
    var e = EtatZoom()
    e.lance = noms.contains("zoom.us")
    guard e.lance || !noms.isDisjoint(with: processusReunion) else { return e }
    let reunion = noms.intersection(processusReunion)
    let micros = processusMicro().filter { $0.hasPrefix("us.zoom") || $0.hasPrefix("pid:zoom") || $0.hasPrefix("pid:ZoomMeeting") }
    e.micOuvert = !micros.isEmpty
    e.partage = noms.contains("CptHost")
    e.enAppel = !reunion.isEmpty || e.micOuvert
    if e.enAppel { e.cameraAllumee = cameraAllumee() }
    e.signaux = reunion.sorted() + micros.map { "micro:\($0)" }
    return e
  }

  static func saisieSecurisee() -> SaisieSecurisee {
    guard IsSecureEventInputEnabled() else { return SaisieSecurisee() }
    var s = SaisieSecurisee(active: true)
    if let d = CGSessionCopyCurrentDictionary() as? [String: Any], let pid = d["kCGSSessionSecureInputPID"] as? Int {
      s.pid = pid_t(pid)
      if let app = NSRunningApplication(processIdentifier: s.pid) {
        s.appli = app.localizedName ?? ""
        s.bundle = app.bundleIdentifier ?? ""
      } else {
        var tampon = [CChar](repeating: 0, count: 256)
        if proc_name(s.pid, &tampon, 256) > 0 { s.appli = String(cString: tampon) }
      }
    }
    return s
  }
}
