# SSE Live Dashboard Updates — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Push real-time score and stat updates to the dashboard and chapter detail panel via Server-Sent Events when the database version changes.

**Architecture:** Shared EventEmitter signals watcher to server. SSE endpoint pushes structured JSON to connected browsers. Client-side JS walks DOM by data attributes to update numbers and colors in place. Lightweight JSON endpoint serves chapter-level scores for the detail panel.

**Tech Stack:** Node.js EventEmitter, Express SSE endpoint, native browser EventSource API, Nunjucks data attributes, existing PostgreSQL queries.

**Spec:** `docs/superpowers/specs/2026-03-28-sse-live-updates-design.md`

---

### Task 1: Create shared event bus module

**Files:**
- Create: `events.js`

- [ ] **Step 1: Create events.js**

```js
// events.js — Shared event bus for watcher → server communication
const { EventEmitter } = require('events');
module.exports = new EventEmitter();
```

- [ ] **Step 2: Commit**

```bash
git add events.js
git commit -m "feat: add shared EventEmitter bus for SSE"
```

---

### Task 2: Wire watcher to emit version:changed

**Files:**
- Modify: `watcher.js:1-5` (add bus import)
- Modify: `watcher.js:220-222` (emit after bumpVersion)

- [ ] **Step 1: Import event bus in watcher.js**

At the top of `watcher.js`, after the existing requires, add:

```js
const bus = require('./events');
```

- [ ] **Step 2: Emit event after bumpVersion**

In the `processFile` function, after `await bumpVersion();`, add `bus.emit('version:changed');` so it reads:

```js
    await bumpVersion();
    bus.emit('version:changed');
    const dest = moveToProcessed(filepath, filename);
```

- [ ] **Step 3: Verify watcher still starts cleanly**

Run: `timeout 5 node server.js 2>&1 || true`

Expected: Server starts, watcher starts, no errors. Process exits after timeout.

- [ ] **Step 4: Commit**

```bash
git add watcher.js
git commit -m "feat: emit version:changed event after watcher processes files"
```

---

### Task 3: Add SSE endpoint and connection management to server

**Files:**
- Modify: `server.js` (add SSE route, connection Set, heartbeat, debounced push, eager cache invalidation)

- [ ] **Step 1: Add imports and connection state at the top of server.js**

After `const queries = require('./queries');` add:

```js
const bus = require('./events');

// SSE connection management
const sseClients = new Set();
let debounceTimer = null;
```

- [ ] **Step 2: Add the SSE endpoint route**

Before the `// Start server only when run directly` block (before `if (require.main === module)`), add:

```js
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
```

- [ ] **Step 3: Add the debounced version:changed listener**

After the SSE endpoint route, add:

```js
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
```

- [ ] **Step 4: Verify SSE endpoint works**

Run: `node server.js &` then:

```bash
curl -N -H "Accept: text/event-stream" http://localhost:3004/pj2025sc/events 2>&1 | head -5
```

Expected: First line starts with `id:`, second line starts with `data:{`, contains `version`, `overall`, `sections` keys.

Kill the background server after testing.

- [ ] **Step 5: Commit**

```bash
git add server.js
git commit -m "feat: add SSE endpoint with debounced push and eager cache invalidation"
```

---

### Task 4: Add chapter scores JSON endpoint

**Files:**
- Modify: `queries.js` (add getChapterScores function)
- Modify: `server.js` (add new route)
- Modify: `test/server.test.js` (add tests)

- [ ] **Step 1: Add getChapterScores query function**

In `queries.js`, before `module.exports`, add:

