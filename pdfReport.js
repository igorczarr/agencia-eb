const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(date) {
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

function buildReportHtml(leads, admin = {}) {
  const logoSrc = getBase64Logo();
  const generationDate = new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const totalLeads = leads.length;
  const prioritarios = leads.filter((l) => l.classification === 'Prioritário').length;
  const emAvaliacao = leads.filter((l) => l.classification === 'Em avaliação' || !l.classification).length;
  const nutricao = leads.filter((l) => l.classification === 'Nutrição').length;

  const leadsCardsHtml = leads
    .map((lead, index) => {
      const classType = lead.classification || 'Em avaliação';
      const isPrioritario = classType === 'Prioritário';
      const isNutricao = classType === 'Nutrição';

      const borderAccent = isPrioritario ? '#B8860B' : isNutricao ? '#71717A' : '#352019';
      const classBg = isPrioritario ? '#FEF3C7' : isNutricao ? '#F4F4F5' : '#F6EBDA';
      const classColor = isPrioritario ? '#92400E' : isNutricao ? '#3F3F46' : '#352019';

      let servicesArray = [];
      if (Array.isArray(lead.services)) {
        servicesArray = lead.services;
      } else if (typeof lead.services === 'string' && lead.services.startsWith('[')) {
        try {
          servicesArray = JSON.parse(lead.services);
        } catch (e) {}
      } else if (lead.service_interest) {
        servicesArray = [lead.service_interest];
      }

      const servicesChips = servicesArray.length > 0
        ? servicesArray
            .map(
              (s) =>
                `<span class="service-chip">${escapeHtml(s)}</span>`
            )
            .join(' ')
        : `<span class="service-chip">${escapeHtml(lead.service_interest || 'Diagnóstico Estratégico')}</span>`;

      return `
      <article class="lead-dossier-card" style="border-left: 4px solid ${borderAccent};">
        <header class="card-head">
          <div class="card-head-left">
            <span class="lead-number">DOSSIÊ #${String(lead.id).padStart(3, '0')}</span>
            <span class="class-badge" style="background-color:${classBg};color:${classColor};border:1px solid ${borderAccent};">
              ★ ${classType.toUpperCase()}
            </span>
            <span class="status-badge status-${lead.status || 'novo'}">
              ${(lead.status || 'novo').toUpperCase()}
            </span>
          </div>
          <div class="card-head-right">
            <span class="date-stamp">${formatDate(lead.created_at)}</span>
          </div>
        </header>

        <div class="lead-title-bar">
          <div class="lead-identity">
            <h3>${escapeHtml(lead.name)}</h3>
            <span class="company-name">${escapeHtml(lead.company || 'Empresa não informada')}</span>
          </div>
          ${
            lead.next_action
              ? `<div class="action-recommendation">
                  <span class="action-label">AÇÃO RECOMENDADA</span>
                  <strong>${escapeHtml(lead.next_action)}</strong>
                 </div>`
              : ''
          }
        </div>

        <div class="details-grid">
          <div class="col-field">
            <span class="field-label">CONTATO &amp; CANAIS</span>
            <div class="field-val"><strong>WhatsApp:</strong> ${escapeHtml(lead.phone)}</div>
            <div class="field-val"><strong>E-mail:</strong> ${escapeHtml(lead.email)}</div>
            ${
              lead.instagram
                ? `<div class="field-val"><strong>Instagram / Site:</strong> ${escapeHtml(lead.instagram)}</div>`
                : ''
            }
          </div>

          <div class="col-field">
            <span class="field-label">SEGMENTO &amp; VIABILIDADE</span>
            <div class="field-val"><strong>Segmento:</strong> ${escapeHtml(lead.segment || 'Geral')}</div>
            <div class="field-val"><strong>Prazo para início:</strong> ${escapeHtml(lead.start_timeline || 'A alinhar')}</div>
            <div class="field-val"><strong>Investimento estimado:</strong> <span class="highlight-budget">${escapeHtml(lead.budget_range || 'A definir')}</span></div>
          </div>
        </div>

        <div class="section-subblock">
          <span class="field-label">SERVIÇOS DE INTERESSE</span>
          <div class="chips-container">${servicesChips}</div>
        </div>

        <div class="details-grid" style="margin-top:10px;">
          <div class="col-field">
            <span class="field-label">OBJETIVO CENTRAL</span>
            <p class="narrative-text">${escapeHtml(lead.objective || 'Busca orientação para posicionamento de alto padrão.')}</p>
          </div>
          ${
            lead.current_marketing
              ? `<div class="col-field">
                  <span class="field-label">MATURIDADE DA COMUNICAÇÃO ATUAL</span>
                  <p class="narrative-text">${escapeHtml(lead.current_marketing)}</p>
                 </div>`
              : ''
          }
        </div>

        ${
          lead.additional_notes || lead.notes
            ? `<div class="section-subblock notes-block">
                <span class="field-label">OBSERVAÇÕES DO PROJETO</span>
                <p class="notes-text">${escapeHtml(lead.additional_notes || lead.notes)}</p>
               </div>`
            : ''
        }

        <footer class="card-footer">
          <span class="card-source">Origem: ${escapeHtml(lead.source || 'Formulário de Atendimento')}</span>
          <span class="agency-seal">AGÊNCIA EB · AVALIAÇÃO CONFIDENCIAL</span>
        </footer>
      </article>
      `;
    })
    .join('\n');

  return `
  <!DOCTYPE html>
  <html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <title>Dossiê Executivo de Leads · Agência EB</title>
    <!-- Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;0,600;1,400&family=Montserrat:wght@300;400;500;600;700&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
    
    <style>
      @page {
        size: A4 portrait;
        margin: 12mm 14mm 14mm 14mm;
      }

      * {
        box-sizing: border-box;
      }

      body {
        margin: 0;
        padding: 0;
        font-family: 'Montserrat', -apple-system, BlinkMacSystemFont, sans-serif;
        color: #111010;
        background-color: #FFFFFF;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
        font-size: 11px;
        line-height: 1.5;
      }

      /* Editorial Header Banner */
      .report-header {
        background-color: #111010;
        color: #F7F5F2;
        padding: 24px 28px;
        border-bottom: 4px solid #352019;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
      }

      .report-logo-col {
        display: flex;
        align-items: center;
        gap: 16px;
      }

      .report-logo-img {
        height: 48px;
        width: auto;
        filter: brightness(0) invert(1);
      }

      .report-brand-text span {
        display: block;
        font-family: 'Poppins', sans-serif;
        font-size: 9px;
        letter-spacing: 0.22em;
        text-transform: uppercase;
        color: #D4B996;
      }

      .report-brand-text h1 {
        margin: 2px 0 0;
        font-family: 'Lora', Georgia, serif;
        font-size: 20px;
        font-weight: 500;
        color: #FFFFFF;
        letter-spacing: -0.01em;
      }

      .report-meta-col {
        text-align: right;
        font-size: 9.5px;
        color: rgba(247, 245, 242, 0.75);
        line-height: 1.6;
      }

      .report-meta-col strong {
        color: #FFFFFF;
      }

      .confidential-seal {
        display: inline-block;
        background-color: rgba(212, 185, 150, 0.15);
        border: 1px solid #D4B996;
        color: #F6EBDA;
        padding: 3px 8px;
        font-size: 8px;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        font-weight: 600;
        margin-bottom: 4px;
      }

      /* KPI Indicators Strip */
      .kpi-strip {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 12px;
        margin: 20px 0 24px;
      }

      .kpi-box {
        background-color: #F7F5F2;
        border: 1px solid rgba(53, 32, 25, 0.12);
        padding: 12px 14px;
        text-align: center;
      }

      .kpi-box.box-prioritarios {
        border-top: 3px solid #B8860B;
        background-color: #FEF9C3;
      }

      .kpi-box-label {
        display: block;
        font-size: 8.5px;
        font-family: 'Poppins', sans-serif;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: rgba(17, 16, 16, 0.65);
        margin-bottom: 4px;
        font-weight: 600;
      }

      .kpi-box-val {
        display: block;
        font-size: 22px;
        font-family: 'Lora', serif;
        font-weight: 600;
        color: #111010;
        line-height: 1;
      }

      .kpi-box.box-prioritarios .kpi-box-val {
        color: #92400E;
      }

      .kpi-box-sub {
        display: block;
        font-size: 8.5px;
        color: rgba(17, 16, 16, 0.6);
        margin-top: 4px;
      }

      /* Section Divider */
      .section-headline {
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-bottom: 1px solid #352019;
        padding-bottom: 6px;
        margin: 0 0 16px;
      }

      .section-headline h2 {
        margin: 0;
        font-family: 'Lora', serif;
        font-size: 14px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #352019;
      }

      .section-headline span {
        font-size: 9px;
        color: rgba(17, 16, 16, 0.6);
        text-transform: uppercase;
        letter-spacing: 0.08em;
      }

      /* Lead Cards (Dossier format) */
      .lead-dossier-card {
        background-color: #FFFFFF;
        border: 1px solid rgba(53, 32, 25, 0.15);
        padding: 16px 18px;
        margin-bottom: 16px;
        page-break-inside: avoid;
        break-inside: avoid;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.02);
      }

      .card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: 10px;
        border-bottom: 1px solid rgba(53, 32, 25, 0.08);
        margin-bottom: 10px;
      }

      .card-head-left {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .lead-number {
        font-family: 'Poppins', sans-serif;
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.1em;
        color: #352019;
      }

      .class-badge {
        font-family: 'Poppins', sans-serif;
        font-size: 8px;
        font-weight: 700;
        letter-spacing: 0.1em;
        padding: 2px 7px;
        border-radius: 2px;
      }

      .status-badge {
        font-size: 8px;
        letter-spacing: 0.08em;
        padding: 2px 6px;
        border-radius: 2px;
        background-color: #F3F4F6;
        color: #374151;
        font-weight: 600;
      }

      .status-novo {
        background-color: #FEF3C7;
        color: #92400E;
      }

      .status-qualificado, .status-convertido {
        background-color: #DCFCE7;
        color: #166534;
      }

      .date-stamp {
        font-size: 9px;
        color: rgba(17, 16, 16, 0.55);
      }

      .lead-title-bar {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        margin-bottom: 12px;
        gap: 16px;
      }

      .lead-identity h3 {
        margin: 0;
        font-family: 'Lora', Georgia, serif;
        font-size: 15px;
        font-weight: 600;
        color: #111010;
        letter-spacing: -0.01em;
      }

      .company-name {
        font-size: 11px;
        font-weight: 600;
        color: #352019;
        display: block;
        margin-top: 1px;
      }

      .action-recommendation {
        text-align: right;
        background-color: #F7F5F2;
        padding: 6px 10px;
        border: 1px solid rgba(53, 32, 25, 0.12);
        max-width: 240px;
      }

      .action-label {
        display: block;
        font-size: 7.5px;
        font-family: 'Poppins', sans-serif;
        letter-spacing: 0.12em;
        color: #352019;
        text-transform: uppercase;
        font-weight: 700;
      }

      .action-recommendation strong {
        font-size: 9.5px;
        color: #111010;
      }

      /* Details Grid */
      .details-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;
        margin-bottom: 10px;
      }

      .col-field {
        background-color: #FAFAFA;
        padding: 8px 10px;
        border: 1px solid rgba(17, 16, 16, 0.06);
      }

      .field-label {
        display: block;
        font-family: 'Poppins', sans-serif;
        font-size: 8px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: rgba(17, 16, 16, 0.55);
        margin-bottom: 4px;
      }

      .field-val {
        font-size: 9.5px;
        line-height: 1.5;
        color: #111010;
      }

      .highlight-budget {
        color: #352019;
        font-weight: 700;
      }

      .narrative-text {
        margin: 0;
        font-size: 9.5px;
        line-height: 1.5;
        color: rgba(17, 16, 16, 0.85);
      }

      .section-subblock {
        margin-bottom: 10px;
      }

      .chips-container {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        margin-top: 4px;
      }

      .service-chip {
        display: inline-block;
        background-color: #F7F5F2;
        border: 1px solid rgba(53, 32, 25, 0.15);
        color: #352019;
        font-size: 8.5px;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 2px;
      }

      .notes-block {
        background-color: #FFFDF9;
        border: 1px solid rgba(212, 185, 150, 0.4);
        padding: 8px 10px;
        margin-top: 10px;
      }

      .notes-text {
        margin: 0;
        font-size: 9px;
        font-style: italic;
        color: rgba(17, 16, 16, 0.8);
        line-height: 1.45;
      }

      .card-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 8px;
        border-top: 1px dashed rgba(53, 32, 25, 0.12);
        margin-top: 10px;
        font-size: 8px;
        color: rgba(17, 16, 16, 0.5);
      }

      .agency-seal {
        letter-spacing: 0.1em;
        text-transform: uppercase;
        font-weight: 600;
        color: #352019;
      }

      /* Fixed Page Footer for Print */
      .document-footer {
        margin-top: 24px;
        padding-top: 12px;
        border-top: 1px solid rgba(53, 32, 25, 0.15);
        display: flex;
        justify-content: space-between;
        font-size: 8.5px;
        color: rgba(17, 16, 16, 0.55);
      }
    </style>
  </head>
  <body>

    <!-- Document Header -->
    <header class="report-header">
      <div class="report-logo-col">
        <img src="${logoSrc}" alt="Logo Agência EB" class="report-logo-img" />
        <div class="report-brand-text">
          <span>ASSESSORIA DE MARKETING · DIRETORIA EXECUTIVA</span>
          <h1>Dossiê de Qualificação Comercial &amp; Leads</h1>
        </div>
      </div>
      <div class="report-meta-col">
        <span class="confidential-seal">RELATÓRIO CONFIDENCIAL</span>
        <div><strong>Emissão:</strong> ${generationDate}</div>
        <div><strong>Responsável:</strong> ${escapeHtml(admin.name || 'Emilly Brito · Diretoria EB')}</div>
        <div><strong>Contato:</strong> +55 (95) 8106-0221 · admin@agenciaeb.com</div>
      </div>
    </header>

    <!-- KPI Summary Strip -->
    <section class="kpi-strip">
      <div class="kpi-box">
        <span class="kpi-box-label">TOTAL DE LEADS</span>
        <span class="kpi-box-val">${totalLeads}</span>
        <span class="kpi-box-sub">Base ativa capturada</span>
      </div>

      <div class="kpi-box box-prioritarios">
        <span class="kpi-box-label" style="color:#92400E;">★ PRIORITÁRIOS</span>
        <span class="kpi-box-val">${prioritarios}</span>
        <span class="kpi-box-sub" style="color:#92400E;">Contato direto imediato</span>
      </div>

      <div class="kpi-box">
        <span class="kpi-box-label">EM AVALIAÇÃO</span>
        <span class="kpi-box-val">${emAvaliacao}</span>
        <span class="kpi-box-sub">Conversa de diagnóstico</span>
      </div>

      <div class="kpi-box">
        <span class="kpi-box-label">NUTRIÇÃO</span>
        <span class="kpi-box-val">${nutricao}</span>
        <span class="kpi-box-sub">Acompanhamento contínuo</span>
      </div>
    </section>

    <!-- Leads Section -->
    <div class="section-headline">
      <h2>Dossiês Cadastrais Individuais</h2>
      <span>Organizado por ordem cronológica decrescente · ${totalLeads} Registros</span>
    </div>

    <!-- Cards Container -->
    <div class="leads-cards-container">
      ${leadsCardsHtml}
    </div>

    <!-- Document Footer -->
    <footer class="document-footer">
      <span>AGÊNCIA EB · ASSESSORIA DE MARKETING — Documento restrito de inteligência comercial e qualificação de clientes.</span>
      <span>Página Oficial de Atendimento</span>
    </footer>

  </body>
  </html>
  `;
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
  buildReportHtml,
  generatePdfFromUrl
};
