# SSE Live Dashboard Updates — Design Spec

## Problem

The dashboard and chapter detail panel only reflect database changes on manual page refresh. During refresh skill runs, the user must repeatedly reload to see updated scores and statistics.

## Solution

Server-Sent Events (SSE) push structured JSON to connected browsers when the database version changes. Client-side JS updates DOM elements in place using data-attribute selectors — no page reload, no re-render, no loss of scroll position or expanded state.

## Architecture

### Approach: In-Process EventEmitter

The watcher and Express server share a Node process. A shared `EventEmitter` instance in `events.js` connects them. After processing an inbox file and bumping the database version, the watcher emits a `version:changed` event. The SSE endpoint handler receives it, queries fresh data, and pushes to all connected browsers.

No external dependencies (Redis, Postgres LISTEN/NOTIFY). If watcher and server are ever separated into distinct processes, Postgres LISTEN/NOTIFY is the natural migration path.

## Event Propagation

### Flow

1. Watcher processes inbox file successfully
2. Watcher calls `bumpVersion()` (existing)
3. Watcher emits `bus.emit('version:changed')`
4. SSE handler receives event (debounced — see Robustness)
5. SSE handler queries `getVersion()`, `getOverall()`, `getSections()`
6. SSE handler serializes payload as JSON, writes to all connected SSE response streams
7. Clients parse JSON and update dashboard DOM elements in place
8. If a client has an active chapter in the detail panel, it fetches `GET /chapter/:key/scores` for proposal-level scores and updates those DOM elements too

The EventEmitter carries no payload — it is a signal only. The SSE handler queries the database for authoritative state, avoiding stale-data issues if multiple version bumps fire in quick succession.

### New Module: events.js

```js
const { EventEmitter } = require('events');
module.exports = new EventEmitter();
```

Imported by both `watcher.js` and `server.js`.

## SSE Endpoint

### Route: `GET /pj2025sc/events`

**On client connect:**
1. Set headers: `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`
2. Send immediate event with current version and data (so client has a baseline)
3. Add response object to a `Set<Response>` of active connections
4. Listen for `close` event on request to remove from Set

**On `version:changed` (debounced):**
1. Query `getVersion()`, `getOverall()`, `getSections()`
2. Serialize as JSON — this covers all dashboard data (banner stats, section stats, per-chapter scores and distributions)
3. Iterate connections Set, write SSE-formatted data with `id:` set to version number
4. Remove any connection where write fails (broken pipe)

**Detail panel updates:** The server does not know which chapter each client has open. The SSE payload contains dashboard-level data only. When the client receives an update and has an active chapter, the client fetches `GET /pj2025sc/chapter/:key/scores` (a new lightweight JSON endpoint) to get proposal-level score data for the active chapter. This avoids pushing all 1,500 proposal scores to every client on every update.

**Heartbeat:** Send `:heartbeat\n\n` (SSE comment) every 30 seconds to prevent Apache/NAT from killing idle connections. Clients ignore SSE comments.

**Reconnection:** Browser's `EventSource` sends `Last-Event-ID` header on reconnect. Server compares to current version. If stale, immediately sends an update event. If current, connection stays open waiting for next event.

### Connection Lifecycle

| Event | Action |
|-------|--------|
| Client opens `/events` | Add to Set, send current state |
| `version:changed` fires | Debounce 500ms, query DB, push to all |
| Client closes tab/navigates away | `close` event fires, remove from Set |
| Write fails (broken pipe) | Remove from Set |
| Idle timeout risk | Heartbeat every 30s prevents |

### Memory

Under 10 concurrent users means at most ~10 response objects in the Set. Negligible memory impact. No cleanup timers beyond the heartbeat interval.

## Client-Side Update Logic

### EventSource Setup

Dashboard template includes JS that opens `EventSource` to `/pj2025sc/events`. On receiving a `message` event, parses JSON payload and runs the update function.

### Data-Attribute Convention

Nunjucks templates stamp identifiers on updatable elements during render:

| Element | Attribute | Example |
|---------|-----------|---------|
| Banner overall score | `data-stat="mean_score"` | `<div data-stat="mean_score">` |
| Banner pct advancing | `data-stat="pct_advancing"` | `<div data-stat="pct_advancing">` |
| Section header score | `data-section="1" data-field="mean_score"` | |
| Section distribution count | `data-section="1" data-field="dist.plus2"` | |
| Chapter row score | `data-chapter="CH16" data-field="score"` | (chapter rows already have `data-chapter`) |
| Chapter row bar fill | `data-chapter="CH16" data-field="bar"` | |
| Detail panel header stats | `data-detail-field="mean_score"` | |
| Detail panel proposal score | `data-proposal="CH16-001" data-field="score"` | |

### Update Function

One generic function receives the JSON payload and:

