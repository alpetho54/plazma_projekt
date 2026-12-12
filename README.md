# Plazma_projekt
Plazmafizika projekt, Nuszer Péter, Pethő Alfonz

Interaktív, böngészőben futó 3D-s fizikai szimulátor töltött részecskék elektromos ($\vec{E}$), mágneses ($\vec{B}$) és gravitációs térben végzett mozgásának vizsgálatához. Telepítés és fordítás (build lépés) nélkül, közvetlenül megnyitható GitHub Pages-en keresztül.

**Élő demó:** `https://alpetho54.github.io/<Plazma_projekt>/`

## Főbb funkciók

* **Két mértékegység-üzemmód:**
  * *Normalizált mód* ($q_0, m_0, E_0, B_0$) oktatási kísérletekhez és a gravitációval való együttes vizsgálathoz.
  * *Valódi SI mód* (elektron, pozitron, proton, alfa-részecske pontos fizikai adataival), valós idejű relativisztikus sebességfigyelővel ($v/c$ jelzés $0{,}1c$ fölött, automatikus leállítás $0{,}8c$-nél).
* **Szabadon megadható, tér- és időfüggő erőterek:** A 6 komponens ($E_x, E_y, E_z, B_x, B_y, B_z$) tetszőleges matematikai képlettel megadható (`x, y, z, t, r, rho, phi`, `sin`, `cos`, `exp`, `sqrt`, `pi`, stb.).
* **9 beépített példatér (mindkét módban kalibrálva):**
  1. Sima tekercs (homogén mágneses tér)
  2. Kondenzátor (homogén elektromos tér)
  3. Origóban rögzített ponttöltés ($1/r^2$ Coulomb-tér)
  4. Egyszerű mágnes (mágneses dipólus / Van Allen-öv)
  5. Párhuzamos $\vec{E}$ és $\vec{B}$ tér
  6. Egymásra merőleges $\vec{E}$ és $\vec{B}$ tér ($\vec{E} \times \vec{B}$ drift)
  7. Tórusz tekercs / Tokamak (divergenciamentes toroidális + poloidális tér)
  8. Ciklotron (időben változó rezonáns elektromos tér)
  9. Mágneses palack (mágneses tükörhatás)
* **3D vizualizáció (Three.js, fizikai $+Z$ felfelé tengellyel):**
  * Vastag 3D pályarajzolás, pillanatnyi sebesség ($\vec{v}$) és erő ($\vec{F}$) vektorok.
  * Ki-be kapcsolható 3D $\vec{E}$ és $\vec{B}$ vektormező-rács állítható sűrűséggel, párhuzamos vektorok szétválasztásával és időfüggő hosszváltozással.
  * Követő kamera, *Pálya középre* igazítás és gyors *Origó* visszaállítás (`R` billentyű vagy dupla kattintás).
* **Interaktív grafikonok (Plotly.js) és CSV export:**
  * Részecske-idősorok és fázisgrafikonok ($x, y, z, r, \vec{v}, \vec{E}, \vec{B}, \vec{F}, E_{\text{kin}}$).
  * Térerősség-metszetek tetszőleges koordináta (`x`, `y`, `z`) vagy idő (`t`) mentén, PNG mentéssel.

## Numerikus modell

A szimuláció a klasszikus Lorentz-erő egyenletet ($\vec{F} = q(\vec{E} + \vec{v} \times \vec{B}) + m\vec{g}$) **szinkronizált Drift–Kick–Drift Boris-algoritmussal** és adaptív *sub-stepping*-gel integrálja. Ez 2. rendben pontos, tiszta mágneses térben pedig hosszú időn át is megőrzi a részecske kinetikus energiáját (nincs mesterséges spirális energiavesztés vagy -növekedés).

## Projekt felépítése

```text
├── index.html          # Főoldal, elrendezés és CDN importmap
├── style.css           # Felület és grafikon-modal stílusok
├── README.md           # Dokumentáció
└── js/
    ├── main.js         # Belépési pont, animációs ciklus és modulok összekötése
    ├── physics.js      # Boris-integrátor, sub-stepping, v/c figyelő, előzmények
    ├── fieldParser.js  # Képletek fordítása és kiértékelése (math.js)
    ├── presets.js      # Részecske- és példatér-definíciók (Normalizált + SI)
    ├── scene3d.js      # Three.js 3D színtér, vastag pálya, 3D vektormezők, kamera
    ├── charts.js       # Plotly.js grafikon-modul és CSV export
    └── ui.js           # Vezérlőpult, validáció és élő telemetria
