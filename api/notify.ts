import firebaseConfig from '../firebase-applet-config.json';

interface ApiRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => { json: (data: unknown) => void };
}

interface RecipientInput {
  role?: string;
  name?: string;
  phone?: string;
}

interface NotifyBody {
  recipients?: RecipientInput[];
  message?: string;
}

const E164_REGEX = /^\+[0-9]{6,18}$/;
const BOOTSTRAPPED_ADMIN_EMAIL = 'hticalendar20@gmail.com';
const MAX_RECIPIENTS = 10;
const MAX_MESSAGE_LENGTH = 1500;

function getBearerToken(headers?: Record<string, string | string[] | undefined>): string {
  const raw = headers?.authorization ?? headers?.Authorization;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith('Bearer ')) return '';
  return value.slice(7).trim();
}

function parseBody(body: unknown): NotifyBody | null {
  if (!body) return null;
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body) as unknown;
      return typeof parsed === 'object' && parsed !== null ? (parsed as NotifyBody) : null;
    } catch {
      return null;
    }
  }
  return typeof body === 'object' ? (body as NotifyBody) : null;
}

async function verifyAuthorizedStaff(
  idToken: string
): Promise<{ ok: true; email: string } | { ok: false; status: number; reason: string }> {
  const apiKey = process.env.FIREBASE_WEB_API_KEY || firebaseConfig.apiKey;
  const projectId = process.env.FIREBASE_PROJECT_ID || firebaseConfig.projectId;
  const databaseId = process.env.FIREBASE_DATABASE_ID || firebaseConfig.firestoreDatabaseId;

  if (!apiKey || !projectId || !databaseId) {
    return { ok: false, status: 500, reason: 'Firebase verification config missing.' };
  }

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!lookupRes.ok) {
    return { ok: false, status: 401, reason: 'Invalid or expired authentication token.' };
  }

  const lookupData = (await lookupRes.json()) as {
    users?: Array<{ email?: string; emailVerified?: boolean }>;
  };
  const user = lookupData.users?.[0];
  const email = user?.email?.trim().toLowerCase() || '';

  if (!email || !user?.emailVerified) {
    return { ok: false, status: 401, reason: 'Verified account required.' };
  }

  if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return { ok: true, email };
  }

  const staffUrl =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
    `/databases/${encodeURIComponent(databaseId)}` +
    `/documents/staff/${encodeURIComponent(email)}`;

  const staffRes = await fetch(staffUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });

  if (!staffRes.ok) {
    return { ok: false, status: 403, reason: 'Not authorized to send notifications.' };
  }

  const staffDoc = (await staffRes.json()) as {
    fields?: {
      active?: { booleanValue?: boolean };
      role?: { stringValue?: string };
    };
  };

  const active = staffDoc.fields?.active?.booleanValue === true;
  const role = staffDoc.fields?.role?.stringValue || '';

  if (!active || (role !== 'admin' && role !== 'editor')) {
    return { ok: false, status: 403, reason: 'Editor or Admin permission required.' };
  }

  return { ok: true, email };
}

async function sendViaTwilio(
  phones: string[],
  message: string
): Promise<{ sentCount: number; failedCount: number; channels: string[] }> {
  const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const authToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const smsFrom = (process.env.TWILIO_SMS_FROM || '').trim();
  const whatsappFrom = (process.env.TWILIO_WHATSAPP_FROM || '').trim();

  if (!/^[A-Za-z0-9]{20,64}$/.test(sid) || !authToken) {
    return { sentCount: 0, failedCount: phones.length, channels: [] };
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
  const basicAuth = Buffer.from(`${sid}:${authToken}`).toString('base64');
  const channels: string[] = [];
  if (whatsappFrom) channels.push('whatsapp');
  if (smsFrom) channels.push('sms');

  let sentCount = 0;
  let failedCount = 0;

  for (const phone of phones) {
    let deliveredForRecipient = false;

    if (whatsappFrom) {
      const toWa = phone.startsWith('whatsapp:') ? phone : `whatsapp:${phone}`;
      const fromWa = whatsappFrom.startsWith('whatsapp:') ? whatsappFrom : `whatsapp:${whatsappFrom}`;
      const form = new URLSearchParams({ From: fromWa, To: toWa, Body: message });
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        if (res.ok) deliveredForRecipient = true;
      } catch {
        // Count failure if no other channel succeeds
      }
    }

    if (smsFrom) {
      const form = new URLSearchParams({ From: smsFrom, To: phone, Body: message });
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        if (res.ok) deliveredForRecipient = true;
      } catch {
        // Count failure if no other channel succeeds
      }
    }

    if (deliveredForRecipient) sentCount += 1;
    else failedCount += 1;
  }

  return { sentCount, failedCount, channels };
}

async function sendViaMetaWhatsApp(
  phones: string[],
  message: string
): Promise<{ sentCount: number; failedCount: number }> {
  const token = (process.env.WHATSAPP_CLOUD_TOKEN || '').trim();
  const phoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const templateName = (process.env.WHATSAPP_TEMPLATE_NAME || '').trim();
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
                  {
                    type: 'text',
                    text: message
                      .replace(/[\r\n\t]+/g, ' | ')
                      .replace(/ {2,}/g, ' ')
                      .trim()
                      .slice(0, 1024),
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
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, reason: 'Method not allowed.' });
    return;
  }

  const idToken = getBearerToken(req.headers);
  if (!idToken) {
    res.status(401).json({ ok: false, reason: 'Missing authentication token.' });
    return;
  }

  try {
    const authResult = await verifyAuthorizedStaff(idToken);
    if (!authResult.ok) {
      res.status(authResult.status).json({ ok: false, reason: authResult.reason });
      return;
    }

    const body = parseBody(req.body);
    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!rawMessage || rawMessage.length > MAX_MESSAGE_LENGTH) {
      res.status(400).json({ ok: false, reason: 'Message must be between 1 and 1500 characters.' });
      return;
    }

    const rawRecipients = Array.isArray(body?.recipients) ? body.recipients : [];
    if (rawRecipients.length === 0 || rawRecipients.length > MAX_RECIPIENTS) {
      res.status(400).json({ ok: false, reason: `Provide 1 to ${MAX_RECIPIENTS} recipients.` });
      return;
    }

    const uniquePhones: string[] = [];
    const seen = new Set<string>();
    for (const item of rawRecipients) {
      const phone = typeof item?.phone === 'string' ? item.phone.trim() : '';
      if (!E164_REGEX.test(phone)) continue;
      if (seen.has(phone)) continue;
      seen.add(phone);
      uniquePhones.push(phone);
    }

    if (uniquePhones.length === 0) {
      res.status(400).json({ ok: false, reason: 'No valid phone numbers provided.' });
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
        reason: 'SMS/WhatsApp API credentials not configured yet.',
      });
      return;
    }

    if (hasTwilio) {
      const { sentCount, failedCount, channels } = await sendViaTwilio(uniquePhones, rawMessage);
      res.status(200).json({
        ok: sentCount > 0,
        configured: true,
        provider: 'twilio',
        channels,
        sentCount,
        failedCount,
      });
      return;
    }

    const { sentCount, failedCount } = await sendViaMetaWhatsApp(uniquePhones, rawMessage);
    res.status(200).json({
      ok: sentCount > 0,
      configured: true,
      provider: 'whatsapp_cloud',
      channels: ['whatsapp'],
      sentCount,
      failedCount,
    });
  } catch {
    res.status(500).json({ ok: false, reason: 'Notification service error.' });
  }
}