```js
/**
 * Returns lightweight chapter scores for SSE detail panel updates.
 * Only numeric data — no text, evidence, or author info.
 */
async function getChapterScores(key) {
  const { rows: aggRows } = await db.query(
    `SELECT
      ROUND(AVG(s.score)::numeric, 2)::float AS mean_score,
      ROUND(
        100.0 * COUNT(*) FILTER (WHERE s.score > 0)
        / NULLIF(COUNT(s.score), 0), 1
      )::float AS pct_advancing,
      COUNT(p.id)::int AS total,
      COUNT(*) FILTER (WHERE s.score = 2)::int AS plus2,
      COUNT(*) FILTER (WHERE s.score = 1)::int AS plus1,
      COUNT(*) FILTER (WHERE s.score = 0)::int AS zero,
      COUNT(*) FILTER (WHERE s.score = -1)::int AS minus1,
      COUNT(*) FILTER (WHERE s.score = -2)::int AS minus2,
      COUNT(*) FILTER (WHERE s.score IS NULL)::int AS na
    FROM proposals p
    LEFT JOIN scores s ON s.proposal_id = p.id
    WHERE p.chapter_key = $1`,
    [key]
  );
  if (!aggRows.length) return null;
  const a = aggRows[0];

  const { rows: proposalRows } = await db.query(
    `SELECT p.id, s.score
    FROM proposals p
    LEFT JOIN scores s ON s.proposal_id = p.id
    WHERE p.chapter_key = $1
    ORDER BY p.id`,
    [key]
  );

  return {
    mean_score: a.mean_score,
    pct_advancing: a.pct_advancing,
    total: a.total,
    distribution: {
      plus2: a.plus2, plus1: a.plus1, zero: a.zero,
      minus1: a.minus1, minus2: a.minus2, na: a.na,
    },
    proposals: proposalRows.map(p => ({ id: p.id, score: p.score })),
  };
}
```

- [ ] **Step 2: Export getChapterScores**

Update the `module.exports` line in `queries.js`:

```js
module.exports = { getVersion, getOverall, getSections, getChapter, getChapterScores };
```

- [ ] **Step 3: Add the route in server.js**

After the existing chapter route (`app.get(basePath + '/chapter/:key', ...)`), add:

```js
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
```

- [ ] **Step 4: Write tests for chapter scores endpoint**

Add to the end of `test/server.test.js`:

```js
test('GET /chapter/CH01/scores returns JSON with scores', async () => {
  const r = await get('/chapter/CH01/scores');
  expect(r.status).toBe(200);
  expect(r.headers['content-type']).toMatch(/json/);
  const data = JSON.parse(r.body);
  expect(data).toHaveProperty('mean_score');
  expect(data).toHaveProperty('pct_advancing');
  expect(data).toHaveProperty('total');
  expect(data).toHaveProperty('distribution');
  expect(data).toHaveProperty('proposals');
  expect(Array.isArray(data.proposals)).toBe(true);
  expect(data.proposals[0]).toHaveProperty('id');
  expect(data.proposals[0]).toHaveProperty('score');
});

test('GET /chapter/CH99/scores returns 404', async () => {
  const r = await get('/chapter/CH99/scores');
  expect(r.status).toBe(404);
});
```

- [ ] **Step 5: Run tests**

Run: `npx jest test/server.test.js --verbose`

Expected: All tests pass including the two new ones.

- [ ] **Step 6: Commit**

```bash
git add queries.js server.js test/server.test.js
git commit -m "feat: add /chapter/:key/scores JSON endpoint for SSE detail updates"
```

---

### Task 5: Add data attributes to dashboard template

**Files:**
- Modify: `views/dashboard.njk`

- [ ] **Step 1: Add data attributes to banner stats**

In `views/dashboard.njk`, update the banner stats elements. Add `data-stat="mean_score"` to the overall score value div, `data-stat="pct_advancing"` to the pct advancing value div, and `data-stat="total_proposals"` to the banner-context div:

Replace:
```html
        <div class="stat-value" style="color:{{ scoreColor(overall.mean_score) }}">{{ formatScore(overall.mean_score) }} / 2.00</div>
```
With:
```html
        <div class="stat-value" data-stat="mean_score" style="color:{{ scoreColor(overall.mean_score) }}">{{ formatScore(overall.mean_score) }} / 2.00</div>
```

Replace:
```html
        <div class="stat-value">{{ overall.pct_advancing }}%</div>
```
With:
```html
        <div class="stat-value" data-stat="pct_advancing">{{ overall.pct_advancing }}%</div>
```

Replace:
```html
    <div class="banner-context">{{ overall.total_proposals }} proposals evaluated across 30 chapters</div>
```
With:
```html
    <div class="banner-context" data-stat="total_proposals">{{ overall.total_proposals }} proposals evaluated across 30 chapters</div>
```

- [ ] **Step 2: Add data attributes to section header scores**

