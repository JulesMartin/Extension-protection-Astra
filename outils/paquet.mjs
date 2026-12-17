// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
// Fabrique le zip à envoyer au Chrome Web Store (et à Edge Add-ons) : dist/astra-<version>.zip
// - copie extension/ sans les fichiers cachés (.DS_Store…) ;
// - retire le champ "key" du manifeste (refusé par le Store, qui donne son propre identifiant) ;
// - manifest.json à la racine du zip.
// npm run paquet
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SOURCE = path.join(RACINE, "extension");
const DIST = path.join(RACINE, "dist");

const manifeste = JSON.parse(fs.readFileSync(path.join(SOURCE, "manifest.json"), "utf8"));
const version = manifeste.version;
delete manifeste.key;
if ((manifeste.description || "").length > 132) throw new Error(`Description du manifeste trop longue (${manifeste.description.length} > 132).`);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "astra-paquet-"));
const copie = path.join(tmp, "extension");
fs.cpSync(SOURCE, copie, { recursive: true, filter: (f) => !path.basename(f).startsWith(".") });
fs.writeFileSync(path.join(copie, "manifest.json"), JSON.stringify(manifeste, null, 2) + "\n");

fs.mkdirSync(DIST, { recursive: true });
const zip = path.join(DIST, `astra-${version}.zip`);
fs.rmSync(zip, { force: true });
execFileSync("zip", ["-q", "-r", "-X", zip, "."], { cwd: copie });
fs.rmSync(tmp, { recursive: true, force: true });

const liste = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).trim().split("\n");
if (!liste.includes("manifest.json")) throw new Error("manifest.json absent de la racine du zip.");
if (liste.some((f) => path.basename(f).startsWith("."))) throw new Error("Fichier caché dans le zip.");
const taille = (fs.statSync(zip).size / 1e6).toFixed(1);
console.log(`✅ ${path.relative(RACINE, zip)} · version ${version} · ${liste.filter((f) => !f.endsWith("/")).length} fichiers · ${taille} Mo · sans "key"`);
