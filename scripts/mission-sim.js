/**
 * Feature 4: Live Mission Simulation (60 FPS HTML5 Canvas, Client-Side Only)
 * Non-kinetic surveillance, coverage, detection, alerting, search-and-rescue, and logistics simulation.
 */

import { DroneViewer360 } from './drone-viewer.js';

const MAP_W = 960;
const MAP_H = 540;
const GRID_COLS = 24;
const GRID_ROWS = 14;
const BASE_POS = { x: 250, y: 295 };
const OUTPOSTS = [
  { id: 'Outpost Alpha', x: 155, y: 125 },
  { id: 'Outpost Bravo', x: 520, y: 118 },
  { id: 'Harbour Station', x: 705, y: 375 },
];

const SCENARIOS = {
  perimeter: {
    name: 'Border & Perimeter Surveillance',
    desc: 'Unidentified perimeter blips appear near border ridges and facility bounds. Drones detect, flag, and relay alerts to Base.',
    spawnInterval: 5.5,
  },
  sar: {
    name: 'Search & Rescue (SAR)',
    desc: 'Distress beacons activate across coastal waters and mountain terrain. Unmanned units locate and relay coordinates for rescue dispatch.',
    spawnInterval: 6.0,
  },
  logistics: {
    name: 'Forward Supply Delivery',
    desc: 'Autonomous cargo and VTOL units transport medical and materiel stores from Base Station to forward outposts.',
    spawnInterval: 6.5,
  },
  counter: {
    name: 'Counter-Drone Airspace Monitoring',
    desc: 'Unidentified low-altitude aerial tracks enter protected airspace. Units perform non-kinetic detection and track telemetry relay.',
    spawnInterval: 5.2,
  },
};

export class MissionSimulation {
  constructor(rootEl, drones) {
    this.root = rootEl;
    this.deployableDrones = (drones || []).filter((d) => d.simProfile);
    if (!this.root || this.deployableDrones.length === 0) return;

    this.selectedTypeId = this.deployableDrones[0].id;
    this.previewViewer = null;

    this.sim = {
      scenario: 'perimeter',
      actionMode: 'waypoint', // 'waypoint' | 'draw' | 'auto' | 'swarm'
      running: true,
      speed: 1,
      elapsed: 0,
      spawnTimer: 1.5,
      units: [],
      selectedUnitId: null,
      events: [],
      logs: [],
      coveredCells: new Uint8Array(GRID_COLS * GRID_ROWS),
      totalSpawned: 0,
      totalDetected: 0,
      responseTimes: [],
      drawPoints: [],
      isDrawing: false,
      helpOpen: true,
      scorecardOpen: false,
    };

    this.nextUnitNum = 1;
    this.nextEventNum = 1;
    this.isInView = false;
    this.rafId = 0;

    this.render();
    this.bindEvents();
    this.updateSelectedPreview();
    this.resetMission();
    this.bindVisibility();
    this.startLoop();
  }

