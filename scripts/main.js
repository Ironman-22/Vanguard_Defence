/**
 * Main Application Entry Point
 * Coordinates navigation mega menus, mobile drawer accordions, Force Detail pages,
 * shared 360° viewer, 11-drone slideshow, Compare & Find My Drone tools, simulations, and form.
 */

import { initHeroViewer } from './hero-viewer.js';
import { Carousel } from './carousel.js';
import { DroneSlideshow } from './slideshow.js';
import { HowItWorksSim } from './how-it-works.js';
import { MissionSimulation } from './mission-sim.js';
import { initMegaNav } from './nav.js';
import { ForceDetailController } from './forces.js';
import { PlatformExtras } from './extras.js';
import { initOfficialForm } from './form.js';

const IMAGE_CREDITS = [
  {
    section: 'Hero 360° Viewer & VG Condor Fixed-Wing 3D Model',
    title: 'NASA 3D Resources — Global Hawk Unmanned Aircraft (.glb & 36 turntable renders)',
    author: 'NASA',
    license: 'Public Domain (U.S. Government Work)',
    url: 'https://github.com/nasa/NASA-3D-Resources/tree/master/3D%20Models/Global%20Hawk',
  },
  {
    section: 'Portfolio Interactive 3D Models (Procedural Classes)',
    title: 'Procedural Three.js unmanned, biomimetic, and counter-UAS geometries (VG Sentinel, Falcon, Talon, Raptor, Mantis, ShadowHound, SkyLift, Carrier, Marlin, Aegis)',
    author: 'Vanguard Defence Showcase Engineering',
    license: 'Project Asset (Built with Three.js — MIT License)',
    url: 'https://threejs.org/',
  },
  {
    section: 'Who We Serve — Army',
    title: 'RQ-11 Raven launch at twilight',
    author: 'The U.S. Army',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:Flickr_-_The_U.S._Army_-_RQ-11_Raven_launch_at_twilight.jpg',
  },
  {
    section: 'Who We Serve — Navy',
    title: 'USS Ramage & USS Theodore Roosevelt flight operations',
    author: 'U.S. Navy / MC2 Joshua Bruns',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:US_Navy_090207-N-9187B-031_The_guided-missile_destroyer_USS_Ramage_(DDG_61)_sails_near_the_aircraft_carrier_USS_Theodore_Roosevelt_(CVN_71)_during_daily_flight_operations.jpg',
  },
  {
    section: 'Who We Serve — Air Force & VG Talon Thumbnail',
    title: 'MQ-9 Reaper UAV',
    author: 'U.S. Air Force / Lt. Col. Leslie Pratt',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:MQ-9_Reaper_UAV.jpg',
  },
  {
    section: 'Who We Serve — Border Security & VG Aegis Thumbnail',
    title: 'CBP Unmanned Aerial Vehicle',
    author: 'Gerald Nino / U.S. Customs & Border Protection',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:CBP_Unmanned_aerial_vehicle.jpg',
  },
  {
    section: 'Who We Serve — Special Forces & VG Raptor Thumbnail',
    title: 'Night Vision Operations (131030-F-ZZ999-329)',
    author: 'U.S. Department of Defense',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:131030-F-ZZ999-329_(10669838125).jpg',
  },
  {
    section: 'Who We Serve — Disaster Response',
    title: 'US Coast Guard helicopter rescue demonstration',
    author: 'Brandon Weeks',
    license: 'CC BY 3.0',
    url: 'https://commons.wikimedia.org/wiki/File:US_Coast_Guard_helicopter_rescue_demonstration.jpg',
  },
  {
    section: 'Who We Serve — Defence R&D & VG Mantis Thumbnail',
    title: 'NASA Global Hawk Flight Research (ED08-0309-24)',
    author: 'NASA Armstrong Flight Research Center',
    license: 'Public Domain',
    url: 'https://images.nasa.gov/details/ED08-0309-24',
  },
  {
    section: 'VG Sentinel Thumbnail',
    title: '174th ATKW MQ-9 Reaper',
    author: 'Senior Airman Duane Morgan / USAF',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:174th_ATKW_MQ-9_Reaper.jpg',
  },
  {
    section: 'VG Condor Thumbnail',
    title: 'RQ-4 Global Hawk 3',
    author: 'Staff Sgt. Christopher Matthews / USAF',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:RQ-4_Global_Hawk_3.jpg',
  },
  {
    section: 'VG SkyLift Thumbnail',
    title: 'MQ-8C Fire Scout flying over Webster Field Annex',
    author: 'U.S. Navy',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:MQ-8C_Fire_Scout_flying_over_Webster_Field_Annex.jpg',
  },
  {
    section: 'VG Carrier Thumbnail',
    title: 'Kaman K-Max at Marine Corps Base Quantico',
    author: 'John F. Williams / USMC',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:Kaman_K-Max_at_the_Marine_Corps_Base_Quantico_01.jpg',
  },
  {
    section: 'VG Marlin Thumbnail',
    title: 'MQ-4C Triton flight testing',
    author: 'Alex Evers / U.S. Navy',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:MQ-4C_Triton_flight_testing_(cropped).jpg',
  },
  {
    section: 'VG Falcon Thumbnail',
    title: 'RQ-11 Raven 1',
    author: 'Sgt. 1st Class Michael Guillory / U.S. Army',
    license: 'Public Domain',
    url: 'https://commons.wikimedia.org/wiki/File:RQ-11_Raven_1.jpg',
  },
];

