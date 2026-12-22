"""Schreibt STAND in sw.js: eine Pruefsumme ueber alle Dateien der App.

    python stand.py            eintragen, vor jedem Veroeffentlichen
    python stand.py --pruefen  nur nachsehen, Rueckgabe 1 wenn veraltet
"""
import hashlib, pathlib, re, sys

hier = pathlib.Path(__file__).parent
sw = hier / "sw.js"
text = sw.read_text(encoding="utf-8")
liste = re.search(r"DATEIEN = \[(.*?)\]", text, re.S)[1]
summe = hashlib.sha256()
for d in re.findall(r"'([^']+)'", liste):
    inhalt = (hier / ("index.html" if d == "./" else d)).read_bytes()
    summe.update(inhalt if d.endswith(".png") else inhalt.replace(b"\r\n", b"\n"))
# sw.js selbst zaehlt mit, ohne die Zeile mit dem Stand.
summe.update(re.sub(r"STAND = '\w+'", "", text).encode())
stand = summe.hexdigest()[:12]
if f"STAND = '{stand}'" in text:
    print("aktuell:", stand)
elif "--pruefen" in sys.argv:
    sys.exit("sw.js ist veraltet: python stand.py")
else:
    sw.write_text(re.sub(r"STAND = '\w+'", f"STAND = '{stand}'", text), encoding="utf-8", newline="\n")
    print("eingetragen:", stand)
