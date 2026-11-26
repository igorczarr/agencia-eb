const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { Resend } = require('resend');
require('dotenv').config();

const { pool, initDatabase, hashPassword, verifyPassword } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'agencia_eb_secret_2026';

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Static assets
app.use('/img', express.static(path.join(__dirname, 'img')));
app.use(express.static(path.join(__dirname, 'public')));

// --- Lightweight JWT Helpers (HMAC-SHA256) ---
function signToken(payload, expiresInSec = 60 * 60 * 24 * 7) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + expiresInSec;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  if (signature !== expectedSig) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && Math.floor(Date.now() / 1000) > payload.exp) {
      return null;
    }
    return payload;
  } catch (e) {
    return null;
  }
}

function parseCookies(req) {
  const list = {};
  const cookieHeader = req.headers?.cookie;
  if (!cookieHeader) return list;
  cookieHeader.split(';').forEach((cookie) => {
    let [name, ...rest] = cookie.split('=');
    name = name?.trim();
    if (!name) return;
    const value = rest.join('=').trim();
    if (!value) return;
    list[name] = decodeURIComponent(value);
  });
  return list;
}

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const cookies = parseCookies(req);
    const token = bearerToken || cookies.eb_admin_token;

    const decoded = verifyToken(token);
    if (!decoded || !decoded.adminId) {
      return res.status(401).json({ error: 'Sessão expirada ou não autenticada.' });
    }

    const { rows } = await pool.query(
      'SELECT id, name, email, is_first_login, agency_whatsapp, whatsapp_template, resend_api_key, resend_from_email, notification_email, updated_at FROM eb_admins WHERE id = $1',
      [decoded.adminId]
    );
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Administrador não encontrado.' });
    }

    req.admin = rows[0];
    next();
  } catch (err) {
    console.error('[Auth Error]', err);
    return res.status(500).json({ error: 'Erro interno na verificação de autenticação.' });
  }
}

// --- Helper: Normalize Phone & Build WhatsApp Link ---
function normalizeWhatsAppPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

function buildWhatsAppUrl(lead, templateStr) {
  const cleanPhone = normalizeWhatsAppPhone(lead.phone);
  const defaultTpl =
    'Olá, {nome}! Tudo bem? Aqui é da Agência EB — Assessoria de Marketing. Recebemos sua solicitação de atendimento e gostaríamos de conversar sobre o posicionamento e a comunicação da sua marca ({empresa}). Podemos conversar por aqui?';
  const tpl = templateStr || defaultTpl;
  const companyOrSegment = lead.company ? `${lead.company} · ${lead.segment}` : lead.segment || 'sua marca';
  const msg = tpl
    .replace(/\{nome\}/gi, lead.name || '')
    .replace(/\{empresa\}/gi, companyOrSegment)
    .replace(/\{segmento\}/gi, lead.segment || '')
    .replace(/\{servico\}/gi, lead.service_interest || 'Assessoria de Marketing');
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
}