Replace:
```html
        <span class="section-score" style="color:{{ scoreColor(sec.mean_score) }}">{{ formatScore(sec.mean_score) }}</span>
```
With:
```html
        <span class="section-score" data-section="{{ sec.number }}" data-field="mean_score" style="color:{{ scoreColor(sec.mean_score) }}">{{ formatScore(sec.mean_score) }}</span>
```

- [ ] **Step 3: Add data attributes to chapter row scores and bars**

Replace the bar fill span:
```html
          <span class="ch-bar"><span class="ch-bar-fill" style="width:{{ bp | round(1) }}%;background:{{ scoreColor(ch.scores.mean_score) }}"></span></span>
```
With:
```html
          <span class="ch-bar"><span class="ch-bar-fill" data-chapter="{{ ch.key }}" data-field="bar" style="width:{{ bp | round(1) }}%;background:{{ scoreColor(ch.scores.mean_score) }}"></span></span>
```

Replace the score span:
```html
          <span class="ch-score" style="color:{{ scoreColor(ch.scores.mean_score) }}">{{ formatScore(ch.scores.mean_score) }}</span>
```
With:
```html
          <span class="ch-score" data-chapter="{{ ch.key }}" data-field="score" style="color:{{ scoreColor(ch.scores.mean_score) }}">{{ formatScore(ch.scores.mean_score) }}</span>
```

- [ ] **Step 4: Add data attributes to section distribution counts**

Wrap each distribution number in a span with data attributes. Replace each count reference:

`+2: {{ sec.distribution.plus2 }}` becomes `+2: <span data-section="{{ sec.number }}" data-field="dist.plus2">{{ sec.distribution.plus2 }}</span>`

Apply the same pattern for `plus1`, `zero`, `minus1`, `minus2`, `na`, and `total_proposals`.

- [ ] **Step 5: Add last-updated timestamp element**

After the closing `</div>` of `<div class="sections">` (end of the sections block), add inside the dashboard div:

```html
  <div class="last-updated" id="last-updated"></div>
```

- [ ] **Step 6: Verify dashboard renders correctly**

Run: `curl -s http://localhost:3004/pj2025sc/ | grep 'data-stat="mean_score"'`

Expected: Output contains the `data-stat="mean_score"` attribute.

- [ ] **Step 7: Commit**

```bash
git add views/dashboard.njk
git commit -m "feat: add data attributes to dashboard template for SSE updates"
```

---

### Task 6: Add data attributes to chapter detail templates

**Files:**
- Modify: `views/chapter.njk`
- Modify: `views/chapter-fragment.njk`

Both templates need identical changes. Apply each change to both files.

- [ ] **Step 1: Add data-chapter-key to detail container**

In both files, replace:
```html
<div class="detail">
```
With:
```html
<div class="detail" data-chapter-key="{{ chapter.key }}">
```

- [ ] **Step 2: Add data-detail-field to chapter stats**

In both files, replace the detail-score span:
```html
      <span class="detail-score" style="color:{{ scoreColor(chapter.scores.mean_score) }}">Chapter Score: {{ formatScore(chapter.scores.mean_score) }} / 2.00</span>
```
With:
```html
      <span class="detail-score" data-detail-field="mean_score" style="color:{{ scoreColor(chapter.scores.mean_score) }}">Chapter Score: {{ formatScore(chapter.scores.mean_score) }} / 2.00</span>
```

Replace the advancing span:
```html
      <span class="advancing">Proposals: {{ chapter.scores.total }} total | {{ chapter.scores.pct_advancing }}% advancing{% if chapter.last_refreshed %} | Last refreshed: {{ chapter.last_refreshed | dateShort }}{% endif %}</span>
```
With:
```html
      <span class="advancing" data-detail-field="advancing_text">Proposals: {{ chapter.scores.total }} total | {{ chapter.scores.pct_advancing }}% advancing{% if chapter.last_refreshed %} | Last refreshed: {{ chapter.last_refreshed | dateShort }}{% endif %}</span>
```

- [ ] **Step 3: Add data-proposal to score badges**

In both files, replace the score badge td:
```html
        <td><span class="score-badge" style="background:{{ col }}">{{ disp }}</span></td>
```
With:
```html
        <td><span class="score-badge" data-proposal="{{ p.id }}" data-field="score" style="background:{{ col }}">{{ disp }}</span></td>
```

- [ ] **Step 4: Verify chapter renders correctly**

Run: `curl -s http://localhost:3004/pj2025sc/chapter/CH01 | grep 'data-proposal="CH01-001"'`

