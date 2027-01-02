# WexCore – gemeinsame Bausteine aller Wexhainer-Apps

Alle Apps (Strichliste, Stundentracker, WexSuperAdmin, WexUmzug) laden diese Dateien von hier:

```html
<head> …
<link rel="stylesheet" href="/wexhainis-stundentracker/core/wex-core.css">
<style>/* App-CSS, darf überschreiben */</style>
…
<script src="/wexhainis-stundentracker/core/wex-base.js"></script>
<script type="module">
  Object.assign(window, { toast /*, dndOn, viewSig, themeFlip, titleBreak */ });  // für wex-base.js
  …App…
</script>
<script>window.WEX_CORE = { motion, af, menu, intro, gest, rows };</script>
<script src="/wexhainis-stundentracker/core/wex-core.js"></script>
```

| Datei | Inhalt |
|---|---|
| `wex-core.css` | Schlafende Wespe (`.zw`), Haken (`.ck`), Zusammenklappen (`.rm`), Lade-Kringel (`.spin`, `.skv`), Effekt-Stufen (`html.fx-off/fx-low`), Hell/Dunkel-Übergang, Party-Wespe, Krone, Scroll-Reveal, App-Gefühl, Strich-Icons (`svg.wi`), Ladeleiste (`#vtBar`), Einhand-Knopf (`#ohFab`, `#ohTrash`) |
| `wex-base.js` | Normales Skript mit globalen Namen: `fxMode`, `fxApply`, `fxSet`, `FXL`, `RM`, `hap`, `checkPop` (Knopf oder Rechteck), `binDrop`, `collapseRow`, `lastRow`, `byeAnim`, `rlOverlay`, `softReload`, `ZW`, `ZW_RE`, `zwRun`, `wakeZw`, `confetti`, `pageFade`, `planeFly`, `handMode`, `window.wexEgg` (Wespen & Easter Eggs), Wischgesten auf Zeilen, Knopf-Rückmeldung, Haken bei „Erledigt“ & Co., Ranglisten-Gleiten |
| `wex-core.js` | Bewegung 2, App-Gefühl (`window.wexAF`), Strich-Icons, weicher Menüwechsel, Login-Intro (`window.wexIntro`), Rand-Wischen/Runterziehen |

Einstellungen in `window.WEX_CORE`:
- `motion` – `{ hover, spot, reveal, skip, glass, focus, top() }`
- `af` – `{ main, ov: [{ s, p, k }], drawer, afOn }`
- `menu` – `{ btn, main, sub }` (Selektoren)
- `intro` – `{ icon }`
- `gest` – `{ main, back }`
- `rows` – Wischgesten über Selektoren statt Knopftexte: `{ row, del, ok, skip }` (sonst: Knöpfe „Löschen/Entfernen“ bzw. „Erledigt/Gelesen/Genehmigen/Annehmen“)

Regeln:
- Änderungen wirken **sofort in allen vier Apps** – vorher in allen testen (Emulator, mit Super-Admin-Login).
- **Abwärtskompatibel** ändern: Apps laden immer die neueste Datei. Nichts umbenennen oder entfernen, was eine App noch nutzt.
- `WEX_BASE_VERSION` bzw. `WEX_CORE_VERSION` hochzählen. In den Apps muss dafür nichts geändert werden.
- In den Apps keine dieser Namen neu mit `const`/`let` deklarieren (bricht die Seite).


## Mülleimer (Pflicht beim Löschen)
`binDrop(el)`, `collapseRow(el)` und neu `binFly(el)` (Element bleibt danach sichtbar). Sicherheitsnetz `wexBinAuto()`: WexBase merkt sich angetippte Lösch-Knöpfe; löscht die App danach über `deleteDoc` oder `writeBatch().delete` (eingehängt in `wexHook`) und kam in den letzten 2,5 s kein Mülleimer, fliegt die Zeile des Knopfs hinein. Jede App ruft den Mülleimer trotzdem selbst auf (siehe CLAUDE.md).


## Sichtbarer Bereich / Tastatur (wexVV)
`wexVV()` → `{ t, h, kb }`: sichtbarer Teil der Seite in eigenen Koordinaten, auch im WexApps-iframe (iOS verkleinert iframes bei offener Tastatur nicht; gerechnet wird mit `parent.visualViewport` und `frameElement`). `<html>` bekommt `wexkb` bei offener Tastatur, `--wexvvt`/`--wexvvh`, Ereignis `wexvv`. WexApps bekommt `frkb` (Tastatur in der App offen) und `frsab` (App hat selbst den Home-Balken-Abstand → `#frames` ohne eigenen Abstand). Bei offener Tastatur unten keinen `env(safe-area-inset-bottom)`-Abstand zeigen (`html.wexkb …`).