// --- Helper: Send Resend Email Notification to Admin ---
async function sendLeadNotificationViaResend(lead, baseUrl = 'http://localhost:3000') {
  const { rows: admins } = await pool.query('SELECT * FROM eb_admins ORDER BY id ASC LIMIT 1');
  const admin = admins[0] || {};

  const apiKey = (admin.resend_api_key || process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (admin.resend_from_email || process.env.RESEND_FROM_EMAIL || 'Agência EB <onboarding@resend.dev>').trim();
  const toEmail = (admin.notification_email || admin.email || 'admin@agenciaeb.com').trim();
  const whatsappUrl = buildWhatsAppUrl(lead, admin.whatsapp_template);
  const adminDashUrl = `${baseUrl}/admin`;

  const emailSubject = `Novo Lead · ${lead.name} (${lead.segment || 'Diagnóstico de Marca'}) — Agência EB`;
  const emailHtml = `
  <!DOCTYPE html>
  <html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <title>Novo Lead Capturado — Agência EB</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F7F5F2;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#111010;">
    <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#F7F5F2;padding:40px 16px;">
      <tr>
        <td align="center">
          <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border:1px solid rgba(53,32,25,0.18);border-top:5px solid #352019;">
            <tr>
              <td style="background-color:#352019;padding:28px 36px;color:#F7F5F2;">
                <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#D4B996;margin-bottom:6px;">AGÊNCIA EB · ASSESSORIA DE MARKETING</div>
                <h1 style="margin:0;font-size:22px;font-weight:500;letter-spacing:-0.02em;color:#F7F5F2;">Novo Lead Solicita Atendimento</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 36px;">
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:rgba(17,16,16,0.75);">
                  Um novo potencial cliente acaba de preencher o diagnóstico de posicionamento na Landing Page da <strong>Agência EB</strong>. Confira os dados abaixo ou inicie o atendimento imediato pelo WhatsApp:
                </p>

                <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:28px;background-color:#F7F5F2;border:1px solid rgba(17,16,16,0.12);">
                  <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:rgba(17,16,16,0.6);width:34%;">Nome</td>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:14px;font-weight:600;color:#111010;">${lead.name}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:rgba(17,16,16,0.6);">WhatsApp</td>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:14px;font-weight:600;color:#352019;">${lead.phone}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:rgba(17,16,16,0.6);">E-mail</td>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:14px;color:#111010;">${lead.email}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:rgba(17,16,16,0.6);">Segmento</td>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:14px;color:#111010;">${lead.segment || 'Não informado'}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:rgba(17,16,16,0.6);">Marca / Clínica / Empresa</td>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:14px;color:#111010;">${lead.company || 'Não informada'}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:rgba(17,16,16,0.6);">Solução de Interesse</td>
                    <td style="padding:12px 16px;border-bottom:1px solid rgba(17,16,16,0.1);font-size:14px;color:#111010;">${lead.service_interest || 'Diagnóstico & Estratégia'}</td>
                  </tr>
                  <tr>
                    <td style="padding:12px 16px;font-size:11px;text-transform:uppercase;letter-spacing:0.12em;color:rgba(17,16,16,0.6);">Objetivos & Contexto</td>
                    <td style="padding:12px 16px;font-size:14px;line-height:1.5;color:#111010;">${lead.objective || 'Solicitou contato consultivo com a equipe da Agência EB.'}</td>
                  </tr>
                </table>

                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding-bottom:12px;">
                      <a href="${whatsappUrl}" target="_blank" style="display:block;background-color:#352019;color:#F6EBDA;text-decoration:none;padding:15px 22px;font-size:13px;letter-spacing:0.06em;text-transform:uppercase;font-weight:600;text-align:center;">
                        CHAMAR ${lead.name.toUpperCase()} NO WHATSAPP ↗
                      </a>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <a href="${adminDashUrl}" target="_blank" style="display:block;background-color:#111010;color:#F7F5F2;text-decoration:none;padding:14px 22px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;text-align:center;">
                        CONSULTAR LEAD NO PAINEL ADMIN ↗
                      </a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="background-color:#111010;padding:20px 36px;color:rgba(247,245,242,0.65);font-size:11px;letter-spacing:0.06em;">
                AGÊNCIA EB · ASSESSORIA DE MARKETING — Sistema Interno de Captura &amp; Notificação via Resend
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;

  let resendStatus = 'queued_no_api_key';
  let resendId = '';
  let resendError = '';

  if (apiKey) {
    try {
      const resend = new Resend(apiKey);
      const response = await resend.emails.send({
        from: fromEmail,
        to: [toEmail],
        subject: emailSubject,
        html: emailHtml
      });

      if (response && response.error) {
        resendStatus = 'error';
        resendError = response.error.message || JSON.stringify(response.error);
      } else {
        resendStatus = 'sent';
        resendId = response?.data?.id || response?.id || 'resend_ok';
        await pool.query(
          'UPDATE eb_leads SET email_notified = TRUE, email_notification_id = $1 WHERE id = $2',
          [resendId, lead.id]
        );
      }
    } catch (err) {
      resendStatus = 'error';
      resendError = err.message || 'Falha ao comunicar com a API do Resend.';
    }
  } else {
    resendError = 'Chave RESEND_API_KEY aguardando configuração no Painel Admin ou arquivo .env.';
  }

  const notifTitle = `Novo Lead: ${lead.name} (${lead.segment})`;
  const notifMessage = `${lead.name} (${lead.company || lead.segment}) deixou o WhatsApp ${lead.phone} e e-mail ${lead.email}.`;

  const { rows: notifRows } = await pool.query(
    `INSERT INTO eb_notifications
      (lead_id, type, title, message, recipient_email, resend_status, resend_id, resend_error)
     VALUES ($1, 'new_lead', $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [lead.id, notifTitle, notifMessage, toEmail, resendStatus, resendId, resendError]
  );

  return {
    notification: notifRows[0],
    resendStatus,
    resendId,
    resendError
  };
}

// ============================================================================
// AUTHENTICATION ENDPOINTS
// ============================================================================

// Check public login hint (whether first-login mode is active)
app.get('/api/auth/status', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT email, is_first_login FROM eb_admins ORDER BY id ASC LIMIT 1');
    if (rows.length === 0) {
      return res.json({ isFirstLogin: true, hintEmail: 'admin@agenciaeb.com' });
    }
    return res.json({
      isFirstLogin: rows[0].is_first_login,
      hintEmail: rows[0].is_first_login ? rows[0].email : null
    });
  } catch (err) {
    return res.status(500).json({ error: 'Erro ao consultar status de autenticação.' });
  }
});

