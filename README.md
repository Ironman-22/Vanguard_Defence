# Vanguard Defence Systems — B2G Unmanned Aerial Systems Portal

A responsive, agency-grade defence and aerospace web platform built for **Vanguard Defence Systems (Autonomous Systems Division)**. Designed exclusively for **verified government ministries, armed forces, border/coastal security agencies, disaster relief authorities, and sovereign defence R&D programs (B2G / B2B)**, the application operates as a non-transactional procurement, evaluation, and official enquiry portal with interactive 360° aircraft inspection and real-time browser simulations.

---

## Commercial & Compliance Safeguards

- **No Public Sales, Cart, or Checkout:** All engagement routes directly to the **Official Enquiry** verification workflow (`#contact`).
- **Indicative Institutional Pricing Only:** Platform cards display indicative **Starting range, per unit** figures accompanied by:  
  *"Indicative ranges only. Final quote depends on quantity, training, support and buyer verification."*
- **Restricted Category Handling:** Export-controlled classifications (`VG Talon`) present general public category information only without weapon, payload, range, or targeting specifications, and carry the notice:  
  *"Available only to authorized defence entities, subject to export control regulations."*
- **Biomimetic R&D Framing:** Bio-inspired platforms (`VG Raptor`, `VG Mantis`, `VG ShadowHound`) are presented strictly as biomimetic unmanned systems for discreet observation and aerospace research.
- **Official Email Domain Enforcement:** [scripts/form.js](scripts/form.js) blocks consumer/free webmail providers (e.g., `gmail.com`, `yahoo.*`, `outlook.*`, `hotmail.*`, `proton.me`) and requires institutional attestation prior to submission confirmation.

---

## Key Features

### 1. Navigation Mega Menu & Mobile Drawer ([scripts/nav.js](scripts/nav.js))
- **Products Mega Menu (`#nav-products-menu`):** Groups all 11 unmanned systems across 7 categories (`ISR`, `Tactical`, `Strike`, `Bio-Inspired`, `Logistics`, `Maritime`, `Counter-Drone`). Selecting any drone jumps directly to its slide and opens its interactive 360° viewer.
- **Who We Serve Dropdown (`#nav-serve-menu`):** Quick navigation to all 7 force capability profiles.
- **Accessibility & Mobile:** Supports keyboard navigation (`Enter`, `Space`, `ArrowDown`, `ArrowUp`, `Escape`) on desktop dropdowns and expandable accordions inside `#mobile-drawer` on smaller screens.

### 2. Interactive 360° Hero & Portfolio Viewer ([scripts/drone-viewer.js](scripts/drone-viewer.js), [scripts/hero-viewer.js](scripts/hero-viewer.js))
- **Unified `DroneViewer360` Component:** Driven dynamically by [data/drones.json](data/drones.json) with lazy intersection-based initialization and automatic WebGL resource disposal when off-screen.
- **Three Rendering Backends:**
  1. **`sequence`:** 36 locally hosted studio turntable frames (`assets/360/frame-01.webp` – `frame-36.webp`) rendered on a HiDPI 2D canvas with drag/swipe inertia.
  2. **`glb`:** Locally hosted 3D CAD mesh (`assets/models/global-hawk.glb`) loaded via Three.js `GLTFLoader` + `DRACOLoader` + `OrbitControls` with studio `RoomEnvironment` lighting.
  3. **`procedural`:** Custom Three.js 3D geometries generated in code for every platform class (`quadcopter`, `micro`, `strike`, `bio-bird`, `bio-insect`, `bio-animal`, `fixed-wing`, `vtol`, `cargo`, `maritime`, `counter-drone`).
- **Viewer Controls:** Drag/swipe rotation, scroll/pinch/button zoom, idle auto-rotation, Play/Pause, Reset view, Fullscreen, keyboard controls (`ArrowLeft`/`ArrowRight`, `+`/`-`, `Space`, `R`), `prefers-reduced-motion` support, Mode Switch (`Hero`), and clickable anatomy hotspots (`Camera`, `Rotors`, `Wings`, `Antenna`, `Fuselage`).

### 3. 11-Platform Drone Portfolio Slideshow ([scripts/slideshow.js](scripts/slideshow.js))
- Category filter tabs (`All Platforms`, `ISR`, `Tactical`, `Strike`, `Bio-Inspired`, `Logistics`, `Maritime`, `Counter-Drone`).
- 11-item thumbnail strip, arrows, pagination dots, touch/swipe support, and autoplay (automatically paused on interaction, hover, focus, or off-screen scroll).
- Per-platform **View 360**, **+ Compare**, and **Request Official Quote** (pre-populates `#requirement` in the Official Enquiry form).

