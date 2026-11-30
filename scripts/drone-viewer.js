/**
 * Shared 360-Degree Drone Viewer Component (DroneViewer360)
 *
 * Supports three rendering methods configured via data/drones.json:
 *   1. 'glb'        — Local license-safe .glb model via Three.js + DRACOLoader + OrbitControls
 *   2. 'sequence'   — 24–36 local angle WebP frames rendered on a HiDPI 2D canvas with inertia
 *                     (and smooth cross-fade fallback if <24 frames)
 *   3. 'procedural' — Richly detailed Three.js model tailored to each drone archetype
 *
 * Includes:
 *   - Drag/swipe rotate, scroll/pinch/button zoom, idle auto-rotate, Play/Pause, Reset, Fullscreen
 *   - Clickable 3D-projected / stage-projected anatomy hotspots (Camera, Rotors, Antenna, Fuselage, Wings)
 *   - Keyboard navigation (ArrowLeft/Right, +/-, Space, R) & prefers-reduced-motion support
 *   - Lazy mounting when near viewport and full WebGL resource disposal off-screen
 *   - Optional live simulation telemetry hook for "How a Drone Works"
 */

const BASE_DEFAULTS = {
  initialAngleDeg: 40,
  autoRotateDegPerSec: 11,
  dragSensitivity: 0.42,
  inertiaDecay: 0.92,
  angleEase: 0.22,
  minZoom: 0.82,
  maxZoom: 2.2,
  zoomStep: 0.2,
  idleResumeDelayMs: 4200,
};

let threePromise = null;
function loadThreeModules() {
  if (!threePromise) {
    threePromise = Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/DRACOLoader.js'),
      import('three/addons/environments/RoomEnvironment.js'),
    ]).then(([THREE, orbitMod, gltfMod, dracoMod, envMod]) => ({
      THREE,
      OrbitControls: orbitMod.OrbitControls,
      GLTFLoader: gltfMod.GLTFLoader,
      DRACOLoader: dracoMod.DRACOLoader,
      RoomEnvironment: envMod.RoomEnvironment,
    }));
  }
  return threePromise;
}

export class DroneViewer360 {
  constructor(container, droneConfig, options = {}) {
    this.container = container;
    this.config = droneConfig || {};
    this.options = {
      compact: false,
      showHotspots: true,
      allowModeSwitch: false,
      autoMount: true,
      onInteract: null,
      ...options,
    };

    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isMounted = false;
    this.isDisposed = false;
    this.isInViewport = true;
    this.activeMethod = null; // 'sequence' | 'crossfade' | 'webgl'
    this.webglCtrl = null;
    this.rafId = 0;

    this.state = {
      targetAngle: BASE_DEFAULTS.initialAngleDeg,
      displayAngle: BASE_DEFAULTS.initialAngleDeg,
      velocity: 0,
      targetZoom: 1,
      displayZoom: 1,
      isPlaying: !this.prefersReducedMotion,
      userPaused: this.prefersReducedMotion,
      isDragging: false,
      hasInteracted: false,
      lastInteractionTime: 0,
      activePointers: new Map(),
      lastDragX: 0,
      lastPinchDist: null,
      frames: [],
      hotspotsVisible: Boolean(this.options.showHotspots && !this.options.compact && this.config.hotspots?.length),
      activeHotspotId: null,
    };

    // Live simulation telemetry state (used by Feature 3)
    this.simState = {
      active: false,
      pitch: 0,
      roll: 0,
      yaw: 0,
      altitudeOffset: 0,
      rotorSpeeds: [0.35, 0.35, 0.35, 0.35],
      gimbalPitch: 0,
    };

    this.renderScaffold();
    this.bindObservers();

    if (this.options.autoMount) {
      this.mount();
    }
  }

