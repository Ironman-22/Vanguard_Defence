/**
 * Official Enquiry Form Validation & Submission Handler
 * Strictly rejects free/consumer email providers and enforces B2G verification attestation.
 */

const BLOCKED_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'ymail.com',
  'rocketmail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'pm.me',
  'gmx.com',
  'gmx.net',
  'mail.com',
  'zoho.com',
  'yandex.com',
  'yandex.ru',
  'rediffmail.com',
  'tutanota.com',
  'tuta.io',
  'fastmail.com',
  'inbox.com',
]);

const BLOCKED_DOMAIN_PREFIXES = ['yahoo.', 'hotmail.', 'outlook.', 'live.', 'yandex.'];

function isConsumerEmailDomain(email) {
  const parts = String(email || '').trim().toLowerCase().split('@');
  if (parts.length !== 2) return false;
  const domain = parts[1];
  if (BLOCKED_EMAIL_DOMAINS.has(domain)) return true;
  return BLOCKED_DOMAIN_PREFIXES.some((prefix) => domain.startsWith(prefix));
}

export function initOfficialForm() {
  const form = document.getElementById('official-enquiry-form');
  const confirmation = document.getElementById('form-confirmation');
  const confirmationMeta = document.getElementById('confirmation-meta');
  const resetBtn = document.getElementById('form-reset-btn');
  const requirementInput = document.getElementById('requirement');

  if (!form || !confirmation) return;

  const fields = {
    orgName: {
      el: document.getElementById('org-name'),
      err: document.getElementById('err-org-name'),
      validate: (v) => (v.trim().length >= 2 ? '' : 'Enter your official ministry, agency, or defence organization name.'),
    },
    department: {
      el: document.getElementById('department'),
      err: document.getElementById('err-department'),
      validate: (v) => (v.trim().length >= 2 ? '' : 'Enter your department, command, or procurement unit.'),
    },
    officialEmail: {
      el: document.getElementById('official-email'),
      err: document.getElementById('err-official-email'),
      validate: (v) => {
        const val = v.trim();
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
        if (!emailRegex.test(val)) {
          return 'Enter a valid institutional email address.';
        }
        if (isConsumerEmailDomain(val)) {
          return 'Free or consumer email domains (such as Gmail, Yahoo, or Outlook) are not permitted. Use an official government or institutional email.';
        }
        return '';
      },
    },
    phone: {
      el: document.getElementById('phone'),
      err: document.getElementById('err-phone'),
      validate: (v) => {
        const digits = v.replace(/\D/g, '');
        if (digits.length < 7 || !/^[+\d\s().-]+$/.test(v.trim())) {
          return 'Enter a valid official telephone number (at least 7 digits).';
        }
        return '';
      },
    },
    designation: {
      el: document.getElementById('designation'),
      err: document.getElementById('err-designation'),
      validate: (v) => (v.trim().length >= 2 ? '' : 'Enter your official rank, title, or procurement designation.'),
    },
    requirement: {
      el: requirementInput,
      err: document.getElementById('err-requirement'),
      validate: (v) => (v.trim().length >= 20 ? '' : 'Provide at least 20 characters describing your general mission or platform requirement.'),
    },
  };

  const confirmCheckbox = document.getElementById('authorized-confirm');
  const confirmErr = document.getElementById('err-authorized-confirm');

  function setError(el, errEl, message) {
    if (errEl) errEl.textContent = message;
    if (el) el.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function validateField(key) {
    const f = fields[key];
    if (!f || !f.el) return true;
    const msg = f.validate(f.el.value);
    setError(f.el, f.err, msg);
    return !msg;
  }

  function validateCheckbox() {
    if (!confirmCheckbox) return true;
    const msg = confirmCheckbox.checked
      ? ''
      : 'You must confirm representation of an authorized defence or government entity.';
    setError(confirmCheckbox, confirmErr, msg);
    return !msg;
  }

  // Real-time blur & input clearance validation
  Object.keys(fields).forEach((key) => {
    const f = fields[key];
    f.el?.addEventListener('blur', () => validateField(key));
    f.el?.addEventListener('input', () => {
      if (f.el.getAttribute('aria-invalid') === 'true') {
        validateField(key);
      }
    });
  });

  confirmCheckbox?.addEventListener('change', validateCheckbox);

  // Public helper to pre-tag one or multiple selected platforms into the enquiry form
  window.addEventListener('vanguard:discuss-platform', (e) => {
    const names = Array.isArray(e.detail?.platforms)
      ? e.detail.platforms
      : e.detail?.platform
      ? [e.detail.platform]
      : [];
    if (names.length === 0) return;

    if (confirmation.classList.contains('is-visible')) {
      confirmation.classList.remove('is-visible');
      form.hidden = false;
    }

    if (requirementInput) {
      const forceNote = e.detail?.force ? `Force / Agency context: ${e.detail.force}.\n` : '';
      const header = `Selected platform(s) for official quote: ${names.join(', ')}.\n${forceNote}`;
      const existing = requirementInput.value.trim();
      if (!existing || existing.startsWith('Selected platform(s) for official quote:')) {
        requirementInput.value = `${header}Operational requirement summary: `;
      } else if (!names.every((n) => existing.includes(n))) {
        requirementInput.value = `${header}${existing}`;
      }
      setTimeout(() => document.getElementById('org-name')?.focus(), 420);
    }
  });

  // "Discuss With Our Team" buttons in Drone Portfolio pre-tag the requirement context
  document.querySelectorAll('[data-discuss-platform]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const platform = btn.getAttribute('data-discuss-platform');
      window.dispatchEvent(new CustomEvent('vanguard:discuss-platform', { detail: { platform } }));
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    let firstInvalid = null;

    Object.keys(fields).forEach((key) => {
      const ok = validateField(key);
      if (!ok && !firstInvalid) {
        firstInvalid = fields[key].el;
      }
    });

    const boxOk = validateCheckbox();
    if (!boxOk && !firstInvalid) {
      firstInvalid = confirmCheckbox;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    // Generate non-sensitive local tracking reference for verified screening
    const refId = `VGD-${new Date().getFullYear()}-${String(Math.floor(100000 + Math.random() * 900000))}`;
    if (confirmationMeta) {
      confirmationMeta.textContent = `Reference: ${refId} · Organization: ${fields.orgName.el.value.trim()} · Domain: ${fields.officialEmail.el.value.trim().split('@')[1]}`;
    }

    form.hidden = true;
    confirmation.classList.add('is-visible');
    confirmation.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  resetBtn?.addEventListener('click', () => {
    form.reset();
    Object.keys(fields).forEach((key) => setError(fields[key].el, fields[key].err, ''));
    setError(confirmCheckbox, confirmErr, '');
    confirmation.classList.remove('is-visible');
    form.hidden = false;
    fields.orgName.el?.focus();
  });
}