### 4. Interactive "Who We Serve" Force Detail Pages ([scripts/forces.js](scripts/forces.js))
- Clicking any sector card in `#serve-carousel` or choosing a force from the navbar opens `ForceDetailController` (`#force-detail-root`) covering:
  - **Army**, **Navy**, **Air Force**, **Border Security**, **Special Forces**, **Disaster Response**, and **Defence R&D**.
  - Needs summary, overview, **3-point "How It Helps"** operational breakdown, force switcher tabs, recommended platform cards (`View 360` + `Request Quote`), and `← Back to All Forces`.

### 5. Compare & Find My Drone Advisor ([scripts/extras.js](scripts/extras.js))
- **Compare Drones (`#compare-root`):** Side-by-side comparison of up to 3 platforms across `Role`, `Best For`, and `Price Range`, synchronized with the portfolio slideshow via `vanguard:compare-changed`.
- **Find My Drone (`#finder-root`):** 3-step selector (`Force / Agency`, `Primary Mission`, `Operating Environment`: Land / Sea / Air) that scores and recommends 1–3 platforms with one-click quote pre-fill.

### 6. "How a Drone Works" Quadcopter Simulation ([scripts/how-it-works.js](scripts/how-it-works.js))
- Interactive simulation built around the shared `DroneViewer360` component (`VG Sentinel`).
- Supports **Takeoff**, **Hover**, directional movement, altitude ascent/descent, yaw, and **Return-to-Home** via keyboard, telemetry buttons, and dual virtual mouse/touch joysticks.
- Live instrumentation: 4-motor (`M1`–`M4`) RPM mixer response, battery draw, GNSS/altitude telemetry, stabilized EO/IR optical gimbal canvas feed, and a **6-step guided walkthrough**.

### 7. Live Mission Simulation ([scripts/mission-sim.js](scripts/mission-sim.js))
- 60 FPS HTML5 Canvas tactical sandbox (`#mission-sim-root`) running completely client-side across 4 non-kinetic scenarios:
  1. Border & Perimeter Surveillance
  2. Search & Rescue (SAR)
  3. Forward Supply Delivery
  4. Counter-Drone Airspace Monitoring
- Supports unit deployment from `simProfile`-enabled platforms, click-to-waypoint routing, custom patrol path drawing, autonomous patrol/swarm modes, speed multipliers, and live event logging.

---

## Unmanned Systems Catalog ([data/drones.json](data/drones.json))

| ID | Platform | Category | Role / Class | 360° Method | Indicative Price Range *(Starting range, per unit)* |
| --- | --- | --- | --- | --- | --- |
| `vg-sentinel` | **VG Sentinel** | `ISR` | Surveillance Quadcopter | Procedural 3D | Rs 8 to 25 Lakh |
| `vg-falcon` | **VG Falcon** | `Tactical` | Micro Hand-Launched | Procedural 3D | Rs 2 to 8 Lakh |
| `vg-talon` | **VG Talon** | `Strike` | Strike / Loitering-Munition Class *(General Category Only)* | Procedural 3D | Rs 30 Lakh to 1.5 Crore |
| `vg-raptor` | **VG Raptor** | `Bio-Inspired` | Robotic Bird | Procedural 3D | Rs 15 to 50 Lakh |
| `vg-mantis` | **VG Mantis** | `Bio-Inspired` | Insect-Sized | Procedural 3D | Rs 20 to 60 Lakh |
| `vg-shadowhound` | **VG ShadowHound** | `Bio-Inspired` | Animal-Shaped Robotic Dog | Procedural 3D | Rs 25 to 80 Lakh |
| `vg-condor` | **VG Condor** | `ISR` | Long-Endurance Fixed-Wing | Local `.glb` (`global-hawk.glb`) | Rs 1 to 4 Crore |
| `vg-skylift` | **VG SkyLift** | `Tactical` | VTOL (Runway-Free Lift+Cruise) | Procedural 3D | Rs 60 Lakh to 2.5 Crore |
| `vg-carrier` | **VG Carrier** | `Logistics` | Logistics and Cargo | Procedural 3D | Rs 30 Lakh to 1.2 Crore |
| `vg-marlin` | **VG Marlin** | `Maritime` | Maritime Patrol | Procedural 3D | Rs 50 Lakh to 2 Crore |
| `vg-aegis` | **VG Aegis** | `Counter-Drone` | Counter-Drone & Airspace Protection | Procedural 3D | Rs 1 to 5 Crore |

---

## Technology Stack & Architecture

