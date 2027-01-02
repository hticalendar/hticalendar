import crypto from 'node:crypto';
import firebaseConfig from '../firebase-applet-config.json';

interface ApiRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status: (code: number) => { json: (data: unknown) => void };
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id?: string;
  token_uri?: string;
}

interface DoctorSplit {
  surgeonName: string;
  procedure: string;
}

interface SurgeryRecord {
  id: string;
  surgeryDate: string;
  startTime: string;
  durationMinutes: number;
  patientName: string;
  patientPhone: string;
  mrNumber: string;
  surgeonName: string;
  assistantName: string;
  procedureType: string;
  procedureOther: string;
  doctorProcedures: DoctorSplit[];
  graftCount: number;
  status: string;
}

const E164_REGEX = /^\+[0-9]{6,18}$/;
const DEFAULT_NOTIFY_PHONE = '+923015654336';
const CLINIC_WHATSAPP_DISPLAY = '0321-5000242';
const PKT_OFFSET_MINUTES = 5 * 60;
const DEFAULT_WINDOW_MIN_MINUTES = 90;
const DEFAULT_WINDOW_MAX_MINUTES = 150;
const DEFAULT_CLINIC_DOCTORS = new Set([
  'dr. m humayun mohmand',
  'dr. shahrukh mohmand',
  'dr. zehra aslam',
]);

function getBearerToken(headers?: Record<string, string | string[] | undefined>): string {
  const raw = headers?.authorization ?? headers?.Authorization;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith('Bearer ')) return '';
  return value.slice(7).trim();
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function strVal(field?: FirestoreValue): string {
  return typeof field?.stringValue === 'string' ? field.stringValue : '';
}