  render() {
    this.root.innerHTML = `
      <div class="sim-shell">
        <!-- Top Tactical HUD Bar -->
        <div class="sim-hud-bar" aria-label="Mission telemetry summary">
          <div class="sim-stat">
            <span>Area Covered</span>
            <strong data-sim-cov>0%</strong>
          </div>
          <div class="sim-stat">
            <span>Detections / Tasks</span>
            <strong data-sim-det>0</strong>
          </div>
          <div class="sim-stat">
            <span>Avg Response</span>
            <strong data-sim-resp>0.0 s</strong>
          </div>
          <div class="sim-stat">
            <span>Fleet Battery</span>
            <strong data-sim-bat>100%</strong>
          </div>
          <div class="sim-stat">
            <span>Active Units</span>
            <strong data-sim-units>0</strong>
          </div>
        </div>

        <div class="sim-grid">
          <!-- Left Sidebar: Drone Fleet Selector + Live 360 Preview -->
          <aside class="sim-sidebar">
            <div class="sim-box">
              <div class="sim-box__head">
                <h3>Deploy Platform</h3>
                <button class="btn btn--primary btn--sm" type="button" data-sim-deploy>+ Deploy Unit</button>
              </div>

              <div class="sim-preview-card">
                <div class="viewer-box sim-preview-viewer" data-sim-preview-mount></div>
                <div class="sim-preview-meta">
                  <strong data-sim-preview-name></strong>
                  <span class="sim-preview-price" data-sim-preview-price></span>
                  <div class="sim-specs-row">
                    <span>SPD: <b data-sim-spec-spd></b></span>
                    <span>SNS: <b data-sim-spec-sns></b></span>
                    <span>END: <b data-sim-spec-end></b></span>
                  </div>
                </div>
              </div>

              <div class="sim-type-list" role="listbox" aria-label="Select drone class to deploy">
                ${this.deployableDrones
                  .map(
                    (d, i) => `
                  <button
                    class="sim-type-btn ${i === 0 ? 'is-active' : ''}"
                    type="button"
                    role="option"
                    aria-selected="${i === 0 ? 'true' : 'false'}"
                    data-sim-type="${d.id}"
                  >
                    <span>${d.simProfile.shortName}</span>
                    <small>${d.simProfile.sensorRadius}m</small>
                  </button>`
                  )
                  .join('')}
              </div>
            </div>

            <div class="sim-box">
              <div class="sim-box__head">
                <h3>Scenario &amp; Pace</h3>
                <button class="hud-btn" type="button" data-sim-help-open aria-label="Show simulation instructions">? Help</button>
              </div>

              <label class="sr-only" for="sim-scenario-select">Mission scenario</label>
              <select class="form-input sim-select" id="sim-scenario-select" data-sim-scenario>
                ${Object.entries(SCENARIOS)
                  .map(([k, v]) => `<option value="${k}">${v.name}</option>`)
                  .join('')}
              </select>
              <p class="form-hint" data-sim-scenario-desc style="margin:0.5rem 0 0;"></p>

              <div class="sim-speed-row">
                <label for="sim-speed">Sim Speed: <strong data-sim-speed-val>1.0×</strong></label>
                <input id="sim-speed" type="range" min="0.5" max="3" step="0.5" value="1" data-sim-speed>
              </div>

              <div class="sim-ctrl-btns">
                <button class="btn btn--outline btn--sm" type="button" data-sim-pause>Pause</button>
                <button class="btn btn--outline btn--sm" type="button" data-sim-reset>Reset</button>
                <button class="btn btn--primary btn--sm" type="button" data-sim-finish>Scorecard</button>
              </div>
            </div>
          </aside>

          <!-- Center Tactical Map Canvas + Command Toolbar -->
          <div class="sim-map-col">
            <div class="sim-action-bar" role="toolbar" aria-label="Tactical unit routing commands">
              <button class="hud-btn is-active" type="button" data-sim-action="waypoint">Set Waypoint</button>
              <button class="hud-btn" type="button" data-sim-action="draw">Draw Route</button>
              <button class="hud-btn" type="button" data-sim-action="auto">Auto-Patrol</button>
              <button class="hud-btn" type="button" data-sim-action="swarm">Swarm Mode</button>
              <span class="sim-action-hint" data-sim-action-hint>Click map to task selected unit</span>
            </div>

            <div class="sim-canvas-wrap">
              <canvas
                class="sim-canvas"
                data-sim-canvas
                width="${MAP_W}"
                height="${MAP_H}"
                aria-label="Interactive tactical border and coastal facility monitoring map"
              ></canvas>

              <!-- First-Load How to Use Overlay -->
              <div class="sim-overlay" data-sim-help-overlay role="dialog" aria-label="How to use the mission simulation">
                <div class="sim-overlay__card">
                  <span class="section-kicker" style="margin-bottom:0.4rem;">Mission Briefing</span>
                  <h3>How to Operate This Simulation</h3>
                  <ul>
                    <li><strong>Deploy &amp; Select:</strong> Choose a drone type on the left and click <em>Deploy Unit</em> (or click any unit on the map).</li>
                    <li><strong>Task Units:</strong> Click the map in <em>Set Waypoint</em> mode, sketch a loop in <em>Draw Route</em>, or engage <em>Swarm Mode</em> for automated area coverage.</li>
                    <li><strong>Monitor Events:</strong> Switch scenarios (Perimeter Intrusion, Search &amp; Rescue, Supply Delivery, Airspace Monitoring) and track live telemetry.</li>
                  </ul>
                  <p class="form-hint">Non-kinetic demonstration: surveillance, detection, coordination, rescue, and logistics only.</p>
                  <button class="btn btn--primary btn--sm" type="button" data-sim-help-close>Start Simulation</button>
                </div>
              </div>

              <!-- End-of-Run Scorecard Overlay -->
              <div class="sim-overlay" data-sim-score-overlay hidden role="dialog" aria-label="Mission evaluation scorecard">
                <div class="sim-overlay__card">
                  <span class="section-kicker" style="margin-bottom:0.4rem;">Mission Debrief</span>
                  <h3>Operational Evaluation Scorecard</h3>
                  <div class="scorecard-grid">
                    <div>
                      <span>Area Coverage</span>
                      <strong data-score-cov>0%</strong>
                    </div>
                    <div>
                      <span>Detection Rate</span>
                      <strong data-score-rate>0%</strong>
                    </div>
                    <div>
                      <span>Avg Response Time</span>
                      <strong data-score-resp>0.0 s</strong>
                    </div>
                    <div>
                      <span>Events Resolved</span>
                      <strong data-score-events>0 / 0</strong>
                    </div>
                  </div>
                  <div style="display:flex;gap:0.75rem;flex-wrap:wrap;margin-top:1rem;">
                    <button class="btn btn--primary btn--sm" type="button" data-sim-score-restart>Run New Mission</button>
                    <button class="btn btn--outline btn--sm" type="button" data-sim-score-close>Resume Current</button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Timestamped Mission Log + Disclaimer -->
            <div class="sim-log-box">
              <div class="sim-log-head">
                <span>Timestamped Mission Log</span>
                <span class="sim-disclaimer">This is a simplified demonstration simulation and does not represent actual system performance.</span>
              </div>
              <div class="sim-log-list" data-sim-logs role="log" aria-live="polite"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.els = {
      canvas: this.root.querySelector('[data-sim-canvas]'),
      cov: this.root.querySelector('[data-sim-cov]'),
      det: this.root.querySelector('[data-sim-det]'),
      resp: this.root.querySelector('[data-sim-resp]'),
      bat: this.root.querySelector('[data-sim-bat]'),
      units: this.root.querySelector('[data-sim-units]'),
      previewMount: this.root.querySelector('[data-sim-preview-mount]'),
      previewName: this.root.querySelector('[data-sim-preview-name]'),
      previewPrice: this.root.querySelector('[data-sim-preview-price]'),
      specSpd: this.root.querySelector('[data-sim-spec-spd]'),
      specSns: this.root.querySelector('[data-sim-spec-sns]'),
      specEnd: this.root.querySelector('[data-sim-spec-end]'),
      typeBtns: Array.from(this.root.querySelectorAll('[data-sim-type]')),
      deployBtn: this.root.querySelector('[data-sim-deploy]'),
      scenarioSelect: this.root.querySelector('[data-sim-scenario]'),
      scenarioDesc: this.root.querySelector('[data-sim-scenario-desc]'),
      speedSlider: this.root.querySelector('[data-sim-speed]'),
      speedVal: this.root.querySelector('[data-sim-speed-val]'),
      pauseBtn: this.root.querySelector('[data-sim-pause]'),
      resetBtn: this.root.querySelector('[data-sim-reset]'),
      finishBtn: this.root.querySelector('[data-sim-finish]'),
      actionBtns: Array.from(this.root.querySelectorAll('[data-sim-action]')),
      actionHint: this.root.querySelector('[data-sim-action-hint]'),
      logs: this.root.querySelector('[data-sim-logs]'),
      helpOverlay: this.root.querySelector('[data-sim-help-overlay]'),
      helpClose: this.root.querySelector('[data-sim-help-close]'),
      helpOpen: this.root.querySelector('[data-sim-help-open]'),
      scoreOverlay: this.root.querySelector('[data-sim-score-overlay]'),
      scoreCov: this.root.querySelector('[data-score-cov]'),
      scoreRate: this.root.querySelector('[data-score-rate]'),
      scoreResp: this.root.querySelector('[data-score-resp]'),
      scoreEvents: this.root.querySelector('[data-score-events]'),
      scoreRestart: this.root.querySelector('[data-sim-score-restart]'),
      scoreClose: this.root.querySelector('[data-sim-score-close]'),
    };
    this.ctx = this.els.canvas?.getContext('2d');
  }

  bindEvents() {
    this.els.typeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedTypeId = btn.dataset.simType;
        this.els.typeBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        this.updateSelectedPreview();
      });
    });

    this.els.deployBtn?.addEventListener('click', () => {
      this.deployUnit(this.selectedTypeId);
    });

    this.els.scenarioSelect?.addEventListener('change', (e) => {
      this.sim.scenario = e.target.value;
      this.resetMission();
    });

    this.els.speedSlider?.addEventListener('input', (e) => {
      this.sim.speed = parseFloat(e.target.value) || 1;
      if (this.els.speedVal) this.els.speedVal.textContent = `${this.sim.speed.toFixed(1)}×`;
    });

    this.els.pauseBtn?.addEventListener('click', () => {
      this.sim.running = !this.sim.running;
      this.els.pauseBtn.textContent = this.sim.running ? 'Pause' : 'Resume';
    });

    this.els.resetBtn?.addEventListener('click', () => this.resetMission());
    this.els.finishBtn?.addEventListener('click', () => this.openScorecard());

    this.els.helpClose?.addEventListener('click', () => {
      this.sim.helpOpen = false;
      this.els.helpOverlay.hidden = true;
    });
    this.els.helpOpen?.addEventListener('click', () => {
      this.sim.helpOpen = true;
      this.els.helpOverlay.hidden = false;
    });

    this.els.scoreRestart?.addEventListener('click', () => {
      this.els.scoreOverlay.hidden = true;
      this.resetMission();
    });
    this.els.scoreClose?.addEventListener('click', () => {
      this.els.scoreOverlay.hidden = true;
      this.sim.running = true;
      this.els.pauseBtn.textContent = 'Pause';
    });

    this.els.actionBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setActionMode(btn.dataset.simAction);
      });
    });

    // Canvas Map Interaction (Select Unit, Waypoint, Draw Patrol Route)
    const getMapPoint = (e) => {
      const rect = this.els.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * MAP_W,
        y: ((e.clientY - rect.top) / rect.height) * MAP_H,
      };
    };

    this.els.canvas?.addEventListener('pointerdown', (e) => {
      const pt = getMapPoint(e);

      // Select drone unit if clicked directly
      const hitUnit = this.sim.units.find((u) => Math.hypot(u.x - pt.x, u.y - pt.y) < 22);
      if (hitUnit && !this.sim.isDrawing) {
        this.sim.selectedUnitId = hitUnit.id;
        this.logEvent(`Selected ${hitUnit.label} for tasking.`);
        if (this.sim.actionMode !== 'draw') return;
      }

      const targetUnit = this.getSelectedUnit();
      if (!targetUnit) return;

      if (this.sim.actionMode === 'draw') {
        this.sim.isDrawing = true;
        this.sim.drawPoints = [pt];
        this.els.canvas.setPointerCapture?.(e.pointerId);
      } else {
        targetUnit.mode = 'waypoint';
        targetUnit.route = [pt];
        targetUnit.routeIdx = 0;
        this.logEvent(`${targetUnit.label} tasked to waypoint (${Math.round(pt.x)}, ${Math.round(pt.y)}).`);
      }
    });

    this.els.canvas?.addEventListener('pointermove', (e) => {
      if (!this.sim.isDrawing) return;
      const pt = getMapPoint(e);
      const last = this.sim.drawPoints[this.sim.drawPoints.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 22) {
        this.sim.drawPoints.push(pt);
      }
    });

    const endDraw = () => {
      if (!this.sim.isDrawing) return;
      this.sim.isDrawing = false;
      const unit = this.getSelectedUnit();
      if (unit && this.sim.drawPoints.length >= 2) {
        unit.mode = 'route';
        unit.route = [...this.sim.drawPoints];
        unit.routeIdx = 0;
        this.logEvent(`${unit.label} assigned ${unit.route.length}-point custom patrol route.`);
      }
      this.sim.drawPoints = [];
    };
    this.els.canvas?.addEventListener('pointerup', endDraw);
    this.els.canvas?.addEventListener('pointercancel', endDraw);
  }

  setActionMode(mode) {
    this.sim.actionMode = mode;
    this.els.actionBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.simAction === mode));

    const hints = {
      waypoint: 'Click map to set destination for selected unit',
      draw: 'Click and drag on map to sketch custom patrol loop',
      auto: 'Units autonomously patrol border & maritime corridors',
      swarm: 'Swarm intelligence partitions sector coverage automatically',
    };
    if (this.els.actionHint) this.els.actionHint.textContent = hints[mode] || '';

    if (mode === 'auto') {
      this.sim.units.forEach((u, idx) => this.assignAutoPatrol(u, idx));
      this.logEvent('Auto-Patrol engaged across active fleet.');
    } else if (mode === 'swarm') {
      this.assignSwarmSectors();
      this.logEvent('Swarm Mode engaged: fleet partitioned operational zones automatically.');
    }
  }

  updateSelectedPreview() {
    const drone = this.deployableDrones.find((d) => d.id === this.selectedTypeId) || this.deployableDrones[0];
    if (!drone) return;
    if (this.els.previewName) this.els.previewName.textContent = `${drone.name} · ${drone.subtitle}`;
    if (this.els.previewPrice) {
      this.els.previewPrice.textContent = `${drone.priceRange} (${drone.priceLabel || 'Starting range, per unit'})`;
    }
    if (this.els.specSpd) this.els.specSpd.textContent = `${drone.simProfile.speed} kt`;
    if (this.els.specSns) this.els.specSns.textContent = `${drone.simProfile.sensorRadius} m`;
    if (this.els.specEnd) {
      const endLabel = drone.simProfile.batteryDrain < 0.8 ? 'High' : drone.simProfile.batteryDrain < 1.1 ? 'Med' : 'Std';
      this.els.specEnd.textContent = endLabel;
    }

    if (this.previewViewer) {
      this.previewViewer.dispose();
      this.previewViewer = null;
    }
    if (this.els.previewMount) {
      this.previewViewer = new DroneViewer360(this.els.previewMount, drone, {
        compact: true,
        showHotspots: false,
        allowModeSwitch: false,
        autoMount: this.isInView,
      });
    }
  }

  resetMission() {
    this.sim.elapsed = 0;
    this.sim.spawnTimer = 0.8;
    this.sim.units = [];
    this.sim.events = [];
    this.sim.logs = [];
    this.sim.coveredCells.fill(0);
    this.sim.totalSpawned = 0;
    this.sim.totalDetected = 0;
    this.sim.responseTimes = [];
    this.sim.running = true;
    this.nextUnitNum = 1;
    this.nextEventNum = 1;

    if (this.els.pauseBtn) this.els.pauseBtn.textContent = 'Pause';
    if (this.els.scoreOverlay) this.els.scoreOverlay.hidden = true;
    if (this.els.scenarioDesc) {
      this.els.scenarioDesc.textContent = SCENARIOS[this.sim.scenario]?.desc || '';
    }

    // Seed 2 complementary starting platforms based on scenario
    const starterIds =
      this.sim.scenario === 'logistics'
        ? ['vg-carrier', 'vg-skylift']
        : this.sim.scenario === 'sar'
        ? ['vg-marlin', 'vg-skylift']
        : this.sim.scenario === 'counter'
        ? ['vg-aegis', 'vg-sentinel']
        : ['vg-sentinel', 'vg-condor'];

    starterIds.forEach((id, i) => {
      const u = this.deployUnit(id, true);
      if (u) this.assignAutoPatrol(u, i);
    });
    this.logEvent(`Mission initialized: ${SCENARIOS[this.sim.scenario].name}.`);
    this.spawnScenarioEvent();
  }

  deployUnit(typeId, silent = false) {
    if (this.sim.units.length >= 8) {
      this.logEvent('Maximum fleet cap (8 active units) reached for simulation clarity.');
      return null;
    }
    const cfg = this.deployableDrones.find((d) => d.id === typeId) || this.deployableDrones[0];
    const id = `u-${this.nextUnitNum}`;
    const label = `${cfg.simProfile.shortName} #${this.nextUnitNum}`;
    this.nextUnitNum += 1;

    const unit = {
      id,
      typeId: cfg.id,
      label,
      role: cfg.simProfile.role,
      x: BASE_POS.x + (Math.random() - 0.5) * 20,
      y: BASE_POS.y + (Math.random() - 0.5) * 20,
      heading: 0,
      speed: cfg.simProfile.speed,
      sensorRadius: cfg.simProfile.sensorRadius,
      batteryDrain: cfg.simProfile.batteryDrain,
      battery: 100,
      mode: this.sim.actionMode === 'swarm' ? 'swarm' : 'auto',
      route: [],
      routeIdx: 0,
      recharging: false,
      cargoTargetIdx: 0,
    };

    this.sim.units.push(unit);
    this.sim.selectedUnitId = unit.id;

    if (this.sim.actionMode === 'swarm') {
      this.assignSwarmSectors();
    } else {
      this.assignAutoPatrol(unit, this.sim.units.length - 1);
    }

    if (!silent) {
      this.logEvent(`Deployed ${label} from Command Base.`);
    }
    return unit;
  }

