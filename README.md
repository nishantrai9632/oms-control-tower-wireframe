# OMS Control Tower — Wireframe

Static dashboard wireframe built with HTML, Tailwind (CDN), vanilla JS and Chart.js. All numbers are mock data.

## Run locally

```bash
npm run dev
```

Open http://localhost:3000. (Alternative: `python3 -m http.server 3000`.)

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout and section containers |
| `css/styles.css` | Custom styles (cards, pipeline, bars, tooltip, drawer) |
| `js/data.js` | Mock data — sources, brands, stores, base numbers |
| `js/app.js` | Rendering, Source/Brand filters, QC sort/range, drawer, tooltip, live refresh |
| `js/pipeline.js` | Fulfilment pipeline layout and connectors |
| `js/charts.js` | Weekly trend line charts |

## Interactions

- **Source / Brand filters** — multi-select; every section recalculates.
- **Pipeline stages, delivery-type cards, "View orders"** — open a drill-down drawer.
- **QC rejections** — sort by count or rate, 7 / 30 day toggle.
- **Live** — numbers nudge every 15 seconds.