function numVal(field?: FirestoreValue): number {
  if (typeof field?.doubleValue === 'number') return field.doubleValue;
  if (typeof field?.integerValue === 'string') {
    const parsed = Number(field.integerValue);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function getPktNowParts(now: Date): { dateStr: string; minutesOfDay: number } {
  const shifted = new Date(now.getTime() + PKT_OFFSET_MINUTES * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  return {
    dateStr: `${year}-${month}-${day}`,
    minutesOfDay: hour * 60 + minute,
  };
}

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function minutesUntilSurgery(surgeryDate: string, startTime: string, now: Date): number | null {
  const dateParts = surgeryDate.split('-').map(Number);
  const timeParts = startTime.split(':').map(Number);
  if (dateParts.length !== 3 || timeParts.length !== 2) return null;
  const [y, m, d] = dateParts;
  const [hh, mm] = timeParts;
  if (![y, m, d, hh, mm].every(Number.isFinite)) return null;
  // Convert surgery wall-clock time in PKT (UTC+5) to UTC epoch ms
  const surgeryUtcMs = Date.UTC(y, m - 1, d, hh, mm, 0) - PKT_OFFSET_MINUTES * 60 * 1000;
  return Math.round((surgeryUtcMs - now.getTime()) / 60000);
}

function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function formatTimeRange(startTime: string, durationMinutes: number): string {
  const [hStr, mStr] = startTime.split(':');
  const startMin = (Number(hStr) || 0) * 60 + (Number(mStr) || 0);
  const endMin = (startMin + Math.max(30, durationMinutes || 360)) % (24 * 60);
  const endStr = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(
    endMin % 60
  ).padStart(2, '0')}`;
  return `${formatTime12h(startTime)} – ${formatTime12h(endStr)}`;
}

function formatProcedureDisplay(procedureType: string, procedureOther: string): string {
  if (procedureType === 'Other' && procedureOther.trim()) {
    return procedureOther.trim();
  }
  return procedureType || 'Hair Transplant Procedure';
}

function buildReminderMessage(surgery: SurgeryRecord, clinicName: string): string {
  const lines: string[] = [
    `*${clinicName}*`,
    'Reminder (Starting Soon — 2 Hours)',
    '----------------',
  ];
  if (surgery.mrNumber) lines.push(`MR No: ${surgery.mrNumber}`);
  if (surgery.patientName && surgery.patientName !== 'Booked Slot') {
    lines.push(`Patient: ${surgery.patientName}`);
  }
  lines.push(`Date: ${surgery.surgeryDate}`);
  lines.push(`Time: ${formatTimeRange(surgery.startTime, surgery.durationMinutes)}`);
  lines.push(`Procedure: ${formatProcedureDisplay(surgery.procedureType, surgery.procedureOther)}`);

  if (surgery.doctorProcedures.length > 1) {
    for (const dp of surgery.doctorProcedures) {
      lines.push(`• ${dp.procedure} — ${dp.surgeonName}`);
    }
  } else if (surgery.surgeonName) {
    lines.push(`Primary Surgeon: ${surgery.surgeonName}`);
  }
  const assistantClean = surgery.assistantName.trim();
  if (
    surgery.doctorProcedures.length <= 1 &&
    assistantClean &&
    assistantClean.toLowerCase() !== surgery.surgeonName.trim().toLowerCase()
  ) {
    lines.push(`Assistant: ${assistantClean}`);
  }
  if (surgery.graftCount > 0) {
    lines.push(`Grafts: ${surgery.graftCount.toLocaleString()}`);
  }
  lines.push(`WhatsApp: ${CLINIC_WHATSAPP_DISPLAY}`);
  lines.push('Calendar: https://hticalendar.vercel.app');
  return lines.join('\n');
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const tokenUri = 'https://oauth2.googleapis.com/token';
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const privateKey = sa.private_key.replace(/\\n/g, '\n');
  const signature = base64UrlEncode(signer.sign(privateKey));
  const jwt = `${signingInput}.${signature}`;

  const tokenRes = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }).toString(),
  });
  if (!tokenRes.ok) {
    throw new Error('Failed to authenticate service account.');
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Missing access token from Google OAuth.');
  }
  return tokenData.access_token;
}

async function sendViaTwilio(
  phones: string[],
  message: string
): Promise<{ sentCount: number; failedCount: number }> {
  const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const smsFrom = (process.env.TWILIO_SMS_FROM || '').trim();
  const whatsappFrom = (process.env.TWILIO_WHATSAPP_FROM || '').trim();

  if (!/^[A-Za-z0-9]{20,64}$/.test(sid) || !authToken) {
    return { sentCount: 0, failedCount: phones.length };
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
  const basicAuth = Buffer.from(`${sid}:${authToken}`).toString('base64');
  let sentCount = 0;
  let failedCount = 0;

  for (const phone of phones) {
    let delivered = false;
    if (whatsappFrom) {
      const toWa = phone.startsWith('whatsapp:') ? phone : `whatsapp:${phone}`;
      const fromWa = whatsappFrom.startsWith('whatsapp:') ? whatsappFrom : `whatsapp:${whatsappFrom}`;
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ From: fromWa, To: toWa, Body: message }).toString(),
        });
        if (res.ok) delivered = true;
      } catch {
        // Handled by delivered flag
      }
    }
    if (smsFrom) {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({ From: smsFrom, To: phone, Body: message }).toString(),
        });
        if (res.ok) delivered = true;
      } catch {
        // Handled by delivered flag
      }
    }
    if (delivered) sentCount += 1;
    else failedCount += 1;
  }

  return { sentCount, failedCount };
}

async function sendViaMetaWhatsApp(
  phones: string[],
  message: string,
  surgery: SurgeryRecord
): Promise<{ sentCount: number; failedCount: number }> {
  const token = (process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const templateName = (process.env.WHATSAPP_REMINDER_TEMPLATE_NAME || process.env.WHATSAPP_TEMPLATE_NAME || '').trim();
  const templateLang = (process.env.WHATSAPP_TEMPLATE_LANG || 'en').trim();

  if (!token || !/^[0-9]{5,32}$/.test(phoneId)) {
    return { sentCount: 0, failedCount: phones.length };
  }

  const endpoint = `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneId)}/messages`;
  let sentCount = 0;
  let failedCount = 0;

  for (const phone of phones) {
    const waDigits = phone.replace(/\D/g, '');
    const payload = templateName
      ? {
          messaging_product: 'whatsapp',
          to: waDigits,
          type: 'template',
          template: {
            name: templateName,
            language: { code: templateLang },
            components: [
              {
                type: 'body',
                parameters: [
                  { type: 'text', text: surgery.patientName || 'Patient' },
                  { type: 'text', text: surgery.surgeryDate },
                  { type: 'text', text: formatTimeRange(surgery.startTime, surgery.durationMinutes) },
                  {
                    type: 'text',
                    text: formatProcedureDisplay(surgery.procedureType, surgery.procedureOther),
                  },
                ],
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          to: waDigits,
          type: 'text',
          text: { body: message },
        };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) sentCount += 1;
      else failedCount += 1;
    } catch {
      failedCount += 1;
    }
  }

  return { sentCount, failedCount };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ ok: false, reason: 'Method not allowed.' });
    return;
  }

  const cronSecret = (process.env.CRON_SECRET || '').trim();
  const providedToken = getBearerToken(req.headers);
  if (!cronSecret || !providedToken || !timingSafeEqualString(providedToken, cronSecret)) {
    res.status(401).json({ ok: false, reason: 'Unauthorized.' });
    return;
  }

  const hasTwilio = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      (process.env.TWILIO_SMS_FROM || process.env.TWILIO_WHATSAPP_FROM)
  );
  const hasMeta = Boolean(
    process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  if (!hasTwilio && !hasMeta) {
    res.status(200).json({
      ok: false,
      configured: false,
      reason: 'WhatsApp/SMS provider credentials not configured in Vercel.',
    });
    return;
  }

  const rawServiceAccount = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!rawServiceAccount) {
    res.status(200).json({
      ok: false,
      configured: false,
      reason: 'FIREBASE_SERVICE_ACCOUNT_JSON not configured in Vercel.',
    });
    return;
  }

  let sa: ServiceAccount;
  try {
    sa = JSON.parse(rawServiceAccount) as ServiceAccount;
    if (!sa.client_email || !sa.private_key) {
      throw new Error('Incomplete service account JSON.');
    }
  } catch {
    res.status(500).json({ ok: false, reason: 'Invalid FIREBASE_SERVICE_ACCOUNT_JSON.' });
    return;
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID || sa.project_id || firebaseConfig.projectId;
  const databaseId = process.env.FIREBASE_DATABASE_ID || firebaseConfig.firestoreDatabaseId;

  const minWinRaw = Number(process.env.REMINDER_WINDOW_MIN_MINUTES);
  const maxWinRaw = Number(process.env.REMINDER_WINDOW_MAX_MINUTES);
  const minWindow =
    Number.isFinite(minWinRaw) && minWinRaw >= 0 && minWinRaw <= 720
      ? minWinRaw
      : DEFAULT_WINDOW_MIN_MINUTES;
  const maxWindow =
    Number.isFinite(maxWinRaw) && maxWinRaw > minWindow && maxWinRaw <= 1440
      ? maxWinRaw
      : DEFAULT_WINDOW_MAX_MINUTES;

  try {
    const accessToken = await getGoogleAccessToken(sa);
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents`;
    const authHeaders = {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    };

    // Load clinic settings & surgeon phones
    let clinicName = 'HTI Hair Transplant Clinic';
    let adminPhone1 = DEFAULT_NOTIFY_PHONE;
    let adminPhone2 = DEFAULT_NOTIFY_PHONE;
    const settingsRes = await fetch(`${baseUrl}/settings/clinic`, { headers: authHeaders });
    if (settingsRes.ok) {
      const doc = (await settingsRes.json()) as FirestoreDocument;
      clinicName = strVal(doc.fields?.clinicName) || clinicName;
      adminPhone1 = strVal(doc.fields?.adminNotifyPhone1).trim() || DEFAULT_NOTIFY_PHONE;
      adminPhone2 = strVal(doc.fields?.adminNotifyPhone2).trim() || DEFAULT_NOTIFY_PHONE;
    }

    const surgeonPhoneMap = new Map<string, string>();
    const surgeonsRes = await fetch(`${baseUrl}/surgeons?pageSize=100`, { headers: authHeaders });
    if (surgeonsRes.ok) {
      const list = (await surgeonsRes.json()) as { documents?: FirestoreDocument[] };
      for (const doc of list.documents || []) {
        const name = strVal(doc.fields?.name).trim().toLowerCase();
        const phone = strVal(doc.fields?.phone).trim();
        if (name && E164_REGEX.test(phone)) surgeonPhoneMap.set(name, phone);
      }
    }

    // Query surgeries scheduled today or tomorrow (PKT)
    const now = new Date();
    const { dateStr: todayPkt } = getPktNowParts(now);
    const tomorrowPkt = shiftDateStr(todayPkt, 1);

    const queryRes = await fetch(`${baseUrl}:runQuery`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'surgeries' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'surgeryDate' },
              op: 'IN',
              value: {
                arrayValue: {
                  values: [{ stringValue: todayPkt }, { stringValue: tomorrowPkt }],
                },
              },
            },
          },
          limit: 200,
        },
      }),
    });

    if (!queryRes.ok) {
      res.status(502).json({ ok: false, reason: 'Failed to query upcoming surgeries.' });
      return;
    }

    const rows = (await queryRes.json()) as Array<{ document?: FirestoreDocument }>;
    let checked = 0;
    let dueCount = 0;
    let sentSurgeries = 0;
    let skippedAlreadySent = 0;
    let totalSentMessages = 0;
    let totalFailedMessages = 0;

    for (const row of rows) {
      const doc = row.document;
      if (!doc?.name || !doc.fields) continue;
      checked += 1;

      const id = doc.name.split('/').pop() || '';
      const f = doc.fields;
      const status = strVal(f.status);
      if (status === 'Cancelled' || status === 'Completed') continue;

      const surgeryDate = strVal(f.surgeryDate);
      const startTime = strVal(f.startTime);
      const minsUntil = minutesUntilSurgery(surgeryDate, startTime, now);
      if (minsUntil === null || minsUntil < minWindow || minsUntil > maxWindow) continue;
      dueCount += 1;

      const logId = `${id}_2h_${surgeryDate}_${startTime.replace(':', '')}`;
      const logUrl = `${baseUrl}/reminderLogs/${encodeURIComponent(logId)}`;
      const existingLog = await fetch(logUrl, { headers: authHeaders });
      if (existingLog.ok) {
        skippedAlreadySent += 1;
        continue;
      }

      const doctorProcedures: DoctorSplit[] = [];
      for (const item of f.doctorProcedures?.arrayValue?.values || []) {
        const mf = item.mapValue?.fields;
        const sName = strVal(mf?.surgeonName).trim();
        const proc = strVal(mf?.procedure).trim();
        if (sName && proc) doctorProcedures.push({ surgeonName: sName, procedure: proc });
      }

      const surgery: SurgeryRecord = {
        id,
        surgeryDate,
        startTime,
        durationMinutes: numVal(f.durationMinutes) || 360,
        patientName: strVal(f.patientName),
        patientPhone: strVal(f.patientPhone).trim(),
        mrNumber: strVal(f.mrNumber).trim(),
        surgeonName: strVal(f.surgeonName).trim(),
        assistantName: strVal(f.assistantName).trim(),
        procedureType: strVal(f.procedureType),
        procedureOther: strVal(f.procedureOther),
        doctorProcedures,
        graftCount: numVal(f.graftCount),
        status,
      };

      const uniquePhones: string[] = [];
      const seenPhones = new Set<string>();
      const pushPhone = (raw: string) => {
        const clean = raw.trim();
        if (!E164_REGEX.test(clean) || seenPhones.has(clean)) return;
        seenPhones.add(clean);
        uniquePhones.push(clean);
      };

      pushPhone(surgery.patientPhone);
      const doctorNames = new Set<string>();
      if (surgery.surgeonName) doctorNames.add(surgery.surgeonName);
      for (const dp of surgery.doctorProcedures) doctorNames.add(dp.surgeonName);
      if (surgery.assistantName) doctorNames.add(surgery.assistantName);
      for (const dName of doctorNames) {
        const key = dName.trim().toLowerCase();
        const mapped = surgeonPhoneMap.get(key) || (DEFAULT_CLINIC_DOCTORS.has(key) ? DEFAULT_NOTIFY_PHONE : '');
        if (mapped) pushPhone(mapped);
      }
      pushPhone(adminPhone1);
      pushPhone(adminPhone2);

      if (uniquePhones.length === 0) continue;

      const message = buildReminderMessage(surgery, clinicName);
      const result = hasTwilio
        ? await sendViaTwilio(uniquePhones, message)
        : await sendViaMetaWhatsApp(uniquePhones, message, surgery);

      totalSentMessages += result.sentCount;
      totalFailedMessages += result.failedCount;

      if (result.sentCount > 0) {
        sentSurgeries += 1;
        await fetch(logUrl, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({
            fields: {
              surgeryId: { stringValue: id },
              surgeryDate: { stringValue: surgeryDate },
              startTime: { stringValue: startTime },
              sentCount: { integerValue: String(result.sentCount) },
              failedCount: { integerValue: String(result.failedCount) },
              provider: { stringValue: hasTwilio ? 'twilio' : 'whatsapp_cloud' },
              sentAt: { timestampValue: now.toISOString() },
            },
          }),
        });
      }
    }

    res.status(200).json({
      ok: true,
      checked,
      dueCount,
      sentSurgeries,
      skippedAlreadySent,
      totalSentMessages,
      totalFailedMessages,
      windowMinutes: [minWindow, maxWindow],
    });
  } catch {
    res.status(500).json({ ok: false, reason: 'Cron reminder execution error.' });
  }
}
