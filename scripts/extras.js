/**
 * Stage 4: Practical Extras — "Compare Platforms" (up to 3) & "Find My Drone" (3-Question Flow)
 * Both modules pre-fill the Official Enquiry form cleanly with selected drone names.
 */

export class PlatformExtras {
  constructor({ compareRoot, finderRoot, drones, forces, priceDisclaimer, onView360, onRequestQuote } = {}) {
    this.compareRoot = compareRoot;
    this.finderRoot = finderRoot;
    this.drones = drones || [];
    this.forces = forces || [];
    this.priceDisclaimer =
      priceDisclaimer ||
      'Indicative ranges only. Final quote depends on quantity, training, support and buyer verification.';
    this.onView360 = onView360;
    this.onRequestQuote = onRequestQuote;

    this.compareIds = ['vg-sentinel', 'vg-skylift'];
    this.compareNotice = '';

    this.finderState = {
      force: 'army',
      mission: 'surveillance',
      domain: 'land',
    };

    if (this.compareRoot) {
      this.renderCompare();
    }
    if (this.finderRoot) {
      this.renderFinder();
    }
  }

  getCompareIds() {
    return [...this.compareIds];
  }

  toggleCompare(droneId) {
    const idx = this.compareIds.indexOf(droneId);
    if (idx >= 0) {
      this.compareIds.splice(idx, 1);
      this.compareNotice = '';
    } else if (this.compareIds.length >= 3) {
      this.compareNotice = 'Maximum 3 platforms can be compared at once. Remove one to add another.';
    } else {
      this.compareIds.push(droneId);
      this.compareNotice = '';
    }
    this.renderCompare();
    return this.getCompareIds();
  }

