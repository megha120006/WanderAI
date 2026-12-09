# AI Travel Planner

Full-stack travel planning application built for student travel groups and budget-conscious visitors. It uses exact integer **paise** accounting (`₹1.00 = 100 paise`), strict date validation (`end_date >= start_date`), SQLite persistence, and a server-side Gemini AI day planner with an explicit **Labelled Mock** deterministic fallback.

## Data Model

SQLite (`data/travel_planner.db`, managed via Node's built-in `node:sqlite`):

- `trips(id, owner_id, destination, start_date, end_date, daily_budget_paise)`
- `places(id, destination, name, interest, estimated_cost, visit_minutes)`
- `itinerary_items(id, trip_id, place_id, day, sequence)`

## Setup & Running Locally

1. **Install dependencies** (requires Node.js `>= 22.5` for `node:sqlite`):
   ```bash
   npm install
   ```
2. **Environment variables** (optional for live AI suggestions):
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY` if you want live Gemini (`gemini-4-hydrogen`) day-plan suggestions.
   If `GEMINI_API_KEY` is omitted or unset, the **AI-Assisted Suggest Day Plan** button automatically uses the deterministic budget-and-time optimizer and clearly labels the result as **Labelled Mock**.
3. **Start the development server** (Express API + Vite frontend on port `3000`):
   ```bash
   npm run dev
   ```
4. **Production build & start**:
   ```bash
   npm run build
   npm start
   ```

## Automatic Seeding

On startup, `seedDatabase(false)` in `src/db/seed.ts` automatically creates the SQLite schema and seeds:
- **32 curated places** across **Jaipur**, **Goa**, and **Rishikesh** tagged with `Culture`, `Food`, `Nature`, or `Budget/Free`, with `estimated_cost` in paise and `visit_minutes`.
- **3 sample trips** (`student-group-a` and `student-group-b`) with starter Day 1/Day 2 itinerary items.

You can also restore the clean demo dataset at any time via the **Restore Demo Seed** button on the **Trip Setup** page (`POST /api/seed/reset`).

## API Endpoints

- `GET /api/trips?owner_id=...` — List trips and distinct demo owners
- `POST /api/trips` — Create trip (validates `end_date >= start_date` and positive integer `daily_budget_paise`)
- `DELETE /api/trips/:tripId` — Delete trip
- `GET /api/places?destination=...&interest=...&q=...` — Filter curated places
- `GET /api/trips/:tripId/itinerary` — Fetch ordered itinerary items
- `POST /api/trips/:tripId/itinerary` — Add place to a specific trip day
- `PATCH /api/trips/:tripId/itinerary/:itemId/move` — Move item `up`/`down` or change `targetDay`
- `DELETE /api/trips/:tripId/itinerary/:itemId` — Remove item and re-index sequence
- `POST /api/trips/:tripId/itinerary/suggest` — Suggest a day plan (`source: "live" | "mock"`)
- `POST /api/trips/:tripId/itinerary/apply-plan` — Replace or append suggested places to a day
- `GET /api/trips/:tripId/budget` — Per-day and total trip cost vs. budget summary in paise
- `POST /api/seed/reset` — Reset database to initial curated seed state
