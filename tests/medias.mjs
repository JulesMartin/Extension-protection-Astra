// Médias des essais, fabriqués à la volée dans un dossier temporaire (rien n'est versionné) :
// - fausse caméra sans téléphone, fausse caméra avec un téléphone (rendu d'iPhone fourni par macOS) ;
// - faux micro : un son continu (440 Hz), pour mesurer quand le micro devient muet.
// Il faut ffmpeg et macOS (sips + CoreTypes.bundle). Sinon : null, et les essais qui en ont besoin sont sautés.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ICONE_IPHONE = "/System/Library/CoreServices/CoreTypes.bundle/Contents/Resources/com.apple.iphone-7-1.icns";

export function preparerMedias() {
  const ffmpeg = ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "ffmpeg"].find((f) => { try { execFileSync(f, ["-version"], { stdio: "ignore" }); return true; } catch { return false; } });
  if (!ffmpeg) return { raison: "ffmpeg introuvable" };
  if (!fs.existsSync(ICONE_IPHONE)) return { raison: "rendu d'iPhone de macOS introuvable" };
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "astra-medias-"));
  const f = (n) => path.join(d, n);
  const ff = (...a) => execFileSync(ffmpeg, ["-loglevel", "error", "-y", ...a], { stdio: "inherit" });
  execFileSync("sips", ["-s", "format", "png", ICONE_IPHONE, "--out", f("iphone.png")], { stdio: "ignore" });
  ff("-f", "lavfi", "-i", "gradients=s=640x480:c0=0x6b7280:c1=0xd6c7a1:x0=0:y0=0:x1=640:y1=480:d=1,format=rgb24", "-frames:v", "1", f("fond.png"));
  ff("-i", f("fond.png"), "-i", f("iphone.png"), "-filter_complex", "[1]scale=-1:300,rotate=0.12:c=none:ow=rotw(0.12):oh=roth(0.12)[t];[0][t]overlay=(W-w)/2+60:(H-h)/2+10", "-frames:v", "1", f("avec.png"));
  ff("-loop", "1", "-i", f("fond.png"), "-t", "3", "-r", "10", "-pix_fmt", "yuv420p", f("sans.y4m"));
  ff("-loop", "1", "-i", f("avec.png"), "-t", "3", "-r", "10", "-pix_fmt", "yuv420p", f("avec.y4m"));
  ff("-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=10", "-ac", "1", f("ton.wav"));
  return { dossier: d, sans: f("sans.y4m"), avec: f("avec.y4m"), ton: f("ton.wav"), image: f("avec.png"), effacer: () => fs.rmSync(d, { recursive: true, force: true }) };
}
