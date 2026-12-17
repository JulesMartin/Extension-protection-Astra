// Petit client WebSocket qui se présente comme l'extension Astra (essais du compagnon, sans navigateur).
// node tests/client-extension.cjs '<message etat JSON>' <durée en ms>
// Envoie « bonjour » puis le message d'état, garde la connexion ouverte pendant la durée donnée.
const net = require("net"), crypto = require("crypto");
const ORIGINE = "chrome-extension://ibkhefnjicphhdjjdeahjacfacefbegd";
const etat = process.argv[2] || '{"t":"etat","appels":[],"pageSensible":false}';
const duree = Number(process.argv[3] || 5000);

function trame(texte) {
  const charge = Buffer.from(texte);
  if (charge.length > 125) throw new Error("message trop long pour ce petit client");
  const masque = crypto.randomBytes(4), t = Buffer.alloc(6 + charge.length);
  t[0] = 0x81; t[1] = 0x80 | charge.length; masque.copy(t, 2);
  for (let i = 0; i < charge.length; i++) t[6 + i] = charge[i] ^ masque[i % 4];
  return t;
}

const s = net.connect(47823, "127.0.0.1", () => {
  s.write(`GET / HTTP/1.1\r\nHost: 127.0.0.1:47823\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString("base64")}\r\nSec-WebSocket-Version: 13\r\nOrigin: ${ORIGINE}\r\n\r\n`);
  setTimeout(() => { s.write(trame(JSON.stringify({ t: "bonjour", navigateur: "essai" }))); }, 200);
  setTimeout(() => { s.write(trame(etat)); console.log("état envoyé"); }, 400);
});
s.on("error", (e) => { console.log("erreur", e.message); process.exit(1); });
setTimeout(() => { s.destroy(); process.exit(0); }, duree);
