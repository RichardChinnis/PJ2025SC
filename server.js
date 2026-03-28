// server.js — Express app for Project 2025 Scorecard
require('dotenv').config();
const path = require('path');
const express = require('express');
const nunjucks = require('nunjucks');
const queries = require('./queries');
const bus = require('./events');

// SSE connection management
const sseClients = new Set();
let debounceTimer = null;

const app = express();
const basePath = process.env.BASE_PATH || '';

// Configure Nunjucks
const env = nunjucks.configure(path.join(__dirname, 'views'), {
  autoescape: true,
  express: app,
});

// Register custom filters
env.addFilter('toFixed', (num, digits) => {
  if (typeof num !== 'number' || isNaN(num)) return '0.00';
  return num.toFixed(digits);
});

env.addFilter('dateShort', (val) => {
  if (!val) return '';
  const d = new Date(val);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${String(d.getUTCFullYear()).slice(2)}`;
});

// Static files
app.use(basePath + '/static', express.static(path.join(__dirname, 'public')));

// In-memory cache with version-based invalidation
const cache = { version: null, pages: {} };

async function getCachedPage(pageKey, renderFn) {
  const version = await queries.getVersion();
  if (version !== cache.version) {
    cache.pages = {};
    cache.version = version;
  }
  if (cache.pages[pageKey]) {
    return cache.pages[pageKey];
  }
  const html = await renderFn();
  cache.pages[pageKey] = html;
  return html;
}

// Helper to render a template and return HTML string
function render(template, context) {
  return new Promise((resolve, reject) => {
    env.render(template, { ...context, basePath }, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

// Routes
app.get(basePath + '/', async (req, res) => {
  try {
    const html = await getCachedPage('dashboard', async () => {
      const [overall, sections] = await Promise.all([
        queries.getOverall(),
        queries.getSections(),
      ]);
      const meta = {
        source: 'Project 2025: Mandate for Leadership',
        evaluation_date: '2025',
      };
      return render('dashboard.njk', { overall, sections, meta });
    });
    res.type('html').send(html);
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).send('Internal Server Error');
  }
});

app.get(basePath + '/chapter/:key', async (req, res) => {
  try {
    const key = req.params.key;
    const fragment = req.query.fragment === '1';
    const cacheKey = fragment ? `fragment:${key}` : `chapter:${key}`;
    const template = fragment ? 'chapter-fragment.njk' : 'chapter.njk';

    const html = await getCachedPage(cacheKey, async () => {
      const chapter = await queries.getChapter(key);
      if (!chapter) return null;
      return render(template, { chapter });
    });
    if (html === null) {
      return res.status(404).send('Chapter not found');
    }
    res.type('html').send(html);
  } catch (err) {
    console.error('Chapter error:', err);
    res.status(500).send('Internal Server Error');
  }
});

// Lightweight JSON endpoint for chapter scores (used by SSE client)
app.get(basePath + '/chapter/:key/scores', async (req, res) => {
  try {
    const scores = await queries.getChapterScores(req.params.key);
    if (!scores) return res.status(404).json({ error: 'Chapter not found' });
    res.json(scores);
  } catch (err) {
    console.error('Chapter scores error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// SSE endpoint for live updates
app.get(basePath + '/events', async (req, res) => {
  // Set SSE headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  });

  // Send current state immediately
  try {
    const [version, overall, sections] = await Promise.all([
      queries.getVersion(),
      queries.getOverall(),
      queries.getSections(),
    ]);
    const payload = JSON.stringify({ version, overall, sections });
    res.write(`id:${version}\ndata:${payload}\n\n`);
  } catch (err) {
    console.error('SSE initial push error:', err.message);
  }

  // Add to active connections
  sseClients.add(res);

  // Heartbeat every 30s to keep connection alive through proxies
  const heartbeat = setInterval(() => {
    res.write(':heartbeat\n\n');
  }, 30000);

  // Clean up on disconnect
  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
});

// Listen for version changes from watcher, debounce rapid updates
bus.on('version:changed', () => {
  // Eager cache invalidation
  cache.pages = {};
  cache.version = null;

  // Debounce: wait 500ms for rapid successive updates to settle
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(async () => {
    try {
      const [version, overall, sections] = await Promise.all([
        queries.getVersion(),
        queries.getOverall(),
        queries.getSections(),
      ]);
      cache.version = version;
      const payload = JSON.stringify({ version, overall, sections });
      const message = `id:${version}\ndata:${payload}\n\n`;
      for (const client of sseClients) {
        try {
          client.write(message);
        } catch (err) {
          sseClients.delete(client);
        }
      }
    } catch (err) {
      console.error('SSE push error:', err.message);
    }
  }, 500);
});

// Start server only when run directly
if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
  });

  // Start inbox watcher alongside server
  const { startWatcher } = require('./watcher');
  startWatcher();
}

module.exports = app;