- **Frontend:** Vanilla **HTML5**, **CSS3**, and **ES Modules (`<script type="module">`)** — no build step, bundler, or `node_modules` required at runtime.
- **3D Engine (Local Self-Hosted):** **Three.js** (`scripts/vendor/three.module.js`, `three.core.js`) wired via browser `<script type="importmap">` in [index.html](index.html), including locally vendored `OrbitControls`, `GLTFLoader`, `DRACOLoader`, `RoomEnvironment`, and Draco WASM decoders (`scripts/vendor/draco/`).
- **Zero External Network Dependencies:** All WebP photography, 360° turntable frames, `.glb` mesh data, and 3D libraries are served locally without hotlinking.
- **Design System ([styles/tokens.css](styles/tokens.css), [styles/main.css](styles/main.css)):**
  - Deep navy/charcoal surfaces (`--bg-void: #05080d`, `--bg-base: #080d14`, `--bg-surface: #0d141f`, `--bg-card: #101824`)
  - Single Tactical Steel Blue accent (`--accent: #4d94ff`)
  - Sans + Monospace institutional typography (`--font-sans`, `--font-mono`) with responsive desktop, tablet (`<= 1120px` / `<= 960px`), and mobile (`<= 720px`) layouts.

---

## Directory Structure

```text
c:\drones
├── index.html                  # Main single-page B2G portal markup & import map
├── README.md                   # Project architecture and documentation
├── CREDITS.md                  # Public-domain / open-license asset attributions
├── data/
│   └── drones.json             # Central data source: 11 drones, telemetry profiles, and 7 force mappings
├── styles/
│   ├── tokens.css              # Color palette, typography, layout gutters, radii, shadows, motion curves
│   └── main.css                # Component, grid, dropdown, carousel, viewer, simulation, and mobile styles
├── scripts/
│   ├── main.js                 # App entry point orchestrating all controllers, modals, and scroll observers
│   ├── nav.js                  # Products mega menu, Who We Serve dropdown, and mobile drawer accordions
│   ├── hero-viewer.js          # Hero section adapter delegating to DroneViewer360
│   ├── drone-viewer.js         # Shared 360° viewer (sequence / GLB / procedural Three.js + hotspots)
│   ├── slideshow.js            # 11-drone portfolio slideshow with filters, thumbnails, and viewer lifecycle
│   ├── carousel.js             # Touch/pointer & keyboard horizontal slider (Who We Serve & Engineering Pillars)
│   ├── forces.js               # Interactive "Who We Serve" force capability detail pages
│   ├── extras.js               # 3-platform Compare tool & 3-question "Find My Drone" advisor
│   ├── how-it-works.js         # Single-quadcopter physics, rotor mixer, gimbal feed, and walkthrough sim
│   ├── mission-sim.js          # Multi-unit 60 FPS canvas tactical mission simulation
│   ├── form.js                 # Official B2G enquiry validation, domain filtering, and quote pre-fill
│   └── vendor/                 # Self-hosted Three.js modules, addons, and Draco decoders
└── assets/
    ├── 360/                    # frame-01.webp .. frame-36.webp + manifest.json (Hero 360° turntable)
    ├── models/                 # global-hawk.glb (Local 3D mesh for Hero 3D & VG Condor)
    └── images/                 # Local serve-*.webp and drone-*.webp thumbnails/cards
```

---

## Running Locally

Because the site loads ES modules (`<script type="module">`), `<script type="importmap">`, Three.js `.glb`/WASM decoders, and `./data/drones.json` via `fetch()`, **serve the folder over HTTP** rather than opening `index.html` directly over `file://`.

### Using Python (Recommended)
```bash
cd c:\drones
python -m http.server 8080 --bind 127.0.0.1
```
Then open `http://127.0.0.1:8080/` in any modern Chromium, Firefox, or Safari browser.

### Using Node / VS Code
- **Node:** `npx serve c:\drones -l 8080`
- **VS Code:** Open `c:\drones` and click **Go Live** with the Live Server extension.

---

## Customizing Content & Verification

- **Platforms, Pricing & Forces:** Edit [data/drones.json](data/drones.json) (`drones`, `forces`, `hero`, and `priceDisclaimer`). The hero viewer, `Products` mega menu, portfolio slideshow, `ForceDetailController`, `Compare` / `Find My Drone`, and mission simulator all derive their lists dynamically from this single JSON file.
- **Institutional Email Restrictions:** Update `BLOCKED_EMAIL_DOMAINS` and `BLOCKED_DOMAIN_PREFIXES` in [scripts/form.js](scripts/form.js).
- **Theme Tokens:** Adjust `--bg-*`, `--accent*`, and spacing scales in [styles/tokens.css](styles/tokens.css).

---

## Media & Open-Source Credits

All imagery, 3D turntable frames, `.glb` geometry, and Three.js libraries are served locally and sourced strictly from public-domain government archives, CC-licensed works, or open-source MIT packages. Complete URLs, authors, and license details are documented in [CREDITS.md](CREDITS.md) and inside the site footer's **Image Credits** modal.
