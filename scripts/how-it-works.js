/**
 * Feature 3: "How a Drone Works" Interactive Single-Quadcopter Simulation
 * Connects shared DroneViewer360 telemetry hooks to:
 *   - Flight actions (Takeoff, Hover, Move F/B/L/R, Ascend/Descend, Yaw, Return-to-Home)
 *   - Keyboard, button, and touch/mouse dual virtual joysticks
 *   - Live 4-motor RPM mixer visualization, battery drain, GPS/altitude sensors
 *   - Live stabilized EO/IR gimbal camera feed canvas
 *   - 6-step guided learning walkthrough
 */

import { DroneViewer360 } from './drone-viewer.js';

const GUIDED_STEPS = [
  {
    step: 1,
    title: 'Power On & Pre-Flight Check',
    desc: 'Flight controller boots, runs IMU gyro/accelerometer calibration, acquires GNSS satellite lock, and completes encrypted telemetry link handshake.',
    preset: { armed: true, airborne: false, targetAlt: 0, pitch: 0, roll: 0, yawRate: 0, mode: 'POWER ON' },
  },
  {
    step: 2,
    title: 'Vertical Takeoff',
    desc: 'All four brushless motors spool up symmetrically so total rotor thrust exceeds aircraft weight, lifting the airframe into a steady climb.',
    preset: { armed: true, airborne: true, targetAlt: 18, pitch: 0, roll: 0, yawRate: 0, mode: 'TAKEOFF' },
  },
  {
    step: 3,
    title: 'IMU Stabilization & Hover',
    desc: 'Barometer and optical/IMU sensors sample attitude hundreds of times per second, micro-adjusting M1–M4 speeds to hold zero-drift hover.',
    preset: { armed: true, airborne: true, targetAlt: 24, pitch: 0.02, roll: -0.02, yawRate: 0, mode: 'STABILIZATION' },
  },
  {
    step: 4,
    title: 'Differential Navigation',
    desc: 'Increasing rear motor RPM pitches the frame forward for horizontal travel; alternating clockwise/counter-clockwise torque rotates yaw heading.',
    preset: { armed: true, airborne: true, targetAlt: 28, pitch: 0.22, roll: 0.08, yawRate: 0.6, mode: 'NAVIGATION' },
  },
  {
    step: 5,
    title: 'Stabilized Gimbal Sensing',
    desc: 'Underbelly EO/IR gimbal motors counter-rotate against airframe pitch and roll in real time, keeping the optical feed steady and horizon-locked.',
    preset: { armed: true, airborne: true, targetAlt: 32, pitch: -0.1, roll: 0.16, yawRate: 0.35, mode: 'SENSING' },
  },
  {
    step: 6,
    title: 'Return Home & Touchdown',
    desc: 'Autonomous Return-to-Home aligns over launch coordinates, descends gently at controlled vertical speed, touches down, and disarms rotors.',
    preset: { armed: true, airborne: false, targetAlt: 0, pitch: 0, roll: 0, yawRate: 0, mode: 'RETURN HOME' },
  },
];

export class HowItWorksSim {
  constructor(rootEl, quadDroneConfig) {
    this.root = rootEl;
    this.droneConfig = quadDroneConfig;
    if (!this.root || !this.droneConfig) return;

    this.state = {
      armed: true,
      airborne: true,
      altitude: 20,
      targetAlt: 20,
      posX: 0,
      posZ: 0,
      heading: 42,
      speed: 0,
      battery: 96,
      signal: 98,
      gpsSats: 14,
      mode: 'HOVER',
      pitchCmd: 0,
      rollCmd: 0,
      yawCmd: 0,
      throttleCmd: 0,
      gimbalPitch: -0.12,
      thermalMode: false,
      guidedStepIdx: 2,
      rthActive: false,
      motorRpms: [0.52, 0.52, 0.52, 0.52],
    };

    this.keysDown = new Set();
    this.holdInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0 };
    this.stickLeft = { x: 0, y: 0 };
    this.stickRight = { x: 0, y: 0 };
    this.isInView = false;
    this.rafId = 0;

