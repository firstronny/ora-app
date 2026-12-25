// Die Roadbooks auf diesem Handy. Ein Eintrag je Roadbook, damit ein
// beschaedigter nicht die anderen mitnimmt. localStorage, weil es sofort
// geschrieben ist: Wer die App nach der letzten Ziffer wegwischt, verliert
// nichts.
const VOR = 'ora.roadbook.';

// Laesst dieser Browser ueberhaupt etwas speichern? Ein voller Speicher
// zaehlt als ja: Was da ist, soll man sehen und loeschen koennen.
export function geht() {
  try {
    if (localStorage.length > 0) return true;
    localStorage.setItem('ora.probe', '1');
    localStorage.removeItem('ora.probe');
    return true;
  } catch { return false; }
}

function holen(schluessel) {
  try {
    const rb = JSON.parse(localStorage.getItem(schluessel));
    return rb && Array.isArray(rb.pruefungen) ? rb : null;
  } catch { return null; }
}

export const lesen = (id) => holen(VOR + id);

export function alle() {
  return Object.keys(localStorage).filter((s) => s.startsWith(VOR)).map(holen).filter(Boolean)
    .sort((a, b) => (a.geaendert < b.geaendert ? 1 : -1));
}

export const schreiben = (rb) => localStorage.setItem(VOR + rb.id, JSON.stringify(rb));
export const loeschen = (id) => localStorage.removeItem(VOR + id);
export const neueId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
