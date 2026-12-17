# Daytick

Metadata-driven personal habit and wellness tracker built on Cloudflare Workers, Hono, Worker KV, and a Vue 3 + Tailwind frontend.

Every tracker is a definition stored in KV. The UI renders itself from those definitions, so adding a new tracker needs no code or schema changes.

## Structure

```
src/
  index.js              Hono app entry, mounts /api routes
  routes/
    trackers.js         CRUD for tracker definitions
    daily.js            Daily record + entry updates
    stats.js            Overall, weekly, monthly and per-tracker stats
  lib/
    types.js            Supported tracker types
    validation.js       Tracker id, date and value validation
    dates.js            Date helpers
    defaults.js         Seed trackers covering every type
    store.js            KV access layer
public/
  index.html            App shell (Vue + Tailwind via CDN)
  styles.css            Apple-like UI styling
  js/
    api.js              API client
    store.js            Shared reactive state and toasts
    utils.js            Formatting and date helpers
    app.js              Root app, navigation, toast
    components/
      TrackerControl.js Dynamic input per tracker type
      TodayView.js      Daily logging view
      InsightsView.js   Stats and charts
      TrackersView.js   Tracker management
```

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create the KV namespace:

```bash
npx wrangler kv namespace create DAYTICK_KV
```

Copy the returned `id` into `wrangler.toml` in place of the placeholder.

3. Run locally:

```bash
npm run dev
```

4. Deploy:

```bash
npm run deploy
```

## API

Tracker definitions:

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/trackers` | List all trackers (seeds defaults on first run) |
| POST | `/api/trackers` | Create a tracker |
| PUT | `/api/trackers/:trackerId` | Update a tracker |
| DELETE | `/api/trackers/:trackerId` | Delete a tracker |

Daily records:

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/daily/:date` | Get a daily record |
| PUT | `/api/daily/:date/:trackerId` | Set a single value, append scalar to multi-entry, or replace multi-entry array |
| POST | `/api/daily/:date/:trackerId` | Append a value to a multi-entry tracker |
| DELETE | `/api/daily/:date/:trackerId` | Remove a tracker entry |

Statistics:

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/stats` | Overall summary, streaks, recent activity |
| GET | `/api/stats/weekly?end=YYYY-MM-DD` | Last 7 days |
| GET | `/api/stats/monthly?month=YYYY-MM` | Full month |
| GET | `/api/stats/tracker/:trackerId?days=30` | Tracker series and summary |

## KV Keys

- `trackers:<trackerId>` - tracker definition JSON
- `daily:<YYYY-MM-DD>` - one daily record per date
- `meta:seeded` - flag preventing default trackers from being re-seeded

## Notes

- Tracker types: `boolean`, `counter`, `number`, `time`, `date`, `datetime`, `text`, `textarea`, `enum`, `time-duration`, `rating`.
- Multi-entry trackers accept an array of values; `maxEntriesPerDay: 0` means unlimited.
- The frontend loads Vue and Tailwind from CDNs, so no build step is required.
