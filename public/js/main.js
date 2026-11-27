/* ==========================================================================
   AGÊNCIA EB · INTERAÇÕES, PRE-LOADER SVG, PARALLAX & CAPTURA DE LEADS
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const preloader = document.getElementById('preloader');
  const header = document.getElementById('header');
  const menuToggle = document.getElementById('menu-toggle');
  const navMenu = document.getElementById('nav-menu');
  const floatingWa = document.getElementById('floating-whatsapp');
  const yearSpan = document.getElementById('current-year');

  if (yearSpan) {
    yearSpan.textContent = new Date().getFullYear();
  }

  // 1. Complete SVG Logo Animation Pre-loader
  if (preloader) {
    const dismissPreloader = () => {
      preloader.classList.add('is-leaving');
      document.body.classList.remove('is-loading');
      setTimeout(() => {
        preloader.hidden = true;
      }, 1050);
    };
    setTimeout(dismissPreloader, 2550);
  } else {
    document.body.classList.remove('is-loading');
  }

  // 2. Header Scroll Compact State + Subtle Parallax on Desktop
  const parallaxItems = document.querySelectorAll('[data-parallax]');
  const handleScroll = () => {
    const scrollY = window.scrollY;
    if (header) {
      if (scrollY > 24) {
        header.classList.add('scrolled');
      } else {
        header.classList.remove('scrolled');
      }
    }

    if (window.innerWidth >= 960 && parallaxItems.length > 0) {
      parallaxItems.forEach((el) => {
        const speed = parseFloat(el.getAttribute('data-parallax') || '0.04');
        const rect = el.getBoundingClientRect();
        const centerOffset = rect.top + rect.height / 2 - window.innerHeight / 2;
        if (rect.bottom > 0 && rect.top < window.innerHeight) {
          el.style.transform = `translate3d(0, ${(centerOffset * -speed).toFixed(1)}px, 0)`;
        }
      });
    }
  };
  window.addEventListener('scroll', handleScroll, { passive: true });
  handleScroll();

  // 3. Mouse-Tracking Radial Spotlight on Interactive Cards (Pilar 3 & 8)
  document.querySelectorAll('.interactive-surface').forEach((card) => {
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      card.style.setProperty('--mouse-x', `${x}px`);
      card.style.setProperty('--mouse-y', `${y}px`);
    });
  });

  // 4. Mobile Drawer Toggle
  if (menuToggle && navMenu) {
    menuToggle.addEventListener('click', () => {
      const isOpen = navMenu.classList.toggle('is-open');
      menuToggle.setAttribute('aria-expanded', String(isOpen));
    });

    navMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        navMenu.classList.remove('is-open');
        menuToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // 5. Staggered Scroll Reveal Observer
  const revealElements = document.querySelectorAll('.reveal');
  revealElements.forEach((el) => {
    const parent = el.parentElement;
    if (parent && (parent.classList.contains('audience-grid') || parent.classList.contains('reasons-grid') || parent.classList.contains('methodology-grid') || parent.classList.contains('service-list'))) {
      const siblings = Array.from(parent.children);
      const idx = siblings.indexOf(el);
      if (idx > 0) {
        el.style.transitionDelay = `${idx * 85}ms`;
      }
    }
  });

  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealElements.forEach((el) => revealObserver.observe(el));
  } else {
    revealElements.forEach((el) => el.classList.add('visible'));
  }

  // 6. Context-Aware Floating Button
  const heroActions = document.querySelector('.hero .actions');
  const contactSection = document.getElementById('contato');
  const footerSection = document.querySelector('.footer');
  let passedHero = false;
  let inBottomZone = false;

  const updateFloatingState = () => {
    if (!floatingWa) return;
    if (passedHero && !inBottomZone) {
      floatingWa.classList.add('is-visible');
    } else {
      floatingWa.classList.remove('is-visible');
    }
  };

  if ('IntersectionObserver' in window && heroActions) {
    const heroObs = new IntersectionObserver(
      ([entry]) => {
        passedHero = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        updateFloatingState();
      },
      { threshold: 0 }
    );
    heroObs.observe(heroActions);

    const bottomObs = new IntersectionObserver(
      (entries) => {
        inBottomZone = entries.some((e) => e.isIntersecting);
        updateFloatingState();
      },
      { threshold: 0.08 }
    );
    if (contactSection) bottomObs.observe(contactSection);
    if (footerSection) bottomObs.observe(footerSection);
  }

  // 7. Pre-select Segment when clicking Audience cards
  const segmentSelect = document.getElementById('lead-segment');
  const nameInput = document.getElementById('lead-name');

  document.querySelectorAll('[data-select-segment]').forEach((el) => {
    el.addEventListener('click', () => {
      const seg = el.getAttribute('data-select-segment');
      if (segmentSelect && seg) {
        segmentSelect.value = seg;
      }
      setTimeout(() => nameInput?.focus(), 450);
    });
  });

  // 8. Helper to format Brazilian phone for display
  function formatPhoneDisplay(rawDigits) {
    const digits = String(rawDigits || '').replace(/\D/g, '');
    const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
    if (local.length === 11) {
      return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
    }
    if (local.length === 10) {
      return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
    }
    return `(95) 8106-0221`;
  }

  // 9. Apply WhatsApp number to all Service links (#servicos) and direct CTAs
  let agencyWhatsapp = '559581060221';

  function updateAllWhatsAppLinks(waNumber) {
    const cleanNum = String(waNumber || '559581060221').replace(/\D/g, '') || '559581060221';
    const displayNum = formatPhoneDisplay(cleanNum);

    document.querySelectorAll('[data-whatsapp-service]').forEach((el) => {
      const serviceName = el.getAttribute('data-whatsapp-service') || 'Assessoria de Marketing';
      const customMsg = `Olá! Vim pelo site da Agência EB e gostaria de atendimento sobre ${serviceName}.`;
      el.setAttribute('href', `https://wa.me/${cleanNum}?text=${encodeURIComponent(customMsg)}`);
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    });

    document.querySelectorAll('.js-wa-number-display').forEach((badge) => {
      badge.textContent = displayNum;
    });

    const directBtn = document.getElementById('direct-whatsapp-btn');
    const footerWa = document.getElementById('footer-wa-link');
    const floatingBtn = document.getElementById('floating-whatsapp');
    const defaultUrl = `https://wa.me/${cleanNum}?text=${encodeURIComponent(
      'Olá! Vim pelo site da Agência EB e gostaria de conversar sobre o posicionamento da minha marca.'
    )}`;
    if (directBtn) directBtn.href = defaultUrl;
    if (footerWa) footerWa.href = defaultUrl;
    if (floatingBtn) {
      floatingBtn.href = defaultUrl;
      floatingBtn.setAttribute('target', '_blank');
      floatingBtn.setAttribute('rel', 'noopener noreferrer');
    }
  }

  updateAllWhatsAppLinks(agencyWhatsapp);

  fetch('/api/public/config')
    .then((r) => r.json())
    .then((data) => {
      if (data && data.agencyWhatsapp) {
        agencyWhatsapp = data.agencyWhatsapp;
        updateAllWhatsAppLinks(agencyWhatsapp);
      }
    })
    .catch(() => {});

  // 10. Phone Input Mask (Brazilian WhatsApp format)
  const phoneInput = document.getElementById('lead-phone');
  if (phoneInput) {
    phoneInput.addEventListener('input', (e) => {
      let digits = e.target.value.replace(/\D/g, '').slice(0, 11);
      if (digits.length > 6) {
        e.target.value = `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
      } else if (digits.length > 2) {
        e.target.value = `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
      } else if (digits.length > 0) {
        e.target.value = `(${digits}`;
      }
    });
  }

  // 11. Lead Capture Form Submission
  const leadForm = document.getElementById('lead-form');
  const formHeader = document.getElementById('form-card-header');
  const formFeedback = document.getElementById('form-feedback');
  const submitBtn = document.getElementById('lead-submit-btn');
  const submitText = document.getElementById('lead-submit-text');
  const successBox = document.getElementById('lead-success-box');
  const successWaShortcut = document.getElementById('success-wa-shortcut');
  const resetBtn = document.getElementById('lead-reset-btn');

  if (leadForm) {
    leadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (formFeedback) {
        formFeedback.hidden = true;
        formFeedback.className = 'form-feedback';
      }

      const payload = {
        name: document.getElementById('lead-name')?.value.trim(),
        phone: document.getElementById('lead-phone')?.value.trim(),
        email: document.getElementById('lead-email')?.value.trim(),
        segment: document.getElementById('lead-segment')?.value,
        company: document.getElementById('lead-company')?.value.trim(),
        service_interest: document.getElementById('lead-service')?.value,
        objective: document.getElementById('lead-objective')?.value.trim()
      };

      if (!payload.name || !payload.phone || !payload.email) {
        if (formFeedback) {
          formFeedback.textContent = 'Por favor, preencha seu nome, WhatsApp e e-mail.';
          formFeedback.classList.add('is-error');
          formFeedback.hidden = false;
        }
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      if (submitText) submitText.textContent = 'ENVIANDO SOLICITAÇÃO...';

      try {
        const response = await fetch('/api/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || 'Erro ao enviar solicitação.');
        }

        const waMsg = `Olá! Sou ${payload.name} (${payload.company || payload.segment}). Acabei de solicitar atendimento pelo site da Agência EB sobre ${payload.service_interest}.`;
        if (successWaShortcut) {
          successWaShortcut.href = `https://wa.me/${agencyWhatsapp}?text=${encodeURIComponent(waMsg)}`;
        }

        leadForm.hidden = true;
        if (formHeader) formHeader.hidden = true;
        if (successBox) successBox.hidden = false;
      } catch (err) {
        if (formFeedback) {
          formFeedback.textContent = err.message || 'Ocorreu um erro ao registrar seu contato.';
          formFeedback.classList.add('is-error');
          formFeedback.hidden = false;
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (submitText) submitText.textContent = 'SOLICITAR ATENDIMENTO';
      }
    });
  }

  if (resetBtn && leadForm && successBox) {
    resetBtn.addEventListener('click', () => {
      leadForm.reset();
      successBox.hidden = true;
      if (formHeader) formHeader.hidden = false;
      leadForm.hidden = false;
    });
  }
});
