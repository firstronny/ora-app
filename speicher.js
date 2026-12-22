// Die Roadbooks auf diesem Handy. Ein Eintrag je Roadbook, damit ein
// beschaedigter nicht die anderen mitnimmt. localStorage, weil es sofort
// geschrieben ist: Wer die App nach der letzten Ziffer wegwischt, verliert
// nichts.
const VOR = 'ora.roadbook.';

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
