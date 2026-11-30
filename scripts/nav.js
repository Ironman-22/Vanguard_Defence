/**
 * Stage 2: Navigation Mega Menu (Products) & Dropdown (Who We Serve) + Mobile Drawer Accordions
 * Supports mouse, click, and full keyboard navigation (Enter, Space, ArrowDown/Up, Escape).
 */

const CATEGORY_ORDER = [
  'ISR',
  'Tactical',
  'Strike',
  'Bio-Inspired',
  'Logistics',
  'Maritime',
  'Counter-Drone',
];

export function initMegaNav(drones, forces, { onSelectDrone, onSelectForce } = {}) {
  const productsMenu = document.getElementById('nav-products-menu');
  const serveMenu = document.getElementById('nav-serve-menu');
  const mobileProductsList = document.getElementById('mobile-products-list');
  const mobileServeList = document.getElementById('mobile-serve-list');

  // 1. Populate Desktop Products Mega Menu grouped by category
  if (productsMenu) {
    const grouped = CATEGORY_ORDER.map((cat) => ({
      cat,
      items: (drones || []).filter((d) => d.navCategory === cat),
    })).filter((g) => g.items.length > 0);

    productsMenu.innerHTML = `
      <div class="mega-menu__grid">
        ${grouped
          .map(
            (g) => `
          <div class="mega-group">
            <span class="mega-group__title">${g.cat}</span>
            <ul class="mega-group__list">
              ${g.items
                .map(
                  (d) => `
                <li>
                  <button class="mega-item" type="button" data-nav-drone="${d.id}">
                    <span class="mega-item__name">${d.name}</span>
                    <span class="mega-item__sub">${d.subtitle} · ${d.priceRange}</span>
                  </button>
                </li>`
                )
                .join('')}
            </ul>
          </div>`
          )
          .join('')}
      </div>
      <div class="mega-menu__footer">
        <span>Click any platform to inspect its interactive 360° view.</span>
        <a href="#compare-advisor" class="mega-menu__all" data-nav-close>Compare &amp; Find My Drone →</a>
      </div>
    `;
  }

  // 2. Populate Desktop Who We Serve Dropdown
  if (serveMenu) {
    serveMenu.innerHTML = `
      <ul class="dropdown-list">
        ${(forces || [])
          .map(
            (f) => `
          <li>
            <button class="dropdown-item" type="button" data-nav-force="${f.id}">
              <strong>${f.name}</strong>
              <span>${f.needsSummary}</span>
            </button>
          </li>`
          )
          .join('')}
      </ul>
    `;
  }

  // 3. Populate Mobile Accordion Submenus
  if (mobileProductsList) {
    mobileProductsList.innerHTML = (drones || [])
      .map(
        (d) => `
      <li>
        <button class="mobile-sublink" type="button" data-nav-drone="${d.id}" data-drawer-link>
          <span>${d.name}</span>
          <small>${d.navCategory}</small>
        </button>
      </li>`
      )
      .join('');
  }

  if (mobileServeList) {
    mobileServeList.innerHTML = (forces || [])
      .map(
        (f) => `
      <li>
        <button class="mobile-sublink" type="button" data-nav-force="${f.id}" data-drawer-link>
          <span>${f.name}</span>
          <small>View Systems</small>
        </button>
      </li>`
      )
      .join('');
  }

  // 4. Dropdown Open/Close + Keyboard Management
  const dropdownWraps = Array.from(document.querySelectorAll('[data-nav-dropdown]'));
  let closeTimer = null;

  function closeAll(restoreFocusTrigger = null) {
    dropdownWraps.forEach((wrap) => {
      const btn = wrap.querySelector('[data-dropdown-trigger]');
      const panel = wrap.querySelector('[data-dropdown-panel]');
      wrap.classList.remove('is-open');
      btn?.setAttribute('aria-expanded', 'false');
      if (panel) panel.hidden = true;
    });
    restoreFocusTrigger?.focus();
  }

  function openWrap(wrap) {
    closeAll();
    const btn = wrap.querySelector('[data-dropdown-trigger]');
    const panel = wrap.querySelector('[data-dropdown-panel]');
    wrap.classList.add('is-open');
    btn?.setAttribute('aria-expanded', 'true');
    if (panel) panel.hidden = false;
  }

  dropdownWraps.forEach((wrap) => {
    const trigger = wrap.querySelector('[data-dropdown-trigger]');
    const panel = wrap.querySelector('[data-dropdown-panel]');
    if (!trigger || !panel) return;

    let lastHoverOpenAt = 0;

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const justHovered = performance.now() - lastHoverOpenAt < 400;
      if (wrap.classList.contains('is-open') && !justHovered) {
        closeAll();
      } else {
        openWrap(wrap);
      }
    });

    wrap.addEventListener('mouseenter', () => {
      clearTimeout(closeTimer);
      if (!wrap.classList.contains('is-open')) {
        lastHoverOpenAt = performance.now();
        openWrap(wrap);
      }
    });

    wrap.addEventListener('mouseleave', () => {
      closeTimer = setTimeout(() => closeAll(), 140);
    });

    // Keyboard navigation on trigger & inside panel
    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        openWrap(wrap);
        panel.querySelector('button, a')?.focus();
      } else if (e.key === 'Escape') {
        closeAll(trigger);
      }
    });

    panel.addEventListener('keydown', (e) => {
      const focusables = Array.from(panel.querySelectorAll('button, a'));
      const curIdx = focusables.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAll(trigger);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusables[(curIdx + 1) % focusables.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusables[(curIdx - 1 + focusables.length) % focusables.length]?.focus();
      }
    });
  });

  // Mobile accordions inside drawer
  document.querySelectorAll('[data-accordion-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('aria-controls');
      const panel = targetId ? document.getElementById(targetId) : null;
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!expanded));
      if (panel) panel.hidden = expanded;
    });
  });

  // Global outside click + item click delegation
  document.addEventListener('click', (e) => {
    const droneBtn = e.target.closest('[data-nav-drone]');
    if (droneBtn) {
      const id = droneBtn.getAttribute('data-nav-drone');
      closeAll();
      onSelectDrone?.(id);
      return;
    }

    const forceBtn = e.target.closest('[data-nav-force]');
    if (forceBtn) {
      const id = forceBtn.getAttribute('data-nav-force');
      closeAll();
      onSelectForce?.(id);
      return;
    }

    if (e.target.closest('[data-nav-close]')) {
      closeAll();
      return;
    }

    if (!e.target.closest('[data-nav-dropdown]')) {
      closeAll();
    }
  });
}