  renderScaffold() {
    const compact = this.options.compact;
    const hasHotspots = Boolean(this.config.hotspots?.length) && !compact;
    const labelName = this.config.name || 'Unmanned System';

    this.container.classList.add('dv-root');
    if (compact) this.container.classList.add('dv-root--compact');
    this.container.setAttribute('tabindex', '0');
    this.container.setAttribute('role', 'region');
    this.container.setAttribute(
      'aria-label',
      `Interactive 360-degree viewer for ${labelName}. Drag or use left and right arrows to rotate, plus and minus to zoom, Space to toggle rotation.`
    );

    this.container.innerHTML = `
      <div class="viewer-spotlight" aria-hidden="true"></div>
      <div class="viewer-floor" aria-hidden="true"></div>
      <canvas class="viewer-canvas" data-dv-canvas aria-hidden="true"></canvas>
      <div class="viewer-webgl" data-dv-webgl hidden></div>

      ${hasHotspots ? `<div class="dv-hotspots" data-dv-hotspots></div>` : ''}
      ${
        hasHotspots
          ? `<div class="dv-hotspot-card" data-dv-hotspot-card hidden role="status" aria-live="polite">
               <div class="dv-hotspot-card__head">
                 <strong data-dv-hotspot-title></strong>
                 <button type="button" class="dv-hotspot-card__close" data-dv-hotspot-close aria-label="Close part note">×</button>
               </div>
               <p data-dv-hotspot-desc></p>
             </div>`
          : ''
      }

      <div class="viewer-loader" data-dv-loader role="status" aria-live="polite">
        <span class="viewer-loader__label" data-dv-loader-text>Initializing 360° Viewer · 0%</span>
        <div class="viewer-loader__track">
          <div class="viewer-loader__fill" data-dv-loader-fill></div>
        </div>
      </div>

      ${
        !compact
          ? `<div class="viewer-hint" data-dv-hint aria-hidden="true">
               <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                 <path d="M21 12a9 9 0 1 1-9-9"/><polyline points="21 3 21 9 15 9"/>
               </svg>
               <span>Drag to rotate 360°</span>
             </div>`
          : ''
      }

      ${
        !compact
          ? `<div class="viewer-hud" role="toolbar" aria-label="360-degree viewer controls">
               <button class="hud-btn is-active" type="button" data-dv-play aria-pressed="true" aria-label="Pause automatic rotation">
                 <svg data-dv-icon-pause width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                   <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
                 </svg>
                 <svg data-dv-icon-play width="14" height="14" viewBox="0 0 24 24" fill="currentColor" hidden aria-hidden="true">
                   <polygon points="6 4 20 12 6 20 6 4"/>
                 </svg>
                 <span data-dv-play-label>Pause</span>
               </button>
               <span class="hud-divider" aria-hidden="true"></span>
               <button class="hud-btn" type="button" data-dv-zoom-out aria-label="Zoom out">−</button>
               <button class="hud-btn" type="button" data-dv-zoom-in aria-label="Zoom in">+</button>
               <button class="hud-btn" type="button" data-dv-reset aria-label="Reset camera view">Reset</button>
               ${
                 hasHotspots
                   ? `<span class="hud-divider" aria-hidden="true"></span>
                      <button class="hud-btn is-active" type="button" data-dv-toggle-hotspots aria-pressed="true" aria-label="Toggle anatomy labels">Parts</button>`
                   : ''
               }
               ${
                 this.options.allowModeSwitch
                   ? `<span class="hud-divider" aria-hidden="true"></span>
                      <button class="hud-btn" type="button" data-dv-mode aria-pressed="false">3D Orbit</button>`
                   : ''
               }
               <span class="hud-divider" aria-hidden="true"></span>
               <button class="hud-btn" type="button" data-dv-fullscreen aria-label="Toggle fullscreen view">
                 <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                   <polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/>
                   <line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>
                 </svg>
               </button>
               <span class="hud-readout" data-dv-readout aria-live="off">AZM 040° · 1.0×</span>
             </div>`
          : ''
      }
    `;

    this.els = {
      canvas: this.container.querySelector('[data-dv-canvas]'),
      webgl: this.container.querySelector('[data-dv-webgl]'),
      loader: this.container.querySelector('[data-dv-loader]'),
      loaderText: this.container.querySelector('[data-dv-loader-text]'),
      loaderFill: this.container.querySelector('[data-dv-loader-fill]'),
      hint: this.container.querySelector('[data-dv-hint]'),
      playBtn: this.container.querySelector('[data-dv-play]'),
      playLabel: this.container.querySelector('[data-dv-play-label]'),
      iconPlay: this.container.querySelector('[data-dv-icon-play]'),
      iconPause: this.container.querySelector('[data-dv-icon-pause]'),
      zoomOutBtn: this.container.querySelector('[data-dv-zoom-out]'),
      zoomInBtn: this.container.querySelector('[data-dv-zoom-in]'),
      resetBtn: this.container.querySelector('[data-dv-reset]'),
      modeBtn: this.container.querySelector('[data-dv-mode]'),
      hotspotsToggleBtn: this.container.querySelector('[data-dv-toggle-hotspots]'),
      fullscreenBtn: this.container.querySelector('[data-dv-fullscreen]'),
      readout: this.container.querySelector('[data-dv-readout]'),
      hotspotsLayer: this.container.querySelector('[data-dv-hotspots]'),
      hotspotCard: this.container.querySelector('[data-dv-hotspot-card]'),
      hotspotTitle: this.container.querySelector('[data-dv-hotspot-title]'),
      hotspotDesc: this.container.querySelector('[data-dv-hotspot-desc]'),
      hotspotClose: this.container.querySelector('[data-dv-hotspot-close]'),
    };

    this.ctx = this.els.canvas?.getContext('2d', { alpha: true });
    this.buildHotspotElements();
    this.bindUIEvents();
    this.syncPlayUI();
  }

  buildHotspotElements() {
    if (!this.els.hotspotsLayer || !Array.isArray(this.config.hotspots)) return;
    this.hotspotButtons = this.config.hotspots.map((hs) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dv-hotspot';
      btn.dataset.hotspotId = hs.id;
      btn.innerHTML = `<span class="dv-hotspot__dot" aria-hidden="true"></span><span>${hs.label}</span>`;
      btn.setAttribute('aria-label', `Inspect ${hs.label}`);
      btn.addEventListener('pointerenter', () => {
        this.webglCtrl?.setAutoRotate(false);
        this.state.hotspotHoverPaused = true;
      });
      btn.addEventListener('pointerleave', () => {
        this.state.hotspotHoverPaused = false;
        this.webglCtrl?.setAutoRotate(this.state.isPlaying);
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.noteInteraction();
        this.selectHotspot(hs);
      });
      this.els.hotspotsLayer.appendChild(btn);
      return { data: hs, el: btn };
    });