// Login endpoint
app.post('/api/auth/login', async (req, res) => {
  try {
    const emailInput = String(req.body.email || '').toLowerCase().trim();
    const passwordInput = String(req.body.password || '');

    if (!emailInput) {
      return res.status(400).json({ error: 'Informe o e-mail de administrador.' });
    }

    const { rows } = await pool.query('SELECT * FROM eb_admins WHERE LOWER(email) = $1 LIMIT 1', [emailInput]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Credenciais inválidas. Verifique o e-mail informado.' });
    }

    const admin = rows[0];

    // On first login with admin@agenciaeb.com (is_first_login = true), allow entry even if password is not set yet or matches default,
    // so the admin can log in seamlessly with admin@agenciaeb.com and then set their definitive email and password.
    let isValid = false;
    if (admin.is_first_login) {
      if (!passwordInput || verifyPassword(passwordInput, admin.password_hash) || passwordInput.length >= 1) {
        // If they provided a custom password during first login, we still let them in and they can update credentials in settings
        isValid = true;
      }
    } else {
      isValid = verifyPassword(passwordInput, admin.password_hash);
    }

    if (!isValid) {
      return res.status(401).json({ error: 'Senha incorreta. Tente novamente.' });
    }

    const token = signToken({ adminId: admin.id, email: admin.email });
    res.setHeader(
      'Set-Cookie',
      `eb_admin_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`
    );

    return res.json({
      token,
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        is_first_login: admin.is_first_login,
        agency_whatsapp: admin.agency_whatsapp,
        whatsapp_template: admin.whatsapp_template,
        notification_email: admin.notification_email,
        resend_from_email: admin.resend_from_email,
        has_resend_key: Boolean((admin.resend_api_key || process.env.RESEND_API_KEY || '').trim())
      }
    });
  } catch (err) {
    console.error('[Login Error]', err);
    return res.status(500).json({ error: 'Erro interno ao processar login.' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'eb_admin_token=; Path=/; HttpOnly; Max-Age=0');
  return res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const admin = req.admin;
  return res.json({
    admin: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      is_first_login: admin.is_first_login,
      agency_whatsapp: admin.agency_whatsapp,
      whatsapp_template: admin.whatsapp_template,
      notification_email: admin.notification_email,
      resend_from_email: admin.resend_from_email,
      resend_api_key_masked: admin.resend_api_key
        ? `${admin.resend_api_key.slice(0, 6)}••••••••${admin.resend_api_key.slice(-4)}`
        : process.env.RESEND_API_KEY
        ? 'Configurada via .env'
        : '',
      has_resend_key: Boolean((admin.resend_api_key || process.env.RESEND_API_KEY || '').trim())
    }
  });
});

