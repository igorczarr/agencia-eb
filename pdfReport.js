const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateFull(date) {
  if (!date) return '—';
  try {
    const d = new Date(date);
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  } catch (e) {
    return String(date);
  }
}

function formatDateTime(date) {
  if (!date) return '—';
  try {
    const d = new Date(date);
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return String(date);
  }
}

function getBase64Logo() {
  try {
    const logoPath = path.join(__dirname, 'img', 'logo-eb.png');
    if (fs.existsSync(logoPath)) {
      const data = fs.readFileSync(logoPath);
      return `data:image/png;base64,${data.toString('base64')}`;
    }
  } catch (e) {}
  return '/img/logo-eb.png';
}

const ALL_SERVICES_OPTIONS = [
  'Consultoria e estratégia de marketing',
  'Posicionamento e planejamento de comunicação',
  'Identidade visual e design gráfico',
  'Gestão de redes sociais e produção de conteúdo',
  'Fotografia e produção audiovisual',
  'Gestão de tráfego pago',
  'Cobertura de eventos',
  'Ainda preciso de orientação para identificar a melhor solução.'
];

function parseLeadServices(lead) {
  if (!lead) return [];
  if (Array.isArray(lead.services) && lead.services.length > 0) {
    return lead.services;
  }
  if (typeof lead.services === 'string' && lead.services.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(lead.services);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {}
  }
  if (lead.service_interest) {
    return lead.service_interest.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

/**
 * Constrói o PDF de Respostas do Formulário de um Cliente Específico:
 * - Página 01: Capa Executiva com Nome do Cliente e Marca
 * - Página 02: Contracapa com Índice e Sumário do Formulário
 * - Página 03: Respostas às Perguntas Feitas no Formulário de Atendimento
 */
function buildClientFormPdfHtml(lead, admin = {}) {
  const logoSrc = getBase64Logo();
  const clientName = lead.name || 'Cliente não identificado';
  const companyName = lead.company || lead.segment || 'Marca / Empresa';
  const segmentName = lead.segment || 'Não informado';
  const protocolId = `EB-${new Date(lead.created_at || Date.now()).getFullYear()}-${String(lead.id || 1).padStart(4, '0')}`;
  const submissionDateFull = formatDateFull(lead.created_at || new Date());
  const submissionDateTime = formatDateTime(lead.created_at || new Date());

  const classification = lead.classification || 'Em avaliação';
  const nextAction = lead.next_action || 'Conversa de diagnóstico';
  const selectedServices = parseLeadServices(lead);

  // Render services checklist showing selected answers clearly
  const servicesChecklistHtml = ALL_SERVICES_OPTIONS.map((option) => {
    const isSelected = selectedServices.some(
      (sel) => sel.toLowerCase().trim() === option.toLowerCase().trim()
    );
    return `
      <div class="check-option ${isSelected ? 'is-selected' : 'is-unselected'}">
        <span class="check-box">${isSelected ? '✓' : ''}</span>
        <span class="check-text">${escapeHtml(option)}</span>
      </div>
    `;
  }).join('');

  // If custom service was captured outside standard list, append it
  const extraServices = selectedServices.filter(
    (sel) => !ALL_SERVICES_OPTIONS.some((opt) => opt.toLowerCase().trim() === sel.toLowerCase().trim())
  );
  const extraServicesHtml = extraServices
    .map(
      (extra) => `
      <div class="check-option is-selected">
        <span class="check-box">✓</span>
        <span class="check-text">${escapeHtml(extra)}</span>
      </div>
    `
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Formulário de Atendimento — ${escapeHtml(clientName)} · Agência EB</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;0,600;1,400&family=Montserrat:wght@300;400;500;600;700&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />

  <style>
    :root {
      --espresso: #352019;
      --espresso-deep: #23140F;
      --obsidian: #111010;
      --champagne: #D4B996;
      --champagne-soft: #F6EBDA;
      --offwhite: #F7F5F2;
      --purewhite: #FFFFFF;
      --border-subtle: rgba(53, 32, 25, 0.14);
      --border-gold: rgba(212, 185, 150, 0.35);
      --text-dark: #111010;
      --text-muted: rgba(17, 16, 16, 0.62);
    }

    @page {
      size: A4 portrait;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, sans-serif;
      color: var(--text-dark);
      background-color: #1C1A19;
      -webkit-font-smoothing: antialiased;
    }

    /* Screen wrapper for preview mode */
    .document-canvas {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 32px;
      padding: 36px 16px 64px;
    }

    /* Exact A4 Page Container */
    .pdf-page {
      width: 210mm;
      height: 297mm;
      position: relative;
      overflow: hidden;
      background-color: var(--purewhite);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
      page-break-after: always;
      break-after: page;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .pdf-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }

    @media print {
      html, body {
        background-color: #FFFFFF;
      }
      .document-canvas {
        display: block;
        padding: 0;
      }
      .pdf-page {
        box-shadow: none;
        margin: 0;
        width: 210mm;
        height: 297mm;
      }
    }

    /* ======================================================================
       PÁGINA 01: CAPA EXECUTIVA (OBSIDIAN & ESPRESSO QUIET LUXURY)
       ====================================================================== */
    .page-cover {
      background-color: var(--obsidian);
      color: var(--offwhite);
      padding: 16mm;
    }

    .cover-frame {
      width: 100%;
      height: 100%;
      border: 1px solid var(--border-gold);
      padding: 16mm 16mm 14mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      position: relative;
      background:
        radial-gradient(circle at 85% 15%, rgba(53, 32, 25, 0.55) 0%, rgba(17, 16, 16, 0) 55%),
        radial-gradient(circle at 15% 85%, rgba(212, 185, 150, 0.08) 0%, rgba(17, 16, 16, 0) 50%),
        var(--obsidian);
    }

    /* Corner architectural accents */
    .cover-frame::before,
    .cover-frame::after {
      content: "";
      position: absolute;
      width: 18px;
      height: 18px;
      border-color: var(--champagne);
      border-style: solid;
    }

    .cover-frame::before {
      top: -1px;
      left: -1px;
      border-width: 2px 0 0 2px;
    }

    .cover-frame::after {
      bottom: -1px;
      right: -1px;
      border-width: 0 2px 2px 0;
    }

    .cover-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid rgba(212, 185, 150, 0.2);
      padding-bottom: 10mm;
    }

    .cover-brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .cover-logo {
      height: 54px;
      width: auto;
      filter: brightness(0) invert(1);
    }

    .cover-brand-title b {
      display: block;
      font-family: 'Poppins', sans-serif;
      font-size: 12px;
      letter-spacing: 0.26em;
      color: #FFFFFF;
      font-weight: 600;
    }

    .cover-brand-title small {
      display: block;
      font-size: 9px;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--champagne);
      margin-top: 3px;
    }

    .cover-protocol-tag {
      text-align: right;
    }

    .cover-protocol-tag span {
      display: block;
      font-size: 8px;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: rgba(246, 235, 218, 0.55);
    }

    .cover-protocol-tag strong {
      display: block;
      font-family: 'Poppins', sans-serif;
      font-size: 11px;
      letter-spacing: 0.14em;
      color: var(--champagne);
      margin-top: 2px;
    }

    .cover-center {
      margin: auto 0;
      padding: 12mm 0;
    }

    .cover-eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      font-family: 'Poppins', sans-serif;
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 0.28em;
      text-transform: uppercase;
      color: var(--champagne);
      margin-bottom: 8mm;
    }

    .cover-eyebrow::before {
      content: "";
      display: inline-block;
      width: 32px;
      height: 1px;
      background-color: var(--champagne);
    }

    .cover-doc-type {
      font-family: 'Lora', Georgia, serif;
      font-size: 15px;
      font-weight: 400;
      font-style: italic;
      color: rgba(247, 245, 242, 0.78);
      margin: 0 0 4mm;
    }

    .cover-client-name {
      font-family: 'Lora', Georgia, serif;
      font-size: 38px;
      font-weight: 500;
      line-height: 1.15;
      color: #FFFFFF;
      letter-spacing: -0.02em;
      margin: 0 0 5mm;
      word-break: break-word;
    }

    .cover-company-box {
      display: inline-block;
      background-color: rgba(53, 32, 25, 0.65);
      border-left: 3px solid var(--champagne);
      padding: 4mm 6mm;
      margin-top: 2mm;
    }

    .cover-company-label {
      display: block;
      font-size: 8px;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: var(--champagne);
      margin-bottom: 3px;
    }

    .cover-company-name {
      font-family: 'Montserrat', sans-serif;
      font-size: 15px;
      font-weight: 600;
      color: var(--champagne-soft);
      letter-spacing: 0.03em;
    }

    .cover-bottom {
      border-top: 1px solid rgba(212, 185, 150, 0.22);
      padding-top: 8mm;
    }

    .cover-meta-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 8mm;
    }

    .cover-meta-item span {
      display: block;
      font-size: 8px;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: rgba(247, 245, 242, 0.5);
      margin-bottom: 4px;
    }

    .cover-meta-item strong {
      display: block;
      font-size: 11px;
      font-weight: 600;
      color: #FFFFFF;
      letter-spacing: 0.02em;
    }

    .cover-footer-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 8.5px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(246, 235, 218, 0.55);
    }

    /* ======================================================================
       PÁGINA 02: CONTRACAPA COM ÍNDICE (EDITORIAL OFF-WHITE & ESPRESSO)
       ====================================================================== */
    .page-inside-cover {
      background-color: var(--offwhite);
      color: var(--obsidian);
      padding: 16mm;
    }

    .inside-frame {
      width: 100%;
      height: 100%;
      border: 1px solid var(--border-subtle);
      background-color: var(--purewhite);
      padding: 15mm 16mm 13mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .running-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 5mm;
      border-bottom: 1.5px solid var(--espresso);
    }

    .running-header-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .running-header-left span.brand-pill {
      background-color: var(--espresso);
      color: var(--champagne-soft);
      font-family: 'Poppins', sans-serif;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.18em;
      padding: 3px 8px;
      text-transform: uppercase;
    }

    .running-header-left span.doc-sub {
      font-size: 9px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--text-muted);
      font-weight: 600;
    }

    .running-header-right {
      font-family: 'Poppins', sans-serif;
      font-size: 9px;
      letter-spacing: 0.12em;
      color: var(--espresso);
      font-weight: 600;
    }

    .toc-intro-block {
      margin-top: 8mm;
      margin-bottom: 8mm;
      padding: 6mm 7mm;
      background-color: var(--offwhite);
      border-left: 3px solid var(--espresso);
    }

    .toc-intro-block h2 {
      font-family: 'Lora', Georgia, serif;
      font-size: 22px;
      font-weight: 500;
      color: var(--obsidian);
      margin: 0 0 3mm;
      letter-spacing: -0.01em;
    }

    .toc-intro-block p {
      margin: 0;
      font-size: 10.5px;
      line-height: 1.65;
      color: rgba(17, 16, 16, 0.78);
    }

    /* Table of Contents (Índice) */
    .toc-section {
      margin-bottom: 8mm;
    }

    .toc-heading {
      font-family: 'Poppins', sans-serif;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      color: var(--espresso);
      margin: 0 0 5mm;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .toc-heading::after {
      content: "";
      flex: 1;
      height: 1px;
      background-color: var(--border-subtle);
    }

    .toc-list {
      display: flex;
      flex-direction: column;
      gap: 4.5mm;
    }

    .toc-item {
      display: flex;
      flex-direction: column;
      gap: 1.5mm;
    }

    .toc-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }

    .toc-num {
      font-family: 'Poppins', sans-serif;
      font-size: 11px;
      font-weight: 700;
      color: var(--espresso);
      min-width: 24px;
    }

    .toc-title {
      font-family: 'Lora', Georgia, serif;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--obsidian);
    }

    .toc-dots {
      flex: 1;
      border-bottom: 1px dotted rgba(53, 32, 25, 0.35);
      margin: 0 6px;
      position: relative;
      top: -3px;
    }

    .toc-page {
      font-family: 'Poppins', sans-serif;
      font-size: 10.5px;
      font-weight: 700;
      color: var(--espresso);
      letter-spacing: 0.08em;
    }

    .toc-desc {
      padding-left: 32px;
      font-size: 9.5px;
      color: var(--text-muted);
      line-height: 1.45;
    }

    /* Ficha Técnica do Cliente na Contracapa */
    .client-summary-box {
      border: 1px solid var(--border-subtle);
      background-color: #FCFBF9;
      padding: 5.5mm 6.5mm;
      margin-top: auto;
      margin-bottom: 6mm;
    }

    .summary-box-title {
      font-family: 'Poppins', sans-serif;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--espresso);
      margin-bottom: 4mm;
      border-bottom: 1px solid var(--border-subtle);
      padding-bottom: 2mm;
    }

    .summary-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3.5mm 8mm;
    }

    .summary-cell span {
      display: block;
      font-size: 8px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--text-muted);
      margin-bottom: 2px;
    }

    .summary-cell strong {
      display: block;
      font-size: 10.5px;
      color: var(--obsidian);
      font-weight: 600;
    }

    .running-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 4mm;
      border-top: 1px solid var(--border-subtle);
      font-size: 8px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .page-indicator {
      font-family: 'Poppins', sans-serif;
      font-weight: 700;
      color: var(--espresso);
    }

    /* ======================================================================
       PÁGINA 03: RESPOSTAS ÀS PERGUNTAS DO FORMULÁRIO
       ====================================================================== */
    .page-responses {
      background-color: var(--purewhite);
      color: var(--obsidian);
      padding: 13mm 15mm 12mm;
    }

    .responses-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4.5mm;
      margin-top: 4mm;
    }

    .client-banner-strip {
      background-color: var(--obsidian);
      color: var(--offwhite);
      padding: 3.2mm 4.5mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      border-left: 4px solid var(--champagne);
    }

    .client-banner-strip h2 {
      margin: 0;
      font-family: 'Lora', Georgia, serif;
      font-size: 13px;
      font-weight: 500;
      color: #FFFFFF;
    }

    .client-banner-strip span {
      font-size: 8.5px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--champagne);
      font-weight: 600;
      white-space: nowrap;
      flex-shrink: 0;
    }

    /* Question Section Block */
    .q-section {
      border: 1px solid var(--border-subtle);
      background-color: var(--purewhite);
    }

    .q-section-header {
      background-color: var(--offwhite);
      padding: 2.5mm 4.5mm;
      border-bottom: 1px solid var(--border-subtle);
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .q-sec-num {
      background-color: var(--espresso);
      color: var(--champagne-soft);
      font-family: 'Poppins', sans-serif;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.1em;
      padding: 2px 6px;
    }

    .q-sec-title {
      font-family: 'Lora', Georgia, serif;
      font-size: 12px;
      font-weight: 600;
      color: var(--obsidian);
      margin: 0;
    }

    .q-section-body {
      padding: 3.5mm 4.5mm;
    }

    /* Q&A Grid for Section 1 */
    .qa-grid-3 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2.2mm 5mm;
    }

    .qa-grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3mm 5mm;
    }

    .qa-item {
      display: flex;
      flex-direction: column;
      gap: 1mm;
    }

    .qa-question {
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--text-muted);
    }

    .qa-answer {
      font-size: 10px;
      font-weight: 600;
      color: var(--obsidian);
      background-color: #FAF9F7;
      border-left: 2.5px solid var(--espresso);
      padding: 2mm 3mm;
      line-height: 1.4;
      word-break: break-word;
    }

    .qa-answer.highlight-gold {
      background-color: #FEFDFB;
      border-left-color: #B8860B;
      color: var(--espresso);
    }

    /* Services Checklist in Section 2 */
    .services-checklist-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2mm 4mm;
      margin-top: 2mm;
      margin-bottom: 3.5mm;
    }

    .check-option {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 1.8mm 2.8mm;
      border: 1px solid rgba(53, 32, 25, 0.1);
      font-size: 9px;
      line-height: 1.3;
    }

    .check-option.is-selected {
      background-color: #FBF7F0;
      border-color: var(--espresso);
      font-weight: 600;
      color: var(--espresso);
    }

    .check-option.is-unselected {
      background-color: #FAFAFA;
      color: rgba(17, 16, 16, 0.42);
    }

    .check-box {
      width: 13px;
      height: 13px;
      border: 1px solid rgba(53, 32, 25, 0.3);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 9px;
      font-weight: 700;
      flex-shrink: 0;
      background-color: #FFFFFF;
    }

    .check-option.is-selected .check-box {
      background-color: var(--espresso);
      border-color: var(--espresso);
      color: var(--champagne-soft);
    }

    /* Open response block (Section 4) */
    .qa-open-text {
      font-size: 9.8px;
      line-height: 1.55;
      color: var(--obsidian);
      background-color: #FAF9F7;
      border: 1px solid rgba(53, 32, 25, 0.1);
      border-left: 3px solid var(--champagne);
      padding: 3mm 4mm;
      margin-top: 1.5mm;
      min-height: 14mm;
    }

    /* Commercial Qualification Footer Box (Section 5) */
    .qualification-verdict-bar {
      background-color: var(--offwhite);
      border: 1px solid var(--border-subtle);
      border-left: 4px solid var(--espresso);
      padding: 3mm 4.5mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: auto;
    }

    .verdict-left span {
      display: block;
      font-size: 7.5px;
      font-family: 'Poppins', sans-serif;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--text-muted);
      font-weight: 600;
    }

    .verdict-left strong {
      font-family: 'Lora', Georgia, serif;
      font-size: 10.5px;
      color: var(--obsidian);
    }

    .verdict-badges {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .verdict-pill {
      background-color: var(--espresso);
      color: var(--champagne-soft);
      font-family: 'Poppins', sans-serif;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      padding: 4px 10px;
      white-space: nowrap;
    }

    .verdict-action {
      font-size: 9px;
      font-weight: 600;
      color: var(--espresso);
      background-color: #FFFFFF;
      border: 1px solid var(--border-subtle);
      padding: 3px 10px;
      white-space: nowrap;
    }
  </style>
</head>
<body>

  <div class="document-canvas">

    <!-- ====================================================================
         PÁGINA 01: CAPA COM O NOME DO CLIENTE
         ==================================================================== -->
    <section class="pdf-page page-cover">
      <div class="cover-frame">

        <header class="cover-top">
          <div class="cover-brand">
            <img src="${logoSrc}" alt="Logo Agência EB" class="cover-logo" />
            <div class="cover-brand-title">
              <b>AGÊNCIA EB</b>
              <small>Assessoria de Marketing</small>
            </div>
          </div>

          <div class="cover-protocol-tag">
            <span>PROTOCOLO DE ATENDIMENTO</span>
            <strong>${escapeHtml(protocolId)}</strong>
          </div>
        </header>

        <div class="cover-center">
          <div class="cover-eyebrow">FORMULÁRIO DE QUALIFICAÇÃO COMERCIAL</div>
          <p class="cover-doc-type">Caderno de Respostas &amp; Diagnóstico de Marca</p>
          <h1 class="cover-client-name">${escapeHtml(clientName)}</h1>

          <div class="cover-company-box">
            <span class="cover-company-label">EMPRESA OU MARCA AVALIADA</span>
            <div class="cover-company-name">${escapeHtml(companyName)}</div>
          </div>
        </div>

        <footer class="cover-bottom">
          <div class="cover-meta-grid">
            <div class="cover-meta-item">
              <span>SEGMENTO DE ATUAÇÃO</span>
              <strong>${escapeHtml(segmentName)}</strong>
            </div>
            <div class="cover-meta-item">
              <span>DATA DO PREENCHIMENTO</span>
              <strong>${escapeHtml(submissionDateFull)}</strong>
            </div>
            <div class="cover-meta-item">
              <span>DIREÇÃO &amp; ANÁLISE</span>
              <strong>${escapeHtml(admin.name || 'Emilly Brito · Agência EB')}</strong>
            </div>
          </div>

          <div class="cover-footer-bar">
            <span>DOCUMENTO CONFIDENCIAL · AGÊNCIA EB</span>
            <span>PÁGINA 01 / 03</span>
          </div>
        </footer>

      </div>
    </section>

    <!-- ====================================================================
         PÁGINA 02: CONTRACAPA COM ÍNDICE
         ==================================================================== -->
    <section class="pdf-page page-inside-cover">
      <div class="inside-frame">

        <header class="running-header">
          <div class="running-header-left">
            <span class="brand-pill">AGÊNCIA EB</span>
            <span class="doc-sub">CONTRACAPA &amp; ÍNDICE DO FORMULÁRIO</span>
          </div>
          <div class="running-header-right">${escapeHtml(protocolId)}</div>
        </header>

        <div class="toc-intro-block">
          <h2>Vamos conhecer melhor a sua marca?</h2>
          <p>
            Cada negócio possui objetivos e necessidades diferentes. Este documento consolida na íntegra as respostas fornecidas por <strong>${escapeHtml(clientName)}</strong> (${escapeHtml(companyName)}) no formulário oficial de atendimento da Agência EB, permitindo identificar o momento da marca, o escopo de execução necessário e a viabilidade comercial do projeto.
          </p>
        </div>

        <div class="toc-section">
          <h3 class="toc-heading">ÍNDICE DO DOCUMENTO</h3>

          <div class="toc-list">
            <div class="toc-item">
              <div class="toc-row">
                <span class="toc-num">01.</span>
                <span class="toc-title">Capa Executiva &amp; Identificação do Cliente</span>
                <span class="toc-dots"></span>
                <span class="toc-page">PÁG. 01</span>
              </div>
              <div class="toc-desc">Identificação nominal do cliente, marca avaliada, protocolo e data de registro.</div>
            </div>

            <div class="toc-item">
              <div class="toc-row">
                <span class="toc-num">02.</span>
                <span class="toc-title">Contracapa, Apresentação &amp; Índice Estrutural</span>
                <span class="toc-dots"></span>
                <span class="toc-page">PÁG. 02</span>
              </div>
              <div class="toc-desc">Sumário executivo das seções do questionário e ficha catalográfica do atendimento.</div>
            </div>

            <div class="toc-item">
              <div class="toc-row">
                <span class="toc-num">03.</span>
                <span class="toc-title">Seção 1 — Informações de Contato</span>
                <span class="toc-dots"></span>
                <span class="toc-page">PÁG. 03</span>
              </div>
              <div class="toc-desc">Nome completo, empresa ou marca, segmento de atuação, WhatsApp com DDD, e-mail e Instagram/site.</div>
            </div>

            <div class="toc-item">
              <div class="toc-row">
                <span class="toc-num">04.</span>
                <span class="toc-title">Seção 2 — Sobre sua Necessidade</span>
                <span class="toc-dots"></span>
                <span class="toc-page">PÁG. 03</span>
              </div>
              <div class="toc-desc">Mapeamento dos serviços procurados, principal objetivo estratégico e estágio atual da comunicação.</div>
            </div>

            <div class="toc-item">
              <div class="toc-row">
                <span class="toc-num">05.</span>
                <span class="toc-title">Seção 3 — Viabilidade do Projeto</span>
                <span class="toc-dots"></span>
                <span class="toc-page">PÁG. 03</span>
              </div>
              <div class="toc-desc">Previsão de início do projeto e faixa de investimento considerada disponível pelo cliente.</div>
            </div>

            <div class="toc-item">
              <div class="toc-row">
                <span class="toc-num">06.</span>
                <span class="toc-title">Seção 4 — Informações Adicionais &amp; Parecer EB</span>
                <span class="toc-dots"></span>
                <span class="toc-page">PÁG. 03</span>
              </div>
              <div class="toc-desc">Observações específicas compartilhadas pelo cliente e síntese de classificação comercial.</div>
            </div>
          </div>
        </div>

        <div class="client-summary-box">
          <div class="summary-box-title">FICHA CATALOGRÁFICA DO REGISTRO</div>
          <div class="summary-grid">
            <div class="summary-cell">
              <span>NOME DO RESPONSÁVEL</span>
              <strong>${escapeHtml(clientName)}</strong>
            </div>
            <div class="summary-cell">
              <span>EMPRESA / MARCA</span>
              <strong>${escapeHtml(companyName)}</strong>
            </div>
            <div class="summary-cell">
              <span>WHATSAPP &amp; E-MAIL</span>
              <strong>${escapeHtml(lead.phone || '—')} · ${escapeHtml(lead.email || '—')}</strong>
            </div>
            <div class="summary-cell">
              <span>DATA &amp; HORA DE SUBMISSÃO</span>
              <strong>${escapeHtml(submissionDateTime)}</strong>
            </div>
            <div class="summary-cell">
              <span>CANAL DE ORIGEM</span>
              <strong>${escapeHtml(lead.source || 'Formulário de Qualificação Comercial')}</strong>
            </div>
            <div class="summary-cell">
              <span>ATENDIMENTO AGÊNCIA EB</span>
              <strong>+55 (95) 8106-0221 · Emilly Brito</strong>
            </div>
          </div>
        </div>

        <footer class="running-footer">
          <span>AGÊNCIA EB · ASSESSORIA DE MARKETING — CONTRACAPA &amp; ÍNDICE</span>
          <span class="page-indicator">PÁGINA 02 / 03</span>
        </footer>

      </div>
    </section>

    <!-- ====================================================================
         PÁGINA 03: RESPOSTAS ÀS PERGUNTAS FEITAS NO FORMULÁRIO
         ==================================================================== -->
    <section class="pdf-page page-responses">

      <header class="running-header">
        <div class="running-header-left">
          <span class="brand-pill">AGÊNCIA EB</span>
          <span class="doc-sub">RESPOSTAS DO FORMULÁRIO DE ATENDIMENTO</span>
        </div>
        <div class="running-header-right">${escapeHtml(protocolId)}</div>
      </header>

      <div class="responses-content">

        <div class="client-banner-strip">
          <h2>Respostas de ${escapeHtml(clientName)} — ${escapeHtml(companyName)}</h2>
          <span>Registrado em ${escapeHtml(submissionDateTime)}</span>
        </div>

        <!-- 1. INFORMAÇÕES DE CONTATO -->
        <div class="q-section">
          <div class="q-section-header">
            <span class="q-sec-num">01</span>
            <h3 class="q-sec-title">1. Informações de contato</h3>
          </div>
          <div class="q-section-body">
            <div class="qa-grid-3">
              <div class="qa-item">
                <span class="qa-question">Nome completo:</span>
                <div class="qa-answer">${escapeHtml(clientName)}</div>
              </div>
              <div class="qa-item">
                <span class="qa-question">Nome da empresa ou marca:</span>
                <div class="qa-answer">${escapeHtml(lead.company || 'Não informado')}</div>
              </div>
              <div class="qa-item">
                <span class="qa-question">Qual é o seu segmento de atuação?</span>
                <div class="qa-answer">${escapeHtml(segmentName)}</div>
              </div>
              <div class="qa-item">
                <span class="qa-question">WhatsApp para contato (com DDD):</span>
                <div class="qa-answer">${escapeHtml(lead.phone || 'Não informado')}</div>
              </div>
              <div class="qa-item">
                <span class="qa-question">E-mail para contato:</span>
                <div class="qa-answer">${escapeHtml(lead.email || 'Não informado')}</div>
              </div>
              <div class="qa-item">
                <span class="qa-question">Instagram ou site da empresa:</span>
                <div class="qa-answer">${escapeHtml(lead.instagram || 'Não informado (opcional)')}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 2. SOBRE SUA NECESSIDADE -->
        <div class="q-section">
          <div class="q-section-header">
            <span class="q-sec-num">02</span>
            <h3 class="q-sec-title">2. Sobre sua necessidade</h3>
          </div>
          <div class="q-section-body">
            <div class="qa-item">
              <span class="qa-question">Quais serviços você procura? (Opções assinaladas pelo cliente)</span>
              <div class="services-checklist-grid">
                ${servicesChecklistHtml}
                ${extraServicesHtml}
              </div>
            </div>

            <div class="qa-grid-2">
              <div class="qa-item">
                <span class="qa-question">Qual é o principal objetivo que deseja alcançar?</span>
                <div class="qa-answer">${escapeHtml(lead.objective || 'Não especificado')}</div>
              </div>
              <div class="qa-item">
                <span class="qa-question">Como está a comunicação e o marketing da sua empresa atualmente?</span>
                <div class="qa-answer">${escapeHtml(lead.current_marketing || 'Não especificado')}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 3. VIABILIDADE DO PROJETO -->
        <div class="q-section">
          <div class="q-section-header">
            <span class="q-sec-num">03</span>
            <h3 class="q-sec-title">3. Viabilidade do projeto</h3>
          </div>
          <div class="q-section-body">
            <div class="qa-grid-2">
              <div class="qa-item">
                <span class="qa-question">Quando pretende iniciar o projeto?</span>
                <div class="qa-answer">${escapeHtml(lead.start_timeline || 'A definir em reunião')}</div>
              </div>
              <div class="qa-item">
                <span class="qa-question">Qual faixa de investimento você considera disponível para este projeto?</span>
                <div class="qa-answer highlight-gold">${escapeHtml(lead.budget_range || 'Preciso conhecer as soluções e propostas antes de definir.')}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 4. INFORMAÇÕES ADICIONAIS -->
        <div class="q-section">
          <div class="q-section-header">
            <span class="q-sec-num">04</span>
            <h3 class="q-sec-title">4. Informações adicionais</h3>
          </div>
          <div class="q-section-body">
            <div class="qa-item">
              <span class="qa-question">Existe alguma necessidade específica, prazo ou informação importante que gostaria de compartilhar?</span>
              <div class="qa-open-text">
                ${escapeHtml(lead.additional_notes || lead.notes || 'Nenhuma observação adicional registrada pelo cliente neste campo.')}
              </div>
            </div>
          </div>
        </div>

        <!-- PARECER INTERNO EB -->
        <div class="qualification-verdict-bar">
          <div class="verdict-left">
            <span>SÍNTESE DE QUALIFICAÇÃO COMERCIAL · AGÊNCIA EB</span>
            <strong>Classificação automática baseada em necessidade, prazo e investimento</strong>
          </div>
          <div class="verdict-badges">
            <span class="verdict-pill">★ ${escapeHtml(classification)}</span>
            <span class="verdict-action">Próxima ação: ${escapeHtml(nextAction)}</span>
          </div>
        </div>

      </div>

      <footer class="running-footer">
        <span>AGÊNCIA EB · ASSESSORIA DE MARKETING — RESPOSTAS DO CLIENTE (${escapeHtml(clientName.toUpperCase())})</span>
        <span class="page-indicator">PÁGINA 03 / 03</span>
      </footer>

    </section>

  </div>

</body>
</html>`;
}

// Generate PDF binary using headless Chrome or Edge
function generatePdfFromUrl(targetUrl, outputPath) {
  return new Promise((resolve, reject) => {
    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
    const bin = fs.existsSync(chromePath) ? chromePath : edgePath;

    if (!fs.existsSync(bin)) {
      return reject(new Error('Navegador Chrome/Edge não localizado no servidor.'));
    }

    const args = [
      '--headless',
      '--disable-gpu',
      '--no-pdf-header-footer',
      `--print-to-pdf=${outputPath}`,
      targetUrl
    ];

    execFile(bin, args, (err) => {
      if (err) {
        return reject(err);
      }
      if (!fs.existsSync(outputPath)) {
        return reject(new Error('Arquivo PDF não foi gerado no disco.'));
      }
      resolve(outputPath);
    });
  });
}

module.exports = {
  buildClientFormPdfHtml,
  generatePdfFromUrl
};
