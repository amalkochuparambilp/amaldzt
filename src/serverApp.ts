import express from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { AMAL_INFO, PARTNER_LOGOS, PROJECTS } from './data';

dotenv.config();

const app = express();

// CORS & Cache-Control Middleware
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json({ limit: '10mb' }));

// Normalize Vercel Serverless rewrite paths (/api/index?__path=...)
app.use((req, _res, next) => {
  const rewrittenPath = req.query?.__path;
  if (
    typeof rewrittenPath === 'string' &&
    (req.path === '/api/index' || req.path === '/index' || req.path === '/api/index.js')
  ) {
    const queryCopy: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.query)) {
      if (k !== '__path' && typeof v === 'string') {
        queryCopy[k] = v;
      }
    }
    const qs = new URLSearchParams(queryCopy).toString();
    req.url = `/api/${rewrittenPath.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
  }
  next();
});

// ============================================================================
// PUBLIC SITE & CONTACT API ENDPOINTS
// ============================================================================

interface ContactRateLimit {
  count: number;
  resetTime: number;
  lastRequestTime: number;
}
const contactRateLimits = new Map<string, ContactRateLimit>();
const mguResultRateLimits = new Map<string, { count: number; resetTime: number }>();

const MGU_API_BASE = 'https://ugpapi.mgu.ac.in/ugp/api';
const MGU_FETCH_TIMEOUT_MS = 12000;

const cleanupInterval = setInterval(() => {
  const now = Date.now();
  contactRateLimits.forEach((record, ip) => {
    if (now > record.resetTime) {
      contactRateLimits.delete(ip);
    }
  });
  mguResultRateLimits.forEach((record, ip) => {
    if (now > record.resetTime) {
      mguResultRateLimits.delete(ip);
    }
  });
}, 120000);
cleanupInterval.unref?.();

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.get('/api/contact/status', (_req, res) => {
  const hasToken = Boolean(process.env.TELEGRAM_BOT_TOKEN);
  const hasChatId = Boolean(process.env.TELEGRAM_CHAT_ID);
  res.json({
    configured: hasToken && hasChatId,
    service: 'telegram-direct'
  });
});

app.get('/api/logos', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  const activeLogos = PARTNER_LOGOS.filter((l) => l.active !== false);
  return res.json({ logos: activeLogos, count: activeLogos.length });
});

app.get('/api/knowledge/profile', (_req, res) => {
  const profilePath = path.join(process.cwd(), 'public', 'ai', 'profile.json');
  if (fs.existsSync(profilePath)) {
    return res.sendFile(profilePath);
  }
  return res.json({
    schema_version: '1.0',
    entity: {
      id: 'https://amalkp.online/#amal-k-p',
      '@type': 'Person',
      name: AMAL_INFO.name,
      jobTitle: AMAL_INFO.title,
      description: AMAL_INFO.summary,
      url: 'https://amalkp.online/'
    },
    projects: PROJECTS.map((p) => ({
      id: p.id,
      name: p.title,
      description: p.description,
      url: p.liveUrl,
      source_url: p.githubUrl
    })),
    last_updated: new Date().toISOString()
  });
});

app.post('/api/contact', async (req, res) => {
  try {
    const rawIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const now = Date.now();

    const existingLimit = contactRateLimits.get(rawIp);
    if (existingLimit) {
      if (now < existingLimit.resetTime) {
        if (now - existingLimit.lastRequestTime < 5000) {
          return res.status(429).json({
            success: false,
            error: 'Please wait a few seconds before submitting again.'
          });
        }
        if (existingLimit.count >= 5) {
          const waitMinutes = Math.ceil((existingLimit.resetTime - now) / 60000);
          return res.status(429).json({
            success: false,
            error: `Too many submissions from this connection. Please wait ${waitMinutes} minute${waitMinutes > 1 ? 's' : ''} before trying again.`
          });
        }
        existingLimit.count += 1;
        existingLimit.lastRequestTime = now;
      } else {
        contactRateLimits.set(rawIp, {
          count: 1,
          resetTime: now + 600000,
          lastRequestTime: now
        });
      }
    } else {
      contactRateLimits.set(rawIp, {
        count: 1,
        resetTime: now + 600000,
        lastRequestTime: now
      });
    }

    const { name, email, message, _hp } = req.body || {};

    if (_hp && typeof _hp === 'string' && _hp.trim().length > 0) {
      return res.json({
        success: true,
        message: 'Message sent successfully!'
      });
    }

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Please enter your name.'
      });
    }
    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Name must be between 2 and 100 characters.'
      });
    }

    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Please enter your email address.'
      });
    }
    const cleanEmail = email.trim();
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(cleanEmail) || cleanEmail.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Please provide a valid email address (e.g. name@example.com).'
      });
    }

    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Please enter your message.'
      });
    }
    const cleanMessage = message.trim();
    if (cleanMessage.length < 5) {
      return res.status(400).json({
        success: false,
        error: 'Message must be at least 5 characters long.'
      });
    }
    if (cleanMessage.length > 3000) {
      return res.status(400).json({
        success: false,
        error: 'Message is too long (maximum 3000 characters).'
      });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (botToken && chatId) {
      try {
        const formattedTelegramMessage = [
          '📩 New Contact Form Submission',
          '',
          `👤 Name: ${cleanName}`,
          `📧 Email: ${cleanEmail}`,
          `💬 Message: ${cleanMessage}`
        ].join('\n');

        const telegramApiUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
        await fetch(telegramApiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: formattedTelegramMessage,
            disable_web_page_preview: true
          })
        });
      } catch (tgErr) {
        console.warn('[Contact API] Telegram transmission warning:', tgErr);
      }
    }

    return res.json({
      success: true,
      message: 'Message delivered successfully!'
    });
  } catch (error: any) {
    console.error('[Contact API] Internal error processing submission:', error);
    return res.status(500).json({
      success: false,
      error: 'An internal server error occurred while sending your message. Please try again later.'
    });
  }
});

// ============================================================================
// MGU UGP EXAM RESULT PROXY ENDPOINTS
// ============================================================================

app.get('/api/mgu/exams', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  try {
    const upstream = await fetch(`${MGU_API_BASE}/getActiveExam`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(MGU_FETCH_TIMEOUT_MS),
    });

    if (!upstream.ok) {
      return res.status(502).json({
        success: false,
        error: 'Unable to load active examinations from MGU right now.',
      });
    }

    const payload: any = await upstream.json();
    const rawList = Array.isArray(payload?.activeexam) ? payload.activeexam : [];
    const exams = rawList
      .filter((item: any) => item && typeof item.examid !== 'undefined' && typeof item.examtitle === 'string')
      .map((item: any) => ({
        examid: Number(item.examid),
        examtitle: item.examtitle.trim(),
        semesterid: Number(item.semesterid) || 0,
        internship: Number(item.internship) || 0,
      }));

    return res.json({ success: true, activeexam: exams });
  } catch (err) {
    console.error('[MGU API] Active exams error:', err);
    return res.status(502).json({
      success: false,
      error: 'Could not reach the MGU examination server. Please try again.',
    });
  }
});

app.get('/api/mgu/captcha', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  try {
    const upstream = await fetch(`${MGU_API_BASE}/Result/GenerateCaptcha`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(MGU_FETCH_TIMEOUT_MS),
    });

    if (!upstream.ok) {
      return res.status(502).json({
        success: false,
        error: 'Unable to load CAPTCHA from MGU right now.',
      });
    }

    const payload: any = await upstream.json();
    if (!payload?.cap_img || typeof payload?.captcha_id === 'undefined') {
      return res.status(502).json({
        success: false,
        error: 'Received an invalid CAPTCHA response from MGU.',
      });
    }

    const rawImage = String(payload.cap_img).trim();
    const imageDataUrl = rawImage.startsWith('data:image/')
      ? rawImage
      : `data:image/png;base64,${rawImage}`;

    return res.json({
      success: true,
      captcha_id: String(payload.captcha_id),
      cap_img: imageDataUrl,
    });
  } catch (err) {
    console.error('[MGU API] Captcha error:', err);
    return res.status(502).json({
      success: false,
      error: 'Could not reach the MGU CAPTCHA service. Please retry.',
    });
  }
});

app.get('/api/mgu/result', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  try {
    const rawIp =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const now = Date.now();
    const rateRecord = mguResultRateLimits.get(rawIp);
    if (rateRecord && now < rateRecord.resetTime) {
      if (rateRecord.count >= 40) {
        return res.status(429).json({
          success: false,
          code: 'RATE_LIMITED',
          error: 'Too many result lookups in a short period. Please wait a few minutes.',
        });
      }
      rateRecord.count += 1;
    } else {
      mguResultRateLimits.set(rawIp, { count: 1, resetTime: now + 300000 });
    }

    const examid = typeof req.query.examid === 'string' ? req.query.examid.trim() : '';
    const prn = typeof req.query.prn === 'string' ? req.query.prn.trim().toUpperCase() : '';
    const captchaIn = typeof req.query.captcha_in === 'string' ? req.query.captcha_in.trim() : '';
    const captchaId = typeof req.query.captcha_id === 'string' ? req.query.captcha_id.trim() : '';

    if (!/^\d{1,6}$/.test(examid)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_INPUT',
        error: 'Please select a valid examination.',
      });
    }
    if (!/^[A-Z0-9/-]{4,32}$/.test(prn)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_INPUT',
        error: 'Please enter a valid PRN (alphanumeric, e.g. MG25101A5828).',
      });
    }
    if (!/^[A-Za-z0-9]{2,12}$/.test(captchaIn)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_INPUT',
        error: 'Please enter the CAPTCHA characters shown in the image.',
      });
    }
    if (!/^\d{1,12}$/.test(captchaId)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_INPUT',
        error: 'CAPTCHA session expired. Please refresh the CAPTCHA and try again.',
      });
    }

    const params = new URLSearchParams({
      examid,
      prn,
      captcha_in: captchaIn,
      captcha_id: captchaId,
    });

    const upstream = await fetch(`${MGU_API_BASE}/Result/PublicResultView?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(MGU_FETCH_TIMEOUT_MS),
    });

    const rawText = await upstream.text();
    let payload: any = null;
    try {
      payload = JSON.parse(rawText);
    } catch {
      payload = null;
    }

    if (!upstream.ok) {
      const upstreamMsg = typeof payload?.message === 'string' ? payload.message.trim() : '';
      const statusCode = typeof payload?.status_code === 'string' ? payload.status_code : '';

      if (upstream.status === 422 || statusCode === 'ERR60' || /captcha/i.test(upstreamMsg)) {
        return res.status(422).json({
          success: false,
          code: 'INVALID_CAPTCHA',
          error: upstreamMsg || 'Incorrect CAPTCHA. Please try again with the new code.',
        });
      }

      if (statusCode === 'ERR5' || /not found/i.test(upstreamMsg)) {
        return res.status(404).json({
          success: false,
          code: 'NOT_FOUND',
          error: 'No result found for this PRN in the selected examination.',
        });
      }

      return res.status(upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502).json({
        success: false,
        code: 'UPSTREAM_ERROR',
        error: upstreamMsg || 'MGU server could not retrieve this result right now.',
      });
    }

    if (!payload || (!payload.studentDetails && !Array.isArray(payload.courseDetails))) {
      return res.status(404).json({
        success: false,
        code: 'NOT_FOUND',
        error: 'No result details were returned for this PRN.',
      });
    }

    return res.json({
      success: true,
      data: payload,
    });
  } catch (err) {
    console.error('[MGU API] PublicResultView error:', err);
    return res.status(502).json({
      success: false,
      code: 'NETWORK_ERROR',
      error: 'Unable to connect to the MGU result server. Please try again.',
    });
  }
});

// SEO, AEO & AI Discovery Endpoints
app.get('/robots.txt', (_req, res) => {
  const filePath = path.join(process.cwd(), 'public', 'robots.txt');
  if (fs.existsSync(filePath)) {
    res.type('text/plain').sendFile(filePath);
  } else {
    res.type('text/plain').send('User-agent: *\nAllow: /\nSitemap: https://amalkp.online/sitemap.xml\n');
  }
});

app.get('/sitemap.xml', (_req, res) => {
  const filePath = path.join(process.cwd(), 'public', 'sitemap.xml');
  if (fs.existsSync(filePath)) {
    res.type('application/xml').sendFile(filePath);
  } else {
    res.status(404).send('Not Found');
  }
});

app.get(['/llms.txt', '/.well-known/llms.txt'], (_req, res) => {
  const filePath = path.join(process.cwd(), 'public', 'llms.txt');
  if (fs.existsSync(filePath)) {
    res.type('text/plain; charset=utf-8').sendFile(filePath);
  } else {
    res.status(404).send('Not Found');
  }
});

export { app };
export default app;