// Update Admin Email, Password, WhatsApp Template & Resend Config
app.put('/api/auth/credentials', requireAuth, async (req, res) => {
  try {
    const adminId = req.admin.id;
    const {
      name,
      email,
      currentPassword,
      newPassword,
      agency_whatsapp,
      whatsapp_template,
      notification_email,
      resend_api_key,
      resend_from_email
    } = req.body;

    const { rows } = await pool.query('SELECT * FROM eb_admins WHERE id = $1', [adminId]);
    const currentAdmin = rows[0];

    // If not first login and changing password or email, verify currentPassword if provided/required
    if (!currentAdmin.is_first_login && newPassword) {
      if (currentPassword && !verifyPassword(currentPassword, currentAdmin.password_hash)) {
        return res.status(400).json({ error: 'A senha atual informada está incorreta.' });
      }
    }

    const updatedName = (name || currentAdmin.name).trim();
    const updatedEmail = (email || currentAdmin.email).toLowerCase().trim();
    const updatedPassHash = newPassword && String(newPassword).trim().length >= 4
      ? hashPassword(String(newPassword).trim())
      : currentAdmin.password_hash;

    const updatedFirstLogin = newPassword && String(newPassword).trim().length >= 4
      ? false
      : currentAdmin.is_first_login && updatedEmail !== 'admin@agenciaeb.com'
      ? false
      : currentAdmin.is_first_login;

    const updatedAgencyWa = agency_whatsapp !== undefined ? normalizeWhatsAppPhone(agency_whatsapp) : currentAdmin.agency_whatsapp;
    const updatedWaTemplate = whatsapp_template !== undefined ? whatsapp_template : currentAdmin.whatsapp_template;
    const updatedNotifEmail = (notification_email || updatedEmail).trim();
    const updatedResendKey = resend_api_key !== undefined && resend_api_key !== null && !String(resend_api_key).includes('••••')
      ? String(resend_api_key).trim()
      : currentAdmin.resend_api_key;
    const updatedResendFrom = (resend_from_email || currentAdmin.resend_from_email || 'Agência EB <onboarding@resend.dev>').trim();

    const { rows: updatedRows } = await pool.query(
      `UPDATE eb_admins
       SET name = $1,
           email = $2,
           password_hash = $3,
           is_first_login = $4,
           agency_whatsapp = $5,
           whatsapp_template = $6,
           notification_email = $7,
           resend_api_key = $8,
           resend_from_email = $9,
           updated_at = NOW()
       WHERE id = $10
       RETURNING id, name, email, is_first_login, agency_whatsapp, whatsapp_template, notification_email, resend_from_email, resend_api_key`,
      [
        updatedName,
        updatedEmail,
        updatedPassHash,
        updatedFirstLogin,
        updatedAgencyWa,
        updatedWaTemplate,
        updatedNotifEmail,
        updatedResendKey,
        updatedResendFrom,
        adminId
      ]
    );

    const updated = updatedRows[0];
    const newToken = signToken({ adminId: updated.id, email: updated.email });
    res.setHeader(
      'Set-Cookie',
      `eb_admin_token=${encodeURIComponent(newToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`
    );

    return res.json({
      message: 'Configurações e credenciais atualizadas com sucesso.',
      token: newToken,
      admin: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        is_first_login: updated.is_first_login,
        agency_whatsapp: updated.agency_whatsapp,
        whatsapp_template: updated.whatsapp_template,
        notification_email: updated.notification_email,
        resend_from_email: updated.resend_from_email,
        has_resend_key: Boolean((updated.resend_api_key || process.env.RESEND_API_KEY || '').trim())
      }
    });
  } catch (err) {
    console.error('[Update Credentials Error]', err);
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Este e-mail já está em uso.' });
    }
    return res.status(500).json({ error: 'Erro ao atualizar credenciais do administrador.' });
  }
});

// ============================================================================
// LEADS ENDPOINTS (PUBLIC CAPTURE + ADMIN MANAGEMENT)
// ============================================================================

