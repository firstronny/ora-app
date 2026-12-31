// Mit ORA reden, ohne eine Seite von ORA zu oeffnen (REGELWERK 7.6 und 7.7).
//
// Eine Anfrage an http://192.168.4.1 sperren Browser fuer Seiten mit https.
// Was ein Browser fuer ein Videogespraech fragt, geht: Beim STUN-Server fragt
// er nach seiner eigenen Adresse, beim TURN-Server nach einer geliehenen. ORA
// antwortet beide Male mit erfundenen Adressen, und in denen stehen die Daten.
const ORA = '192.168.4.1:3478';
const DA = 20306;
const ABSAGE = 20307;
const STUECK = 480;                          // Zeichen je Frage beim Senden
const NUTZ = 14;                             // Bytes je Antwort
const ZUGLEICH = 5;

// Chrome laesst je geoeffneter Seite nur 500 solche Fragen zu.
let gefragt = 0;
export const erschoepft = () => gefragt > 400;

// Stellt eine Frage und gibt zurueck, was nimm(kandidat) als Erstes liefert,
// oder null. Der Kandidat ist die Adresse, die der Browser bekommen hat.
async function fragen(einstellung, nimm, hoechstens) {
  let pc = null;
  let uhr = 0;
  try {
    gefragt++;
    pc = new RTCPeerConnection(einstellung);
    const antwort = new Promise((fertig) => {
      pc.addEventListener('icecandidate', (e) => {
        const da = e.candidate ? nimm(e.candidate.candidate.split(' ')) : null;
        if (da || !e.candidate) fertig(da);
      });
      uhr = setTimeout(fertig, hoechstens, null);
    });
    pc.createDataChannel('ora');
    await pc.setLocalDescription(await pc.createOffer());
    return await antwort;
  } catch {
    return null;                             // darf dieser Browser nicht
  } finally {
    clearTimeout(uhr);
    pc?.close();
  }
}

export const oraDa = async (hoechstens = 1500) => Boolean(await fragen(
  { iceServers: [{ urls: `stun:${ORA}` }] },
  (k) => k[4] === '192.0.2.79' && Number(k[5]) === DA, hoechstens));

// 2001:db8::1 -> 16 Bytes, oder null
export function adressBytes(text) {
  const [vorn, hinten] = text.split('::').map((x) => (x ? x.split(':') : []));
  const luecke = 8 - vorn.length - (hinten?.length ?? 0);
  if (hinten ? luecke < 0 : luecke) return null;
  const worte = [...vorn, ...Array(luecke).fill('0'), ...(hinten ?? [])].map((x) => parseInt(x, 16));
  return worte.some(Number.isNaN) ? null : worte.flatMap((w) => [w >> 8, w & 255]);
}

function antwortLesen(k) {
  if (k[7] !== 'relay' || ![DA, ABSAGE].includes(Number(k[5]))) return null;
  const b = adressBytes(k[4]);
  return b && b[0] === 0x20 && b[1] === 0x01 ? { absage: Number(k[5]) === ABSAGE, bytes: b.slice(2) } : null;
}

async function frage(name) {
  for (let i = 0; i < 4; i++) {
    const a = await fragen({ iceTransportPolicy: 'relay', iceServers: [{ urls: `turn:${ORA}?transport=udp`, username: name, credential: 'ora' }] }, antwortLesen, 2500);
    if (a) return a;
  }
  throw new Error('ORA antwortet nicht');
}

// Alle Fragen, hoechstens ein paar zugleich: ORA zeichnet zwischendurch auch.
async function alle(namen) {
  const aus = [];
  let i = 0;
  await Promise.all(Array.from({ length: ZUGLEICH }, async () => {
    while (i < namen.length) {
      const k = i++;
      try { aus[k] = await frage(namen[k]); } catch (e) { i = namen.length; throw e; }   // die anderen hoeren auch auf
    }
  }));
  return aus;
}

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// Prueft ein Paket und gibt die Kurzform darin heraus, oder null.
export function auspacken(paket) {
  const zahl = (von, bis) => paket.slice(von, bis).reduce((n, b) => n * 256 + b, 0);
  const kurz = paket.slice(6, 6 + zahl(0, 2));
  return kurz.length === zahl(0, 2) && crc32(kurz) === zahl(2, 6) ? kurz : null;
}

// Das Roadbook von ORA: { kurz } oder { absage: [Grund, Pruefung] }.
export async function vonOra() {
  for (let versuch = 0; versuch < 3; versuch++) {
    const erstes = await frage('H0');
    if (erstes.absage) return { absage: erstes.bytes };
    const laenge = 6 + erstes.bytes[0] * 256 + erstes.bytes[1];
    const rest = await alle(Array.from({ length: Math.ceil(laenge / NUTZ) - 1 }, (_, i) => `H${i + 1}`));
    if (rest.some((a) => a.absage)) continue;
    const kurz = auspacken([erstes, ...rest].flatMap((a) => a.bytes));
    if (kurz) return { kurz };               // sonst hat sich am Geraet etwas geaendert
  }
  throw new Error('Das Roadbook kommt nicht heil an');
}

// Sendet den Text aus dem Link (REGELWERK 7.4). Gibt die Entscheidung zurueck:
// [1] angenommen, [2, Code, Pruefung, Buchstabe] abgelehnt, [3] besetzt.
export async function anOra(text) {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => 'abcdefghijklmnopqrstuvwxyz012345'[b & 31]).join('');
  const n = Math.ceil(text.length / STUECK);
  const namen = Array.from({ length: n }, (_, i) => `S${id}.${i}.${n}.${text.slice(i * STUECK, (i + 1) * STUECK)}`);
  const entschieden = (a) => a.bytes[0] > 0;
  let a = (await alle(namen)).find(entschieden);
  for (let i = 0; !a && i < 5; i++) a = [await frage(namen[n - 1])].find(entschieden);
  if (!a) throw new Error('ORA entscheidet nicht');
  return a.bytes;
}
