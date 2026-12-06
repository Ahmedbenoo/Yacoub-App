import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

import { db } from '../db.js';
import { pushNotification } from '../notifications.js';
import { digitsPhone, egyptInternationalDigits } from './phone.js';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const sessionDir = path.resolve(here, '..', '..', '.wwebjs_auth');

export type ClinicWhatsAppLinkState = 'idle' | 'starting' | 'qr' | 'connected' | 'disconnected';

type PageLike = {
  on: (event: string, listener: (...args: unknown[]) => void) => void;
};

type WebClient = {
  initialize: () => Promise<void>;
  sendMessage: (chatId: string, content: string) => Promise<unknown>;
  logout: () => Promise<void>;
  destroy: () => Promise<void>;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
  info?: { wid?: { user?: string } };
  pupPage?: PageLike;
};

type Session = {
  client: WebClient | null;
  state: ClinicWhatsAppLinkState;
  qr: string | null;
  phone: string | null;
  error: string | null;
  starting: boolean;
};

const sessions = new Map<string, Session>();

function bundledChrome(): string | undefined {
  const root = path.resolve(here, '..', '..', '.puppeteer');
  if (!existsSync(root)) return undefined;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    if (!dir) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name === 'chrome' || entry.name === 'chrome.exe') return full;
    }
  }
  return undefined;
}

