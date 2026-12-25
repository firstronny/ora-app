"""Traegt in sw.js ein, welche Fassung hier liegt: Stand, Datum und Pruefsumme.

    python stand.py            eintragen, vor jedem Veroeffentlichen
    python stand.py --pruefen  nur nachsehen, Rueckgabe 1 wenn veraltet
"""
import datetime, hashlib, pathlib, re, sys

hier = pathlib.Path(__file__).parent
sw = hier / "sw.js"
text = sw.read_text(encoding="utf-8")
alles = b""
for d in re.findall(r"'([^']+)'", re.search(r"DATEIEN = \[(.*?)\]", text, re.S)[1]):
    inhalt = (hier / ("index.html" if d == "./" else d)).read_bytes()
    if not d.endswith(".png") and b"\r" in inhalt:
        # Der Server liefert LF, die Summe wuerde auf dem Handy nie stimmen.
        sys.exit(f"{d} hat Windows-Zeilenenden, bitte als LF speichern")
    alles += inhalt
summe = hashlib.sha256(alles).hexdigest()
# Auch eine Aenderung an sw.js selbst ist eine neue Fassung.
rumpf = re.sub(r"(STAND|DATUM|SUMME) = '[^']*'", "", text)
stand = hashlib.sha256((summe + rumpf).encode()).hexdigest()[:12]
if f"STAND = '{stand}'" in text and f"SUMME = '{summe}'" in text:
    print("aktuell:", stand)
elif "--pruefen" in sys.argv:
    sys.exit("sw.js ist veraltet: python stand.py")
else:
    for name, wert in (("STAND", stand), ("DATUM", datetime.date.today().isoformat()), ("SUMME", summe)):
        text = re.sub(rf"{name} = '[^']*'", f"{name} = '{wert}'", text)
    sw.write_text(text, encoding="utf-8", newline="\n")
    print("eingetragen:", stand)
