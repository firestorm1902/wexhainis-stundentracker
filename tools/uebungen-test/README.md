# Testlauf für die Übungen (alle Apps außer Strichliste)

```
# im Ordner über den Repos
python3 -m http.server 8793 &
cd wexhainis-stundentracker/tools/uebungen-test
for a in "umzug" "chat" "apps" "stundentracker member" "stundentracker eins"; do NODE_PATH=$(npm root -g) node walk.js $a; done
```
Zusätzlich `node walk.js chat member hub` (eingebettet in WexApps) und `… pc`. Jede Übung muss mit `ENDE`, `Seitenfehler: []` und `Reste nach Beenden: 0` enden.