`wexUnpan()` holt die von iOS nach oben geschobene (äußere) Seite zurück – nur aufrufen, wenn die App das Feld selbst über der Tastatur hält (Chat, `wexContact`). Liegt das Fenster über einer gescrollten Seite: beim Öffnen `pos = wexScr()` merken und `wexUnpan(pos)` aufrufen, sonst springt sie an den Anfang. `wexVVdbg()` liefert Messwerte: Grundhöhe/innerHeight/vv.height/offsetTop/pageTop/scrollY/Rahmen oben/Rahmen Höhe/t/h/kb.

## Datenschutz (wexPriv, wexPrivacy)
`wexPriv` enthält den Text (allgemein + Abschnitt je App) und die Prüfung `open(user, cfg, istSuper)` = noch nicht bestätigte Apps. `const pv = wexPrivacy({ app: 'um', F, db, user, me, isSuper, busy?, log?, changed? })` liefert `sync()`, `open()`, `todo()`. `sync()` nach jeder Änderung des Profils aufrufen: Fehlt eine Bestätigung, öffnet sich das Fenster höchstens einmal am Tag je Gerät, nicht in Übungen und nicht eingebettet in WexApps. Knöpfe mit `data-wexpriv` öffnen es. `wexAdm('priv')` bzw. `data-wexadm` öffnet eine Stelle in WexSuperAdmin.

## Mitgliederliste (wexPeople)
Kommt mit `wexNmStart({ F, db, uid, on })` von selbst: Knopf `#wexpBtn` vor `#helpBtn`. `data-wexpeople` öffnet die Liste, `data-wexp="uid" data-wexpn="Name"` eine Person (auch `wexPeople()`, `wexPerson(uid, name)`). Daten: `pubnames/people`, Bilder `avatars/{uid}`. „Nachricht schreiben“ führt zu `?go=@dm:uid` im Chat bzw. über `parent.wexChatTo` in WexApps.

## Kontakt & Feedback (wexContact)
`const ui = wexContact({ app: 'WexUmzug', ver: APP_VERSION, F, db, user: () => S.user, name: () => myName() })` setzt den Knopf über `#foot`. `ui.sync()` bei jeder Änderung der Anmeldung (in `footRender`), `ui.open('new' | 'mine')` öffnet das Fenster. Schreibt nach `msgs`, Antworten kommen aus dem Posteingang der Admin-App. CSS (`.wexfb…`) in `wex-core.css`.

## Fehler melden mit Screenshot (wexErr, wexShot)
`wexErr` fängt Programmfehler und Fehler-Hinweise im `#toast` ab und zeigt oben „Melden“ (je Fehler einmal am Tag, höchstens 3 je Start). `wexShot()` liefert den sichtbaren Bereich als JPEG-Data-URL (`html2canvas-pro.min.js`, lädt erst bei Bedarf); im Chat sind Texte und Bilder unkenntlich. `wexContact({ …, silent: true })` = nur das Fehlerformular, `ui.report(text)` öffnet es von Hand.

## Übungen (`demo/`)
Mitglieder probieren die echte App mit Beispieldaten aus (WexUmzug, We(x) Chat, WexApps, Stundentracker; die Strichliste hat eine eigene Fassung in ihrem Ordner `demo/`).
- `sandbox.js` – lädt der `<head>` der App nur bei laufender Übung (`sessionStorage` „wexdemo_<Kürzel>“, je App verschieden, weil sich eingebettete Apps den Speicher teilen): eigener Speicher, keine Verbindung nach außen, kein Push, kein Service Worker.
- `firebase-*.js` – Ersatz für Firebase auf den Beispieldaten (`store.js`).
- `coach.js` – Hinweiskarte mit Schritten, Markierung und „Zeig mir“.
- Je App `demo/guide.js`: `seed(track)` = Beispieldaten, `tracks(api)` = Schritte. Angemeldet wird die Übung über `window.WEX_DEMO`; der Kasten im Hilfe-Fenster kommt von `wexDemo.html()`.
- Test: `tools/uebungen-test/walk.js` folgt nur dem gelben Rahmen (Handy, `hub` = in WexApps eingebettet, `pc`).


