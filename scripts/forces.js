/**
 * Stage 3: Clickable "Who We Serve" Force Detail Pages
 * Opens an accessible detail view for Army, Navy, Air Force, Border Security,
 * Special Forces, Disaster Response, or Defence R&D with recommended drone cards,
 * "How It Helps" 3-point breakdown, "View 360", "Request Official Quote", and "Back" button.
 */

export class ForceDetailController {
  constructor({ forces, drones, priceDisclaimer, onView360, onRequestQuote } = {}) {
    this.forces = forces || [];
    this.drones = drones || [];
    this.priceDisclaimer =
      priceDisclaimer ||
      'Indicative ranges only. Final quote depends on quantity, training, support and buyer verification.';
    this.onView360 = onView360;
    this.onRequestQuote = onRequestQuote;

    this.sliderShell = document.getElementById('serve-carousel');
    this.sliderControls = document.getElementById('serve-slider-controls');
    this.detailRoot = document.getElementById('force-detail-root');
    this.sectionEl = document.getElementById('who-we-serve');
    this.lastForceTrigger = null;

    if (!this.detailRoot || !this.sliderShell) return;
    this.bindTriggers();
  }

  bindTriggers() {
    // Clicking any card or Explore button inside the Who We Serve slider opens its detail view
    this.sliderShell.querySelectorAll('[data-force-card]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.defaultPrevented) return;
        const id = card.getAttribute('data-force-card');
        this.openForce(id, card);
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const id = card.getAttribute('data-force-card');
          this.openForce(id, card);
        }
      });
    });
  }

  openForce(forceId, triggerEl = null) {
    const force = this.forces.find((f) => f.id === forceId);
    if (!force || !this.detailRoot) return;
    this.lastForceTrigger = triggerEl;

    const recommended = (force.recommendedIds || [])
      .map((id) => this.drones.find((d) => d.id === id))
      .filter(Boolean);

    this.detailRoot.innerHTML = `
      <div class="force-detail" role="region" aria-label="${force.title}">
        <div class="force-detail__topbar">
          <button class="btn btn--outline btn--sm" type="button" data-force-back>
            ← Back to All Forces
          </button>

          <div class="force-detail__switcher" role="navigation" aria-label="Switch force profile">
            ${this.forces
              .map(
                (f) => `
              <button
                class="filter-tab ${f.id === force.id ? 'is-active' : ''}"
                type="button"
                data-force-switch="${f.id}"
              >
                ${f.name}
              </button>`
              )
              .join('')}
          </div>
        </div>

        <div class="force-detail__hero">
          <div class="force-detail__media">
            <img src="${force.image}" alt="${force.title}" width="1200" height="750" loading="lazy">
          </div>
          <div class="force-detail__copy">
            <span class="section-kicker">${force.name} Capability Profile</span>
            <h3 class="force-detail__title">${force.title}</h3>
            <p class="force-detail__needs">${force.needsSummary}</p>
            <p class="force-detail__overview">${force.overview}</p>

            <div class="force-helps">
              <h4>How It Helps</h4>
              <ul>
                ${(force.howItHelps || []).map((pt) => `<li>${pt}</li>`).join('')}
              </ul>
            </div>
          </div>
        </div>

        <div class="force-rec-header">
          <h4>Recommended Systems for ${force.name}</h4>
          <span class="form-hint">${this.priceDisclaimer}</span>
        </div>

        <div class="force-rec-grid">
          ${recommended
            .map(
              (d) => `
            <article class="force-drone-card">
              <div class="force-drone-card__head">
                <span class="tag">${d.navCategory}</span>
                <span class="force-drone-card__sub">${d.subtitle}</span>
              </div>
              <h5 class="force-drone-card__name">${d.name}</h5>
              <p class="force-drone-card__desc">${d.roleSummary}</p>
              ${d.complianceNote ? `<p class="slideshow-note">${d.complianceNote}</p>` : ''}
              <div class="force-drone-card__price">
                <strong>${d.priceRange}</strong>
                <span>${d.priceLabel || 'Starting range, per unit'}</span>
              </div>
              <div class="force-drone-card__actions">
                <button class="btn btn--outline btn--sm" type="button" data-force-view360="${d.id}">View 360</button>
                <a class="btn btn--primary btn--sm" href="#contact" data-force-quote="${d.id}">Request Official Quote</a>
              </div>
            </article>`
            )
            .join('')}
        </div>
      </div>
    `;

    this.sliderShell.hidden = true;
    if (this.sliderControls) this.sliderControls.hidden = true;
    this.detailRoot.hidden = false;

    // Bind interactive actions inside detail view
    this.detailRoot.querySelector('[data-force-back]')?.addEventListener('click', () => this.closeDetail());

    this.detailRoot.querySelectorAll('[data-force-switch]').forEach((btn) => {
      btn.addEventListener('click', () => this.openForce(btn.dataset.forceSwitch));
    });

    this.detailRoot.querySelectorAll('[data-force-view360]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onView360?.(btn.dataset.forceView360);
      });
    });

    this.detailRoot.querySelectorAll('[data-force-quote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = this.drones.find((item) => item.id === btn.dataset.forceQuote);
        if (d) {
          this.onRequestQuote?.([d.name], force.name);
        }
      });
    });

    this.sectionEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  closeDetail() {
    if (!this.detailRoot) return;
    this.detailRoot.hidden = true;
    this.detailRoot.innerHTML = '';
    this.sliderShell.hidden = false;
    if (this.sliderControls) this.sliderControls.hidden = false;
    this.lastForceTrigger?.focus();
  }
}
