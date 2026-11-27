/* ==========================================================================
   AGÊNCIA EB · SCRIPT DO FORMULÁRIO DE QUALIFICAÇÃO COMERCIAL
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('qualification-form');
  const formWrap = document.getElementById('form-card-content');
  const successState = document.getElementById('qualification-success');
  const submitBtn = document.getElementById('submit-btn');
  const submitText = document.getElementById('submit-text');
  const feedback = document.getElementById('form-feedback');
  const successWaBtn = document.getElementById('success-wa-btn');
  const phoneInput = document.getElementById('q-phone');

  // 1. Fetch Dynamic WhatsApp from Config
  let agencyWhatsapp = '559581060221';
  fetch('/api/public/config')
    .then((r) => r.json())
    .then((data) => {
      if (data && data.agencyWhatsapp) {
        agencyWhatsapp = data.agencyWhatsapp;
        const topbarWa = document.getElementById('topbar-wa-link');
        if (topbarWa) {
          topbarWa.href = `https://wa.me/${agencyWhatsapp}?text=${encodeURIComponent('Olá! Gostaria de conversar com a equipe da Agência EB.')}`;
        }
      }
    })
    .catch(() => {});

  // 2. Phone Mask (Brazilian format)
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

  // 3. Interactive Option Cards (Radio & Checkboxes)
  document.querySelectorAll('.option-card').forEach((card) => {
    const input = card.querySelector('input');
    if (!input) return;

    card.addEventListener('click', (e) => {
      // If clicking directly on input, let default behavior occur
      if (e.target !== input) {
        if (input.type === 'radio') {
          input.checked = true;
        } else if (input.type === 'checkbox') {
          input.checked = !input.checked;
        }
      }

      // Sync active classes
      syncOptionCardStates();
    });
  });

  function syncOptionCardStates() {
    document.querySelectorAll('.option-card').forEach((card) => {
      const input = card.querySelector('input');
      if (input && input.checked) {
        card.classList.add('is-active');
      } else {
        card.classList.remove('is-active');
      }
    });
  }

  // Initial sync
  syncOptionCardStates();

  // 4. Form Submission
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();

      if (feedback) {
        feedback.hidden = true;
        feedback.className = 'form-feedback-banner';
      }

      // Collect services (checkboxes)
      const selectedServices = Array.from(
        form.querySelectorAll('input[name="services"]:checked')
      ).map((cb) => cb.value);

      // Collect radios
      const selectedGoal = form.querySelector('input[name="main_goal"]:checked')?.value || '';
      const selectedMarketing = form.querySelector('input[name="current_marketing"]:checked')?.value || '';
      const selectedTimeline = form.querySelector('input[name="start_timeline"]:checked')?.value || '';
      const selectedBudget = form.querySelector('input[name="budget_range"]:checked')?.value || '';

      const payload = {
        name: document.getElementById('q-name')?.value.trim(),
        company: document.getElementById('q-company')?.value.trim(),
        segment: document.getElementById('q-segment')?.value.trim(),
        phone: document.getElementById('q-phone')?.value.trim(),
        email: document.getElementById('q-email')?.value.trim(),
        instagram: document.getElementById('q-instagram')?.value.trim(),
        services: selectedServices,
        objective: selectedGoal,
        currentMarketing: selectedMarketing,
        startTimeline: selectedTimeline,
        budgetRange: selectedBudget,
        additionalNotes: document.getElementById('q-notes')?.value.trim()
      };

      // Validations
      if (!payload.name || !payload.company || !payload.segment || !payload.phone || !payload.email) {
        if (feedback) {
          feedback.textContent = 'Por favor, preencha todos os campos obrigatórios da Seção 1 (Nome, Empresa, Segmento, WhatsApp e E-mail).';
          feedback.classList.add('is-error');
          feedback.hidden = false;
          feedback.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }

      if (selectedServices.length === 0) {
        if (feedback) {
          feedback.textContent = 'Por favor, selecione ao menos uma opção em "Quais serviços você procura?".';
          feedback.classList.add('is-error');
          feedback.hidden = false;
          feedback.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
      }

      // Loading state
      if (submitBtn) submitBtn.disabled = true;
      if (submitText) submitText.textContent = 'ENVIANDO INFORMAÇÕES...';

      try {
        const response = await fetch('/api/leads/qualification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Erro ao processar formulário de atendimento.');
        }

        // WhatsApp direct shortcut
        if (successWaBtn) {
          if (data.directAgencyWaUrl) {
            successWaBtn.href = data.directAgencyWaUrl;
          } else {
            const defaultMsg = encodeURIComponent(
              `Olá, Emilly! Enviei o formulário de atendimento da marca ${payload.company}. Gostaria de dar seguimento ao contato.`
            );
            successWaBtn.href = `https://wa.me/${agencyWhatsapp}?text=${defaultMsg}`;
          }
        }

        // Show Success View
        if (formWrap) formWrap.hidden = true;
        if (successState) {
          successState.hidden = false;
          window.scrollTo({ top: 120, behavior: 'smooth' });
        }
      } catch (err) {
        if (feedback) {
          feedback.textContent = err.message || 'Ocorreu um erro ao enviar suas respostas. Tente novamente.';
          feedback.classList.add('is-error');
          feedback.hidden = false;
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (submitText) submitText.textContent = 'ENVIAR SOLICITAÇÃO';
      }
    });
  }
});