    this.render();
    this.initViewer();
    this.bindControls();
    this.bindVisibility();
    this.selectGuidedStep(0, false);
    this.startLoop();
  }

  render() {
    this.root.innerHTML = `
      <div class="hw-layout">
        <!-- Left Column: Shared 3D Viewer + 6-Step Guided Walkthrough -->
        <div class="hw-stage-col">
          <div class="hw-viewer-card">
            <div class="hw-viewer-header">
              <span class="hero__status-pill">
                <span class="status-dot" aria-hidden="true"></span>
                <span>Flight Mode: <strong data-hw-mode>POWER ON</strong></span>
              </span>
              <span class="hud-readout" data-hw-gps>GNSS LOCK · 14 SATS</span>
            </div>
            <div class="viewer-box hw-viewer-box" data-hw-viewer></div>
          </div>

          <div class="hw-guided-card" aria-label="Step-by-step flight walkthrough">
            <div class="hw-guided-top">
              <span class="section-kicker" style="margin-bottom:0;">Guided Mode · 6 Phases</span>
              <div class="carousel-controls">
                <button class="carousel-btn" type="button" data-hw-step-prev aria-label="Previous flight phase">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="15 18 9 12 15 6"/>
                  </svg>
                </button>
                <button class="carousel-btn" type="button" data-hw-step-next aria-label="Next flight phase">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="9 18 15 12 9 6"/>
                  </svg>
                </button>
              </div>
            </div>

            <div class="hw-step-pills" role="tablist" aria-label="Drone flight phases">
              ${GUIDED_STEPS.map(
                (s, i) => `
                <button
                  class="hw-step-pill ${i === 0 ? 'is-active' : ''}"
                  type="button"
                  role="tab"
                  aria-selected="${i === 0 ? 'true' : 'false'}"
                  data-hw-step-btn="${i}"
                >
                  <span>0${s.step}</span> ${s.title.split(' ')[0]}
                </button>`
              ).join('')}
            </div>

            <div class="hw-step-body">
              <h3 class="hw-step-title" data-hw-step-title></h3>
              <p class="hw-step-desc" data-hw-step-desc></p>
            </div>
          </div>
        </div>

        <!-- Right Column: Flight Controls, Joysticks, Internals, Gimbal Feed & Telemetry -->
        <div class="hw-panel-col">
          <!-- Live Telemetry Bar -->
          <div class="hw-telemetry-grid" aria-label="Live telemetry readout">
            <div class="tele-cell">
              <span class="tele-label">Altitude</span>
              <strong class="tele-val" data-hw-alt>0.0 m</strong>
            </div>
            <div class="tele-cell">
              <span class="tele-label">Speed</span>
              <strong class="tele-val" data-hw-spd>0.0 m/s</strong>
            </div>
            <div class="tele-cell">
              <span class="tele-label">Heading</span>
              <strong class="tele-val" data-hw-hdg>042°</strong>
            </div>
            <div class="tele-cell">
              <span class="tele-label">Battery</span>
              <strong class="tele-val" data-hw-bat>96%</strong>
            </div>
            <div class="tele-cell">
              <span class="tele-label">Signal</span>
              <strong class="tele-val" data-hw-sig>98%</strong>
            </div>
          </div>

          <!-- Flight Actions + Virtual Dual Joysticks -->
          <div class="hw-card" tabindex="0" data-hw-control-pad aria-label="Drone flight controls. Use W A S D to move, Q and E to yaw, Arrow Up and Down to climb or descend, Space to takeoff or hover, R to return home.">
            <div class="hw-card__head">
              <h3>Flight Controller &amp; Joysticks</h3>
              <span class="form-hint">WASD / Arrows / Touch Sticks</span>
            </div>

            <div class="hw-action-row">
              <button class="btn btn--primary btn--sm" type="button" data-hw-cmd="takeoff">Takeoff</button>
              <button class="btn btn--outline btn--sm" type="button" data-hw-cmd="hover">Hover</button>
              <button class="btn btn--outline btn--sm" type="button" data-hw-cmd="rth">Return Home</button>
              <button class="btn btn--outline btn--sm" type="button" data-hw-cmd="reset">Reset</button>
            </div>

            <div class="hw-sticks-row">
              <div class="hw-stick-wrap">
                <div class="joystick" data-hw-stick="left" aria-label="Throttle and yaw joystick">
                  <div class="joystick__ring"></div>
                  <div class="joystick__knob" data-hw-knob="left"></div>
                </div>
                <span class="joystick__label">Ascend / Descend &amp; Yaw</span>
              </div>

              <div class="hw-dpad" aria-label="Quick directional flight buttons">
                <button class="hud-btn" type="button" data-hw-hold="forward" title="Forward (W)">▲ Fwd</button>
                <div class="hw-dpad-mid">
                  <button class="hud-btn" type="button" data-hw-hold="left" title="Strafe Left (A)">◀ L</button>
                  <button class="hud-btn" type="button" data-hw-hold="ascend" title="Ascend (ArrowUp)">↑ Alt</button>
                  <button class="hud-btn" type="button" data-hw-hold="right" title="Strafe Right (D)">R ▶</button>
                </div>
                <div class="hw-dpad-mid">
                  <button class="hud-btn" type="button" data-hw-hold="yawL" title="Yaw Left (Q)">↺ Yaw</button>
                  <button class="hud-btn" type="button" data-hw-hold="descend" title="Descend (ArrowDown)">↓ Alt</button>
                  <button class="hud-btn" type="button" data-hw-hold="yawR" title="Yaw Right (E)">Yaw ↻</button>
                </div>
                <button class="hud-btn" type="button" data-hw-hold="back" title="Backward (S)">▼ Back</button>
              </div>

              <div class="hw-stick-wrap">
                <div class="joystick" data-hw-stick="right" aria-label="Pitch and roll joystick">
                  <div class="joystick__ring"></div>
                  <div class="joystick__knob" data-hw-knob="right"></div>
                </div>
                <span class="joystick__label">Pitch &amp; Roll Attitude</span>
              </div>
            </div>
          </div>

          <!-- Live Internals: Motor RPM Mixer + Gimbal Camera Feed -->
          <div class="hw-internals-grid">
            <div class="hw-card">
              <div class="hw-card__head">
                <h3>Motor Mixer &amp; Sensors</h3>
                <span class="tele-label" data-hw-attitude>P: 0° · R: 0°</span>
              </div>

              <div class="motor-bars">
                ${['M1 · Front-Left (CW)', 'M2 · Front-Right (CCW)', 'M3 · Rear-Left (CCW)', 'M4 · Rear-Right (CW)']
                  .map(
                    (label, idx) => `
                    <div class="motor-row">
                      <div class="motor-row__top">
                        <span>${label}</span>
                        <span data-hw-rpm-val="${idx}">0%</span>
                      </div>
                      <div class="motor-track">
                        <div class="motor-fill" data-hw-rpm-bar="${idx}"></div>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>

              <div class="sensor-badges">
                <span class="tag">IMU · 400 Hz</span>
                <span class="tag">BARO · ±0.2 m</span>
                <span class="tag">GNSS · ACTIVE</span>
              </div>
            </div>

            <div class="hw-card">
              <div class="hw-card__head">
                <h3>Gimbal Camera Feed</h3>
                <button class="hud-btn" type="button" data-hw-thermal aria-pressed="false">EO / IR</button>
              </div>
              <div class="gimbal-feed-wrap">
                <canvas class="gimbal-canvas" data-hw-cam width="480" height="270" aria-label="Simulated stabilized gimbal camera horizon view"></canvas>
                <div class="gimbal-overlay">
                  <span>2-AXIS STABILIZED</span>
                  <span data-hw-gimbal-readout>GIMBAL -7°</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.els = {
      viewerMount: this.root.querySelector('[data-hw-viewer]'),
      mode: this.root.querySelector('[data-hw-mode]'),
      gps: this.root.querySelector('[data-hw-gps]'),
      alt: this.root.querySelector('[data-hw-alt]'),
      spd: this.root.querySelector('[data-hw-spd]'),
      hdg: this.root.querySelector('[data-hw-hdg]'),
      bat: this.root.querySelector('[data-hw-bat]'),
      sig: this.root.querySelector('[data-hw-sig]'),
      attitude: this.root.querySelector('[data-hw-attitude]'),
      stepTitle: this.root.querySelector('[data-hw-step-title]'),
      stepDesc: this.root.querySelector('[data-hw-step-desc]'),
      stepPills: Array.from(this.root.querySelectorAll('[data-hw-step-btn]')),
      stepPrev: this.root.querySelector('[data-hw-step-prev]'),
      stepNext: this.root.querySelector('[data-hw-step-next]'),
      controlPad: this.root.querySelector('[data-hw-control-pad]'),
      camCanvas: this.root.querySelector('[data-hw-cam]'),
      thermalBtn: this.root.querySelector('[data-hw-thermal]'),
      gimbalReadout: this.root.querySelector('[data-hw-gimbal-readout]'),
      rpmVals: [0, 1, 2, 3].map((i) => this.root.querySelector(`[data-hw-rpm-val="${i}"]`)),
      rpmBars: [0, 1, 2, 3].map((i) => this.root.querySelector(`[data-hw-rpm-bar="${i}"]`)),
    };
    this.camCtx = this.els.camCanvas?.getContext('2d');
  }

  initViewer() {
    if (!this.els.viewerMount) return;
    this.viewer = new DroneViewer360(this.els.viewerMount, this.droneConfig, {
      compact: false,
      showHotspots: true,
      allowModeSwitch: false,
      autoMount: false,
    });
  }

  bindControls() {
    // Guided step buttons
    this.els.stepPills.forEach((btn, idx) => {
      btn.addEventListener('click', () => this.selectGuidedStep(idx, true));
    });
    this.els.stepPrev?.addEventListener('click', () => {
      this.selectGuidedStep((this.state.guidedStepIdx - 1 + GUIDED_STEPS.length) % GUIDED_STEPS.length, true);
    });
    this.els.stepNext?.addEventListener('click', () => {
      this.selectGuidedStep((this.state.guidedStepIdx + 1) % GUIDED_STEPS.length, true);
    });

    // Action commands
    this.root.querySelectorAll('[data-hw-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cmd = btn.dataset.hwCmd;
        this.state.rthActive = false;
        if (cmd === 'takeoff') {
          this.state.armed = true;
          this.state.airborne = true;
          this.state.targetAlt = Math.max(18, this.state.targetAlt);
          this.state.mode = 'TAKEOFF';
        } else if (cmd === 'hover') {
          if (this.state.altitude < 2) {
            this.state.armed = true;
            this.state.airborne = true;
            this.state.targetAlt = 18;
          }
          this.state.mode = 'HOVER';
        } else if (cmd === 'rth') {
          this.state.rthActive = true;
          this.state.mode = 'RTH';
        } else if (cmd === 'reset') {
          this.state.armed = true;
          this.state.airborne = false;
          this.state.altitude = 0;
          this.state.targetAlt = 0;
          this.state.posX = 0;
          this.state.posZ = 0;
          this.state.battery = 100;
          this.state.heading = 42;
          this.state.mode = 'STANDBY';
        }
      });
    });

    // Thermal / Optical feed toggle
    this.els.thermalBtn?.addEventListener('click', () => {
      this.state.thermalMode = !this.state.thermalMode;
      this.els.thermalBtn.setAttribute('aria-pressed', String(this.state.thermalMode));
      this.els.thermalBtn.classList.toggle('is-active', this.state.thermalMode);
    });

    // Hold buttons (mouse + touch)
    const applyHold = (action, val) => {
      if (action === 'forward') this.holdInput.pitch = val;
      if (action === 'back') this.holdInput.pitch = -val;
      if (action === 'left') this.holdInput.roll = -val;
      if (action === 'right') this.holdInput.roll = val;
      if (action === 'yawL') this.holdInput.yaw = -val;
      if (action === 'yawR') this.holdInput.yaw = val;
      if (action === 'ascend') this.holdInput.throttle = val;
      if (action === 'descend') this.holdInput.throttle = -val;
    };

    this.root.querySelectorAll('[data-hw-hold]').forEach((btn) => {
      const act = btn.dataset.hwHold;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        this.ensureAirborneOnControl();
        applyHold(act, 1);
      });
      const release = () => applyHold(act, 0);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });

    // Virtual Dual Joysticks
    this.setupJoystick('left', (x, y) => {
      this.stickLeft = { x, y };
      if (Math.abs(x) > 0.08 || Math.abs(y) > 0.08) this.ensureAirborneOnControl();
    });
    this.setupJoystick('right', (x, y) => {
      this.stickRight = { x, y };
      if (Math.abs(x) > 0.08 || Math.abs(y) > 0.08) this.ensureAirborneOnControl();
    });

    // Keyboard controls when section or control pad focused
    this.root.addEventListener('keydown', (e) => {
      if (e.target.closest('.hw-viewer-box')) return;
      const code = e.code;
      const relevant = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'Space', 'KeyR'];
      if (!relevant.includes(code)) return;

      e.preventDefault();
      if (code === 'Space') {
        this.state.armed = true;
        this.state.airborne = true;
        this.state.targetAlt = Math.max(18, this.state.targetAlt);
        this.state.mode = 'HOVER';
        return;
      }
      if (code === 'KeyR') {
        this.state.rthActive = true;
        this.state.mode = 'RTH';
        return;
      }
      this.ensureAirborneOnControl();
      this.keysDown.add(code);
    });

    this.root.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });
  }

  ensureAirborneOnControl() {
    this.state.rthActive = false;
    if (!this.state.airborne) {
      this.state.armed = true;
      this.state.airborne = true;
      this.state.targetAlt = Math.max(12, this.state.targetAlt);
    }
  }

  setupJoystick(side, onChange) {
    const pad = this.root.querySelector(`[data-hw-stick="${side}"]`);
    const knob = this.root.querySelector(`[data-hw-knob="${side}"]`);
    if (!pad || !knob) return;

    let activeId = null;
    const maxOffset = 28;

    const updateFromEvent = (e) => {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxOffset) {
        dx = (dx / dist) * maxOffset;
        dy = (dy / dist) * maxOffset;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      onChange(dx / maxOffset, -dy / maxOffset);
    };

    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activeId = e.pointerId;
      pad.setPointerCapture?.(e.pointerId);
      updateFromEvent(e);
    });

    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      updateFromEvent(e);
    });

    const reset = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = 'translate(0px, 0px)';
      onChange(0, 0);
    };
    pad.addEventListener('pointerup', reset);
    pad.addEventListener('pointercancel', reset);
  }

  selectGuidedStep(idx, applyPreset = true) {
    this.state.guidedStepIdx = idx;
    const step = GUIDED_STEPS[idx];
    if (!step) return;

    this.els.stepPills.forEach((btn, i) => {
      const active = i === idx;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (this.els.stepTitle) this.els.stepTitle.textContent = `Step ${step.step}: ${step.title}`;
    if (this.els.stepDesc) this.els.stepDesc.textContent = step.desc;

    if (applyPreset) {
      this.state.rthActive = step.step === 6;
      this.state.armed = step.preset.armed;
      this.state.airborne = step.preset.airborne;
      this.state.targetAlt = step.preset.targetAlt;
      this.state.pitchCmd = step.preset.pitch;
      this.state.rollCmd = step.preset.roll;
      this.state.yawCmd = step.preset.yawRate;
      this.state.mode = step.preset.mode;
    }
  }

  bindVisibility() {
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          this.isInView = Boolean(entries[0]?.isIntersecting);
          if (this.isInView) {
            this.viewer?.mount();
          }
        },
        { rootMargin: '180px 0px', threshold: 0.01 }
      );
      io.observe(this.root);
    } else {
      this.isInView = true;
      this.viewer?.mount();
    }
  }

  startLoop() {
    let last = performance.now();
    const step = (now) => {
      this.rafId = requestAnimationFrame(step);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!this.isInView || document.hidden) return;

      this.updatePhysics(dt, now);
      this.renderCamFeed(now);
      this.syncUI();
    };
    this.rafId = requestAnimationFrame(step);
  }

  updatePhysics(dt, now) {
    const s = this.state;

    // Combine keyboard + buttons + virtual joysticks
    const keyPitch = (this.keysDown.has('KeyW') ? 1 : 0) - (this.keysDown.has('KeyS') ? 1 : 0);
    const keyRoll = (this.keysDown.has('KeyD') ? 1 : 0) - (this.keysDown.has('KeyA') ? 1 : 0);
    const keyYaw = (this.keysDown.has('KeyE') ? 1 : 0) - (this.keysDown.has('KeyQ') ? 1 : 0);
    const keyThr = (this.keysDown.has('ArrowUp') ? 1 : 0) - (this.keysDown.has('ArrowDown') ? 1 : 0);

    const hasUserFlightInput =
      Math.abs(keyPitch) +
        Math.abs(keyRoll) +
        Math.abs(keyYaw) +
        Math.abs(keyThr) +
        Math.abs(this.holdInput.pitch) +
        Math.abs(this.holdInput.roll) +
        Math.abs(this.holdInput.yaw) +
        Math.abs(this.holdInput.throttle) +
        Math.abs(this.stickLeft.x) +
        Math.abs(this.stickLeft.y) +
        Math.abs(this.stickRight.x) +
        Math.abs(this.stickRight.y) >
      0.05;

    if (s.rthActive) {
      // Autonomous Return Home descent
      s.posX += (0 - s.posX) * dt * 1.4;
      s.posZ += (0 - s.posZ) * dt * 1.4;
      s.targetAlt = Math.max(0, s.targetAlt - dt * 6);
      s.pitchCmd = Math.max(-0.15, Math.min(0.15, -s.posZ * 0.02));
      s.rollCmd = Math.max(-0.15, Math.min(0.15, -s.posX * 0.02));
      s.yawCmd = 0;
      if (s.altitude < 0.4) {
        s.airborne = false;
        s.rthActive = false;
        s.altitude = 0;
        s.mode = 'LANDED';
      }
    } else if (hasUserFlightInput) {
      s.pitchCmd = Math.max(-1, Math.min(1, keyPitch + this.holdInput.pitch + this.stickRight.y));
      s.rollCmd = Math.max(-1, Math.min(1, keyRoll + this.holdInput.roll + this.stickRight.x));
      s.yawCmd = Math.max(-1, Math.min(1, keyYaw + this.holdInput.yaw + this.stickLeft.x));
      s.throttleCmd = Math.max(-1, Math.min(1, keyThr + this.holdInput.throttle + this.stickLeft.y));
      s.targetAlt = Math.max(0, Math.min(120, s.targetAlt + s.throttleCmd * dt * 16));
      if (s.targetAlt > 0.5) s.airborne = true;
      s.mode = Math.abs(s.pitchCmd) > 0.1 || Math.abs(s.rollCmd) > 0.1 ? 'MANUAL FLIGHT' : 'HOVER';
    } else {
      // Gentle decay back toward preset/hover
      s.pitchCmd *= 0.92;
      s.rollCmd *= 0.92;
      s.yawCmd *= 0.92;
      s.throttleCmd = 0;
    }

    // Altitude & kinematic state
    s.altitude += (s.targetAlt - s.altitude) * Math.min(1, dt * 3.5);
    if (s.altitude < 0.3 && !s.airborne) s.altitude = 0;

    const airSpeed = Math.hypot(s.pitchCmd * 14, s.rollCmd * 14);
    s.speed += (airSpeed - s.speed) * Math.min(1, dt * 4);
    s.heading = ((s.heading + s.yawCmd * dt * 75) % 360 + 360) % 360;

    s.posX += Math.sin((s.heading * Math.PI) / 180) * s.pitchCmd * dt * 12;
    s.posZ += Math.cos((s.heading * Math.PI) / 180) * s.pitchCmd * dt * 12;

    // Flight controller input-to-motor mixer math (M1 FL, M2 FR, M3 RL, M4 RR)
    const baseThrust = s.airborne ? 0.54 + (s.targetAlt - s.altitude) * 0.02 + s.throttleCmd * 0.14 : s.armed ? 0.12 : 0;
    const p = s.pitchCmd * 0.16;
    const r = s.rollCmd * 0.16;
    const y = s.yawCmd * 0.12;
    const clamp01 = (v) => Math.max(0.04, Math.min(1, v));

    s.motorRpms = s.airborne || s.armed
      ? [clamp01(baseThrust - p + r + y), clamp01(baseThrust - p - r - y), clamp01(baseThrust + p + r - y), clamp01(baseThrust + p - r + y)]
      : [0, 0, 0, 0];

    // Battery & signal updates
    if (s.airborne) {
      const avgThrust = s.motorRpms.reduce((a, b) => a + b, 0) / 4;
      s.battery = Math.max(12, s.battery - dt * (0.14 + avgThrust * 0.16));
    } else {
      s.battery = Math.min(100, s.battery + dt * 1.8);
    }
    const distFromHome = Math.hypot(s.posX, s.posZ);
    s.signal = Math.max(72, Math.round(99 - distFromHome * 0.08));

    // Drive shared 3D drone viewer pose & rotor RPMs
    const hoverBob = s.airborne ? Math.sin(now * 0.003) * 0.025 : 0;
    this.viewer?.setSimulationPose({
      pitch: s.pitchCmd * 0.28,
      roll: -s.rollCmd * 0.28,
      yaw: (s.heading * Math.PI) / 180 * 0.15,
      altitudeOffset: (s.altitude / 120) * 0.24 - 0.08 + hoverBob,
      rotorSpeeds: s.motorRpms.map((v) => v * 1.45),
      gimbalPitch: s.gimbalPitch,
    });
  }

  renderCamFeed(now) {
    if (!this.camCtx || !this.els.camCanvas) return;
    const ctx = this.camCtx;
    const w = this.els.camCanvas.width;
    const h = this.els.camCanvas.height;
    const s = this.state;

    // Background sky + terrain (Optical or Thermal IR mode)
    ctx.fillStyle = s.thermalMode ? '#141724' : '#08101c';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    // Stabilized gimbal attenuates 92% of airframe roll/pitch!
    const residualRoll = -s.rollCmd * 0.025;
    const horizonShift = s.pitchCmd * 10 - s.gimbalPitch * 55;
    ctx.rotate(residualRoll);

    // Terrain below stabilized horizon
    const skyGrad = ctx.createLinearGradient(0, -h, 0, horizonShift);
    skyGrad.addColorStop(0, s.thermalMode ? '#0d101c' : '#091526');
    skyGrad.addColorStop(1, s.thermalMode ? '#22283d' : '#142640');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-w, -h, w * 2, h + horizonShift);

    ctx.fillStyle = s.thermalMode ? '#1b2432' : '#0b141e';
    ctx.fillRect(-w, horizonShift, w * 2, h);

    // Moving perspective terrain grid lines reflecting ground speed & heading
    const scrollOffset = ((now * 0.001 * Math.max(0.4, s.speed * 0.25)) % 36);
    ctx.strokeStyle = s.thermalMode ? 'rgba(248, 180, 92, 0.22)' : 'rgba(77, 148, 255, 0.2)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i += 1) {
      const y = horizonShift + ((i * 22 + scrollOffset) % 160);
      ctx.beginPath();
      ctx.moveTo(-w, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = -220; x <= 220; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x * 0.45, horizonShift);
      ctx.lineTo(x * 1.9, h);
      ctx.stroke();
    }

    // Horizon line
    ctx.strokeStyle = s.thermalMode ? '#f59e0b' : '#4d94ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-w * 0.45, horizonShift);
    ctx.lineTo(w * 0.45, horizonShift);
    ctx.stroke();
    ctx.restore();

    // Stabilized center reticle
    ctx.strokeStyle = 'rgba(241, 245, 250, 0.72)';
    ctx.lineWidth = 1.2;
    const cx = w / 2;
    const cy = h / 2;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy);
    ctx.lineTo(cx - 6, cy);
    ctx.moveTo(cx + 6, cy);
    ctx.lineTo(cx + 18, cy);
    ctx.moveTo(cx, cy - 16);
    ctx.lineTo(cx, cy - 5);
    ctx.moveTo(cx, cy + 5);
    ctx.lineTo(cx, cy + 16);
    ctx.stroke();
  }

  syncUI() {
    const s = this.state;
    if (this.els.mode) this.els.mode.textContent = s.mode;
    if (this.els.alt) this.els.alt.textContent = `${s.altitude.toFixed(1)} m`;
    if (this.els.spd) this.els.spd.textContent = `${s.speed.toFixed(1)} m/s`;
    if (this.els.hdg) this.els.hdg.textContent = `${String(Math.round(s.heading)).padStart(3, '0')}°`;
    if (this.els.bat) this.els.bat.textContent = `${Math.round(s.battery)}%`;
    if (this.els.sig) this.els.sig.textContent = `${s.signal}%`;
    if (this.els.attitude) {
      this.els.attitude.textContent = `P: ${Math.round(s.pitchCmd * 16)}° · R: ${Math.round(s.rollCmd * 16)}°`;
    }
    if (this.els.gimbalReadout) {
      this.els.gimbalReadout.textContent = `${s.thermalMode ? 'IR' : 'EO'} · COMPENSATED`;
    }

    s.motorRpms.forEach((v, idx) => {
      const pct = Math.round(v * 100);
      if (this.els.rpmVals[idx]) this.els.rpmVals[idx].textContent = `${pct}%`;
      if (this.els.rpmBars[idx]) this.els.rpmBars[idx].style.width = `${pct}%`;
    });
  }
}