    this.els.hotspotClose?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.selectHotspot(null);
    });
  }

  selectHotspot(hs) {
    if (!this.els.hotspotCard) return;
    if (!hs || this.state.activeHotspotId === hs.id) {
      this.state.activeHotspotId = null;
      this.els.hotspotCard.hidden = true;
      this.hotspotButtons?.forEach((b) => b.el.classList.remove('is-selected'));
      return;
    }
    this.state.activeHotspotId = hs.id;
    this.els.hotspotTitle.textContent = hs.label;
    this.els.hotspotDesc.textContent = hs.detail;
    this.els.hotspotCard.hidden = false;
    this.hotspotButtons?.forEach((b) => b.el.classList.toggle('is-selected', b.data.id === hs.id));
  }

  bindObservers() {
    if ('IntersectionObserver' in window) {
      this.visObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          this.isInViewport = Boolean(entry?.isIntersecting);
          if (this.isInViewport) {
            if (!this.isMounted && !this.isDisposed && this.options.autoMount) {
              this.mount();
            } else {
              this.webglCtrl?.resume();
            }
          } else {
            this.webglCtrl?.pause();
          }
        },
        { rootMargin: '180px 0px', threshold: 0.01 }
      );
      this.visObserver.observe(this.container);
    }

    this.resizeHandler = () => {
      if (this.activeMethod === 'sequence' || this.activeMethod === 'crossfade') {
        this.render2D();
      } else {
        this.webglCtrl?.resize();
      }
    };
    window.addEventListener('resize', this.resizeHandler);
  }

  bindUIEvents() {
    const c = this.container;

    c.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.viewer-hud, .dv-hotspot, .dv-hotspot-card')) return;
      this.noteInteraction();

      if (this.activeMethod === 'webgl') {
        return;
      }

      this.state.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      c.setPointerCapture?.(e.pointerId);

      if (this.state.activePointers.size === 1) {
        this.state.isDragging = true;
        this.state.lastDragX = e.clientX;
        this.state.velocity = 0;
        c.classList.add('is-dragging');
      } else if (this.state.activePointers.size === 2) {
        this.state.isDragging = false;
        const pts = Array.from(this.state.activePointers.values());
        this.state.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    });

    c.addEventListener('pointermove', (e) => {
      if (this.activeMethod === 'webgl' || !this.state.activePointers.has(e.pointerId)) return;
      this.state.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.state.activePointers.size === 2 && this.state.lastPinchDist) {
        const pts = Array.from(this.state.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.setZoom(this.state.targetZoom + (dist - this.state.lastPinchDist) * 0.0045);
        this.state.lastPinchDist = dist;
        return;
      }

      if (!this.state.isDragging) return;
      const dx = e.clientX - this.state.lastDragX;
      this.state.lastDragX = e.clientX;
      const delta = dx * BASE_DEFAULTS.dragSensitivity;
      this.state.targetAngle += delta;
      this.state.velocity = delta;
      this.state.lastInteractionTime = performance.now();
    });

    const endPtr = (e) => {
      this.state.activePointers.delete(e.pointerId);
      if (this.state.activePointers.size < 2) this.state.lastPinchDist = null;
      if (this.state.activePointers.size === 0) {
        this.state.isDragging = false;
        c.classList.remove('is-dragging');
      }
    };
    c.addEventListener('pointerup', endPtr);
    c.addEventListener('pointercancel', endPtr);

    c.addEventListener(
      'wheel',
      (e) => {
        if (e.target.closest('.viewer-hud, .dv-hotspot-card') || this.activeMethod === 'webgl') return;
        const delta = -Math.sign(e.deltaY) * 0.1;
        const next = this.state.targetZoom + delta;
        if ((next >= BASE_DEFAULTS.minZoom && next <= BASE_DEFAULTS.maxZoom) || e.ctrlKey) {
          e.preventDefault();
          this.noteInteraction();
          this.setZoom(next);
        }
      },
      { passive: false }
    );

    c.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.noteInteraction();
        if (this.activeMethod === 'webgl') this.webglCtrl?.nudge(-15);
        else this.state.targetAngle -= 12;
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.noteInteraction();
        if (this.activeMethod === 'webgl') this.webglCtrl?.nudge(15);
        else this.state.targetAngle += 12;
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        this.noteInteraction();
        this.setZoom(this.state.targetZoom + BASE_DEFAULTS.zoomStep);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        this.noteInteraction();
        this.setZoom(this.state.targetZoom - BASE_DEFAULTS.zoomStep);
      } else if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key === 'r' || e.key === 'R' || e.key === '0') {
        e.preventDefault();
        this.resetView();
      }
    });

    this.els.playBtn?.addEventListener('click', () => this.togglePlay());
    this.els.zoomInBtn?.addEventListener('click', () => {
      this.noteInteraction();
      this.setZoom(this.state.targetZoom + BASE_DEFAULTS.zoomStep);
    });
    this.els.zoomOutBtn?.addEventListener('click', () => {
      this.noteInteraction();
      this.setZoom(this.state.targetZoom - BASE_DEFAULTS.zoomStep);
    });
    this.els.resetBtn?.addEventListener('click', () => this.resetView());

    this.els.hotspotsToggleBtn?.addEventListener('click', () => {
      this.noteInteraction();
      this.state.hotspotsVisible = !this.state.hotspotsVisible;
      this.els.hotspotsToggleBtn.classList.toggle('is-active', this.state.hotspotsVisible);
      this.els.hotspotsToggleBtn.setAttribute('aria-pressed', String(this.state.hotspotsVisible));
      if (this.els.hotspotsLayer) {
        this.els.hotspotsLayer.hidden = !this.state.hotspotsVisible;
      }
      if (!this.state.hotspotsVisible) this.selectHotspot(null);
    });

    this.els.modeBtn?.addEventListener('click', async () => {
      this.noteInteraction();
      if (this.activeMethod !== 'webgl') {
        await this.activateWebGL();
      } else if (this.state.frames.length > 0) {
        this.activateSequenceMode();
      }
    });

    this.els.fullscreenBtn?.addEventListener('click', () => this.toggleFullscreen());
  }

  noteInteraction() {
    if (!this.state.hasInteracted) {
      this.state.hasInteracted = true;
      this.els.hint?.classList.add('is-dismissed');
    }
    this.state.lastInteractionTime = performance.now();
    this.webglCtrl?.setAutoRotate(false);
    this.options.onInteract?.();
  }

  togglePlay() {
    this.noteInteraction();
    this.state.isPlaying = !this.state.isPlaying;
    this.state.userPaused = !this.state.isPlaying;
    this.syncPlayUI();
    this.webglCtrl?.setAutoRotate(this.state.isPlaying);
  }

  setZoom(next) {
    this.state.targetZoom = Math.min(BASE_DEFAULTS.maxZoom, Math.max(BASE_DEFAULTS.minZoom, next));
    if (this.activeMethod === 'webgl') {
      this.webglCtrl?.setZoom(this.state.targetZoom);
    }
  }

  resetView() {
    this.noteInteraction();
    this.state.targetAngle = BASE_DEFAULTS.initialAngleDeg;
    this.state.velocity = 0;
    this.state.targetZoom = 1;
    this.webglCtrl?.reset();
    this.selectHotspot(null);
  }

  toggleFullscreen() {
    this.noteInteraction();
    if (document.fullscreenElement === this.container) {
      document.exitFullscreen?.();
      return;
    }
    if (this.container.requestFullscreen) {
      this.container.requestFullscreen().catch(() => {
        this.container.classList.toggle('is-pseudo-fullscreen');
        this.resizeHandler();
      });
    } else {
      this.container.classList.toggle('is-pseudo-fullscreen');
      this.resizeHandler();
    }
  }

  syncPlayUI() {
    const btn = this.els.playBtn;
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(this.state.isPlaying));
    btn.setAttribute('aria-label', this.state.isPlaying ? 'Pause automatic rotation' : 'Resume automatic rotation');
    btn.classList.toggle('is-active', this.state.isPlaying);
    if (this.els.playLabel) this.els.playLabel.textContent = this.state.isPlaying ? 'Pause' : 'Rotate';
    if (this.els.iconPause) this.els.iconPause.hidden = !this.state.isPlaying;
    if (this.els.iconPlay) this.els.iconPlay.hidden = this.state.isPlaying;
  }

  updateProgress(loaded, total) {
    const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
    if (this.els.loaderFill) this.els.loaderFill.style.width = `${pct}%`;
    if (this.els.loaderText) this.els.loaderText.textContent = `Initializing 360° Airframe · ${pct}%`;
  }

  hideLoader() {
    this.els.loader?.classList.add('is-ready');
  }

  showLoader() {
    this.els.loader?.classList.remove('is-ready');
  }

  updateReadout(deg = this.state.displayAngle, zoom = this.state.displayZoom) {
    if (!this.els.readout) return;
    const norm = ((Math.round(deg) % 360) + 360) % 360;
    const azm = String(norm).padStart(3, '0');
    this.els.readout.textContent = `AZM ${azm}° · ${zoom.toFixed(1)}×`;
  }

  async mount() {
    if (this.isMounted) return;
    this.isMounted = true;
    this.isDisposed = false;
    this.showLoader();

    const preferred = this.config.viewerType || 'procedural';
    if (preferred === 'sequence' && this.config.sequenceManifestUrl) {
      const ok = await this.tryLoadSequence();
      if (ok) {
        this.activateSequenceMode();
        this.start2DLoop();
        return;
      }
    }

    await this.activateWebGL();
  }

  async tryLoadSequence() {
    try {
      const res = await fetch(this.config.sequenceManifestUrl, { cache: 'default' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const manifest = await res.json();
      const urls = Array.isArray(manifest.frames) ? manifest.frames : [];
      if (urls.length === 0) throw new Error('Empty frame list');

      let loaded = 0;
      const images = new Array(urls.length).fill(null);
      const loadFrame = (src, attempt = 0) =>
        new Promise((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => resolve(img);
          img.onerror = () => {
            if (attempt < 1) setTimeout(() => loadFrame(src, attempt + 1).then(resolve), 120);
            else resolve(null);
          };
          img.src = src;
        });

      let nextIdx = 0;
      const worker = async () => {
        while (nextIdx < urls.length) {
          const idx = nextIdx;
          nextIdx += 1;
          images[idx] = await loadFrame(urls[idx]);
          loaded += 1;
          this.updateProgress(loaded, urls.length);
        }
      };

      await Promise.all(Array.from({ length: Math.min(4, urls.length) }, () => worker()));
      this.state.frames = images.filter(Boolean);
      return this.state.frames.length > 0;
    } catch (err) {
      console.warn('Sequence load fallback:', err);
      return false;
    }
  }

  activateSequenceMode() {
    this.webglCtrl?.pause();
    this.activeMethod = this.state.frames.length >= 24 ? 'sequence' : 'crossfade';
    if (this.els.webgl) this.els.webgl.hidden = true;
    if (this.els.canvas) this.els.canvas.hidden = false;
    this.els.modeBtn?.setAttribute('aria-pressed', 'false');
    this.els.modeBtn?.classList.remove('is-active');
    this.render2D();
    this.hideLoader();
  }

  render2D() {
    if (!this.ctx || this.state.frames.length === 0) return;
    const rect = this.container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, Math.round(rect.width * dpr));
    const ch = Math.max(1, Math.round(rect.height * dpr));
    if (this.els.canvas.width !== cw || this.els.canvas.height !== ch) {
      this.els.canvas.width = cw;
      this.els.canvas.height = ch;
    }

    this.ctx.clearRect(0, 0, cw, ch);
    const n = this.state.frames.length;
    const norm = ((this.state.displayAngle % 360) + 360) % 360;
    const exact = (norm / 360) * n;
    const idxA = Math.floor(exact) % n;
    const idxB = (idxA + 1) % n;
    const frac = exact - Math.floor(exact);

    const drawImg = (img, alpha) => {
      if (!img || !img.complete || img.naturalWidth === 0) return;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const scale = Math.min((cw * 0.9) / iw, (ch * 0.88) / ih) * this.state.displayZoom;
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (cw - dw) * 0.5;
      const dy = (ch - dh) * 0.47;

      this.ctx.save();
      this.ctx.globalAlpha = 0.08 * alpha;
      this.ctx.translate(cw * 0.5, dy + dh * 0.86);
      this.ctx.scale(1, -0.22);
      this.ctx.drawImage(img, -dw * 0.5, -dh * 0.55, dw, dh);
      this.ctx.restore();

      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.drawImage(img, dx, dy, dw, dh);
      this.ctx.restore();
    };

    if (this.activeMethod === 'crossfade') {
      drawImg(this.state.frames[idxA], 1 - frac);
      drawImg(this.state.frames[idxB], frac);
    } else {
      drawImg(this.state.frames[idxA], 1);
    }

    // Project 2D hotspot coordinates gently along azimuth angle
    if (this.hotspotButtons?.length && this.state.hotspotsVisible) {
      const rad = (norm * Math.PI) / 180;
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);
      this.hotspotButtons.forEach(({ data, el }) => {
        const [hx, hy, hz] = data.pos || [0, 0, 0];
        const rx = hx * cosA + hz * sinA;
        const px = 50 + rx * 28 * this.state.displayZoom;
        const py = 47 - hy * 34 * this.state.displayZoom;
        el.style.left = `${Math.max(8, Math.min(92, px))}%`;
        el.style.top = `${Math.max(12, Math.min(82, py))}%`;
      });
    }
  }

  start2DLoop() {
    cancelAnimationFrame(this.rafId);
    let lastTs = performance.now();
    let lastRenderedA = null;
    let lastRenderedZ = null;

    const tick = (now) => {
      if (this.isDisposed) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if ((this.activeMethod === 'sequence' || this.activeMethod === 'crossfade') && this.isInViewport) {
        if (!this.state.isDragging) {
          if (Math.abs(this.state.velocity) > 0.02) {
            this.state.targetAngle += this.state.velocity;
            this.state.velocity *= BASE_DEFAULTS.inertiaDecay;
          } else {
            this.state.velocity = 0;
            const idleElapsed = now - this.state.lastInteractionTime;
            if (
              this.state.isPlaying &&
              !this.state.userPaused &&
              !this.state.hotspotHoverPaused &&
              (this.state.lastInteractionTime === 0 || idleElapsed > BASE_DEFAULTS.idleResumeDelayMs)
            ) {
              this.state.targetAngle += BASE_DEFAULTS.autoRotateDegPerSec * dt;
            }
          }
        }

        this.state.displayAngle += (this.state.targetAngle - this.state.displayAngle) * BASE_DEFAULTS.angleEase;
        this.state.displayZoom += (this.state.targetZoom - this.state.displayZoom) * 0.16;

        const aChanged = lastRenderedA === null || Math.abs(this.state.displayAngle - lastRenderedA) > 0.02;
        const zChanged = lastRenderedZ === null || Math.abs(this.state.displayZoom - lastRenderedZ) > 0.001;
        if (aChanged || zChanged) {
          this.render2D();
          this.updateReadout(this.state.displayAngle, this.state.displayZoom);
          lastRenderedA = this.state.displayAngle;
          lastRenderedZ = this.state.displayZoom;
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  async activateWebGL() {
    this.activeMethod = 'webgl';
    if (this.els.canvas) this.els.canvas.hidden = true;
    if (this.els.webgl) this.els.webgl.hidden = false;
    this.els.modeBtn?.setAttribute('aria-pressed', 'true');
    this.els.modeBtn?.classList.add('is-active');

    if (this.webglCtrl) {
      this.webglCtrl.resize();
      this.webglCtrl.resume();
      this.webglCtrl.setAutoRotate(this.state.isPlaying);
      this.hideLoader();
      return;
    }

    this.showLoader();
    this.updateProgress(25, 100);

    try {
      const modules = await loadThreeModules();
      if (this.isDisposed) return;
      this.webglCtrl = await this.createThreeScene(modules);
      this.hideLoader();
    } catch (err) {
      console.error('WebGL initialization failed:', err);
      this.hideLoader();
    }
  }

  async createThreeScene({ THREE, OrbitControls, GLTFLoader, DRACOLoader, RoomEnvironment }) {
    const mountEl = this.els.webgl;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountEl.innerHTML = '';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;

    const r = mountEl.getBoundingClientRect();
    const camera = new THREE.PerspectiveCamera(34, Math.max(1, r.width) / Math.max(1, r.height), 0.05, 100);
    const defaultCamPos = this.options.compact
      ? new THREE.Vector3(2.2, 1.05, 2.8)
      : new THREE.Vector3(2.35, 1.05, 3.15);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.65;
    controls.maxDistance = 5.4;
    controls.minPolarAngle = Math.PI * 0.18;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.autoRotate = this.state.isPlaying;
    controls.autoRotateSpeed = 1.1;
    controls.addEventListener('start', () => this.noteInteraction());

    // Studio Lighting Rig
    const keyLight = new THREE.DirectionalLight(0xf1f6ff, 2.8);
    keyLight.position.set(3.5, 5.4, 4.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    scene.add(keyLight);

    const rimSteel = new THREE.DirectionalLight(0x5da9ff, 2.5);
    rimSteel.position.set(-4.5, 2.2, -3.5);
    scene.add(rimSteel);

    const hemi = new THREE.HemisphereLight(0xdce8f8, 0x0b111b, 0.78);
    scene.add(hemi);

    // Subtle shadow catcher floor plane
    const shadowFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.ShadowMaterial({ opacity: 0.38 })
    );
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = -0.62;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    let animParts = {};
    const useGlb = this.config.viewerType === 'glb' && this.config.modelUrl;

    if (useGlb) {
      try {
        const draco = new DRACOLoader();
        draco.setDecoderPath('./scripts/vendor/draco/');
        const loader = new GLTFLoader();
        loader.setDRACOLoader(draco);
        const gltf = await new Promise((resolve, reject) => {
          loader.load(
            this.config.modelUrl,
            resolve,
            (xhr) => {
              if (xhr.total > 0) this.updateProgress(Math.round((xhr.loaded / xhr.total) * 100), 100);
            },
            reject
          );
        });
        const model = gltf.scene;
        const mat = new THREE.MeshStandardMaterial({ color: 0x3b4553, metalness: 0.56, roughness: 0.32 });
        model.traverse((c) => {
          if (c.isMesh) {
            c.material = mat;
            c.castShadow = true;
          }
        });
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const scale = 3.05 / Math.max(size.x, size.y, size.z);
        model.scale.setScalar(scale);
        model.position.sub(center.multiplyScalar(scale));
        rootGroup.add(model);
        draco.dispose();
      } catch (err) {
        console.warn('GLB load failed; falling back to procedural model:', err);
        this.updateProgress(100, 100);
        const built = buildProceduralModel(THREE, this.config.proceduralType || 'fixed-wing');
        rootGroup.add(built.group);
        animParts = built.parts;
      }
    } else {
      this.updateProgress(100, 100);
      const built = buildProceduralModel(THREE, this.config.proceduralType || 'quadcopter');
      rootGroup.add(built.group);
      animParts = built.parts;
    }

    const resize = () => {
      const rect = mountEl.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resize();

    const tempVec = new THREE.Vector3();
    let rafId = 0;
    let running = true;
    const clock = new THREE.Clock();

    const animate = () => {
      if (!running || this.isDisposed) return;
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const dt = Math.min(0.05, clock.getDelta() || 0.016);

      // Animate rotors, flapping wings, or live flight simulation state
      if (this.simState.active) {
        rootGroup.rotation.x += (this.simState.pitch - rootGroup.rotation.x) * 0.16;
        rootGroup.rotation.z += (this.simState.roll - rootGroup.rotation.z) * 0.16;
        rootGroup.rotation.y += (this.simState.yaw - rootGroup.rotation.y) * 0.16;
        rootGroup.position.y += (this.simState.altitudeOffset - rootGroup.position.y) * 0.14;

        animParts.rotors?.forEach((rotor, idx) => {
          const speed = this.simState.rotorSpeeds[idx] ?? 0.35;
          rotor.rotation.y += speed * 0.72;
        });
        if (animParts.gimbal) {
          animParts.gimbal.rotation.x = -rootGroup.rotation.x + this.simState.gimbalPitch;
          animParts.gimbal.rotation.z = -rootGroup.rotation.z;
        }
      } else {
        // Gentle idle aerospace animations when not reduced-motion
        if (!this.prefersReducedMotion) {
          animParts.rotors?.forEach((rotor, idx) => {
            rotor.rotation.y += (idx % 2 === 0 ? 1 : -1) * (0.28 + dt * 2);
          });
          if (animParts.birdWings) {
            const flap = Math.sin(t * 4.2) * 0.38;
            animParts.birdWings[0].rotation.z = flap;
            animParts.birdWings[1].rotation.z = -flap;
          }
          if (animParts.insectWings) {
            const flutter = Math.sin(t * 28) * 0.32;
            animParts.insectWings.forEach((w, i) => {
              w.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.16 + flutter);
            });
          }
          if (animParts.animalHead) {
            animParts.animalHead.rotation.y = Math.sin(t * 1.4) * 0.18;
          }
        }
      }

      // Auto-rotate resumes after idle cooldown unless user paused or hovered hotspot
      const idleElapsed = performance.now() - this.state.lastInteractionTime;
      const shouldAutoRotate =
        this.state.isPlaying &&
        !this.state.userPaused &&
        !this.state.hotspotHoverPaused &&
        !this.simState.active &&
        (this.state.lastInteractionTime === 0 || idleElapsed > BASE_DEFAULTS.idleResumeDelayMs);
      controls.autoRotate = shouldAutoRotate;

      controls.update();
      renderer.render(scene, camera);

      const azm = THREE.MathUtils.radToDeg(Math.atan2(camera.position.x, camera.position.z));
      const zoom = defaultCamPos.length() / Math.max(0.5, camera.position.length());
      this.updateReadout(azm, zoom);

      // Real-time 3D hotspot screen projection (quantized slightly to avoid sub-pixel jitter)
      if (this.hotspotButtons?.length && this.state.hotspotsVisible) {
        this.hotspotButtons.forEach(({ data, el }) => {
          const [hx, hy, hz] = data.pos || [0, 0, 0];
          tempVec.set(hx, hy, hz).applyMatrix4(rootGroup.matrixWorld).project(camera);
          const visible = tempVec.z < 1 && tempVec.z > -1;
          el.hidden = !visible;
          if (visible) {
            const xPct = Math.round(Math.max(8, Math.min(92, (tempVec.x * 0.5 + 0.5) * 100)) * 4) / 4;
            const yPct = Math.round(Math.max(12, Math.min(84, (-tempVec.y * 0.5 + 0.5) * 100)) * 4) / 4;
            const nextL = `${xPct}%`;
            const nextT = `${yPct}%`;
            if (el.style.left !== nextL) el.style.left = nextL;
            if (el.style.top !== nextT) el.style.top = nextT;
          }
        });
      }
    };
    animate();

    return {
      resize,
      pause() {
        running = false;
        cancelAnimationFrame(rafId);
      },
      resume() {
        if (running) return;
        running = true;
        animate();
      },
      setAutoRotate(enabled) {
        controls.autoRotate = enabled;
      },
      setZoom(zoomFactor) {
        const dir = camera.position.clone().normalize();
        const dist = THREE.MathUtils.clamp(
          defaultCamPos.length() / zoomFactor,
          controls.minDistance,
          controls.maxDistance
        );
        camera.position.copy(dir.multiplyScalar(dist));
      },
      nudge(deg) {
        const rad = THREE.MathUtils.degToRad(deg);
        const x = camera.position.x * Math.cos(rad) - camera.position.z * Math.sin(rad);
        const z = camera.position.x * Math.sin(rad) + camera.position.z * Math.cos(rad);
        camera.position.x = x;
        camera.position.z = z;
      },
      reset() {
        camera.position.copy(defaultCamPos);
        controls.target.set(0, 0, 0);
        controls.update();
      },
      destroy() {
        running = false;
        cancelAnimationFrame(rafId);
        controls.dispose();
        scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => m.dispose());
          }
        });
        envTarget.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.forceContextLoss?.();
        mountEl.innerHTML = '';
      },
    };
  }

  /**
   * Live simulation hook used by Feature 3 ("How a Drone Works").
   */
  setSimulationPose(pose) {
    Object.assign(this.simState, pose, { active: true });
  }

  dispose() {
    this.isDisposed = true;
    this.isMounted = false;
    cancelAnimationFrame(this.rafId);
    this.visObserver?.disconnect();
    window.removeEventListener('resize', this.resizeHandler);
    this.webglCtrl?.destroy();
    this.webglCtrl = null;
    this.state.frames = [];
  }
}

