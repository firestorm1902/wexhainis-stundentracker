# WexCore – gemeinsame Bausteine aller Wexhainer-Apps

`wex-core.js` wird von **allen** Apps geladen (Strichliste, Stundentracker, WexSuperAdmin, WexUmzug):

```html
<script>window.WEX_CORE = { motion: {…}, af: {…}, menu: {…}, intro: {…}, gest: {…} };</script>
<script src="/wexhainis-stundentracker/core/wex-core.js"></script>
```

Enthalten (jeweils für sich abgesichert – ein Fehler legt die anderen nicht lahm):

| Baustein | Einstellung | Inhalt |
|---|---|---|
| Bewegung 2 | `motion` | Hover/Druck, Spotlight, Scroll Reveal, Glas-Kopfleiste, Nach-oben-Knopf (`top()` liefert `{bottom, left}`) |
| App-Gefühl | `af` | `window.wexAF` (Federn, Gummiband, Tracker), Dialoge/Leisten (`main`, `ov`, `drawer`, `afOn`) |
| Strich-Icons | – | Emojis → Strich-Icons |
| Weicher Menüwechsel | `menu` | `btn`, `main`, `sub` (Selektoren) |
| Login-Intro | `intro` | `window.wexIntro`, `icon` (Pfad zum App-Icon) |
| Gesten | `gest` | Rand-Wischen zurück, Runterziehen lädt neu (`main`, `back`) |

Regeln:
- Änderungen hier wirken **sofort in allen vier Apps** – vorher in allen testen.
- `WEX_CORE_VERSION` in `wex-core.js` hochzählen. In den Apps muss dafür nichts geändert werden.
- Die zugehörigen CSS-Regeln (z. B. `#vtBar`, `.vt-out`) liegen noch in den Apps.