Expected: Output contains `data-proposal="CH01-001"`.

- [ ] **Step 5: Commit**

```bash
git add views/chapter.njk views/chapter-fragment.njk
git commit -m "feat: add data attributes to chapter templates for SSE updates"
```

---

### Task 7: Add client-side SSE update logic

**Files:**
- Modify: `views/dashboard.njk` (replace scripts block)

- [ ] **Step 1: Replace the entire scripts block**

In `views/dashboard.njk`, replace the `{% block scripts %}...{% endblock %}` section (the existing chapter-click handler and the new SSE logic are combined into one block):

```html
{% block scripts %}
<script>
(function() {
  var basePath = '{{ basePath }}';
  var detailPanel = document.getElementById('detail-panel');
  var activeRow = null;
  var activeChapterKey = null;
  var lastVersion = null;

  // Score color (JS port of Nunjucks scoreColor macro)
  function scoreColor(score) {
    if (typeof score !== 'number' || isNaN(score)) return '#e0e0e0';
    if (score <= -2) return '#d94701';
    if (score <= -1) {
      var t = score + 2;
      return 'rgb(' + Math.round(217 + t * (253 - 217)) + ',' + Math.round(71 + t * (174 - 71)) + ',' + Math.round(1 + t * (107 - 1)) + ')';
    }
    if (score <= 0) {
      var t = score + 1;
      return 'rgb(' + Math.round(253 + t * (176 - 253)) + ',' + Math.round(174 + t * (176 - 174)) + ',' + Math.round(107 + t * (176 - 107)) + ')';
    }
    if (score <= 1) {
      var t = score;
      return 'rgb(' + Math.round(176 + t * (107 - 176)) + ',' + Math.round(176 + t * (174 - 176)) + ',' + Math.round(176 + t * (214 - 176)) + ')';
    }
    if (score <= 2) {
      var t = score - 1;
      return 'rgb(' + Math.round(107 + t * (30 - 107)) + ',' + Math.round(174 + t * (95 - 174)) + ',' + Math.round(214 + t * (168 - 214)) + ')';
    }
    return '#1e5fa8';
  }

  function formatScore(v) {
    if (typeof v !== 'number' || isNaN(v)) return 'N/A';
    return (v > 0 ? '+' : '') + v.toFixed(2);
  }

  function formatScoreInt(v) {
    if (typeof v !== 'number' || isNaN(v)) return 'N/A';
    return (v > 0 ? '+' : '') + v;
  }

  // Dashboard DOM update
  function updateDashboard(data) {
    var meanEl = document.querySelector('[data-stat="mean_score"]');
    if (meanEl) {
      meanEl.textContent = formatScore(data.overall.mean_score) + ' / 2.00';
      meanEl.style.color = scoreColor(data.overall.mean_score);
    }
    var pctEl = document.querySelector('[data-stat="pct_advancing"]');
    if (pctEl) pctEl.textContent = data.overall.pct_advancing + '%';
    var totalEl = document.querySelector('[data-stat="total_proposals"]');
    if (totalEl) totalEl.textContent = data.overall.total_proposals + ' proposals evaluated across 30 chapters';

    data.sections.forEach(function(sec) {
      var secScoreEl = document.querySelector('[data-section="' + sec.number + '"][data-field="mean_score"]');
      if (secScoreEl) {
        secScoreEl.textContent = formatScore(sec.mean_score);
        secScoreEl.style.color = scoreColor(sec.mean_score);
      }
      ['plus2', 'plus1', 'zero', 'minus1', 'minus2', 'na'].forEach(function(key) {
        var el = document.querySelector('[data-section="' + sec.number + '"][data-field="dist.' + key + '"]');
        if (el) el.textContent = sec.distribution[key];
      });
      var secTotalEl = document.querySelector('[data-section="' + sec.number + '"][data-field="total_proposals"]');
      if (secTotalEl) secTotalEl.textContent = sec.total_proposals;

      sec.chapters.forEach(function(ch) {
        var chScoreEl = document.querySelector('[data-chapter="' + ch.key + '"][data-field="score"]');
        if (chScoreEl) {
          chScoreEl.textContent = formatScore(ch.scores.mean_score);
          chScoreEl.style.color = scoreColor(ch.scores.mean_score);
        }
        var bp = (typeof ch.scores.mean_score === 'number') ? ((ch.scores.mean_score + 2) / 4 * 100) : 50;
        var chBarEl = document.querySelector('[data-chapter="' + ch.key + '"][data-field="bar"]');
        if (chBarEl) {
          chBarEl.style.width = bp.toFixed(1) + '%';
          chBarEl.style.background = scoreColor(ch.scores.mean_score);
        }
      });
    });

    var tsEl = document.getElementById('last-updated');
    if (tsEl) tsEl.textContent = 'Last updated: ' + new Date().toLocaleTimeString();
  }

  // Detail panel DOM update
  function updateDetailPanel(chapterScores) {
    var meanEl = document.querySelector('[data-detail-field="mean_score"]');
    if (meanEl) {
      meanEl.textContent = 'Chapter Score: ' + formatScore(chapterScores.mean_score) + ' / 2.00';
      meanEl.style.color = scoreColor(chapterScores.mean_score);
    }
    var advEl = document.querySelector('[data-detail-field="advancing_text"]');
    if (advEl) {
      advEl.textContent = 'Proposals: ' + chapterScores.total + ' total | ' + chapterScores.pct_advancing + '% advancing';
    }
    chapterScores.proposals.forEach(function(p) {
      var badge = document.querySelector('[data-proposal="' + p.id + '"][data-field="score"]');
      if (badge) {
        badge.textContent = formatScoreInt(p.score);
        badge.style.background = scoreColor(p.score);
      }
    });
  }

  // SSE connection
  if (typeof EventSource !== 'undefined') {
    var source = new EventSource(basePath + '/events');
    source.onmessage = function(event) {
      var data = JSON.parse(event.data);
      if (data.version === lastVersion) return;
      lastVersion = data.version;
      updateDashboard(data);
      if (activeChapterKey) {
        fetch(basePath + '/chapter/' + activeChapterKey + '/scores')
          .then(function(res) { return res.ok ? res.json() : null; })
          .then(function(scores) { if (scores) updateDetailPanel(scores); });
      }
    };
  }

  // Chapter navigation
  document.querySelectorAll('.chapter-row[data-chapter]').forEach(function(row) {
    row.addEventListener('click', function(e) {
      e.preventDefault();
      var key = row.dataset.chapter;
      activeChapterKey = key;
      if (activeRow) activeRow.classList.remove('active');
      row.classList.add('active');
      activeRow = row;
      detailPanel.textContent = '';
      var loading = document.createElement('div');
      loading.className = 'detail-placeholder';
      loading.textContent = 'Loading...';
      detailPanel.appendChild(loading);

      fetch(basePath + '/chapter/' + key + '?fragment=1')
        .then(function(res) {
          if (!res.ok) throw new Error('Not found');
          return res.text();
        })
        .then(function(html) {
          detailPanel.innerHTML = html;
          detailPanel.scrollTop = 0;
          detailPanel.querySelectorAll('.proposal-row').forEach(function(prow) {
            prow.addEventListener('click', function() {
              var id = prow.dataset.id;
              var ev = document.getElementById('ev-' + id);
              if (!ev) return;
              var show = ev.style.display === 'none';
              ev.style.display = show ? 'table-row' : 'none';
              prow.classList.toggle('expanded', show);
            });
          });
        })
        .catch(function() {
          detailPanel.textContent = '';
          var errDiv = document.createElement('div');
          errDiv.className = 'detail-placeholder';
          errDiv.textContent = 'Chapter not found.';
          detailPanel.appendChild(errDiv);
        });
    });
  });
})();
</script>
{% endblock %}
```