function initNavigation() {
  const header = document.getElementById('site-header');
  const toggleBtn = document.getElementById('nav-toggle');
  const drawer = document.getElementById('mobile-drawer');
  const navLinks = Array.from(document.querySelectorAll('[data-nav-link]'));

  function syncHeaderState() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 32);
  }

  window.addEventListener('scroll', syncHeaderState, { passive: true });
  syncHeaderState();

  function setDrawerOpen(open) {
    if (!drawer || !toggleBtn) return;
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    toggleBtn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) {
      drawer.querySelector('.modal__close')?.focus();
    } else {
      toggleBtn.focus();
    }
  }

  toggleBtn?.addEventListener('click', () => setDrawerOpen(true));
  drawer?.addEventListener('click', (e) => {
    if (e.target.closest('[data-drawer-close], [data-drawer-link]')) {
      setDrawerOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer?.classList.contains('is-open')) {
      setDrawerOpen(false);
    }
  });

  const sections = navLinks
    .map((link) => {
      const id = link.getAttribute('href')?.slice(1);
      return id ? { link, target: document.getElementById(id) } : null;
    })
    .filter((entry) => entry && entry.target);

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const activeId = entry.target.id;
        navLinks.forEach((l) => {
          l.classList.toggle('is-active', l.getAttribute('href') === `#${activeId}`);
        });
      });
    },
    { rootMargin: '-35% 0px -55% 0px', threshold: 0.01 }
  );

  sections.forEach((s) => observer.observe(s.target));
}

function initScrollReveals() {
  const nodes = document.querySelectorAll('.reveal');
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    nodes.forEach((n) => n.classList.add('is-revealed'));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );

  nodes.forEach((n) => io.observe(n));
}

function initModals() {
  const creditsContainer = document.getElementById('credits-list-container');
  if (creditsContainer) {
    creditsContainer.innerHTML = IMAGE_CREDITS.map(
      (c) => `
      <div class="credit-row">
        <div>
          <strong>${c.section}</strong><br>
          <span>${c.title} — ${c.author}</span>
        </div>
        <div style="text-align:right">
          <span>${c.license}</span><br>
          <a href="${c.url}" target="_blank" rel="noopener">Source</a>
        </div>
      </div>`
    ).join('');
  }

  let activeModal = null;
  let lastTrigger = null;

  function openModal(id, trigger) {
    const modal = document.getElementById(id);
    if (!modal) return;
    lastTrigger = trigger;
    activeModal = modal;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    modal.querySelector('[data-modal-close]')?.focus();
  }

  function closeModal() {
    if (!activeModal) return;
    activeModal.classList.remove('is-open');
    activeModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    activeModal = null;
    lastTrigger?.focus();
  }

  document.querySelectorAll('[data-modal-open]').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.getAttribute('data-modal-open'), btn));
  });

  document.querySelectorAll('.modal').forEach((modal) => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-modal-close]')) {
        closeModal();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeModal) {
      closeModal();
    }
  });
}

function initFooterYear() {
  const yearEl = document.getElementById('copyright-year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initNavigation();
  initScrollReveals();
  initOfficialForm();
  initModals();
  initFooterYear();

  const serveEl = document.getElementById('serve-carousel');
  if (serveEl) {
    new Carousel(serveEl, {
      prevBtn: document.getElementById('serve-prev'),
      nextBtn: document.getElementById('serve-next'),
      autoplayMs: 5200,
    });
  }

  const whyEl = document.getElementById('why-carousel');
  if (whyEl) {
    new Carousel(whyEl, {
      prevBtn: document.getElementById('why-prev'),
      nextBtn: document.getElementById('why-next'),
      autoplayMs: 6800,
    });
  }

  try {
    const res = await fetch('./data/drones.json', { cache: 'default' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    initHeroViewer(data.hero);

    const requestQuote = (platforms, forceName = '') => {
      window.dispatchEvent(
        new CustomEvent('vanguard:discuss-platform', {
          detail: { platforms, force: forceName },
        })
      );
    };

    let slideshow = null;
    const extras = new PlatformExtras({
      compareRoot: document.getElementById('compare-root'),
      finderRoot: document.getElementById('finder-root'),
      drones: data.drones,
      forces: data.forces,
      priceDisclaimer: data.priceDisclaimer,
      onView360: (id) => slideshow?.openDroneById(id, true),
      onRequestQuote: requestQuote,
    });

    const slideshowRoot = document.getElementById('drone-slideshow-root');
    if (slideshowRoot) {
      slideshow = new DroneSlideshow(slideshowRoot, data.drones, {
        priceDisclaimer: data.priceDisclaimer,
        onQuoteRequest: (names) => requestQuote(names),
        onToggleCompare: (id) => extras.toggleCompare(id),
        getCompareIds: () => extras.getCompareIds(),
      });
    }

    window.addEventListener('vanguard:compare-changed', () => {
      slideshow?.syncCompareButton();
    });

    const forceCtrl = new ForceDetailController({
      forces: data.forces,
      drones: data.drones,
      priceDisclaimer: data.priceDisclaimer,
      onView360: (id) => slideshow?.openDroneById(id, true),
      onRequestQuote: requestQuote,
    });

    initMegaNav(data.drones, data.forces, {
      onSelectDrone: (id) => slideshow?.openDroneById(id, true),
      onSelectForce: (id) => forceCtrl.openForce(id),
    });

    const hwRoot = document.getElementById('how-it-works-root');
    if (hwRoot && data.drones?.[0]) {
      new HowItWorksSim(hwRoot, data.drones[0]);
    }

    const simRoot = document.getElementById('mission-sim-root');
    if (simRoot && data.drones?.length) {
      new MissionSimulation(simRoot, data.drones);
    }
  } catch (err) {
    console.error('Failed to load drones catalog:', err);
    initHeroViewer(null);
  }
});