/* ==========================================================================
   Procedural 3D Drone Archetype Builders (Method 3 Fallback & Bespoke Models)
   ========================================================================== */

function createMaterials(THREE) {
  return {
    hull: new THREE.MeshStandardMaterial({ color: 0x313c4b, metalness: 0.58, roughness: 0.34 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a212b, metalness: 0.48, roughness: 0.45 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x5c6d82, metalness: 0.72, roughness: 0.28 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x4d94ff, emissive: 0x1a4480, roughness: 0.25 }),
    rotor: new THREE.MeshStandardMaterial({
      color: 0x8ea4bf,
      metalness: 0.45,
      roughness: 0.3,
      transparent: true,
      opacity: 0.65,
    }),
    wingMembrane: new THREE.MeshStandardMaterial({
      color: 0x6ea6ff,
      metalness: 0.2,
      roughness: 0.25,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    }),
  };
}

function buildProceduralModel(THREE, type) {
  const m = createMaterials(THREE);
  const group = new THREE.Group();
  const parts = { rotors: [] };

  const addRotorAssembly = (parent, x, y, z, radius = 0.42, hubScale = 1) => {
    const motor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * hubScale, 0.09 * hubScale, 0.13 * hubScale, 16),
      m.dark
    );
    motor.position.set(x, y, z);
    motor.castShadow = true;
    parent.add(motor);

    const spinner = new THREE.Group();
    spinner.position.set(x, y + 0.08 * hubScale, z);

    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(radius * 2, 0.012, 0.055 * hubScale), m.steel);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.055 * hubScale, 0.012, radius * 2), m.steel);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.008, 24), m.rotor);
    spinner.add(blade1, blade2, disc);
    parent.add(spinner);
    parts.rotors.push(spinner);
    return spinner;
  };

  if (type === 'quadcopter') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 1.02), m.hull);
    body.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.72), m.steel);
    canopy.position.set(0, 0.12, 0.04);
    group.add(body, canopy);

    // Stabilized gimbal turret
    const gimbal = new THREE.Group();
    gimbal.position.set(0, -0.17, 0.36);
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16), m.dark);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 16), m.accent);
    lens.rotation.x = Math.PI / 2;
    lens.position.z = 0.13;
    gimbal.add(sphere, lens);
    group.add(gimbal);
    parts.gimbal = gimbal;

    // Antenna mast & GPS puck
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 10), m.steel);
    mast.position.set(0.14, 0.24, -0.3);
    const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.04, 16), m.dark);
    puck.position.set(-0.1, 0.19, -0.2);
    group.add(mast, puck);

    // 4 arms + rotors + landing skids
    [
      [0.74, 0.74],
      [-0.74, 0.74],
      [0.74, -0.74],
      [-0.74, -0.74],
    ].forEach(([ax, az]) => {
      const armLen = Math.hypot(ax, az);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.055, armLen), m.hull);
      arm.position.set(ax * 0.5, 0.04, az * 0.5);
      arm.rotation.y = Math.atan2(ax, az);
      arm.castShadow = true;
      group.add(arm);
      addRotorAssembly(group, ax, 0.11, az, 0.4);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), m.accent);
      led.position.set(ax, 0.03, az);
      group.add(led);
    });

    [-0.36, 0.36].forEach((sx) => {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 10), m.dark);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, -0.28, 0);
      group.add(skid);
      [-0.22, 0.22].forEach((sz) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 8), m.dark);
        strut.position.set(sx * 0.85, -0.17, sz);
        strut.rotation.z = sx > 0 ? -0.35 : 0.35;
        group.add(strut);
      });
    });
  } else if (type === 'micro') {
    // Raven-class hand-launched tactical mini UAV
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.06, 1.35, 16), m.hull);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.castShadow = true;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), m.dark);
    nose.position.z = 0.67;
    const camEye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 12), m.accent);
    camEye.position.set(0, -0.05, 0.56);
    group.add(fuselage, nose, camEye);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.025, 0.34), m.steel);
    wing.position.set(0, 0.06, 0.1);
    wing.castShadow = true;
    const tailH = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.02, 0.18), m.hull);
    tailH.position.set(0, 0.04, -0.64);
    const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.26, 0.22), m.hull);
    tailV.position.set(0, 0.16, -0.62);
    group.add(wing, tailH, tailV);

    const pusher = addRotorAssembly(group, 0, 0.02, -0.74, 0.22, 0.65);
    pusher.rotation.x = -Math.PI / 2;
  } else if (type === 'strike') {
    // Clean low-observable swept-wing loitering-munition silhouette (no weapons/markings)
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.85, 20), m.hull);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.castShadow = true;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 20), m.dark);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 1.1;
    const seeker = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), m.accent);
    seeker.position.set(0, 0, 1.24);
    group.add(fuselage, nose, seeker);

    // Swept main wings
    [-1, 1].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.028, 0.28), m.steel);
      wing.position.set(side * 0.55, 0.01, -0.08);
      wing.rotation.y = side * -0.42;
      wing.castShadow = true;
      group.add(wing);

      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.34, 0.2), m.dark);
      fin.position.set(side * 0.14, 0.14, -0.76);
      fin.rotation.z = side * -0.58;
      group.add(fin);
    });

    const finLower = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.24, 0.18), m.dark);
    finLower.position.set(0, -0.14, -0.76);
    const ant = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.14), m.accent);
    ant.position.set(0, 0.16, -0.45);
    group.add(finLower, ant);
  } else if (type === 'bio-bird') {
    // Flapping-wing ornithopter
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), m.hull);
    torso.scale.set(0.85, 0.72, 2.55);
    torso.castShadow = true;

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), m.dark);
    head.position.set(0, 0.13, 0.62);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 12), m.steel);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.11, 0.78);
    const eyeLens = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), m.accent);
    eyeLens.position.set(0.06, 0.15, 0.68);
    const eyeLens2 = eyeLens.clone();
    eyeLens2.position.x = -0.06;

    const tailFan = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.02, 0.42), m.steel);
    tailFan.position.set(0, 0.03, -0.72);
    tailFan.rotation.x = 0.08;
    group.add(torso, head, beak, eyeLens, eyeLens2, tailFan);

    // Articulated flapping wing pivots
    const leftWingPivot = new THREE.Group();
    leftWingPivot.position.set(-0.14, 0.07, 0.14);
    const lwInner = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.025, 0.36), m.steel);
    lwInner.position.set(-0.38, 0, -0.02);
    const lwTip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.018, 0.24), m.hull);
    lwTip.position.set(-0.98, 0.02, -0.1);
    lwTip.rotation.y = 0.25;
    leftWingPivot.add(lwInner, lwTip);

    const rightWingPivot = new THREE.Group();
    rightWingPivot.position.set(0.14, 0.07, 0.14);
    const rwInner = lwInner.clone();
    rwInner.position.x = 0.38;
    const rwTip = lwTip.clone();
    rwTip.position.x = 0.98;
    rwTip.rotation.y = -0.25;
    rightWingPivot.add(rwInner, rwTip);

    group.add(leftWingPivot, rightWingPivot);
    parts.birdWings = [leftWingPivot, rightWingPivot];
  } else if (type === 'bio-insect') {
    // Dragonfly-class micro-flier
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), m.hull);
    thorax.scale.set(0.95, 0.85, 1.45);
    thorax.castShadow = true;
    const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.03, 1.1, 14), m.dark);
    abdomen.rotation.x = Math.PI / 2;
    abdomen.position.set(0, 0.02, -0.68);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), m.steel);
    head.position.set(0, 0.05, 0.34);
    const sensorPod = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), m.accent);
    sensorPod.position.set(0, 0.04, 0.44);
    const tailAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.28, 8), m.accent);
    tailAnt.rotation.x = -0.9;
    tailAnt.position.set(0, 0.12, -1.15);
    group.add(thorax, abdomen, head, sensorPod, tailAnt);

    const insectWings = [];
    [
      [-0.1, 0.14, 0.14, -0.12],
      [0.1, 0.14, 0.14, 0.12],
      [-0.1, 0.12, -0.06, -0.28],
      [0.1, 0.12, -0.06, 0.28],
    ].forEach(([px, py, pz, yaw]) => {
      const pivot = new THREE.Group();
      pivot.position.set(px, py, pz);
      pivot.rotation.y = yaw;
      const side = px < 0 ? -1 : 1;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.008, 0.18), m.wingMembrane);
      blade.position.set(side * 0.46, 0, 0);
      pivot.add(blade);
      group.add(pivot);
      insectWings.push(pivot);
    });
    parts.insectWings = insectWings;
  } else if (type === 'bio-animal') {
    // Articulated quadruped recon platform (robotic dog)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 1.25), m.hull);
    chassis.position.set(0, 0.16, 0);
    chassis.castShadow = true;
    const dorsalPack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.65), m.steel);
    dorsalPack.position.set(0, 0.31, -0.08);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 10), m.accent);
    ant.position.set(0, 0.46, -0.3);
    group.add(chassis, dorsalPack, ant);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.18, 0.66);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.2), m.dark);
    const optics = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), m.accent);
    optics.position.set(0, 0, 0.1);
    headGroup.add(visor, optics);
    group.add(headGroup);
    parts.animalHead = headGroup;

    // 4 articulated legs
    [
      [-0.31, 0.45],
      [0.31, 0.45],
      [-0.31, -0.45],
      [0.31, -0.45],
    ].forEach(([lx, lz]) => {
      const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 12), m.steel);
      hip.rotation.z = Math.PI / 2;
      hip.position.set(lx, 0.12, lz);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.38, 0.09), m.hull);
      upper.position.set(lx, -0.08, lz - 0.05);
      upper.rotation.x = 0.24;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.38, 0.065), m.dark);
      lower.position.set(lx, -0.4, lz - 0.04);
      lower.rotation.x = -0.22;
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), m.dark);
      pad.position.set(lx, -0.57, lz + 0.02);
      group.add(hip, upper, lower, pad);
    });
  } else if (type === 'vtol') {
    // Lift+Cruise hybrid VTOL fixed-wing UAV
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 1.5, 18), m.hull);
    fuselage.rotation.x = Math.PI / 2;
    fuselage.castShadow = true;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), m.dark);
    nose.position.z = 0.74;
    const gimbal = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), m.accent);
    gimbal.position.set(0, -0.15, 0.52);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.04, 0.34), m.steel);
    wing.position.set(0, 0.05, 0.05);
    wing.castShadow = true;
    group.add(fuselage, nose, gimbal, wing);

    // Twin VTOL rotor booms + 4 vertical lift rotors
    [-0.64, 0.64].forEach((bx) => {
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.45, 12), m.dark);
      boom.rotation.x = Math.PI / 2;
      boom.position.set(bx, 0.06, -0.08);
      group.add(boom);
      addRotorAssembly(group, bx, 0.11, 0.56, 0.32, 0.8);
      addRotorAssembly(group, bx, 0.11, -0.58, 0.32, 0.8);
    });

    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.18), m.hull);
    tail.position.set(0, 0.08, -0.78);
    group.add(tail);
    const cruiseProp = addRotorAssembly(group, 0, 0, -0.82, 0.24, 0.7);
    cruiseProp.rotation.x = -Math.PI / 2;
  } else if (type === 'cargo') {
    // Heavy-lift coaxial cargo UAV with underslung pod
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 1.15), m.hull);
    frame.position.y = 0.22;
    frame.castShadow = true;
    const cargoPod = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, 0.92), m.steel);
    cargoPod.position.set(0, -0.12, 0);
    cargoPod.castShadow = true;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.24, 10), m.accent);
    ant.position.set(0, 0.38, -0.4);
    group.add(frame, cargoPod, ant);

    [
      [-0.86, 0.72],
      [0.86, 0.72],
      [-0.86, -0.72],
      [0.86, -0.72],
    ].forEach(([rx, rz]) => {
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, Math.hypot(rx, rz)), m.dark);
      boom.position.set(rx * 0.5, 0.22, rz * 0.5);
      boom.rotation.y = Math.atan2(rx, rz);
      group.add(boom);
      addRotorAssembly(group, rx, 0.28, rz, 0.44, 1.05);
    });
  } else if (type === 'maritime') {
    // High-wing oceanic maritime patrol UAV
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 1.95, 20), m.hull);
    hull.rotation.x = Math.PI / 2;
    hull.castShadow = true;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.15, 18, 14), m.steel);
    nose.scale.set(1, 0.9, 1.6);
    nose.position.z = 0.95;
    const satHump = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), m.steel);
    satHump.scale.set(0.85, 0.7, 2.2);
    satHump.position.set(0, 0.14, 0.35);
    const bellyRadome = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.09, 20), m.accent);
    bellyRadome.position.set(0, -0.17, 0.28);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.035, 0.32), m.steel);
    wing.position.set(0, 0.1, -0.04);
    wing.castShadow = true;
    const vTailL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.24), m.hull);
    vTailL.position.set(-0.22, 0.22, -0.88);
    vTailL.rotation.z = 0.42;
    const vTailR = vTailL.clone();
    vTailR.position.x = 0.22;
    vTailR.rotation.z = -0.42;
    group.add(hull, nose, satHump, bellyRadome, wing, vTailL, vTailR);

    const pusher = addRotorAssembly(group, 0, 0.02, -1.04, 0.25, 0.72);
    pusher.rotation.x = -Math.PI / 2;
  } else if (type === 'counter-drone') {
    // VG Aegis — Autonomous Airspace Monitoring & Counter-UAS Detection Platform
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.24, 24), m.hull);
    core.castShadow = true;
    const sensorRing = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.12, 24), m.steel);
    sensorRing.position.y = 0.22;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), m.accent);
    dome.position.set(0, 0.12, 0.45);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.36, 14), m.dark);
    mast.position.y = 0.42;
    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.14), m.accent);
    radarBar.position.y = 0.56;
    group.add(core, sensorRing, dome, mast, radarBar);
    parts.rotors.push(radarBar);

    [
      [0.78, 0.78],
      [-0.78, 0.78],
      [0.78, -0.78],
      [-0.78, -0.78],
    ].forEach(([ax, az]) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, Math.hypot(ax, az)), m.dark);
      arm.position.set(ax * 0.5, 0.02, az * 0.5);
      arm.rotation.y = Math.atan2(ax, az);
      group.add(arm);
      addRotorAssembly(group, ax, 0.08, az, 0.34, 0.9);
    });
  } else {
    // Fixed-wing strategic HALE fallback
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 2.0, 18), m.hull);
    body.rotation.x = Math.PI / 2;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.03, 0.28), m.steel);
    wing.position.set(0, 0.03, 0);
    const vL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.24), m.hull);
    vL.position.set(-0.2, 0.22, -0.9);
    vL.rotation.z = 0.48;
    const vR = vL.clone();
    vR.position.x = 0.2;
    vR.rotation.z = -0.48;
    group.add(body, wing, vL, vR);
  }

  return { group, parts };
}