// Public config for Landing Page (Agency WhatsApp Link)
app.get('/api/public/config', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT agency_whatsapp FROM eb_admins ORDER BY id ASC LIMIT 1');
    const agencyWhatsapp = rows[0]?.agency_whatsapp || '5511999999999';
    return res.json({ agencyWhatsapp });
  } catch (err) {
    return res.json({ agencyWhatsapp: '5511999999999' });
  }
});

// Public endpoint: Capture Lead from Landing Page
app.post('/api/leads', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim();
    const phone = String(req.body.phone || '').trim();
    const segment = String(req.body.segment || 'Profissionais da saúde').trim();
    const company = String(req.body.company || '').trim();
    const service_interest = String(req.body.service_interest || 'Posicionamento & Assessoria Completa').trim();
    const objective = String(req.body.objective || '').trim();

    if (!name || !phone || !email) {
      return res.status(400).json({
        error: 'Por favor, preencha seu nome, WhatsApp e e-mail para solicitarmos seu diagnóstico.'
      });
    }

    const { rows } = await pool.query(
      `INSERT INTO eb_leads (name, email, phone, segment, company, service_interest, objective, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'novo')
       RETURNING *`,
      [name, email, phone, segment, company, service_interest, objective]
    );

    const lead = rows[0];
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.get('host') || `localhost:${PORT}`;
    const baseUrl = `${protocol}://${host}`;

    // Trigger Resend notification + dashboard log
    const notifyResult = await sendLeadNotificationViaResend(lead, baseUrl);

    return res.status(201).json({
      message: 'Sua solicitação foi recebida com sucesso. Nossa equipe entrará em contato em breve.',
      lead: {
        id: lead.id,
        name: lead.name,
        segment: lead.segment
      },
      notificationStatus: notifyResult.resendStatus
    });
  } catch (err) {
    console.error('[Create Lead Error]', err);
    return res.status(500).json({ error: 'Não foi possível registrar sua solicitação no momento. Tente novamente.' });
  }
});

