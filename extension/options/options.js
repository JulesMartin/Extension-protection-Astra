// Astra · Copyright (c) 2026 Jules Martin · PolyForm Strict 1.0.0 (voir LICENSE)
import { brancher } from "../commun/reglages.js";

brancher(document.getElementById("reglages"), { detaille: true });
document.getElementById("pied").textContent = `Astra ${chrome.runtime.getManifest().version} · © 2026 Jules Martin`;
