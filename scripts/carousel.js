/**
 * Accessible, Touch-Enabled Multi-Item Horizontal Carousel
 * Supports autoplay (pausing on hover/focus/drag), arrows, dots,
 * keyboard navigation, pointer swipe/drag, and responsive breakpoints.
 */

export class Carousel {
  constructor(rootEl, { prevBtn, nextBtn, autoplayMs = 0 } = {}) {
    this.root = rootEl;
    this.viewport = rootEl.querySelector('[data-carousel-viewport]');
    this.track = rootEl.querySelector('[data-carousel-track]');
    this.slides = Array.from(this.track?.children || []);
    this.dotsContainer = rootEl.querySelector('[data-carousel-dots]');
    this.counterEl = rootEl.querySelector('[data-carousel-counter]');
    this.prevBtn = prevBtn;
    this.nextBtn = nextBtn;
    this.autoplayMs = autoplayMs;

    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.index = 0;
    this.perView = 1;
    this.maxIndex = 0;
    this.autoplayTimer = null;
    this.isHovered = false;
    this.isFocused = false;

    // Drag tracking
    this.dragging = false;
    this.dragStartX = 0;
    this.dragOffset = 0;

    if (!this.viewport || !this.track || this.slides.length === 0) return;
    this.init();
  }

  init() {
    this.measure();
    this.buildDots();
    this.bindEvents();
    this.goTo(0, false);
    this.startAutoplay();
  }

  measure() {
    const vpWidth = this.viewport.clientWidth;
    const slideWidth = this.slides[0]?.getBoundingClientRect().width || vpWidth;
    const gap = parseFloat(getComputedStyle(this.track).columnGap || getComputedStyle(this.track).gap) || 0;
    this.stepPx = slideWidth + gap;
    this.perView = Math.max(1, Math.round((vpWidth + gap) / Math.max(1, this.stepPx)));
    this.maxIndex = Math.max(0, this.slides.length - this.perView);
    if (this.index > this.maxIndex) this.index = this.maxIndex;
  }

  buildDots() {
    if (!this.dotsContainer) return;
    this.dotsContainer.innerHTML = '';
    const count = this.maxIndex + 1;
    this.dots = [];
    for (let i = 0; i < count; i += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'carousel__dot';
      btn.setAttribute('aria-label', `Go to slide ${i + 1} of ${count}`);
      btn.setAttribute('aria-selected', i === this.index ? 'true' : 'false');
      btn.addEventListener('click', () => {
        this.goTo(i);
        this.restartAutoplay();
      });
      this.dotsContainer.appendChild(btn);
      this.dots.push(btn);
    }
  }

  bindEvents() {
    this.prevBtn?.addEventListener('click', () => {
      this.prev();
      this.restartAutoplay();
    });
    this.nextBtn?.addEventListener('click', () => {
      this.next();
      this.restartAutoplay();
    });

    // Keyboard navigation
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.prev();
        this.restartAutoplay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.next();
        this.restartAutoplay();
      } else if (e.key === 'Home') {
        e.preventDefault();
        this.goTo(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        this.goTo(this.maxIndex);
      }
    });

    // Pause autoplay on hover or keyboard focus inside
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

    // Pointer swipe / drag (does not interfere with clickable buttons/links inside cards)
    this.viewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('a, button')) return;
      this.dragging = true;
      this.dragStartX = e.clientX;
      this.dragOffset = 0;
      this.track.classList.add('is-dragging');
      this.viewport.setPointerCapture?.(e.pointerId);
    });

    this.viewport.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.dragOffset = e.clientX - this.dragStartX;
      const base = -this.index * this.stepPx;
      this.track.style.transform = `translate3d(${base + this.dragOffset}px, 0, 0)`;
    });

    const finishDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.track.classList.remove('is-dragging');
      if (this.dragOffset < -45) {
        this.next(false);
      } else if (this.dragOffset > 45) {
        this.prev(false);
      } else {
        this.goTo(this.index);
      }
      this.restartAutoplay();
    };

    this.viewport.addEventListener('pointerup', finishDrag);
    this.viewport.addEventListener('pointercancel', finishDrag);

    // Responsive recalculation
    const ro = new ResizeObserver(() => {
      const prevMax = this.maxIndex;
      this.measure();
      if (prevMax !== this.maxIndex) {
        this.buildDots();
      }
      this.goTo(this.index, false);
    });
    ro.observe(this.viewport);
  }

  goTo(targetIndex, animate = true) {
    this.index = Math.max(0, Math.min(this.maxIndex, targetIndex));
    if (!animate) {
      this.track.classList.add('is-dragging');
    }
    const tx = -this.index * this.stepPx;
    this.track.style.transform = `translate3d(${tx}px, 0, 0)`;
    if (!animate) {
      // Force layout flush before re-enabling transition
      void this.track.offsetHeight;
      this.track.classList.remove('is-dragging');
    }
    this.updateUI();
  }

  prev(wrap = true) {
    if (this.index > 0) {
      this.goTo(this.index - 1);
    } else if (wrap && this.maxIndex > 0) {
      this.goTo(this.maxIndex);
    } else {
      this.goTo(0);
    }
  }

  next(wrap = true) {
    if (this.index < this.maxIndex) {
      this.goTo(this.index + 1);
    } else if (wrap && this.maxIndex > 0) {
      this.goTo(0);
    } else {
      this.goTo(this.maxIndex);
    }
  }

  updateUI() {
    this.dots?.forEach((dot, i) => {
      dot.setAttribute('aria-selected', i === this.index ? 'true' : 'false');
    });

    const showControls = this.maxIndex > 0;
    if (this.prevBtn) this.prevBtn.disabled = !showControls;
    if (this.nextBtn) this.nextBtn.disabled = !showControls;

    if (this.counterEl) {
      const current = String(this.index + 1).padStart(2, '0');
      const total = String(this.slides.length).padStart(2, '0');
      this.counterEl.textContent = `${current} / ${total}`;
    }
  }

  startAutoplay() {
    if (!this.autoplayMs || this.prefersReducedMotion || this.maxIndex === 0) return;
    clearInterval(this.autoplayTimer);
    this.autoplayTimer = setInterval(() => {
      if (!this.isHovered && !this.isFocused && !this.dragging && !document.hidden) {
        this.next(true);
      }
    }, this.autoplayMs);
  }

  restartAutoplay() {
    if (!this.autoplayMs || this.prefersReducedMotion) return;
    this.startAutoplay();
  }
}