function chromePath(): string | undefined {
  const fromEnv = (process.env.WHATSAPP_WEB_CHROME_PATH || '').trim();
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const candidates = [
    path.join(process.env.LOCALAPPDATA ?? '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  return candidates.find((item) => existsSync(item));
}

function chromeVersion(executablePath: string | undefined): string {
  if (!executablePath) return '155.0.0.0';
  try {
    return execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${executablePath.replace(/'/g, "''")}').VersionInfo.ProductVersion`],
      { encoding: 'utf8' },
    ).trim();
  } catch {
    return '155.0.0.0';
  }
}

function tail(phone: string): string {
  return digitsPhone(phone).slice(-10);
}

function sessionFor(clinicId: string): Session {
  const current = sessions.get(clinicId);
  if (current) return current;
  const created: Session = { client: null, state: 'idle', qr: null, phone: null, error: null, starting: false };
  sessions.set(clinicId, created);
  return created;
}

async function savedPhone(clinicId: string): Promise<string> {
  const result = await db.query<{ whatsapp_phone: string | null }>(
    'SELECT whatsapp_phone FROM clinics WHERE id = $1',
    [clinicId],
  );
  return (result.rows[0]?.whatsapp_phone || '').trim();
}

async function rememberPhone(clinicId: string, phone: string): Promise<void> {
  const digits = egyptInternationalDigits(phone);
  if (!digits) return;
  await db.query('UPDATE clinics SET whatsapp_phone = $2, updated_at = now() WHERE id = $1', [clinicId, digits]);
}

async function matchPatient(clinicId: string, fromPhone: string): Promise<{ id: string; name: string } | null> {
  const fromTail = tail(fromPhone);
  if (!fromTail) return null;
  const result = await db.query<{ id: string; phone: string | null; user_phone: string | null; first_name: string; last_name: string }>(
    `SELECT p.id, p.phone, u.phone AS user_phone, p.first_name, p.last_name
     FROM patients p
     LEFT JOIN users u ON u.id = p.user_id
     WHERE p.clinic_id = $1`,
    [clinicId],
  );
  const row = result.rows.find((item) => tail(item.phone || '') === fromTail || tail(item.user_phone || '') === fromTail);
  if (!row) return null;
  return { id: row.id, name: `${row.first_name} ${row.last_name}`.trim() };
}

async function latestAppointment(clinicId: string, patientId: string): Promise<{ id: string; doctorUserId: string | null } | null> {
  const result = await db.query<{ id: string; doctor_user_id: string | null }>(
    `SELECT a.id, d.user_id AS doctor_user_id
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     WHERE a.clinic_id = $1 AND a.patient_id = $2
     ORDER BY a.scheduled_at DESC
     LIMIT 1`,
    [clinicId, patientId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return { id: row.id, doctorUserId: row.doctor_user_id };
}

async function notifyReply(clinicId: string, patientName: string, body: string, appointmentId?: string, doctorUserId?: string | null) {
  const staff = await db.query<{ user_id: string }>(
    `SELECT user_id FROM memberships WHERE clinic_id = $1 AND role IN ('admin', 'secretary')`,
    [clinicId],
  );
  const userIds = new Set(staff.rows.map((row) => row.user_id));
  if (doctorUserId) userIds.add(doctorUserId);
  const title = 'رد على واتساب';
  const preview = body.length > 140 ? `${body.slice(0, 137)}…` : body;
  await Promise.all(
    [...userIds].map((userId) =>
      pushNotification({
        userId,
        type: 'system',
        messageKey: 'whatsappReply',
        title,
        body: patientName ? `${patientName}: ${preview}` : preview,
        data: {
          patientName: patientName || 'مريض',
          body: preview,
          ...(appointmentId ? { appointmentId } : {}),
        },
      }).catch(() => undefined),
    ),
  );
}

async function saveInbound(clinicId: string, from: string, body: string, externalId: string): Promise<void> {
  if (externalId) {
    const existing = await db.query<{ id: string }>('SELECT id FROM whatsapp_inbox WHERE external_id = $1 LIMIT 1', [externalId]);
    if (existing.rows[0]) return;
  }
  const phone = egyptInternationalDigits(from.replace(/@.*/, ''));
  const patient = await matchPatient(clinicId, phone);
  const appointment = patient ? await latestAppointment(clinicId, patient.id) : null;
  await db.query(
    `INSERT INTO whatsapp_inbox (
       id, clinic_id, patient_id, appointment_id, direction, phone, body, kind, external_id
     ) VALUES ($1, $2, $3, $4, 'inbound', $5, $6, 'reply', $7)`,
    [
      `in-${randomUUID()}`,
      clinicId,
      patient?.id ?? null,
      appointment?.id ?? null,
      phone,
      body,
      externalId || null,
    ],
  );
  await notifyReply(clinicId, patient?.name || '', body, appointment?.id, appointment?.doctorUserId);
  console.log(`WhatsApp clinic ${clinicId}: reply from ${phone}`);
}

function attachInbound(clinicId: string, client: WebClient): void {
  client.on('message', (message) => {
    const item = message as { from?: string; body?: string; fromMe?: boolean; id?: { _serialized?: string } };
    if (item.fromMe) return;
    const from = String(item.from || '');
    if (!from.endsWith('@c.us')) return;
    const body = String(item.body || '').trim();
    if (!body) return;
    void saveInbound(clinicId, from, body, String(item.id?._serialized || '')).catch((error: unknown) => {
      const text = error instanceof Error ? error.message : 'unknown error';
      console.error(`WhatsApp clinic ${clinicId}: reply save failed`, text);
    });
  });
}

export function clinicSessionSnapshot(clinicId: string): {
  state: ClinicWhatsAppLinkState;
  qr: string | null;
  phone: string | null;
  error: string | null;
} {
  const session = sessions.get(clinicId);
  if (!session) return { state: 'idle', qr: null, phone: null, error: null };
  return { state: session.state, qr: session.qr, phone: session.phone, error: session.error };
}

export function isClinicWhatsAppReady(clinicId: string): boolean {
  return sessions.get(clinicId)?.state === 'connected';
}

export async function clinicSendAvailability(clinicId: string): Promise<'ready' | 'offline' | 'unlinked'> {
  if (isClinicWhatsAppReady(clinicId)) return 'ready';
  const phone = sessions.get(clinicId)?.phone || (await savedPhone(clinicId));
  return phone ? 'offline' : 'unlinked';
}

export async function connectClinicWhatsApp(clinicId: string): Promise<void> {
  const session = sessionFor(clinicId);
  if (session.state === 'connected' || session.state === 'starting' || session.state === 'qr') return;
  if (session.client) {
    await session.client.destroy().catch(() => undefined);
    session.client = null;
  }
  if (session.starting) return;
  session.starting = true;
  session.state = 'starting';
  session.error = null;
  try {
    const wweb = require('whatsapp-web.js') as {
      Client: new (options: Record<string, unknown>) => WebClient;
      LocalAuth: new (options: { dataPath: string; clientId: string }) => unknown;
    };
    const onServer = process.env.RENDER === 'true';
    const executablePath = chromePath() ?? bundledChrome();
    const version = chromeVersion(executablePath);
    const client = new wweb.Client({
      authStrategy: new wweb.LocalAuth({ dataPath: sessionDir, clientId: clinicId }),
      authTimeoutMs: 120000,
      userAgent: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version} Safari/537.36`,
      evalOnNewDoc: () => {
        Object.defineProperty(navigator, 'platform', { get: () => 'Linux x86_64' });
        Object.defineProperty(navigator, 'userAgentData', { get: () => undefined });
        document.cookie = 'wa_build=w; path=/; max-age=31536000';
      },
      puppeteer: {
        headless: onServer,
        defaultViewport: null,
        ...(executablePath ? { executablePath } : {}),
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-blink-features=AutomationControlled',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--disable-extensions',
          '--disable-background-networking',
          '--no-zygote',
          '--single-process',
          '--renderer-process-limit=1',
          '--disable-features=UserAgentClientHint',
        ],
      },
    });
    client.on('qr', (qr) => {
      session.qr = String(qr);
      session.state = 'qr';
      session.phone = null;
      console.log(`WhatsApp clinic ${clinicId}: QR ready`);
    });
    client.on('authenticated', () => {
      session.qr = null;
    });
    client.on('auth_failure', (message) => {
      session.state = 'disconnected';
      session.error = message ? String(message) : 'auth failure';
      console.error(`WhatsApp clinic ${clinicId}: auth failure`, session.error);
    });
    client.on('ready', () => {
      const phone = egyptInternationalDigits(client.info?.wid?.user || '');
      session.phone = phone || session.phone;
      session.state = 'connected';
      session.qr = null;
      session.error = null;
      console.log(`WhatsApp clinic ${clinicId}: connected ${session.phone || ''}`);
      if (phone) void rememberPhone(clinicId, phone);
    });
    client.on('disconnected', (reason) => {
      session.state = 'disconnected';
      session.error = reason ? String(reason) : null;
      console.log(`WhatsApp clinic ${clinicId}: disconnected`, session.error || '');
    });
    attachInbound(clinicId, client);
    session.client = client;
    const giveUp = setTimeout(() => {
      if (session.state !== 'starting') return;
      session.state = 'disconnected';
      session.starting = false;
      session.error = 'فتح واتساب خد وقت أطول من اللازم واتوقف. استنى دقيقة واضغط ربط تاني.';
      void client.destroy().catch(() => undefined);
      session.client = null;
    }, 25000);
    const stopWaiting = () => clearTimeout(giveUp);
    client.on('qr', stopWaiting);
    client.on('ready', stopWaiting);
    void client
      .initialize()
      .catch((error: unknown) => {
        stopWaiting();
        session.state = 'disconnected';
        session.error = error instanceof Error ? error.message : 'failed to start';
        console.error(`WhatsApp clinic ${clinicId}: failed to start`, session.error);
      })
      .finally(() => {
        session.starting = false;
      });
  } catch (error) {
    session.starting = false;
    session.state = 'disconnected';
    session.error = error instanceof Error ? error.message : 'failed to start';
  }
}

