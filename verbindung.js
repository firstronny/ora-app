// Ist das Handy gerade im WLAN von ORA? (REGELWERK 7.6)
//
// Eine Anfrage an http://192.168.4.1 sperren Browser fuer Seiten mit https.
// Die Frage an einen STUN-Server, wie bei einem Videogespraech, geht. ORA
// beantwortet sie mit einer Adresse, die es im Internet nicht gibt.
const FRAGE_AN = 'stun:192.168.4.1:3478';
const ANTWORT = ' 192.0.2.79 20306 ';

// Chrome laesst je geoeffneter Seite nur 500 solche Fragen zu.
let gefragt = 0;
export const erschoepft = () => gefragt > 400;

export async function oraDa(hoechstens = 1500) {
  let pc = null;
  let uhr = 0;
  try {
    gefragt++;
    pc = new RTCPeerConnection({ iceServers: [{ urls: FRAGE_AN }] });
    const antwort = new Promise((fertig) => {
      pc.addEventListener('icecandidate', (e) => {
        if (!e.candidate) fertig(false);
        else if (e.candidate.candidate.includes(ANTWORT)) fertig(true);
      });
      uhr = setTimeout(fertig, hoechstens, false);
    });
    pc.createDataChannel('ora');
    await pc.setLocalDescription(await pc.createOffer());
    return await antwort;
  } catch {
    return false;                            // darf dieser Browser nicht
  } finally {
    clearTimeout(uhr);
    pc?.close();
  }
}
