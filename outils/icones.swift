// Dessine l'icône d'Astra (bouclier rouge, cadenas blanc) en PNG : extension (16→128) et appli Mac (1024).
// swift outils/icones.swift <dossier-sortie>
import AppKit

func dessiner(_ taille: Int) -> Data {
  let s = CGFloat(taille)
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: taille, pixelsHigh: taille, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.saveGraphicsState()
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let ctx = NSGraphicsContext.current!.cgContext
  ctx.setShouldAntialias(true)
  // Bouclier
  let m = s * 0.06
  let l = m, r = s - m, t = s - m, b = m
  let w = r - l
  let bouclier = CGMutablePath()
  bouclier.move(to: CGPoint(x: s / 2, y: t))
  bouclier.addCurve(to: CGPoint(x: r, y: t - w * 0.16), control1: CGPoint(x: s / 2 + w * 0.22, y: t - w * 0.10), control2: CGPoint(x: r - w * 0.12, y: t - w * 0.12))
  bouclier.addLine(to: CGPoint(x: r, y: t - w * 0.52))
  bouclier.addCurve(to: CGPoint(x: s / 2, y: b), control1: CGPoint(x: r, y: b + w * 0.30), control2: CGPoint(x: s / 2 + w * 0.28, y: b + w * 0.08))
  bouclier.addCurve(to: CGPoint(x: l, y: t - w * 0.52), control1: CGPoint(x: s / 2 - w * 0.28, y: b + w * 0.08), control2: CGPoint(x: l, y: b + w * 0.30))
  bouclier.addLine(to: CGPoint(x: l, y: t - w * 0.16))
  bouclier.addCurve(to: CGPoint(x: s / 2, y: t), control1: CGPoint(x: l + w * 0.12, y: t - w * 0.12), control2: CGPoint(x: s / 2 - w * 0.22, y: t - w * 0.10))
  bouclier.closeSubpath()
  ctx.saveGState()
  ctx.addPath(bouclier); ctx.clip()
  let degrade = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [NSColor(srgbRed: 0.96, green: 0.30, blue: 0.27, alpha: 1).cgColor, NSColor(srgbRed: 0.70, green: 0.10, blue: 0.08, alpha: 1).cgColor] as CFArray, locations: [0, 1])!
  ctx.drawLinearGradient(degrade, start: CGPoint(x: 0, y: s), end: CGPoint(x: 0, y: 0), options: [])
  ctx.restoreGState()
  // Cadenas
  ctx.setFillColor(NSColor.white.cgColor)
  ctx.setStrokeColor(NSColor.white.cgColor)
  let cw = w * 0.40, ch = w * 0.30
  let cx = s / 2 - cw / 2, cy = s * 0.30
  let corps = CGPath(roundedRect: CGRect(x: cx, y: cy, width: cw, height: ch), cornerWidth: cw * 0.14, cornerHeight: cw * 0.14, transform: nil)
  ctx.addPath(corps); ctx.fillPath()
  ctx.setLineWidth(max(1.2, w * 0.075))
  ctx.setLineCap(.round)
  let ar = cw * 0.30
  let anse = CGMutablePath()
  anse.move(to: CGPoint(x: s / 2 - ar, y: cy + ch))
  anse.addLine(to: CGPoint(x: s / 2 - ar, y: cy + ch + ar * 0.55))
  anse.addArc(center: CGPoint(x: s / 2, y: cy + ch + ar * 0.55), radius: ar, startAngle: .pi, endAngle: 0, clockwise: true)
  anse.addLine(to: CGPoint(x: s / 2 + ar, y: cy + ch))
  ctx.addPath(anse); ctx.strokePath()
  if taille >= 32 {
    ctx.setFillColor(NSColor(srgbRed: 0.70, green: 0.10, blue: 0.08, alpha: 1).cgColor)
    let tr = cw * 0.11
    ctx.fillEllipse(in: CGRect(x: s / 2 - tr, y: cy + ch * 0.45, width: tr * 2, height: tr * 2))
  }
  NSGraphicsContext.restoreGraphicsState()
  return rep.representation(using: .png, properties: [:])!
}

let sortie = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
for t in [16, 32, 48, 128, 1024] {
  try! dessiner(t).write(to: URL(fileURLWithPath: "\(sortie)/\(t).png"))
}
print("icônes écrites dans \(sortie)")
