/**
 * Hero 360-Degree Viewer Wrapper
 * Delegates Hero rendering to the shared DroneViewer360 component configured via data/drones.json.
 */

import { DroneViewer360 } from './drone-viewer.js';

export function initHeroViewer(heroConfig) {
  const container = document.getElementById('hero-viewer');
  const modeLabel = document.getElementById('viewer-mode-label');
  if (!container) return null;

  const fallbackConfig = heroConfig || {
    id: 'hero-hale',
    name: 'Strategic HALE Unmanned Platform',
    viewerType: 'sequence',
    sequenceManifestUrl: './assets/360/manifest.json',
    modelUrl: './assets/models/global-hawk.glb',
    proceduralType: 'fixed-wing',
    hotspots: [],
  };

  const viewer = new DroneViewer360(container, fallbackConfig, {
    compact: false,
    showHotspots: true,
    allowModeSwitch: true,
    autoMount: true,
  });

  if (modeLabel) {
    container.querySelector('[data-dv-mode]')?.addEventListener('click', () => {
      const isWebgl = viewer.activeMethod === 'webgl';
      modeLabel.textContent = isWebgl ? 'Interactive 3D · WebGL Orbit' : '360° Turntable · Studio Inspect';
    });
  }

  return viewer;
}