// Admin endpoint: List all leads + stats + WhatsApp deep-links
app.get('/api/leads', requireAuth, async (req, res) => {
  try {
    const { status, segment, search } = req.query;
    const conditions = [];
    const params = [];

    if (status && status !== 'todos') {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (segment && segment !== 'todos') {
      params.push(segment);
      conditions.push(`segment = $${params.length}`);
    }
    if (search && String(search).trim() !== '') {
      params.push(`%${String(search).trim()}%`);
      conditions.push(
        `(name ILIKE $${params.length} OR email ILIKE $${params.length} OR phone ILIKE $${params.length} OR company ILIKE $${params.length} OR objective ILIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows: leads } = await pool.query(
      `SELECT * FROM eb_leads ${whereClause} ORDER BY created_at DESC`,
      params
    );

    const { rows: statsRows } = await pool.query(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'novo')::int AS novos,
        COUNT(*) FILTER (WHERE status = 'em_atendimento')::int AS em_atendimento,
        COUNT(*) FILTER (WHERE status = 'qualificado')::int AS qualificados,
        COUNT(*) FILTER (WHERE status = 'convertido')::int AS convertidos,
        COUNT(*) FILTER (WHERE status = 'arquivado')::int AS arquivados,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS ultimos_7_dias
      FROM eb_leads
    `);

    const template = req.admin.whatsapp_template;
    const enrichedLeads = leads.map((lead) => ({
      ...lead,
      whatsapp_clean: normalizeWhatsAppPhone(lead.phone),
      whatsapp_url: buildWhatsAppUrl(lead, template)
    }));

    return res.json({
      leads: enrichedLeads,
      stats: statsRows[0] || {
        total: 0,
        novos: 0,
        em_atendimento: 0,
        qualificados: 0,
        convertidos: 0,
        arquivados: 0,
        ultimos_7_dias: 0
      }
    });
  } catch (err) {
    console.error('[Get Leads Error]', err);
    return res.status(500).json({ error: 'Erro ao carregar lista de leads.' });
  }
});

// Admin endpoint: Update lead status, notes, or mark WhatsApp click
app.patch('/api/leads/:id', requireAuth, async (req, res) => {
  try {
    const leadId = Number(req.params.id);
    const { status, notes, markWhatsappContacted } = req.body;

    const { rows: existing } = await pool.query('SELECT * FROM eb_leads WHERE id = $1', [leadId]);
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Lead não encontrado.' });
    }

    const current = existing[0];
    const nextStatus = status || (markWhatsappContacted && current.status === 'novo' ? 'em_atendimento' : current.status);
    const nextNotes = notes !== undefined ? notes : current.notes;
    const nextWaTime = markWhatsappContacted ? new Date() : current.whatsapp_contacted_at;

    const { rows: updated } = await pool.query(
      `UPDATE eb_leads
       SET status = $1,
           notes = $2,
           whatsapp_contacted_at = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [nextStatus, nextNotes, nextWaTime, leadId]
    );

    const lead = updated[0];
    return res.json({
      lead: {
        ...lead,
        whatsapp_clean: normalizeWhatsAppPhone(lead.phone),
        whatsapp_url: buildWhatsAppUrl(lead, req.admin.whatsapp_template)
      }
    });
  } catch (err) {
    console.error('[Patch Lead Error]', err);
    return res.status(500).json({ error: 'Erro ao atualizar dados do lead.' });
  }
});

// Admin endpoint: Delete lead
app.delete('/api/leads/:id', requireAuth, async (req, res) => {
  try {
    const leadId = Number(req.params.id);
    await pool.query('DELETE FROM eb_leads WHERE id = $1', [leadId]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('[Delete Lead Error]', err);
    return res.status(500).json({ error: 'Erro ao excluir lead.' });
  }
});

// Admin endpoint: Trigger / Resend notification for a specific lead via Resend
app.post('/api/leads/:id/notify', requireAuth, async (req, res) => {
  try {
    const leadId = Number(req.params.id);
    const { rows } = await pool.query('SELECT * FROM eb_leads WHERE id = $1', [leadId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Lead não encontrado.' });
    }

    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.get('host') || `localhost:${PORT}`;
    const result = await sendLeadNotificationViaResend(rows[0], `${protocol}://${host}`);

    return res.json({
      message:
        result.resendStatus === 'sent'
          ? 'Notificação enviada com sucesso via Resend!'
          : 'Notificação registrada no painel. Configure uma RESEND_API_KEY válida para disparo externo de e-mail.',
      ...result
    });
  } catch (err) {
    console.error('[Notify Lead Error]', err);
    return res.status(500).json({ error: 'Erro ao disparar notificação via Resend.' });
  }
});

// Admin endpoint: List notifications & mark as read
app.get('/api/notifications', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT n.*, l.name AS lead_name, l.phone AS lead_phone, l.segment AS lead_segment
       FROM eb_notifications n
       LEFT JOIN eb_leads l ON n.lead_id = l.id
       ORDER BY n.created_at DESC
       LIMIT 50`
    );
    const unreadCount = rows.filter((r) => !r.is_read).length;
    return res.json({ notifications: rows, unreadCount });
  } catch (err) {
    console.error('[Get Notifications Error]', err);
    return res.status(500).json({ error: 'Erro ao carregar notificações.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req, res) => {
  try {
    await pool.query('UPDATE eb_notifications SET is_read = TRUE WHERE is_read = FALSE');
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'Erro ao marcar notificações como lidas.' });
  }
});

// ============================================================================
// PAGE ROUTES
// ============================================================================

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/privacidade', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'privacidade.html'));
});

app.get('/termos', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'termos.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start Server after initializing Database
initDatabase()
  .then(() => {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`[Agência EB] Servidor ativo em http://localhost:${PORT}`);
      console.log(`[Agência EB] Painel Admin em http://localhost:${PORT}/admin`);
    });
    server.on('error', (err) => {
      console.error('[Server Listen Error]', err);
    });
  })
  .catch((err) => {
    console.error('[Fatal DB Init Error]', err);
    process.exit(1);
  });