## Bezahlen (wex-pay.js)
Erst bei Bedarf laden. `wexPay`: `ibanOk`, `ibanFmt`, `epc` (Text des GiroCodes), `qr` (Bild dazu, nutzt ZXing aus dem Strichliste-Repo), `pdf` (Rechnung ohne Bibliothek). Genutzt von WexShop; die Getränke-App hat noch ihre eigene ältere Fassung.

## Karte (wex-map.js)
Ort auf der Karte wählen (`wexMap.pick`) und mehrere Orte zeigen (`wexMap.show`), Beschreibung im Dateikopf. Wird erst beim Öffnen nachgeladen, dazu MapLibre aus `core/maplibre` (BSD-3) und bei Bedarf Leaflet aus `core/leaflet` (BSD-2), nicht von fremden Servern. Das Aussehen (Nacht und Tag in Vereinsfarben, 3D-Häuser) steht in `glStyle`, die Daten kommen von OpenFreeMap (kostenlos, keine Zusage zur Verfügbarkeit, Quelle muss sichtbar bleiben). Ohne WebGL oder wenn der Dienst weg ist, zeigt Leaflet Kacheln von OpenStreetMap. Die Figuren der Tour liegen in `core/figuren` (gebaut mit `wexhainis-chat/ae/quelle/figuren.js`). Adressen kommen direkt von OpenStreetMap; deren Nutzungsregeln stehen im Dateikopf und sind Pflicht (Quelle zeigen, keine Suche beim Tippen, höchstens 1 Anfrage pro Sekunde, nichts vorab laden). In Tests die Adressen `tiles.openfreemap.org`, `tile.openstreetmap.org` und `nominatim.openstreetmap.org` immer nachbauen, nie echt abfragen.

## Wetter (wex-weather.js)
`wexWeather`: Vorhersage von Open-Meteo direkt vom Gerät (kostenlos für nicht kommerzielle Nutzung, 10.000 Abrufe am Tag). Genutzt von WexApps (Startseite, Ort nur im `localStorage`) und WexUmzug (Ort aus `umzuege/{id}.wx`, sonst aus Titel und Ort geraten). `CREDIT` muss überall stehen, wo Wetter gezeigt wird. `renew(ort, knopf)` lädt auf Wunsch sofort neu (höchstens einmal pro Minute). In der Übung nur Beispielwerte, keine Abrufe nach außen.

## Lade-Wespe (wexWait, wexWaitBox)
`wexWait(art, text, klein)` liefert HTML (Arten: kasse, film, type, box, album, cup, tally, clock, umleitung), `wexWaitBox(art, text)` eine Karte über der Seite mit `.text()` und `.done()`. Nur einsetzen, wo man wirklich wartet; kurze Listen behalten `.skel`. Text über `[data-kwt]` ändern, nicht neu zeichnen. Neue Arten nur hier im Kern ergänzen. Damit die Wespe immer zu sehen ist: beim ersten Laden vor dem Anzeigen `await wexHold(t0)` (mindestens 1,6 s seit `t0 = Date.now()`); `wexWaitBox` hält die Zeit selbst ein.

## Zurück an dieselbe Stelle (wexPos)
`wexPos.keep(k, selektor)` vor dem Öffnen eines Eintrags, `wexPos.back(k)` nach dem Zeichnen der Liste (false = nichts gemerkt), `wexPos.drop(k)` beim Wechsel des Reiters. Neue Listen mit Detailansicht immer damit bauen.

`wexPickList`: Empfänger auswählen. Jede Aktion an mehrere Personen (Aufforderung, Mail, Erinnerung, Rechnung) fragt damit vorher, wer dabei ist. Gibt die Kennungen zurück oder `null`. Genutzt in Getränke (Kasse), Stundentracker und WexSuperAdmin (Datenschutz).

`wexTermin`: Auswahl eines Termins aus WexUmzug (`umzuege`), genutzt beim neuen Tag in Getränke und beim neuen Einsatz im Stundentracker. Übernommen wird eine Kopie, spätere Änderungen in WexUmzug wirken nicht zurück.

`wexWish`: Musikwünsche für WexApps und Getränke-App.

## wex-bon.js – Kassenzettel lesen

Erst bei Bedarf laden. `wexBon.shrink(file)` verkleinert das Foto, `read(src, on)` liest den Text auf dem Gerät (Tesseract aus `wexhainis-umzug/ocr/`), `parse(text)` macht daraus Geschäft, Datum, Betrag und Artikel. Einzelheiten stehen oben in der Datei.