Note: The chapter fragment loading still uses `innerHTML` because it injects server-rendered HTML (trusted content from our own server). The SSE update functions use only `textContent` and style properties for in-place updates.

- [ ] **Step 2: Verify the page loads with SSE client**

Run: `curl -s http://localhost:3004/pj2025sc/ | grep 'EventSource'`

Expected: Output contains `new EventSource`.

- [ ] **Step 3: Commit**

```bash
git add views/dashboard.njk
git commit -m "feat: add client-side SSE update logic with scoreColor JS port"
```

---

### Task 8: Add timestamp CSS styling

**Files:**
- Modify: `public/style.css`

- [ ] **Step 1: Add last-updated style**

Append to `public/style.css`:

```css
/* ── Last-updated timestamp ── */
.last-updated {
  text-align: right;
  font-size: 0.75rem;
  color: var(--text3);
  padding: 4px 12px;
  opacity: 0.7;
}
```

- [ ] **Step 2: Commit**

```bash
git add public/style.css
git commit -m "feat: add last-updated timestamp styling"
```

---

### Task 9: Create Apache SSE proxy setup script

**Files:**
- Create: `setup-apache-sse.sh`

- [ ] **Step 1: Create the script**

```bash
#!/bin/bash
# Add SSE proxy configuration for PJ2025SC
# Run with: sudo bash /var/www/html/PJ2025SC/setup-apache-sse.sh

set -e

CONF="/etc/apache2/sites-enabled/apache-config.conf"

if grep -q 'pj2025sc/events' "$CONF"; then
  echo "SSE Location block already exists in $CONF — skipping."
  exit 0
fi

# Insert Location block before closing </VirtualHost>
sed -i '/<\/VirtualHost>/i\
    #===== PJ2025SC SSE =====\
    <Location /pj2025sc/events>\
        SetEnv proxy-sendchunked 1\
        SetEnv proxy-sendcl 0\
        SetEnv no-gzip 1\
        Header set Cache-Control "no-cache"\
        Header set X-Accel-Buffering "no"\
    </Location>\
    #===== End PJ2025SC SSE =====' "$CONF"

echo "Inserted SSE Location block."

apache2ctl configtest && systemctl reload apache2

echo "Apache reloaded successfully."
```