  getSelectedUnit() {
    return this.sim.units.find((u) => u.id === this.sim.selectedUnitId) || this.sim.units[0] || null;
  }

  assignAutoPatrol(unit, index) {
    if (unit.role === 'cargo' || this.sim.scenario === 'logistics') {
      const targetOutpost = OUTPOSTS[index % OUTPOSTS.length];
      unit.mode = 'auto';
      unit.route = [
        { x: targetOutpost.x, y: targetOutpost.y },
        { x: BASE_POS.x, y: BASE_POS.y },
      ];
      unit.routeIdx = 0;
      return;
    }

    if (unit.role === 'maritime') {
      unit.mode = 'auto';
      unit.route = [
        { x: 740, y: 120 },
        { x: 890, y: 210 },
        { x: 870, y: 460 },
        { x: 670, y: 465 },
      ];
    } else {
      const ring = index % 2 === 0;
      unit.mode = 'auto';
      unit.route = ring
        ? [
            { x: 140, y: 95 },
            { x: 460, y: 80 },
            { x: 635, y: 220 },
            { x: 420, y: 410 },
            { x: 145, y: 360 },
          ]
        : [
            { x: 220, y: 155 },
            { x: 560, y: 145 },
            { x: 685, y: 315 },
            { x: 280, y: 445 },
          ];
    }
    unit.routeIdx = 0;
  }