1. Updates banner stats by `[data-stat]` selectors
2. Walks sections and chapters, updating scores, bar widths, and distribution counts by `[data-chapter][data-field]` selectors
3. Recalculates score colors using the JS port of the `scoreColor` macro
4. If a chapter is active in the detail panel, updates header stats and proposal score badges by `[data-proposal][data-field]` selectors
5. Updates the "last updated" timestamp

### Score Color Function

The Nunjucks `scoreColor` macro (RGB interpolation between anchor points) is ported to a ~15-line JS function. This is the one piece of duplicated logic between server and client. It is a pure function with no dependencies.

### Graceful Degradation

If `EventSource` is unsupported or the connection fails permanently, the app works exactly as it does today — manual refresh. No functionality is lost. The "last updated" timestamp going stale is the only visible indicator.

## Chapter Scores JSON Endpoint

### Route: `GET /pj2025sc/chapter/:key/scores`

Returns a JSON object with the chapter's aggregate stats and per-proposal scores. Used by the client to update the detail panel after receiving an SSE version change event.

Response shape:

```json
{
  "mean_score": 1.23,
  "pct_advancing": 84,
  "total": 62,
  "distribution": { "plus2": 22, "plus1": 20, "zero": 10, "minus1": 5, "minus2": 3, "na": 2 },
  "proposals": [
    { "id": "CH16-001", "score": 2 },
    { "id": "CH16-002", "score": 1 }
  ]
}
```

This endpoint is lightweight — it returns only the numeric data needed for DOM updates, not full proposal text or evidence. It is not cached (called only on version change, at most once per update per client with an active chapter).

## Cache Invalidation

Today: Lazy invalidation — `getCachedPage` checks version on each request, flushes if stale.

With SSE: **Eager invalidation** — the `version:changed` listener clears `cache.pages = {}` and updates `cache.version` immediately. Subsequent HTTP requests (new browser, new chapter click) get fresh data without a version-check round trip.

The lazy check in `getCachedPage` remains as a safety net but rarely triggers.

## Apache Proxy Configuration

Add a `<Location>` block for the SSE endpoint to disable buffering and compression:

```apache
<Location /pj2025sc/events>
    SetEnv proxy-sendchunked 1
    SetEnv proxy-sendcl 0
    SetEnv no-gzip 1
    Header set Cache-Control "no-cache"
    Header set X-Accel-Buffering "no"
</Location>
```

No changes to existing `ProxyPass`/`ProxyPassReverse` directives.

## Robustness

### Rapid Successive Updates

During refresh skill runs, the watcher may process evidence and scores files within seconds. The SSE handler **debounces** `version:changed` events — waits 500ms after receiving an event before querying and pushing. If another event arrives within that window, the timer resets. Clients get one consolidated update, not a flurry of intermediate states.

### Server Restart

pm2 restart drops all SSE connections. `EventSource` reconnects automatically with `Last-Event-ID`. Server sends update if version has changed. No special handling needed.

### Database Unavailable

If the SSE handler's query fails, it logs the error and skips that push. SSE connections stay open. The next `version:changed` event retries.

### Client Error Handling

`EventSource` `error` events are handled by native reconnect behavior. No disruptive client-side action. The "last updated" timestamp going stale is sufficient indication of a connection interruption.

### Detail Panel — Inactive State

If no chapter is loaded in the detail panel, the SSE update skips detail panel updates. The client tracks which chapter key (if any) is currently active.

## UX

- **Silent replacement** — numbers, colors, and bars update in place with no visual disruption
- **Last updated timestamp** — small, faded timestamp on the dashboard showing when the latest data change was received
- **No loss of state** — scroll position, expanded evidence rows, and active chapter selection are preserved
- **Detail panel auto-updates** — if a chapter is active, its scores and stats update live
- **New evidence rows** — do NOT appear live; they appear when the user re-clicks the chapter

## Scope

### Files Modified

| File | Change |
|------|--------|
| `events.js` | New — shared EventEmitter instance |
| `watcher.js` | Emit `version:changed` after `bumpVersion()` |
| `server.js` | SSE endpoint, connection management, eager cache invalidation, `GET /chapter/:key/scores` JSON endpoint |
| `views/dashboard.njk` | Data attributes on stats/scores/bars, EventSource JS, timestamp element |
| `views/chapter.njk` | Data attributes on chapter stats and proposal scores |
| `views/chapter-fragment.njk` | Same data attributes as chapter.njk |
| `public/style.css` | Timestamp styling |
| Apache config | `<Location>` block for `/pj2025sc/events` |

### Not In Scope

- Live evidence row insertion (appears on re-click)
- WebSocket infrastructure
- External message bus (Redis, etc.)
- Polling fallback
- Authentication on SSE endpoint
