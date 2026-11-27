const { Pool } = require('pg');
const crypto = require('crypto');
require('dotenv').config();

const rawUrl = process.env.DATABASE_URL || '';
// Normalize URL for node-postgres compatibility while keeping SSL required
const cleanUrl = rawUrl.replace(/[?&]channel_binding=require/g, '');

const pool = new Pool({
  connectionString: cleanUrl,
  ssl: {
    rejectUnauthorized: false
  },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const keyBuf = Buffer.from(key, 'hex');
  const derivedBuf = Buffer.from(derived, 'hex');
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

async function initDatabase() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS eb_admins (
        id SERIAL PRIMARY KEY,
        name VARCHAR(160) NOT NULL DEFAULT 'Emilly Brito · Diretoria EB',
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        is_first_login BOOLEAN NOT NULL DEFAULT TRUE,
        agency_whatsapp VARCHAR(40) NOT NULL DEFAULT '559581060221',
        whatsapp_template TEXT NOT NULL DEFAULT 'Olá, {nome}! Tudo bem? Aqui é da Agência EB — Assessoria de Marketing. Recebemos sua solicitação de atendimento e gostaríamos de conversar sobre o posicionamento e a comunicação da sua marca ({empresa}). Podemos conversar por aqui?',
        resend_api_key TEXT DEFAULT '',
        resend_from_email VARCHAR(255) DEFAULT 'Agência EB <onboarding@resend.dev>',
        notification_email VARCHAR(255) DEFAULT 'admin@agenciaeb.com',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS eb_leads (
        id SERIAL PRIMARY KEY,
        name VARCHAR(180) NOT NULL,
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(50) NOT NULL,
        segment VARCHAR(100) NOT NULL DEFAULT 'Profissionais da saúde',
        company VARCHAR(180) DEFAULT '',
        service_interest VARCHAR(160) DEFAULT 'Diagnóstico & Estratégia Completa',
        objective TEXT DEFAULT '',
        source VARCHAR(100) DEFAULT 'Landing Page · Agência EB',
        status VARCHAR(40) NOT NULL DEFAULT 'novo',
        notes TEXT DEFAULT '',
        whatsapp_contacted_at TIMESTAMPTZ,
        email_notified BOOLEAN NOT NULL DEFAULT FALSE,
        email_notification_id VARCHAR(160) DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS eb_notifications (
        id SERIAL PRIMARY KEY,
        lead_id INTEGER REFERENCES eb_leads(id) ON DELETE SET NULL,
        type VARCHAR(60) NOT NULL DEFAULT 'new_lead',
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        recipient_email VARCHAR(255) DEFAULT '',
        resend_status VARCHAR(60) DEFAULT 'pending',
        resend_id VARCHAR(160) DEFAULT '',
        resend_error TEXT DEFAULT '',
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    // Ensure qualification columns exist on eb_leads
    await client.query(`
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS instagram VARCHAR(180) DEFAULT '';
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS services JSONB DEFAULT '[]'::jsonb;
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS current_marketing TEXT DEFAULT '';
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS start_timeline VARCHAR(100) DEFAULT '';
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS budget_range VARCHAR(100) DEFAULT '';
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS additional_notes TEXT DEFAULT '';
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS classification VARCHAR(50) DEFAULT 'Em avaliação';
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS next_action VARCHAR(120) DEFAULT 'Conversa de diagnóstico';
      ALTER TABLE eb_leads ADD COLUMN IF NOT EXISTS answers JSONB DEFAULT '{}'::jsonb;
    `);

    // Ensure agency whatsapp is up to date in admins table
    await client.query(`
      UPDATE eb_admins SET agency_whatsapp = '559581060221' WHERE agency_whatsapp = '5511999999999' OR agency_whatsapp IS NULL;
    `);

    // Check if an admin record already exists
    const { rows } = await client.query('SELECT id, email FROM eb_admins ORDER BY id ASC LIMIT 1');
    if (rows.length === 0) {
      const initialEmail = (process.env.ADMIN_INITIAL_EMAIL || 'admin@agenciaeb.com').toLowerCase().trim();
      const defaultPassHash = hashPassword('admin123');
      await client.query(
        `INSERT INTO eb_admins (name, email, password_hash, is_first_login, notification_email, resend_api_key, resend_from_email)
         VALUES ($1, $2, $3, TRUE, $2, $4, $5)`,
        [
          'Emilly Brito · Agência EB',
          initialEmail,
          defaultPassHash,
          process.env.RESEND_API_KEY || '',
          process.env.RESEND_FROM_EMAIL || 'Agência EB <onboarding@resend.dev>'
        ]
      );
      console.log(`[DB] Admin inicial criado com sucesso: ${initialEmail}`);
    } else {
      console.log(`[DB] Admin ativo encontrado: ${rows[0].email}`);
    }
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  initDatabase,
  hashPassword,
  verifyPassword
};