- [ ] **Step 2: Commit**

```bash
git add setup-apache-sse.sh
git commit -m "feat: add Apache SSE proxy setup script"
```

---

### Task 10: Add SSE endpoint test

**Files:**
- Modify: `test/server.test.js`

- [ ] **Step 1: Add SSE endpoint test**

Add to `test/server.test.js`:

```js
test('GET /events returns SSE stream with dashboard data', async () => {
  return new Promise((resolve, reject) => {
    const url = `http://localhost:${server.address().port}/events`;
    http.get(url, res => {
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('text/event-stream');
      expect(res.headers['cache-control']).toBe('no-cache');

      let data = '';
      res.on('data', chunk => {
        data += chunk;
        if (data.includes('\n\n')) {
          res.destroy();
          const lines = data.split('\n');
          const idLine = lines.find(l => l.startsWith('id:'));
          const dataLine = lines.find(l => l.startsWith('data:'));
          expect(idLine).toBeDefined();
          expect(dataLine).toBeDefined();
          const payload = JSON.parse(dataLine.replace('data:', ''));
          expect(payload).toHaveProperty('version');
          expect(payload).toHaveProperty('overall');
          expect(payload).toHaveProperty('sections');
          expect(payload.overall).toHaveProperty('mean_score');
          expect(Array.isArray(payload.sections)).toBe(true);
          resolve();
        }
      });
      setTimeout(() => { res.destroy(); reject(new Error('SSE timeout')); }, 5000);
    }).on('error', reject);
  });
});
```

- [ ] **Step 2: Run full test suite**

Run: `npx jest --verbose`

Expected: All tests pass.

- [ ] **Step 3: Commit**

```bash
git add test/server.test.js
git commit -m "test: add SSE endpoint integration test"
```

---

### Task 11: Manual verification and Apache setup

- [ ] **Step 1: Restart the app**

```bash
pm2 restart pj2025sc
```

- [ ] **Step 2: Run the Apache SSE setup script**

In a separate terminal:

```bash
sudo bash /var/www/html/PJ2025SC/setup-apache-sse.sh
```

- [ ] **Step 3: Verify SSE through Apache**

```bash
curl -N -H "Accept: text/event-stream" http://localhost/pj2025sc/events 2>&1 | head -5
```

Expected: SSE data arrives immediately (not buffered).

- [ ] **Step 4: Test live update by processing a test file**

Open the dashboard in a browser. Then trigger a version bump:

```bash
echo '[]' > /var/www/html/PJ2025SC/inbox/scores/test-sse.json
```

Expected: The watcher processes the empty array, bumps the version, SSE pushes to the browser, and the "Last updated" timestamp appears/updates. No page reload needed.

- [ ] **Step 5: Commit any final adjustments**

```bash
git add -A
git commit -m "chore: finalize SSE live updates integration"
```