  assignSwarmSectors() {
    const count = this.sim.units.length;
    if (count === 0) return;
    // Partition operational map cleanly into balanced grid sectors for each active drone
    const cols = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / cols);
    const cellW = (MAP_W - 140) / cols;
    const cellH = (MAP_H - 100) / rows;

    this.sim.units.forEach((unit, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const x0 = 70 + c * cellW + 24;
      const x1 = 70 + (c + 1) * cellW - 24;
      const y0 = 50 + r * cellH + 24;
      const y1 = 50 + (r + 1) * cellH - 24;
      unit.mode = 'swarm';
      unit.route = [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
      ];
      unit.routeIdx = 0;
    });
  }

  spawnScenarioEvent() {
    const activeCount = this.sim.events.filter((e) => !e.resolved).length;
    if (activeCount >= 5) return;

    const sc = this.sim.scenario;
    const id = this.nextEventNum++;
    let x, y, vx = 0, vy = 0, label = '';

    if (sc === 'perimeter') {
      // Spawn along north/west border or facility perimeter
      const edge = Math.random();
      if (edge < 0.5) {
        x = 90 + Math.random() * 520;
        y = 55 + Math.random() * 45;
        vy = 6 + Math.random() * 6;
      } else {
        x = 60 + Math.random() * 55;
        y = 90 + Math.random() * 360;
        vx = 6 + Math.random() * 6;
      }
      label = `Perimeter Blip #${id}`;
    } else if (sc === 'sar') {
      x = 460 + Math.random() * 440;
      y = 95 + Math.random() * 380;
      label = `SAR Beacon #${id}`;
    } else if (sc === 'logistics') {
      const op = OUTPOSTS[id % OUTPOSTS.length];
      x = op.x;
      y = op.y;
      label = `Supply Request · ${op.id}`;
    } else {
      // Counter-drone airspace monitoring
      x = Math.random() < 0.5 ? 45 : MAP_W - 45;
      y = 75 + Math.random() * 350;
      vx = x < MAP_W / 2 ? 22 : -22;
      vy = (Math.random() - 0.5) * 14;
      label = `Unidentified Air Track #${id}`;
    }

    this.sim.events.push({
      id,
      label,
      type: sc,
      x,
      y,
      vx,
      vy,
      spawnTime: this.sim.elapsed,
      detected: false,
      resolved: false,
      age: 0,
    });
    this.sim.totalSpawned += 1;
  }

  logEvent(msg) {
    const mins = String(Math.floor(this.sim.elapsed / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.sim.elapsed % 60)).padStart(2, '0');
    this.sim.logs.unshift(`[${mins}:${secs}] ${msg}`);
    if (this.sim.logs.length > 28) this.sim.logs.length = 28;
    if (this.els.logs) {
      this.els.logs.innerHTML = this.sim.logs
        .map((line) => `<div class="sim-log-line">${line}</div>`)
        .join('');
    }
  }

  bindVisibility() {
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          this.isInView = Boolean(entries[0]?.isIntersecting);
          if (this.isInView) this.previewViewer?.mount();
        },
        { rootMargin: '150px 0px', threshold: 0.01 }
      );
      io.observe(this.root);
    } else {
      this.isInView = true;
    }
  }

  startLoop() {
    let last = performance.now();
    const tick = (now) => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!this.isInView || document.hidden) return;

      if (this.sim.running && !this.sim.helpOpen && this.els.scoreOverlay?.hidden) {
        this.stepSimulation(rawDt * this.sim.speed);
      }
      this.drawMap(now);
      this.syncHud();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stepSimulation(dt) {
    const s = this.sim;
    s.elapsed += dt;
    s.spawnTimer -= dt;
    const spawnInterval = SCENARIOS[s.scenario]?.spawnInterval || 5.5;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = spawnInterval;
      this.spawnScenarioEvent();
    }

    // Update units
    s.units.forEach((u, idx) => {
      if (u.recharging) {
        const dBase = Math.hypot(BASE_POS.x - u.x, BASE_POS.y - u.y);
        if (dBase > 14) {
          const ang = Math.atan2(BASE_POS.y - u.y, BASE_POS.x - u.x);
          u.x += Math.cos(ang) * u.speed * dt;
          u.y += Math.sin(ang) * u.speed * dt;
          u.heading = ang;
        } else {
          u.battery = Math.min(100, u.battery + dt * 26);
          if (u.battery >= 98) {
            u.recharging = false;
            this.logEvent(`${u.label} recharged at Base; resuming mission.`);
          }
        }
        return;
      }

      u.battery = Math.max(0, u.battery - u.batteryDrain * dt * 1.15);
      if (u.battery <= 16) {
        u.recharging = true;
        this.logEvent(`${u.label} low battery (${Math.round(u.battery)}%) — returning to Base.`);
        return;
      }

      // Move toward current waypoint in route
      if (u.route.length > 0) {
        const target = u.route[u.routeIdx % u.route.length];
        const dx = target.x - u.x;
        const dy = target.y - u.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          if (u.mode === 'waypoint' && u.route.length === 1) {
            // Switch smoothly into local orbit loiter around assigned waypoint
            u.route = [
              { x: target.x - 36, y: target.y - 36 },
              { x: target.x + 36, y: target.y - 36 },
              { x: target.x + 36, y: target.y + 36 },
              { x: target.x - 36, y: target.y + 36 },
            ];
            u.routeIdx = 0;
          } else {
            u.routeIdx = (u.routeIdx + 1) % u.route.length;
          }
        } else {
          const ang = Math.atan2(dy, dx);
          u.x = Math.max(20, Math.min(MAP_W - 20, u.x + Math.cos(ang) * u.speed * dt));
          u.y = Math.max(20, Math.min(MAP_H - 20, u.y + Math.sin(ang) * u.speed * dt));
          u.heading = ang;
        }
      }

      // Mark spatial grid cells covered by this unit's sensor radius
      const cellW = MAP_W / GRID_COLS;
      const cellH = MAP_H / GRID_ROWS;
      for (let r = 0; r < GRID_ROWS; r += 1) {
        for (let c = 0; c < GRID_COLS; c += 1) {
          const cx = (c + 0.5) * cellW;
          const cy = (r + 0.5) * cellH;
          if (Math.hypot(cx - u.x, cy - u.y) <= u.sensorRadius) {
            s.coveredCells[r * GRID_COLS + c] = 1;
          }
        }
      }
    });

    // Update events & sensor detections (non-kinetic tracking/alerting/rescue/delivery)
    s.events.forEach((ev) => {
      ev.age += dt;
      ev.x = Math.max(30, Math.min(MAP_W - 30, ev.x + ev.vx * dt));
      ev.y = Math.max(30, Math.min(MAP_H - 30, ev.y + ev.vy * dt));
      if (ev.x <= 32 || ev.x >= MAP_W - 32) ev.vx *= -1;
      if (ev.y <= 32 || ev.y >= MAP_H - 32) ev.vy *= -1;

      if (!ev.detected) {
        const detector = s.units.find((u) => !u.recharging && Math.hypot(u.x - ev.x, u.y - ev.y) <= u.sensorRadius);
        if (detector) {
          ev.detected = true;
          ev.detectedAt = s.elapsed;
          ev.detectedBy = detector.label;
          s.totalDetected += 1;
          s.responseTimes.push(Math.max(0.4, s.elapsed - ev.spawnTime));

          if (ev.type === 'logistics') {
            this.logEvent(`${detector.label} completed supply drop at ${ev.label.replace('Supply Request · ', '')}.`);
          } else if (ev.type === 'sar') {
            this.logEvent(`ALERT: ${detector.label} located ${ev.label}; coordinates relayed to Base.`);
          } else {
            this.logEvent(`DETECTED: ${detector.label} flagged ${ev.label} and reported track to Base.`);
          }
        }
      } else if (s.elapsed - ev.detectedAt > 4.5) {
        ev.resolved = true;
      }
    });

    s.events = s.events.filter((e) => !e.resolved && e.age < 38);
  }

  drawMap(now) {
    const ctx = this.ctx;
    if (!ctx) return;

    // 1. Deep dark tactical background
    ctx.fillStyle = '#070d16';
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    // 2. Stylized Coastline & Maritime EEZ Water Zone (East / Southeast)
    ctx.beginPath();
    ctx.moveTo(645, 0);
    ctx.bezierCurveTo(615, 130, 680, 260, 610, 390);
    ctx.bezierCurveTo(565, 470, 585, 510, 560, MAP_H);
    ctx.lineTo(MAP_W, MAP_H);
    ctx.lineTo(MAP_W, 0);
    ctx.closePath();
    const seaGrad = ctx.createLinearGradient(600, 0, MAP_W, MAP_H);
    seaGrad.addColorStop(0, 'rgba(18, 44, 78, 0.55)');
    seaGrad.addColorStop(1, 'rgba(8, 22, 42, 0.85)');
    ctx.fillStyle = seaGrad;
    ctx.fill();

    ctx.strokeStyle = 'rgba(77, 148, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Terrain contours & coverage shading
    const cellW = MAP_W / GRID_COLS;
    const cellH = MAP_H / GRID_ROWS;
    for (let r = 0; r < GRID_ROWS; r += 1) {
      for (let c = 0; c < GRID_COLS; c += 1) {
        if (this.sim.coveredCells[r * GRID_COLS + c]) {
          ctx.fillStyle = 'rgba(77, 148, 255, 0.08)';
          ctx.fillRect(c * cellW, r * cellH, cellW, cellH);
        }
      }
    }

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(148, 176, 212, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= MAP_W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, MAP_H);
      ctx.stroke();
    }
    for (let y = 0; y <= MAP_H; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(MAP_W, y);
      ctx.stroke();
    }

    // Topographic ridge rings
    ctx.strokeStyle = 'rgba(148, 176, 212, 0.1)';
    [
      [190, 180, 95],
      [190, 180, 58],
      [420, 160, 72],
    ].forEach(([cx, cy, rad]) => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad * 1.3, rad * 0.78, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 4. Frontier Border Line & Protected Facility Perimeter
    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(45, 495);
    ctx.lineTo(45, 45);
    ctx.lineTo(615, 45);
    ctx.stroke();

    // Protected facility boundary around Base
    ctx.strokeStyle = 'rgba(77, 148, 255, 0.42)';
    ctx.strokeRect(180, 235, 145, 120);
    ctx.restore();

    // Zone labels
    ctx.fillStyle = 'rgba(156, 176, 201, 0.6)';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText('NORTHERN FRONTIER SECTOR', 70, 34);
    ctx.fillText('PROTECTED FACILITY ZONE', 184, 227);
    ctx.fillText('COASTAL / EEZ MARITIME ZONE', 730, 34);

    // 5. Base Station & Outposts
    ctx.fillStyle = '#4d94ff';
    ctx.beginPath();
    ctx.arc(BASE_POS.x, BASE_POS.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(77, 148, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(BASE_POS.x, BASE_POS.y, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f1f5fa';
    ctx.fillText('COMMAND BASE', BASE_POS.x + 18, BASE_POS.y + 4);

    OUTPOSTS.forEach((op) => {
      ctx.fillStyle = '#9cb0c9';
      ctx.fillRect(op.x - 5, op.y - 5, 10, 10);
      ctx.fillText(op.id.toUpperCase(), op.x + 10, op.y + 4);
    });

    // 6. Active Scenario Events (Intruder Blips / SAR Beacons / Supply Drops / Air Tracks)
    this.sim.events.forEach((ev) => {
      const pulse = 1 + Math.sin(now * 0.008) * 0.25;
      const color = ev.detected ? '#34d399' : ev.type === 'sar' ? '#fbbf24' : ev.type === 'logistics' ? '#60a5fa' : '#f87171';

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ev.x, ev.y, 12 * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ev.x, ev.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Alert telemetry beam to Base when detected
      if (ev.detected) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.48)';
        ctx.beginPath();
        ctx.moveTo(ev.x, ev.y);
        ctx.lineTo(BASE_POS.x, BASE_POS.y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = '#f1f5fa';
      ctx.fillText(ev.detected ? `${ev.label} [FLAGGED]` : ev.label, ev.x + 14, ev.y - 6);
    });

    // 7. Custom drawing stroke in progress
    if (this.sim.isDrawing && this.sim.drawPoints.length > 1) {
      ctx.strokeStyle = '#75afff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.sim.drawPoints[0].x, this.sim.drawPoints[0].y);
      this.sim.drawPoints.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.stroke();
    }

    // 8. Active Drone Units + Sensor Footprints + Patrol Routes
    this.sim.units.forEach((u) => {
      const selected = u.id === this.sim.selectedUnitId;

      // Planned route
      if (u.route.length > 0) {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = selected ? 'rgba(77, 148, 255, 0.65)' : 'rgba(148, 176, 212, 0.25)';
        ctx.beginPath();
        ctx.moveTo(u.x, u.y);
        for (let i = 0; i < u.route.length; i += 1) {
          const p = u.route[(u.routeIdx + i) % u.route.length];
          ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Sensor coverage disk
      ctx.fillStyle = selected ? 'rgba(77, 148, 255, 0.12)' : 'rgba(77, 148, 255, 0.06)';
      ctx.strokeStyle = selected ? 'rgba(77, 148, 255, 0.55)' : 'rgba(77, 148, 255, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(u.x, u.y, u.sensorRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Oriented directional aircraft marker
      ctx.save();
      ctx.translate(u.x, u.y);
      ctx.rotate(u.heading);
      ctx.fillStyle = u.recharging ? '#fbbf24' : selected ? '#ffffff' : '#75afff';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-8, -7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = selected ? '#ffffff' : '#cbd5e1';
      ctx.fillText(`${u.label} (${Math.round(u.battery)}%)`, u.x + 13, u.y + 14);
    });
  }

  syncHud() {
    const s = this.sim;
    const covCount = s.coveredCells.reduce((acc, v) => acc + v, 0);
    const covPct = Math.round((covCount / (GRID_COLS * GRID_ROWS)) * 100);
    const avgResp = s.responseTimes.length
      ? s.responseTimes.reduce((a, b) => a + b, 0) / s.responseTimes.length
      : 0;
    const avgBat = s.units.length
      ? Math.round(s.units.reduce((a, u) => a + u.battery, 0) / s.units.length)
      : 0;

    if (this.els.cov) this.els.cov.textContent = `${covPct}%`;
    if (this.els.det) this.els.det.textContent = `${s.totalDetected}`;
    if (this.els.resp) this.els.resp.textContent = `${avgResp.toFixed(1)} s`;
    if (this.els.bat) this.els.bat.textContent = `${avgBat}%`;
    if (this.els.units) this.els.units.textContent = `${s.units.length}`;
  }

  openScorecard() {
    this.sim.running = false;
    if (this.els.pauseBtn) this.els.pauseBtn.textContent = 'Resume';
    const covCount = this.sim.coveredCells.reduce((acc, v) => acc + v, 0);
    const covPct = Math.round((covCount / (GRID_COLS * GRID_ROWS)) * 100);
    const detRate = this.sim.totalSpawned
      ? Math.round((this.sim.totalDetected / this.sim.totalSpawned) * 100)
      : 0;
    const avgResp = this.sim.responseTimes.length
      ? this.sim.responseTimes.reduce((a, b) => a + b, 0) / this.sim.responseTimes.length
      : 0;

    if (this.els.scoreCov) this.els.scoreCov.textContent = `${covPct}%`;
    if (this.els.scoreRate) this.els.scoreRate.textContent = `${detRate}%`;
    if (this.els.scoreResp) this.els.scoreResp.textContent = `${avgResp.toFixed(1)} s`;
    if (this.els.scoreEvents) {
      this.els.scoreEvents.textContent = `${this.sim.totalDetected} / ${this.sim.totalSpawned}`;
    }
    if (this.els.scoreOverlay) this.els.scoreOverlay.hidden = false;
  }
}
