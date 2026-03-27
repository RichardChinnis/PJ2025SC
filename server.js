// server.js — Express app for Project 2025 Scorecard
require('dotenv').config();
const path = require('path');
const express = require('express');
const nunjucks = require('nunjucks');
const queries = require('./queries');

const app = express();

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
app.use(express.static(path.join(__dirname, 'public')));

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
    env.render(template, context, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

// Routes
app.get('/', async (req, res) => {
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

app.get('/chapter/:key', async (req, res) => {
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