  renderCompare() {
    if (!this.compareRoot) return;
    const selected = this.compareIds
      .map((id) => this.drones.find((d) => d.id === id))
      .filter(Boolean);

    this.compareRoot.innerHTML = `
      <div class="compare-shell">
        <div class="compare-header">
          <div>
            <span class="section-kicker" style="margin-bottom:0.35rem;">Side-by-Side Assessment</span>
            <h3 class="extras-title">Compare Drones <small>(Select up to 3)</small></h3>
          </div>
          <div class="compare-header__actions">
            ${
              selected.length > 0
                ? `<button class="btn btn--outline btn--sm" type="button" data-cmp-clear>Clear</button>
                   <a class="btn btn--primary btn--sm" href="#contact" data-cmp-quote>Request Official Quote (${selected.length})</a>`
                : ''
            }
          </div>
        </div>

        <div class="compare-picker" role="group" aria-label="Select up to three drones to compare">
          ${this.drones
            .map((d) => {
              const active = this.compareIds.includes(d.id);
              return `
                <button
                  class="filter-tab ${active ? 'is-active' : ''}"
                  type="button"
                  aria-pressed="${active}"
                  data-cmp-toggle="${d.id}"
                >
                  ${active ? '✓ ' : '+ '}${d.name}
                </button>`;
            })
            .join('')}
        </div>

        ${this.compareNotice ? `<p class="compare-alert" role="status">${this.compareNotice}</p>` : ''}

        ${
          selected.length === 0
            ? `<div class="compare-empty">Select 1 to 3 platforms above to inspect Role, Best For, and Price Range side by side.</div>`
            : `<div class="compare-grid" style="grid-template-columns: repeat(${selected.length}, minmax(0, 1fr));">
                ${selected
                  .map(
                    (d) => `
                  <article class="compare-card">
                    <div class="compare-card__head">
                      <span class="tag">${d.navCategory}</span>
                      <button class="compare-remove" type="button" data-cmp-toggle="${d.id}" aria-label="Remove ${d.name} from compare">×</button>
                    </div>
                    <h4 class="compare-card__name">${d.name}</h4>
                    <span class="compare-card__sub">${d.subtitle}</span>

                    <div class="compare-field">
                      <span>Role</span>
                      <p>${d.roleSummary}</p>
                    </div>
                    <div class="compare-field">
                      <span>Best For</span>
                      <p>${d.bestFor}</p>
                    </div>
                    <div class="compare-field">
                      <span>Price Range</span>
                      <strong>${d.priceRange}</strong>
                      <small>${d.priceLabel || 'Starting range, per unit'}</small>
                    </div>
                    ${d.complianceNote ? `<p class="slideshow-note">${d.complianceNote}</p>` : ''}

                    <div class="compare-card__actions">
                      <button class="btn btn--outline btn--sm" type="button" data-cmp-view360="${d.id}">View 360</button>
                      <a class="btn btn--primary btn--sm" href="#contact" data-cmp-quote-one="${d.id}">Get Quote</a>
                    </div>
                  </article>`
                  )
                  .join('')}
              </div>`
        }
        <p class="form-hint" style="margin:0.85rem 0 0;">${this.priceDisclaimer}</p>
      </div>
    `;

    this.compareRoot.querySelectorAll('[data-cmp-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.toggleCompare(btn.dataset.cmpToggle);
        window.dispatchEvent(new CustomEvent('vanguard:compare-changed'));
      });
    });

    this.compareRoot.querySelector('[data-cmp-clear]')?.addEventListener('click', () => {
      this.compareIds = [];
      this.compareNotice = '';
      this.renderCompare();
      window.dispatchEvent(new CustomEvent('vanguard:compare-changed'));
    });

    this.compareRoot.querySelector('[data-cmp-quote]')?.addEventListener('click', () => {
      this.onRequestQuote?.(selected.map((d) => d.name));
    });

    this.compareRoot.querySelectorAll('[data-cmp-quote-one]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = this.drones.find((item) => item.id === btn.dataset.cmpQuoteOne);
        if (d) this.onRequestQuote?.([d.name]);
      });
    });

    this.compareRoot.querySelectorAll('[data-cmp-view360]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onView360?.(btn.dataset.cmpView360);
      });
    });
  }

  recommendDrones() {
    const { force, mission, domain } = this.finderState;
    const forceObj = this.forces.find((f) => f.id === force);

    const scored = this.drones
      .filter((d) => d.id !== 'vg-talon' || force === 'army') // keep export-controlled strike strictly scoped
      .map((d) => {
        let score = 0;
        if (d.forces?.includes(force)) score += 4;
        if (d.missions?.includes(mission)) score += 3;
        if (d.domains?.includes(domain)) score += 2;
        if (forceObj?.recommendedIds?.includes(d.id)) score += 2;
        // Slight boost if drone matches primary domain/mission closely
        if (domain === 'sea' && d.id === 'vg-marlin') score += 2;
        if (mission === 'logistics' && d.id === 'vg-carrier') score += 2;
        if (mission === 'airspace' && d.id === 'vg-aegis') score += 3;
        return { drone: d, score };
      })
      .sort((a, b) => b.score - a.score);

    return scored.slice(0, 3).map((item) => item.drone);
  }

  renderFinder() {
    if (!this.finderRoot) return;
    const recs = this.recommendDrones();
    const forceName = this.forces.find((f) => f.id === this.finderState.force)?.name || '';

    this.finderRoot.innerHTML = `
      <div class="finder-shell">
        <div class="finder-head">
          <div>
            <span class="section-kicker" style="margin-bottom:0.35rem;">3-Step Platform Advisor</span>
            <h3 class="extras-title">Find My Drone</h3>
          </div>
          <a class="btn btn--primary btn--sm" href="#contact" data-finder-quote-all>
            Request Official Quote for Recommended (${recs.length})
          </a>
        </div>

        <div class="finder-questions">
          <div class="finder-q">
            <label for="finder-force">1. Which Force or Agency?</label>
            <select class="form-input" id="finder-force" data-finder-input="force">
              ${this.forces
                .map(
                  (f) =>
                    `<option value="${f.id}" ${f.id === this.finderState.force ? 'selected' : ''}>${f.name}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="finder-q">
            <label for="finder-mission">2. What Primary Mission?</label>
            <select class="form-input" id="finder-mission" data-finder-input="mission">
              <option value="surveillance" ${this.finderState.mission === 'surveillance' ? 'selected' : ''}>Surveillance &amp; Observation</option>
              <option value="scouting" ${this.finderState.mission === 'scouting' ? 'selected' : ''}>Small-Team / Discreet Scouting</option>
              <option value="logistics" ${this.finderState.mission === 'logistics' ? 'selected' : ''}>Logistics &amp; Supply Delivery</option>
              <option value="airspace" ${this.finderState.mission === 'airspace' ? 'selected' : ''}>Airspace Monitoring &amp; Protection</option>
              <option value="rd" ${this.finderState.mission === 'rd' ? 'selected' : ''}>Testing, Evaluation &amp; R&amp;D</option>
            </select>
          </div>

          <div class="finder-q">
            <label for="finder-domain">3. Operating Environment?</label>
            <select class="form-input" id="finder-domain" data-finder-input="domain">
              <option value="land" ${this.finderState.domain === 'land' ? 'selected' : ''}>Land</option>
              <option value="sea" ${this.finderState.domain === 'sea' ? 'selected' : ''}>Sea / Coastal</option>
              <option value="air" ${this.finderState.domain === 'air' ? 'selected' : ''}>Air / High-Altitude</option>
            </select>
          </div>
        </div>

        <div class="finder-results" aria-live="polite">
          ${recs
            .map(
              (d) => `
            <article class="force-drone-card">
              <div class="force-drone-card__head">
                <span class="tag">${d.navCategory}</span>
                <span class="force-drone-card__sub">${d.subtitle}</span>
              </div>
              <h4 class="force-drone-card__name">${d.name}</h4>
              <p class="force-drone-card__desc">${d.bestFor}.</p>
              <div class="force-drone-card__price">
                <strong>${d.priceRange}</strong>
                <span>${d.priceLabel || 'Starting range, per unit'}</span>
              </div>
              <div class="force-drone-card__actions">
                <button class="btn btn--outline btn--sm" type="button" data-finder-view360="${d.id}">View 360</button>
                <a class="btn btn--primary btn--sm" href="#contact" data-finder-quote-one="${d.id}">Request Quote</a>
              </div>
            </article>`
            )
            .join('')}
        </div>
      </div>
    `;

    this.finderRoot.querySelectorAll('[data-finder-input]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        this.finderState[sel.dataset.finderInput] = e.target.value;
        this.renderFinder();
      });
    });

    this.finderRoot.querySelector('[data-finder-quote-all]')?.addEventListener('click', () => {
      this.onRequestQuote?.(
        recs.map((d) => d.name),
        forceName
      );
    });

    this.finderRoot.querySelectorAll('[data-finder-quote-one]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = this.drones.find((item) => item.id === btn.dataset.finderQuoteOne);
        if (d) this.onRequestQuote?.([d.name], forceName);
      });
    });

    this.finderRoot.querySelectorAll('[data-finder-view360]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onView360?.(btn.dataset.finderView360);
      });
    });
  }
}
