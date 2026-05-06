/**
 * brain-bridge.js — Express Server for Railway
 * Forwards scan/signal requests from frontend → Railway Brain
 *
 * Env vars to set in Railway dashboard:
 *   BRAIN_URL  = https://your-brain.railway.app
 *   BRAIN_KEY  = your-brain-api-key
 *   PORT       = 8000 (default)
 */

const express = require('express');
const app = express();

const BRAIN_URL = process.env.BRAIN_URL || '';
const BRAIN_KEY = process.env.BRAIN_KEY || '';
const PORT = process.env.PORT || 8000;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

// Middleware
app.use(express.json());

// CORS preflight
app.options('*', (req, res) => {
  res.set(CORS_HEADERS);
  res.sendStatus(200);
});

// Add CORS to all responses
app.use((req, res, next) => {
  res.set(CORS_HEADERS);
  next();
});

// Health check
app.get('/', (req, res) => {
  res.json({ ok: true, bridge: 'active', hasBrain: !!BRAIN_URL });
});

app.get('/health', (req, res) => {
  res.json({ ok: true, bridge: 'active', hasBrain: !!BRAIN_URL });
});

// Proxy endpoint for /scan and /signal
app.post('/:endpoint', async (req, res) => {
  const endpoint = req.params.endpoint;

  // Validate endpoint
  if (!['scan', 'signal'].includes(endpoint)) {
    return res.status(400).json({ error: 'Invalid endpoint. Use /scan or /signal' });
  }

  if (!BRAIN_URL) {
    return res.status(503).json({ error: 'BRAIN_URL not configured in Railway environment variables' });
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const response = await fetch(BRAIN_URL.replace(/\/$/, '') + '/' + endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${BRAIN_KEY}`,
      },
      body: JSON.stringify(req.body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    const data = await response.json().catch(() => ({ error: 'Non-JSON response from Brain' }));

    return res.status(response.ok ? 200 : response.status).json(data);
  } catch (err) {
    if (err.name === 'AbortError') {
      return res.status(504).json({ error: 'Brain request timeout' });
    }
    return res.status(502).json({ error: `Brain unreachable: ${err.message}` });
  }
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Start server
app.listen(PORT, () => {
  console.log(`🧠 Brain Bridge running on port ${PORT}`);
  console.log(`Brain URL: ${BRAIN_URL || '(not set)'}`);
});