export async function disconnectClinicWhatsApp(clinicId: string): Promise<void> {
  const session = sessions.get(clinicId);
  if (session?.client) {
    try {
      await session.client.logout();
    } catch {
      await session.client.destroy().catch(() => undefined);
    }
  }
  sessions.delete(clinicId);
  await db.query('UPDATE clinics SET whatsapp_phone = NULL, updated_at = now() WHERE id = $1', [clinicId]);
}

export async function sendClinicWhatsApp(clinicId: string, to: string, body: string): Promise<boolean> {
  const session = sessions.get(clinicId);
  const destination = egyptInternationalDigits(to);
  if (!session || session.state !== 'connected' || !session.client || !destination || !body.trim()) return false;
  try {
    await session.client.sendMessage(`${destination}@c.us`, body);
    console.log(`WhatsApp clinic ${clinicId}: sent to ${destination}`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    console.error(`WhatsApp clinic ${clinicId}: send failed`, message);
    return false;
  }
}

export async function resumeLinkedClinicSessions(): Promise<void> {
  const result = await db.query<{ id: string; whatsapp_phone: string | null }>(
    `SELECT id, whatsapp_phone FROM clinics WHERE whatsapp_phone IS NOT NULL AND btrim(whatsapp_phone) <> ''`,
  );
  for (const row of result.rows) {
    const session = sessionFor(row.id);
    session.phone = egyptInternationalDigits(row.whatsapp_phone || '') || session.phone;
    void connectClinicWhatsApp(row.id);
  }
  if (result.rows.length) console.log(`WhatsApp clinics: restoring ${result.rows.length} linked session(s)`);
}

export async function recordOutbound(input: {
  clinicId: string;
  patientId?: string | null;
  appointmentId?: string | null;
  phone: string;
  body: string;
  kind: 'prescription' | 'appointment';
}): Promise<void> {
  await db.query(
    `INSERT INTO whatsapp_inbox (
       id, clinic_id, patient_id, appointment_id, direction, phone, body, kind
     ) VALUES ($1, $2, $3, $4, 'outbound', $5, $6, $7)`,
    [
      `out-${randomUUID()}`,
      input.clinicId,
      input.patientId ?? null,
      input.appointmentId ?? null,
      egyptInternationalDigits(input.phone),
      input.body,
      input.kind,
    ],
  );
}
