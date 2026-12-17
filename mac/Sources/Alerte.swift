// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Astra (Mac) : panneau d'alerte rouge, en haut de l'écran, au-dessus de tout (Zoom plein écran compris).
// Il ne prend pas le focus : on ne perd pas ce qu'on est en train de faire. Pas de notification système
// (macOS les cache pendant un partage d'écran et en mode Ne pas déranger).
import AppKit

final class PanneauAlerte {
  static let largeur: CGFloat = 600
  static let largeurTexte: CGFloat = 390
  private var panneau: NSPanel?
  private let titre = NSTextField(labelWithString: "")
  private let texte = NSTextField(wrappingLabelWithString: "")
  private let details = NSTextField(wrappingLabelWithString: "")
  private let bouton = NSButton(title: "J'ai coupé", target: nil, action: nil)
  var surFermer: (() -> Void)?
  private(set) var visible = false
  private var dernierTexte = ""

  func afficher(titre t: String, texte x: String, details d: String, son: Bool) {
    let p = panneau ?? creer()
    let cle = t + x + d
    if cle != dernierTexte {
      titre.stringValue = t
      texte.stringValue = x
      details.stringValue = d
      details.isHidden = d.isEmpty
      dernierTexte = cle
      placer(p)
    }
    if !visible {
      placer(p)
      p.orderFrontRegardless()
      visible = true
      Journal.ecrire("alerte affichée : \(x) [fenetre:\(p.windowNumber)]")
      if arguments.contains("--test-alerte") { print("fenetre:\(p.windowNumber)"); fflush(stdout) }
      if son { NSSound(named: "Funk")?.play() }
    }
  }

  func cacher() {
    guard visible else { return }
    Journal.ecrire("alerte retirée")
    panneau?.orderOut(nil)
    visible = false
  }

  private func creer() -> NSPanel {
    let p = NSPanel(contentRect: NSRect(x: 0, y: 0, width: 540, height: 150), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    p.isFloatingPanel = true   // avant le niveau : isFloatingPanel remet le niveau à « flottant » (3)
    p.level = .screenSaver     // 1000 : au-dessus de Zoom en plein écran
    p.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
    p.hidesOnDeactivate = false
    p.becomesKeyOnlyIfNeeded = true
    p.isOpaque = false
    p.backgroundColor = .clear
    p.hasShadow = true
    p.isMovableByWindowBackground = true
    p.isReleasedWhenClosed = false

    let fond = NSView()
    fond.wantsLayer = true
    fond.layer?.backgroundColor = NSColor(srgbRed: 0.85, green: 0.18, blue: 0.13, alpha: 0.98).cgColor
    fond.layer?.cornerRadius = 18
    fond.layer?.borderWidth = 1
    fond.layer?.borderColor = NSColor(white: 1, alpha: 0.25).cgColor

    let icone = NSImageView()
    let config = NSImage.SymbolConfiguration(pointSize: 26, weight: .semibold)
    icone.image = NSImage(systemSymbolName: "mic.slash.fill", accessibilityDescription: "Micro")?.withSymbolConfiguration(config)
    icone.contentTintColor = .white
    icone.setContentHuggingPriority(.required, for: .horizontal)

    titre.font = .systemFont(ofSize: 18, weight: .bold)
    titre.textColor = .white
    texte.font = .systemFont(ofSize: 13.5)
    texte.textColor = NSColor(white: 1, alpha: 0.96)
    details.font = .systemFont(ofSize: 12.5, weight: .medium)
    details.textColor = NSColor(white: 1, alpha: 0.9)
    titre.lineBreakMode = .byTruncatingTail
    for l in [titre, texte, details] {
      l.preferredMaxLayoutWidth = PanneauAlerte.largeurTexte
      l.setContentCompressionResistancePriority(.required, for: .vertical)
    }
    for l in [texte, details] { l.maximumNumberOfLines = 5 }

    bouton.target = self
    bouton.action = #selector(fermer)
    bouton.bezelStyle = .rounded
    bouton.controlSize = .large
    bouton.keyEquivalent = ""

    let colonne = NSStackView(views: [titre, texte, details])
    colonne.orientation = .vertical
    colonne.alignment = .leading
    colonne.spacing = 4
    let ligne = NSStackView(views: [icone, colonne, bouton])
    ligne.orientation = .horizontal
    ligne.alignment = .centerY
    ligne.spacing = 14
    ligne.translatesAutoresizingMaskIntoConstraints = false
    fond.addSubview(ligne)
    NSLayoutConstraint.activate([
      ligne.leadingAnchor.constraint(equalTo: fond.leadingAnchor, constant: 20),
      ligne.trailingAnchor.constraint(equalTo: fond.trailingAnchor, constant: -20),
      ligne.topAnchor.constraint(equalTo: fond.topAnchor, constant: 18),
      ligne.bottomAnchor.constraint(equalTo: fond.bottomAnchor, constant: -18),
      fond.widthAnchor.constraint(equalToConstant: PanneauAlerte.largeur),
      colonne.widthAnchor.constraint(equalToConstant: PanneauAlerte.largeurTexte),
    ])
    p.contentView = fond
    panneau = p
    return p
  }

  private func placer(_ p: NSPanel) {
    guard let vue = p.contentView else { return }
    vue.layoutSubtreeIfNeeded()
    let taille = NSSize(width: PanneauAlerte.largeur, height: max(vue.fittingSize.height, 90))
    // Écran où se trouve la souris (là où Jules regarde).
    let souris = NSEvent.mouseLocation
    let ecran = NSScreen.screens.first { NSMouseInRect(souris, $0.frame, false) } ?? NSScreen.main ?? NSScreen.screens[0]
    let zone = ecran.visibleFrame
    p.setFrame(NSRect(x: zone.midX - taille.width / 2, y: zone.maxY - taille.height - 14, width: taille.width, height: taille.height), display: true)
  }

  @objc private func fermer() {
    cacher()
    surFermer?()
  }
}
