/**
 * Feature 1 & 2: 11-Drone Interactive Slideshow
 * Features:
 *   - Filter tabs across all drone categories (ISR, Tactical, Strike, Bio-Inspired, Logistics, Maritime, Counter-Drone)
 *   - Thumbnail strip to jump to any drone
 *   - Price range ("Starting range, per unit") + disclaimer note
 *   - "View 360", "Request Official Quote", and "Compare" controls
 *   - Autoplay (pauses when off-screen, hovered, focused, or when user interacts with 360 viewer)
 *   - Lazy-mounted shared DroneViewer360 per active slide with off-screen disposal
 */

import { DroneViewer360 } from './drone-viewer.js';

const FILTER_LABELS = [
  { key: 'all', label: 'All Platforms' },
  { key: 'isr', label: 'ISR' },
  { key: 'tactical', label: 'Tactical' },
  { key: 'strike', label: 'Strike' },
  { key: 'bio-inspired', label: 'Bio-Inspired' },
  { key: 'logistics', label: 'Logistics' },
  { key: 'maritime', label: 'Maritime' },
  { key: 'counter-drone', label: 'Counter-Drone' },
];

export class DroneSlideshow {
  constructor(rootEl, drones, { priceDisclaimer, onQuoteRequest, onToggleCompare, getCompareIds } = {}) {
    this.root = rootEl;
    this.allDrones = Array.isArray(drones) ? drones : [];
    this.filteredDrones = [...this.allDrones];
    this.priceDisclaimer =
      priceDisclaimer ||
      'Indicative ranges only. Final quote depends on quantity, training, support and buyer verification.';
    this.onQuoteRequest = onQuoteRequest;
    this.onToggleCompare = onToggleCompare;
    this.getCompareIds = getCompareIds || (() => []);

    this.activeFilter = 'all';
    this.activeIndex = 0;
    this.activeViewer = null;
    this.autoplayMs = 7500;
    this.autoplayTimer = null;
    this.userInteractedWithViewer = false;
    this.isHovered = false;
    this.isFocused = false;
    this.isInView = false;
    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!this.root || this.allDrones.length === 0) return;
    this.render();
    this.bindEvents();
    this.showSlide(0, false);
    this.startAutoplay();
  }

  render() {
    this.root.innerHTML = `
      <div class="slideshow-filters" role="tablist" aria-label="Filter unmanned platforms by category">
        ${FILTER_LABELS.map(
          (f) => `
          <button
            class="filter-tab ${f.key === 'all' ? 'is-active' : ''}"
            type="button"
            role="tab"
            aria-selected="${f.key === 'all' ? 'true' : 'false'}"
            data-filter="${f.key}"
          >
            ${f.label}
          </button>`
        ).join('')}
      </div>

      <div class="slideshow-stage" data-ss-stage tabindex="0" role="region" aria-roledescription="carousel" aria-label="Drone Types 360 Showcase">
        <div class="slideshow-panel" data-ss-panel>
          <div class="slideshow-viewer-col">
            <div class="slideshow-viewer-wrap" data-ss-viewer-mount></div>
          </div>

          <div class="slideshow-info-col" data-ss-info>
            <div class="slideshow-meta-row">
              <span class="drone-card__class slideshow-badge" data-ss-badge></span>
              <span class="slideshow-counter" data-ss-counter>01 / 11</span>
            </div>

            <h3 class="slideshow-title" data-ss-title></h3>
            <p class="slideshow-desc" data-ss-desc></p>

            <div class="slideshow-price-box">
              <div class="slideshow-price-row">
                <span class="slideshow-price-val" data-ss-price></span>
                <span class="slideshow-price-unit" data-ss-price-label>Starting range, per unit</span>
              </div>
              <p class="slideshow-price-note">${this.priceDisclaimer}</p>
            </div>

            <div class="slideshow-note" data-ss-note hidden></div>

            <div class="slideshow-tags" data-ss-tags></div>

            <div class="slideshow-actions">
              <div class="slideshow-btn-group">
                <button class="btn btn--outline btn--sm" type="button" data-ss-view360>View 360</button>
                <button class="btn btn--outline btn--sm" type="button" data-ss-compare aria-pressed="false">+ Compare</button>
                <a class="btn btn--primary btn--sm" href="#contact" data-ss-quote>Request Official Quote</a>
              </div>
            </div>
          </div>
        </div>

        <div class="slideshow-nav-bar">
          <div class="carousel-controls">
            <button class="carousel-btn" type="button" data-ss-prev aria-label="Previous drone type">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="15 18 9 12 15 6"/>
              </svg>
            </button>
            <button class="carousel-btn" type="button" data-ss-next aria-label="Next drone type">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </button>
          </div>

          <div class="carousel__dots" data-ss-dots aria-label="Select drone slide"></div>

          <button class="hud-btn" type="button" data-ss-autoplay-toggle aria-pressed="true">
            Autoplay: On
          </button>
        </div>

        <div class="slideshow-thumbs" data-ss-thumbs role="list" aria-label="Drone platform thumbnails"></div>
      </div>
    `;

    this.els = {
      filters: Array.from(this.root.querySelectorAll('[data-filter]')),
      stage: this.root.querySelector('[data-ss-stage]'),
      panel: this.root.querySelector('[data-ss-panel]'),
      viewerMount: this.root.querySelector('[data-ss-viewer-mount]'),
      info: this.root.querySelector('[data-ss-info]'),
      badge: this.root.querySelector('[data-ss-badge]'),
      counter: this.root.querySelector('[data-ss-counter]'),
      title: this.root.querySelector('[data-ss-title]'),
      desc: this.root.querySelector('[data-ss-desc]'),
      price: this.root.querySelector('[data-ss-price]'),
      priceLabel: this.root.querySelector('[data-ss-price-label]'),
      note: this.root.querySelector('[data-ss-note]'),
      tags: this.root.querySelector('[data-ss-tags]'),
      view360Btn: this.root.querySelector('[data-ss-view360]'),
      compareBtn: this.root.querySelector('[data-ss-compare]'),
      quoteBtn: this.root.querySelector('[data-ss-quote]'),
      prevBtn: this.root.querySelector('[data-ss-prev]'),
      nextBtn: this.root.querySelector('[data-ss-next]'),
      dots: this.root.querySelector('[data-ss-dots]'),
      thumbs: this.root.querySelector('[data-ss-thumbs]'),
      autoplayBtn: this.root.querySelector('[data-ss-autoplay-toggle]'),
    };
  }

  bindEvents() {
    this.els.filters.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.applyFilter(btn.dataset.filter);
      });
    });

    this.els.prevBtn?.addEventListener('click', () => {
      this.prev();
      this.restartAutoplay();
    });

    this.els.nextBtn?.addEventListener('click', () => {
      this.next();
      this.restartAutoplay();
    });

    this.els.autoplayBtn?.addEventListener('click', () => {
      this.userInteractedWithViewer = !this.userInteractedWithViewer;
      this.syncAutoplayButton();
    });

    this.els.view360Btn?.addEventListener('click', () => {
      this.userInteractedWithViewer = true;
      this.syncAutoplayButton();
      this.els.viewerMount?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const box = this.els.viewerMount?.querySelector('.viewer-box');
      box?.focus();
    });

    this.els.compareBtn?.addEventListener('click', () => {
      const current = this.filteredDrones[this.activeIndex];
      if (current) {
        this.onToggleCompare?.(current.id);
        this.syncCompareButton();
      }
    });

    this.els.quoteBtn?.addEventListener('click', () => {
      const current = this.filteredDrones[this.activeIndex];
      if (current) {
        this.onQuoteRequest?.([current.name]);
      }
    });

    this.els.stage?.addEventListener('keydown', (e) => {
      if (e.target.closest('[data-ss-viewer-mount]')) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.prev();
        this.restartAutoplay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.next();
        this.restartAutoplay();
      }
    });

    let swipeX = null;
    this.els.info?.addEventListener('pointerdown', (e) => {
      if (e.target.closest('a, button')) return;
      swipeX = e.clientX;
    });
    this.els.info?.addEventListener('pointerup', (e) => {
      if (swipeX === null) return;
      const dx = e.clientX - swipeX;
      swipeX = null;
      if (dx < -45) {
        this.next();
        this.restartAutoplay();
      } else if (dx > 45) {
        this.prev();
        this.restartAutoplay();
      }
    });

    this.root.addEventListener('mouseenter', () => {
      this.isHovered = true;
    });
    this.root.addEventListener('mouseleave', () => {
      this.isHovered = false;
    });
    this.root.addEventListener('focusin', () => {
      this.isFocused = true;
    });
    this.root.addEventListener('focusout', () => {
      this.isFocused = false;
    });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          const visible = Boolean(entries[0]?.isIntersecting);
          this.isInView = visible;
          if (!visible && this.activeViewer) {
            this.activeViewer.dispose();
            this.activeViewer = null;
          } else if (visible && !this.activeViewer) {
            this.mountCurrentViewer();
          }
        },
        { rootMargin: '260px 0px', threshold: 0.01 }
      );
      io.observe(this.root);
    } else {
      this.isInView = true;
    }
  }

  openDroneById(droneId, scrollToView = true) {
    if (this.activeFilter !== 'all') {
      this.applyFilter('all');
    }
    const idx = this.filteredDrones.findIndex((d) => d.id === droneId);
    if (idx >= 0) {
      this.userInteractedWithViewer = true;
      this.syncAutoplayButton();
      this.showSlide(idx, true);
      if (scrollToView) {
        document.getElementById('portfolio')?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }

  syncCompareButton() {
    const current = this.filteredDrones[this.activeIndex];
    if (!current || !this.els.compareBtn) return;
    const selected = this.getCompareIds().includes(current.id);
    this.els.compareBtn.classList.toggle('is-active', selected);
    this.els.compareBtn.setAttribute('aria-pressed', String(selected));
    this.els.compareBtn.textContent = selected ? '✓ In Compare' : '+ Compare';
  }

  applyFilter(filterKey) {
    this.activeFilter = filterKey;
    this.els.filters.forEach((btn) => {
      const active = btn.dataset.filter === filterKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    this.filteredDrones =
      filterKey === 'all'
        ? [...this.allDrones]
        : this.allDrones.filter((d) => d.filterGroup === filterKey);

    this.activeIndex = 0;
    this.buildDotsAndThumbs();
    this.showSlide(0, true);
    this.restartAutoplay();
  }

  buildDotsAndThumbs() {
    if (this.els.dots) {
      this.els.dots.innerHTML = '';
      this.filteredDrones.forEach((drone, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'carousel__dot';
        dot.setAttribute('aria-label', `View ${drone.name}`);
        dot.setAttribute('aria-selected', idx === this.activeIndex ? 'true' : 'false');
        dot.addEventListener('click', () => {
          this.showSlide(idx, true);
          this.restartAutoplay();
        });
        this.els.dots.appendChild(dot);
      });
    }

    if (this.els.thumbs) {
      this.els.thumbs.innerHTML = '';
      this.filteredDrones.forEach((drone, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `thumb-item ${idx === this.activeIndex ? 'is-active' : ''}`;
        btn.setAttribute('role', 'listitem');
        btn.setAttribute('aria-label', `Jump to ${drone.name}`);
        btn.innerHTML = `
          <img src="${drone.thumbnail}" alt="${drone.name} thumbnail" loading="lazy" width="160" height="100">
          <span class="thumb-item__meta">
            <span class="thumb-item__num">${String(idx + 1).padStart(2, '0')}</span>
            <span class="thumb-item__name">${drone.name}</span>
          </span>
        `;
        btn.addEventListener('click', () => {
          this.showSlide(idx, true);
          this.restartAutoplay();
        });
        this.els.thumbs.appendChild(btn);
      });
    }
  }

  showSlide(index, animate = true) {
    if (this.filteredDrones.length === 0) return;
    if (!this.els.dots?.children.length) {
      this.buildDotsAndThumbs();
    }

    this.activeIndex = ((index % this.filteredDrones.length) + this.filteredDrones.length) % this.filteredDrones.length;
    const drone = this.filteredDrones[this.activeIndex];

    if (animate && !this.prefersReducedMotion) {
      this.els.panel?.classList.add('is-transitioning');
      requestAnimationFrame(() => {
        setTimeout(() => this.els.panel?.classList.remove('is-transitioning'), 220);
      });
    }

    this.els.badge.textContent = drone.categoryBadge;
    this.els.counter.textContent = `${String(this.activeIndex + 1).padStart(2, '0')} / ${String(
      this.filteredDrones.length
    ).padStart(2, '0')}`;
    this.els.title.textContent = `${drone.name} — ${drone.subtitle}`;
    this.els.desc.textContent = drone.roleSummary;
    this.els.price.textContent = drone.priceRange;
    this.els.priceLabel.textContent = drone.priceLabel || 'Starting range, per unit';

    if (drone.complianceNote) {
      this.els.note.hidden = false;
      this.els.note.textContent = drone.complianceNote;
    } else {
      this.els.note.hidden = true;
      this.els.note.textContent = '';
    }

    this.els.tags.innerHTML = (drone.tags || [])
      .slice(0, 3)
      .map((t) => `<span class="tag">${t}</span>`)
      .join('');

    this.syncCompareButton();

    Array.from(this.els.dots?.children || []).forEach((dot, i) => {
      dot.setAttribute('aria-selected', i === this.activeIndex ? 'true' : 'false');
    });
    Array.from(this.els.thumbs?.children || []).forEach((thumb, i) => {
      thumb.classList.toggle('is-active', i === this.activeIndex);
      if (i === this.activeIndex) {
        thumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    });

    this.mountCurrentViewer();
  }

  mountCurrentViewer() {
    const drone = this.filteredDrones[this.activeIndex];
    if (!drone || !this.els.viewerMount) return;

    if (this.activeViewer) {
      this.activeViewer.dispose();
      this.activeViewer = null;
    }

    const mountBox = document.createElement('div');
    mountBox.className = 'viewer-box slideshow-viewer-box';
    this.els.viewerMount.innerHTML = '';
    this.els.viewerMount.appendChild(mountBox);

    this.activeViewer = new DroneViewer360(mountBox, drone, {
      compact: false,
      showHotspots: true,
      allowModeSwitch: false,
      autoMount: true,
      onInteract: () => {
        this.userInteractedWithViewer = true;
        this.syncAutoplayButton();
      },
    });
  }

  prev() {
    this.showSlide(this.activeIndex - 1, true);
  }

  next() {
    this.showSlide(this.activeIndex + 1, true);
  }

  syncAutoplayButton() {
    if (!this.els.autoplayBtn) return;
    const active = !this.userInteractedWithViewer && !this.prefersReducedMotion;
    this.els.autoplayBtn.textContent = active ? 'Autoplay: On' : 'Autoplay: Paused';
    this.els.autoplayBtn.setAttribute('aria-pressed', String(active));
    this.els.autoplayBtn.classList.toggle('is-active', active);
  }

  startAutoplay() {
    this.syncAutoplayButton();
    if (this.prefersReducedMotion) return;
    clearInterval(this.autoplayTimer);
    this.autoplayTimer = setInterval(() => {
      if (
        this.isInView &&
        !this.userInteractedWithViewer &&
        !this.isHovered &&
        !this.isFocused &&
        !document.hidden &&
        this.filteredDrones.length > 1
      ) {
        this.next();
      }
    }, this.autoplayMs);
  }

  restartAutoplay() {
    if (this.prefersReducedMotion) return;
    this.startAutoplay();
  }
}
