import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/database.ts';
import { resetCuratedPlacesOnly, seedDatabase } from '../db/seed.ts';
import type {
  CategoryTag,
  CuratedPlace,
  DayBudgetSummary,
  InterestCategory,
  ItineraryItem,
  Trip,
  TripBudgetSummary,
} from '../types.ts';
import { parseTimeToMinutes } from '../utils/format.ts';
import { getNextAvailableSlotForDay, runMockAiAssistant } from './aiPlanner.ts';
import {
  type AuthenticatedRequest,
  createSessionForUser,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  requireAuth,
  revokeSession,
  verifyAdminResetSecret,
  verifyBearerToken,
  verifyPassword,
} from './auth.ts';
import { runAiAssistantWithGemini } from './geminiAssistant.ts';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PLACE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_CATEGORIES = new Set<CategoryTag>([
  'Culture',
  'Food',
  'Nature',
  'Budget/Free',
]);
const VALID_INTERESTS = new Set<InterestCategory>([
  'Budget Food',
  'Heritage',
  'Nature',
  'Culture',
  'Markets',
]);
const INTEREST_FALLBACK_FROM_CATEGORY: Record<CategoryTag, InterestCategory> = {
  Culture: 'Culture',
  Food: 'Budget Food',
  Nature: 'Nature',
  'Budget/Free': 'Markets',
};

function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function isValidPlaceId(value: string): boolean {
  return PLACE_ID_REGEX.test(value) || UUID_REGEX.test(value);
}

function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

interface RawPlaceRow {
  place_id: string;
  state: string;
  destination: string;
  place_name: string;
  description: string;
  interest?: string;
  category: CategoryTag;
  estimated_cost_paise: number;
  visit_duration_minutes: number;
  image_url: string;
}

function mapCuratedPlaceRow(row: RawPlaceRow): CuratedPlace {
  const interest: InterestCategory =
    row.interest && VALID_INTERESTS.has(row.interest as InterestCategory)
      ? (row.interest as InterestCategory)
      : INTEREST_FALLBACK_FROM_CATEGORY[row.category] ?? 'Culture';
  const cost = Number(row.estimated_cost_paise);
  const minutes = Number(row.visit_duration_minutes);
  return {
    place_id: row.place_id,
    id: row.place_id,
    state: row.state,
    destination: row.destination,
    place_name: row.place_name,
    name: row.place_name,
    description: row.description,
    interest,
    category: row.category,
    estimated_cost: cost,
    estimated_cost_paise: cost,
    visit_minutes: minutes,
    visit_duration_minutes: minutes,
    image_url: row.image_url,
  };
}

function isValidIsoDate(value: string): boolean {
  if (!DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function countTripDays(departureDate: string, returnDate: string): number {
  const startMs = new Date(`${departureDate}T00:00:00Z`).getTime();
  const endMs = new Date(`${returnDate}T00:00:00Z`).getTime();
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

function addDaysIso(departureDate: string, offsetDays: number): string {
  const d = new Date(`${departureDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function normalizeDaySequence(tripId: string, day: number): void {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT item_id FROM itinerary_items WHERE trip_id = ? AND day = ? ORDER BY sequence ASC, start_time ASC, item_id ASC'
    )
    .all(tripId, day) as Array<{ item_id: string }>;

  const updateSeq = db.prepare('UPDATE itinerary_items SET sequence = ? WHERE item_id = ?');
  rows.forEach((row, index) => {
    updateSeq.run(index + 1, row.item_id);
  });
}

function getOwnedTrip(
  tripId: string,
  authUserId: string
): { trip?: Trip; status?: number; error?: string } {
  const db = getDb();
  const row = db
    .prepare(
      'SELECT trip_id, user_id, owner_id, owner_name, origin, destination, departure_date, return_date, travelers, daily_budget_paise, total_budget_paise FROM trips WHERE trip_id = ?'
    )
    .get(tripId) as unknown as (Trip & { user_id?: string | null }) | undefined;

  if (!row) {
    return { status: 404, error: 'Trip not found.' };
  }
  if (!row.user_id || row.user_id !== authUserId) {
    return { status: 403, error: 'You do not have permission to access this trip.' };
  }
  return { trip: row };
}

function validateTripPayload(
  body: Record<string, unknown>,
  authenticatedUser: { user_id: string; name: string }
): {
  error?: string;
  data?: {
    user_id: string;
    owner_id: string;
    owner_name: string;
    origin: string;
    destination: string;
    departure_date: string;
    return_date: string;
    travelers: number;
    daily_budget_paise: number;
    total_budget_paise: number;
  };
} {
  const rawName = typeof body.owner_name === 'string' ? body.owner_name.trim() : '';
  const owner_name = rawName || authenticatedUser.name;
  // Ownership is always bound to the verified server session user_id, never client-supplied owner_id
  const user_id = authenticatedUser.user_id;
  const owner_id = authenticatedUser.user_id;

  const origin = typeof body.origin === 'string' ? normalizeWhitespace(body.origin) : '';
  const destination =
    typeof body.destination === 'string' ? normalizeWhitespace(body.destination) : '';
  const departure_date =
    typeof body.departure_date === 'string' ? body.departure_date.trim() : '';
  const return_date =
    typeof body.return_date === 'string' ? body.return_date.trim() : '';
  const travelers = Number(body.travelers);
  const daily_budget_paise = Number(body.daily_budget_paise);

  if (!owner_name) {
    return { error: 'Please enter your name.' };
  }
  if (!origin) {
    return { error: 'Starting location is required.' };
  }
  if (!destination) {
    return { error: 'Destination is required.' };
  }
  if (!isValidIsoDate(departure_date)) {
    return { error: 'Departure date must be a valid YYYY-MM-DD date.' };
  }
  if (!isValidIsoDate(return_date)) {
    return { error: 'Return date must be a valid YYYY-MM-DD date.' };
  }
  if (return_date < departure_date) {
    return { error: 'End date cannot be earlier than start date.' };
  }
  if (!Number.isInteger(travelers) || travelers < 1) {
    return { error: 'Number of travelers must be at least one.' };
  }
  if (!Number.isInteger(daily_budget_paise) || daily_budget_paise < 0) {
    return { error: 'Budget cannot be negative.' };
  }

  const totalDays = countTripDays(departure_date, return_date);
  if (totalDays > 60) {
    return { error: 'Trips are limited to 60 days maximum.' };
  }

  const total_budget_paise = daily_budget_paise * totalDays;

  return {
    data: {
      user_id,
      owner_id,
      owner_name,
      origin,
      destination,
      departure_date,
      return_date,
      travelers,
      daily_budget_paise,
      total_budget_paise,
    },
  };
}

export function createApiRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Authentication endpoints
  router.post('/auth/register', (req, res) => {
    const db = getDb();
    const rawName = typeof req.body?.name === 'string' ? normalizeWhitespace(req.body.name) : '';
    const rawEmail = typeof req.body?.email === 'string' ? normalizeEmail(req.body.email) : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawName || rawName.length > 80) {
      res.status(400).json({ error: 'Name is required (max 80 characters).' });
      return;
    }
    if (!isValidEmail(rawEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const existing = db
      .prepare('SELECT user_id FROM users WHERE email = ?')
      .get(rawEmail) as { user_id: string } | undefined;
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = crypto.randomUUID();
    const passwordHash = hashPassword(rawPassword);
    db.prepare(
      'INSERT INTO users (user_id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, rawEmail, rawName, passwordHash, new Date().toISOString());

    const user = { user_id: userId, email: rawEmail, name: rawName };
    const session = createSessionForUser(user);

    res.status(201).json({
      user,
      token: session.token,
      expires_at: session.expires_at,
    });
  });

  router.post('/auth/login', (req, res) => {
    const db = getDb();
    const rawEmail = typeof req.body?.email === 'string' ? normalizeEmail(req.body.email) : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(rawEmail) || !rawPassword) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT user_id, email, name, password_hash FROM users WHERE email = ?')
      .get(rawEmail) as
      | { user_id: string; email: string; name: string; password_hash: string }
      | undefined;

    if (!row || !verifyPassword(rawPassword, row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = { user_id: row.user_id, email: row.email, name: row.name };
    const session = createSessionForUser(user);

    res.json({
      user,
      token: session.token,
      expires_at: session.expires_at,
    });
  });

  router.post('/auth/logout', (req, res) => {
    const user = verifyBearerToken(req.header('authorization'));
    if (user) {
      revokeSession(user.session_id);
    }
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      user: {
        user_id: req.authUser!.user_id,
        email: req.authUser!.email,
        name: req.authUser!.name,
      },
    });
  });

  // List trips belonging strictly to the authenticated user
  router.get('/trips', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const trips = db
      .prepare(
        'SELECT trip_id, user_id, owner_id, owner_name, origin, destination, departure_date, return_date, travelers, daily_budget_paise, total_budget_paise FROM trips WHERE user_id = ? ORDER BY rowid DESC'
      )
      .all(req.authUser!.user_id) as unknown as Trip[];

    res.json({ trips });
  });

  // Create trip bound strictly to authenticated user
  router.post('/trips', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const validated = validateTripPayload(
      (req.body ?? {}) as Record<string, unknown>,
      req.authUser!
    );
    if (validated.error || !validated.data) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const tripId = crypto.randomUUID();
    const d = validated.data;

    db.prepare(
      'INSERT INTO trips (trip_id, user_id, owner_id, owner_name, origin, destination, departure_date, return_date, travelers, daily_budget_paise, total_budget_paise) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      tripId,
      d.user_id,
      d.owner_id,
      d.owner_name,
      d.origin,
      d.destination,
      d.departure_date,
      d.return_date,
      d.travelers,
      d.daily_budget_paise,
      d.total_budget_paise
    );

    const created = db
      .prepare(
        'SELECT trip_id, user_id, owner_id, owner_name, origin, destination, departure_date, return_date, travelers, daily_budget_paise, total_budget_paise FROM trips WHERE trip_id = ?'
      )
      .get(tripId) as unknown as Trip;

    res.status(201).json({ trip: created });
  });

  // Update trip (requires verified ownership)
  router.patch('/trips/:tripId', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tripId = req.params.tripId;
    if (!isValidUuid(tripId)) {
      res.status(400).json({ error: 'Invalid trip UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }

    const validated = validateTripPayload(
      (req.body ?? {}) as Record<string, unknown>,
      req.authUser!
    );
    if (validated.error || !validated.data) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const totalDays = countTripDays(d.departure_date, d.return_date);

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare(
        'UPDATE trips SET owner_name = ?, origin = ?, destination = ?, departure_date = ?, return_date = ?, travelers = ?, daily_budget_paise = ?, total_budget_paise = ? WHERE trip_id = ? AND user_id = ?'
      ).run(
        d.owner_name,
        d.origin,
        d.destination,
        d.departure_date,
        d.return_date,
        d.travelers,
        d.daily_budget_paise,
        d.total_budget_paise,
        tripId,
        req.authUser!.user_id
      );

      db.prepare('UPDATE itinerary_items SET day = ? WHERE trip_id = ? AND day > ?').run(
        totalDays,
        tripId,
        totalDays
      );
      normalizeDaySequence(tripId, totalDays);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const updated = db
      .prepare(
        'SELECT trip_id, user_id, owner_id, owner_name, origin, destination, departure_date, return_date, travelers, daily_budget_paise, total_budget_paise FROM trips WHERE trip_id = ?'
      )
      .get(tripId) as unknown as Trip;

    res.json({ trip: updated });
  });

  // Delete trip (requires verified ownership)
  router.delete('/trips/:tripId', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tripId = req.params.tripId;
    if (!isValidUuid(tripId)) {
      res.status(400).json({ error: 'Invalid trip UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }

    const info = db
      .prepare('DELETE FROM trips WHERE trip_id = ? AND user_id = ?')
      .run(tripId, req.authUser!.user_id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }

    res.json({ deleted: true });
  });

  // Dynamic unique destination cities from curated_places.destination in alphabetical order
  router.get('/places/destinations', (_req, res) => {
    const db = getDb();
    const rows = db
      .prepare(
        "SELECT DISTINCT TRIM(destination) AS destination FROM curated_places WHERE TRIM(destination) <> '' ORDER BY LOWER(TRIM(destination)) ASC"
      )
      .all() as Array<{ destination: string }>;

    const dedupedMap = new Map<string, string>();
    for (const row of rows) {
      const cleaned = normalizeWhitespace(row.destination);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!dedupedMap.has(key)) {
        dedupedMap.set(key, cleaned);
      }
    }

    const destinations = Array.from(dedupedMap.values()).sort((a, b) =>
      a.localeCompare(b, 'en', { sensitivity: 'base' })
    );

    res.json({ destinations });
  });

  // Curated places discovery (supports state, destination, category, interest, max_cost_paise, and search q)
  router.get('/places', (req, res) => {
    const db = getDb();
    const state = typeof req.query.state === 'string' ? normalizeWhitespace(req.query.state) : '';
    const destination =
      typeof req.query.destination === 'string'
        ? normalizeWhitespace(req.query.destination)
        : '';
    const category =
      typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const interest =
      typeof req.query.interest === 'string' ? req.query.interest.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const maxCostStr =
      typeof req.query.max_cost_paise === 'string' ? req.query.max_cost_paise.trim() : '';

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (state && state !== 'All') {
      conditions.push('LOWER(state) = LOWER(?)');
      params.push(state);
    }
    if (destination && destination.toLowerCase() !== 'all') {
      conditions.push('LOWER(destination) = LOWER(?)');
      params.push(destination);
    }
    if (category && category !== 'All') {
      if (!VALID_CATEGORIES.has(category as CategoryTag)) {
        res.status(400).json({ error: 'Invalid category filter.' });
        return;
      }
      conditions.push('category = ?');
      params.push(category);
    }
    if (interest && interest !== 'All') {
      if (!VALID_INTERESTS.has(interest as InterestCategory)) {
        res.status(400).json({ error: 'Invalid interest filter.' });
        return;
      }
      conditions.push('interest = ?');
      params.push(interest);
    }
    if (maxCostStr) {
      const maxCost = Number(maxCostStr);
      if (!Number.isInteger(maxCost) || maxCost < 0) {
        res.status(400).json({ error: 'Budget filter cannot be negative.' });
        return;
      }
      conditions.push('estimated_cost_paise <= ?');
      params.push(maxCost);
    }
    if (q) {
      conditions.push(
        '(LOWER(place_name) LIKE LOWER(?) OR LOWER(destination) LIKE LOWER(?) OR LOWER(state) LIKE LOWER(?) OR LOWER(interest) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?))'
      );
      params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rawPlaces = db
      .prepare(
        `SELECT place_id, state, destination, place_name, description, interest, category, estimated_cost_paise, visit_duration_minutes, image_url FROM curated_places ${whereClause} ORDER BY state ASC, destination ASC, estimated_cost_paise ASC, place_name ASC`
      )
      .all(...params) as unknown as RawPlaceRow[];
    const places = rawPlaces.map(mapCuratedPlaceRow);

    const stateCities = db
      .prepare('SELECT DISTINCT state, destination FROM curated_places ORDER BY state ASC, destination ASC')
      .all() as Array<{ state: string; destination: string }>;

    const destMap = new Map<string, string>();
    for (const row of stateCities) {
      const cleaned = normalizeWhitespace(row.destination);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!destMap.has(key)) destMap.set(key, cleaned);
    }
    const destinations = Array.from(destMap.values()).sort((a, b) =>
      a.localeCompare(b, 'en', { sensitivity: 'base' })
    );
    const states = Array.from(new Set(stateCities.map((r) => r.state)));

    res.json({
      places,
      destinations,
      states,
      stateCities,
    });
  });

  // Non-destructive reset/sync of curated sample places (requires authentication; preserves trips and itinerary items)
  router.post('/places/reset', requireAuth, (_req, res) => {
    const result = resetCuratedPlacesOnly();
    const rawPlaces = getDb()
      .prepare(
        'SELECT place_id, state, destination, place_name, description, interest, category, estimated_cost_paise, visit_duration_minutes, image_url FROM curated_places ORDER BY state ASC, destination ASC, estimated_cost_paise ASC, place_name ASC'
      )
      .all() as unknown as RawPlaceRow[];
    res.json({
      ok: true,
      ...result,
      places: rawPlaces.map(mapCuratedPlaceRow),
    });
  });

  // Get itinerary items for a trip (requires verified ownership)
  router.get('/trips/:tripId/itinerary', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tripId = req.params.tripId;
    if (!isValidUuid(tripId)) {
      res.status(400).json({ error: 'Invalid trip UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }
    const trip = owned.trip;

    const items = db
      .prepare(
        `SELECT
          ii.item_id,
          ii.trip_id,
          ii.place_id,
          ii.title,
          COALESCE(cp.destination, t.destination) AS destination,
          ii.category,
          ii.day,
          ii.sequence,
          ii.start_time,
          ii.end_time,
          ii.cost_paise,
          ii.notes
        FROM itinerary_items ii
        JOIN trips t ON t.trip_id = ii.trip_id
        LEFT JOIN curated_places cp ON cp.place_id = ii.place_id
        WHERE ii.trip_id = ?
        ORDER BY ii.day ASC, ii.sequence ASC, ii.start_time ASC, ii.item_id ASC`
      )
      .all(tripId) as unknown as ItineraryItem[];

    res.json({
      trip,
      total_days: countTripDays(trip.departure_date, trip.return_date),
      items,
    });
  });

  // Add curated place (duplicate prevented!) or custom activity to itinerary (requires verified ownership)
  router.post('/trips/:tripId/itinerary', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tripId = req.params.tripId;
    if (!isValidUuid(tripId)) {
      res.status(400).json({ error: 'Itinerary item must belong to a valid trip UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }
    const trip = owned.trip;

    const totalDays = countTripDays(trip.departure_date, trip.return_date);
    const day = Number(req.body?.day);
    if (!Number.isInteger(day) || day < 1 || day > totalDays) {
      res.status(400).json({ error: `Day must be between 1 and ${totalDays}.` });
      return;
    }

    const placeIdRaw = typeof req.body?.place_id === 'string' ? req.body.place_id.trim() : '';

    let title = '';
    let category: CategoryTag = 'Culture';
    let costPaise = 0;
    let placeId: string | null = null;
    let startTime = typeof req.body?.start_time === 'string' ? req.body.start_time.trim() : '';
    let endTime = typeof req.body?.end_time === 'string' ? req.body.end_time.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

    const dayExisting = db
      .prepare(
        'SELECT item_id, end_time FROM itinerary_items WHERE trip_id = ? AND day = ? ORDER BY sequence ASC, end_time ASC'
      )
      .all(tripId, day) as unknown as ItineraryItem[];

    if (placeIdRaw) {
      if (!isValidPlaceId(placeIdRaw)) {
        res.status(400).json({ error: 'Invalid curated place ID.' });
        return;
      }

      // Duplicate check across the trip
      const dup = db
        .prepare('SELECT day FROM itinerary_items WHERE trip_id = ? AND place_id = ?')
        .get(tripId, placeIdRaw) as { day: number } | undefined;
      if (dup) {
        res.status(409).json({
          error: `This place is already added to your trip (Day ${dup.day}). Duplicate selections are not allowed.`,
        });
        return;
      }

      const place = db
        .prepare(
          'SELECT place_id, place_name, category, estimated_cost_paise, visit_duration_minutes FROM curated_places WHERE place_id = ?'
        )
        .get(placeIdRaw) as unknown as CuratedPlace | undefined;

      if (!place) {
        res.status(404).json({ error: 'Curated place not found.' });
        return;
      }

      placeId = place.place_id;
      title = place.place_name;
      category = place.category;
      costPaise = Number(place.estimated_cost_paise);

      if (!startTime || !endTime) {
        const autoSlot = getNextAvailableSlotForDay(dayExisting, place.visit_duration_minutes);
        startTime = autoSlot.start_time;
        endTime = autoSlot.end_time;
      }
    } else {
      title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const rawCat = typeof req.body?.category === 'string' ? req.body.category : 'Culture';
      if (!title) {
        res.status(400).json({ error: 'Activity title is required.' });
        return;
      }
      if (!VALID_CATEGORIES.has(rawCat as CategoryTag)) {
        res.status(400).json({ error: 'Invalid activity category.' });
        return;
      }
      category = rawCat as CategoryTag;
      costPaise = Number(req.body?.cost_paise ?? 0);
      if (!Number.isInteger(costPaise) || costPaise < 0) {
        res.status(400).json({ error: 'Activity cost cannot be negative.' });
        return;
      }
    }

    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    if (startMin === null || endMin === null) {
      res.status(400).json({ error: 'Start time and end time must use HH:MM format.' });
      return;
    }
    if (endMin <= startMin) {
      res.status(400).json({ error: 'Activity end time must be after its start time.' });
      return;
    }

    const maxSeqRow = db
      .prepare(
        'SELECT COALESCE(MAX(sequence), 0) AS max_seq FROM itinerary_items WHERE trip_id = ? AND day = ?'
      )
      .get(tripId, day) as { max_seq: number };
    const nextSeq = Number(maxSeqRow.max_seq) + 1;
    const itemId = crypto.randomUUID();

    db.prepare(
      'INSERT INTO itinerary_items (item_id, trip_id, place_id, title, category, day, sequence, start_time, end_time, cost_paise, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      itemId,
      tripId,
      placeId,
      title,
      category,
      day,
      nextSeq,
      startTime,
      endTime,
      costPaise,
      notes
    );

    const created = db
      .prepare(
        `SELECT
          ii.item_id,
          ii.trip_id,
          ii.place_id,
          ii.title,
          COALESCE(cp.destination, t.destination) AS destination,
          ii.category,
          ii.day,
          ii.sequence,
          ii.start_time,
          ii.end_time,
          ii.cost_paise,
          ii.notes
        FROM itinerary_items ii
        JOIN trips t ON t.trip_id = ii.trip_id
        LEFT JOIN curated_places cp ON cp.place_id = ii.place_id
        WHERE ii.item_id = ?`
      )
      .get(itemId) as unknown as ItineraryItem;

    res.status(201).json({ item: created });
  });

  // Edit itinerary item (requires verified ownership)
  router.patch('/trips/:tripId/itinerary/:itemId', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { tripId, itemId } = req.params;
    if (!isValidUuid(tripId) || !isValidUuid(itemId)) {
      res.status(400).json({ error: 'Invalid trip or itinerary item UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }
    const trip = owned.trip;

    const existing = db
      .prepare('SELECT * FROM itinerary_items WHERE item_id = ? AND trip_id = ?')
      .get(itemId, tripId) as unknown as ItineraryItem | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Itinerary item not found.' });
      return;
    }

    const totalDays = countTripDays(trip.departure_date, trip.return_date);
    const title =
      typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
    const category =
      typeof req.body?.category === 'string' ? req.body.category : existing.category;
    const day =
      req.body?.day !== undefined ? Number(req.body.day) : existing.day;
    const startTime =
      typeof req.body?.start_time === 'string'
        ? req.body.start_time.trim()
        : existing.start_time;
    const endTime =
      typeof req.body?.end_time === 'string'
        ? req.body.end_time.trim()
        : existing.end_time;
    const costPaise =
      req.body?.cost_paise !== undefined
        ? Number(req.body.cost_paise)
        : existing.cost_paise;
    const notes =
      typeof req.body?.notes === 'string' ? req.body.notes.trim() : existing.notes;

    if (!title) {
      res.status(400).json({ error: 'Activity title is required.' });
      return;
    }
    if (!VALID_CATEGORIES.has(category as CategoryTag)) {
      res.status(400).json({ error: 'Invalid activity category.' });
      return;
    }
    if (!Number.isInteger(day) || day < 1 || day > totalDays) {
      res.status(400).json({ error: `Day must be between 1 and ${totalDays}.` });
      return;
    }
    if (!Number.isInteger(costPaise) || costPaise < 0) {
      res.status(400).json({ error: 'Activity cost cannot be negative.' });
      return;
    }

    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    if (startMin === null || endMin === null) {
      res.status(400).json({ error: 'Start time and end time must use HH:MM format.' });
      return;
    }
    if (endMin <= startMin) {
      res.status(400).json({ error: 'Activity end time must be after its start time.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      let nextSequence = existing.sequence;
      if (day !== existing.day) {
        const maxSeqRow = db
          .prepare(
            'SELECT COALESCE(MAX(sequence), 0) AS max_seq FROM itinerary_items WHERE trip_id = ? AND day = ?'
          )
          .get(tripId, day) as { max_seq: number };
        nextSequence = Number(maxSeqRow.max_seq) + 1;
      }

      db.prepare(
        'UPDATE itinerary_items SET title = ?, category = ?, day = ?, sequence = ?, start_time = ?, end_time = ?, cost_paise = ?, notes = ? WHERE item_id = ? AND trip_id = ?'
      ).run(
        title,
        category,
        day,
        nextSequence,
        startTime,
        endTime,
        costPaise,
        notes,
        itemId,
        tripId
      );

      if (day !== existing.day) {
        normalizeDaySequence(tripId, existing.day);
        normalizeDaySequence(tripId, day);
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.json({ ok: true });
  });

  // Move itinerary item up/down or move to another day (requires verified ownership)
  router.patch('/trips/:tripId/itinerary/:itemId/move', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { tripId, itemId } = req.params;
    const direction = req.body?.direction;
    const targetDay =
      req.body?.targetDay !== undefined ? Number(req.body.targetDay) : undefined;

    if (!isValidUuid(tripId) || !isValidUuid(itemId)) {
      res.status(400).json({ error: 'Invalid trip or item UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }
    const trip = owned.trip;
    const totalDays = countTripDays(trip.departure_date, trip.return_date);

    const currentItem = db
      .prepare('SELECT item_id, trip_id, day, sequence FROM itinerary_items WHERE item_id = ? AND trip_id = ?')
      .get(itemId, tripId) as
      | { item_id: string; trip_id: string; day: number; sequence: number }
      | undefined;
    if (!currentItem) {
      res.status(404).json({ error: 'Itinerary item not found.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      if (targetDay !== undefined) {
        if (!Number.isInteger(targetDay) || targetDay < 1 || targetDay > totalDays) {
          db.exec('ROLLBACK;');
          res.status(400).json({ error: `Day must be between 1 and ${totalDays}.` });
          return;
        }
        if (targetDay !== currentItem.day) {
          const maxSeqRow = db
            .prepare(
              'SELECT COALESCE(MAX(sequence), 0) AS max_seq FROM itinerary_items WHERE trip_id = ? AND day = ?'
            )
            .get(tripId, targetDay) as { max_seq: number };
          db.prepare('UPDATE itinerary_items SET day = ?, sequence = ? WHERE item_id = ?').run(
            targetDay,
            Number(maxSeqRow.max_seq) + 1,
            currentItem.item_id
          );
          normalizeDaySequence(tripId, currentItem.day);
          normalizeDaySequence(tripId, targetDay);
        }
      } else if (direction === 'up' || direction === 'down') {
        normalizeDaySequence(tripId, currentItem.day);
        const dayRows = db
          .prepare(
            'SELECT item_id, sequence FROM itinerary_items WHERE trip_id = ? AND day = ? ORDER BY sequence ASC'
          )
          .all(tripId, currentItem.day) as Array<{ item_id: string; sequence: number }>;

        const idx = dayRows.findIndex((r) => r.item_id === currentItem.item_id);
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx >= 0 && swapIdx >= 0 && swapIdx < dayRows.length) {
          const a = dayRows[idx];
          const b = dayRows[swapIdx];
          db.prepare('UPDATE itinerary_items SET sequence = ? WHERE item_id = ?').run(
            b.sequence,
            a.item_id
          );
          db.prepare('UPDATE itinerary_items SET sequence = ? WHERE item_id = ?').run(
            a.sequence,
            b.item_id
          );
        }
      } else {
        db.exec('ROLLBACK;');
        res.status(400).json({ error: 'Specify direction ("up" | "down") or targetDay.' });
        return;
      }

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.json({ ok: true });
  });

  // Remove itinerary item (requires verified ownership)
  router.delete('/trips/:tripId/itinerary/:itemId', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { tripId, itemId } = req.params;
    if (!isValidUuid(tripId) || !isValidUuid(itemId)) {
      res.status(400).json({ error: 'Invalid trip or item UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }

    const existing = db
      .prepare('SELECT item_id, day FROM itinerary_items WHERE item_id = ? AND trip_id = ?')
      .get(itemId, tripId) as { item_id: string; day: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Itinerary item not found.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      db.prepare('DELETE FROM itinerary_items WHERE item_id = ? AND trip_id = ?').run(itemId, tripId);
      normalizeDaySequence(tripId, existing.day);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.json({ deleted: true });
  });

  // AI Trip Helper (Gemini AI with Mock Helper fallback; requires verified ownership)
  router.post('/trips/:tripId/ai-assistant', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const db = getDb();
      const tripId = req.params.tripId;
      if (!isValidUuid(tripId)) {
        res.status(400).json({ error: 'Invalid trip UUID.' });
        return;
      }

      const owned = getOwnedTrip(tripId, req.authUser!.user_id);
      if (!owned.trip) {
        res.status(owned.status ?? 403).json({ error: owned.error });
        return;
      }
      const trip = owned.trip;

      const rawPrefs = Array.isArray(req.body?.preferences) ? req.body.preferences : [];
      const preferences = rawPrefs.filter(
        (p: unknown): p is CategoryTag =>
          typeof p === 'string' && VALID_CATEGORIES.has(p as CategoryTag)
      );
      const maxDailyMinutes = Number(req.body?.max_daily_minutes ?? 420);
      const boundedDailyMinutes = Number.isFinite(maxDailyMinutes)
        ? Math.max(120, Math.min(720, Math.trunc(maxDailyMinutes)))
        : 420;

      const rawPlaces = db
        .prepare(
          'SELECT place_id, state, destination, place_name, description, interest, category, estimated_cost_paise, visit_duration_minutes, image_url FROM curated_places ORDER BY destination ASC, estimated_cost_paise ASC'
        )
        .all() as unknown as RawPlaceRow[];
      const allPlaces = rawPlaces.map(mapCuratedPlaceRow);

      const currentItems = db
        .prepare(
          `SELECT
            ii.item_id,
            ii.trip_id,
            ii.place_id,
            ii.title,
            COALESCE(cp.destination, t.destination) AS destination,
            ii.category,
            ii.day,
            ii.sequence,
            ii.start_time,
            ii.end_time,
            ii.cost_paise,
            ii.notes
          FROM itinerary_items ii
          JOIN trips t ON t.trip_id = ii.trip_id
          LEFT JOIN curated_places cp ON cp.place_id = ii.place_id
          WHERE ii.trip_id = ?
          ORDER BY ii.day ASC, ii.sequence ASC`
        )
        .all(tripId) as unknown as ItineraryItem[];

      const totalDays = countTripDays(trip.departure_date, trip.return_date);
      try {
        const result = await runAiAssistantWithGemini({
          trip,
          totalDays,
          allPlaces,
          currentItems,
          preferences,
          maxDailyMinutes: boundedDailyMinutes,
        });
        res.json(result);
      } catch (aiErr) {
        const message = aiErr instanceof Error ? aiErr.message : 'Unexpected Gemini error';
        console.warn('[WanderAI] Falling back to Mock Helper:', message);
        const fallback = runMockAiAssistant({
          trip,
          totalDays,
          allPlaces,
          currentItems,
          preferences,
          maxDailyMinutes: boundedDailyMinutes,
        });
        res.json({
          ...fallback,
          fallback_reason: message,
          disclaimer: `Fallback mode active (${message}). Showing deterministic rule-based suggestions from curated SQLite places.`,
        });
      }
    } catch (err) {
      next(err);
    }
  });

  // Apply suggested day-wise slots safely avoiding duplicates across the trip (requires verified ownership)
  router.post('/trips/:tripId/itinerary/apply-plan', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tripId = req.params.tripId;
    if (!isValidUuid(tripId)) {
      res.status(400).json({ error: 'Invalid trip UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }
    const trip = owned.trip;

    const totalDays = countTripDays(trip.departure_date, trip.return_date);
    const day = Number(req.body?.day);
    const mode = req.body?.mode === 'append' ? 'append' : 'replace';
    const slots = Array.isArray(req.body?.slots) ? req.body.slots : [];

    if (!Number.isInteger(day) || day < 1 || day > totalDays) {
      res.status(400).json({ error: `Day must be between 1 and ${totalDays}.` });
      return;
    }
    if (slots.length === 0) {
      res.status(400).json({ error: 'At least one activity slot is required.' });
      return;
    }

    const findPlace = db.prepare(
      'SELECT place_id, place_name, category, estimated_cost_paise FROM curated_places WHERE place_id = ?'
    );

    const validatedSlots: Array<{
      place: CuratedPlace;
      start_time: string;
      end_time: string;
    }> = [];

    for (const s of slots) {
      const placeId = typeof s?.place_id === 'string' ? s.place_id.trim() : '';
      const startTime = typeof s?.start_time === 'string' ? s.start_time.trim() : '';
      const endTime = typeof s?.end_time === 'string' ? s.end_time.trim() : '';

      if (!isValidPlaceId(placeId)) {
        res.status(400).json({ error: 'Invalid place ID in suggested plan.' });
        return;
      }
      const place = findPlace.get(placeId) as unknown as CuratedPlace | undefined;
      if (!place) {
        res.status(404).json({ error: 'One or more suggested places no longer exist.' });
        return;
      }
      const sMin = parseTimeToMinutes(startTime);
      const eMin = parseTimeToMinutes(endTime);
      if (sMin === null || eMin === null || eMin <= sMin) {
        res.status(400).json({ error: 'Activity end time must be after its start time.' });
        return;
      }
      validatedSlots.push({ place, start_time: startTime, end_time: endTime });
    }

    db.exec('BEGIN IMMEDIATE;');
    try {
      if (mode === 'replace') {
        db.prepare('DELETE FROM itinerary_items WHERE trip_id = ? AND day = ?').run(tripId, day);
      }

      const existingRows = db
        .prepare('SELECT place_id FROM itinerary_items WHERE trip_id = ? AND place_id IS NOT NULL')
        .all(tripId) as Array<{ place_id: string }>;
      const existingSet = new Set(existingRows.map((r) => r.place_id));

      const maxSeqRow = db
        .prepare(
          'SELECT COALESCE(MAX(sequence), 0) AS max_seq FROM itinerary_items WHERE trip_id = ? AND day = ?'
        )
        .get(tripId, day) as { max_seq: number };
      let seq = Number(maxSeqRow.max_seq);

      const insertItem = db.prepare(
        'INSERT INTO itinerary_items (item_id, trip_id, place_id, title, category, day, sequence, start_time, end_time, cost_paise, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      );
      for (const slot of validatedSlots) {
        if (existingSet.has(slot.place.place_id)) {
          continue; // Prevent duplicate selection across trip
        }
        existingSet.add(slot.place.place_id);
        seq += 1;
        insertItem.run(
          crypto.randomUUID(),
          tripId,
          slot.place.place_id,
          slot.place.place_name,
          slot.place.category,
          day,
          seq,
          slot.start_time,
          slot.end_time,
          slot.place.estimated_cost_paise,
          'Added via Trip Helper'
        );
      }
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.json({ ok: true });
  });

  // Swap an expensive itinerary item for a cheaper curated place (requires verified ownership)
  router.post('/trips/:tripId/itinerary/:itemId/swap', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { tripId, itemId } = req.params;
    const altPlaceId =
      typeof req.body?.alternative_place_id === 'string'
        ? req.body.alternative_place_id.trim()
        : '';

    if (!isValidUuid(tripId) || !isValidUuid(itemId) || !isValidPlaceId(altPlaceId)) {
      res.status(400).json({ error: 'Invalid ID supplied for swap.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }

    const existing = db
      .prepare('SELECT item_id, start_time FROM itinerary_items WHERE item_id = ? AND trip_id = ?')
      .get(itemId, tripId) as { item_id: string; start_time: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Itinerary item not found.' });
      return;
    }

    const dup = db
      .prepare('SELECT item_id FROM itinerary_items WHERE trip_id = ? AND place_id = ? AND item_id != ?')
      .get(tripId, altPlaceId, itemId);
    if (dup) {
      res.status(409).json({ error: 'Alternative place is already in your itinerary.' });
      return;
    }

    const place = db
      .prepare(
        'SELECT place_id, place_name, category, estimated_cost_paise, visit_duration_minutes FROM curated_places WHERE place_id = ?'
      )
      .get(altPlaceId) as unknown as CuratedPlace | undefined;
    if (!place) {
      res.status(404).json({ error: 'Alternative curated place not found.' });
      return;
    }

    const startMin = parseTimeToMinutes(existing.start_time) ?? 9 * 60;
    const endMin = Math.min(23 * 60 + 55, startMin + place.visit_duration_minutes);
    const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(
      endMin % 60
    ).padStart(2, '0')}`;

    db.prepare(
      'UPDATE itinerary_items SET place_id = ?, title = ?, category = ?, end_time = ?, cost_paise = ?, notes = ? WHERE item_id = ? AND trip_id = ?'
    ).run(
      place.place_id,
      place.place_name,
      place.category,
      endTime,
      place.estimated_cost_paise,
      'Swapped to cheaper alternative via Trip Helper',
      itemId,
      tripId
    );

    res.json({ ok: true });
  });

  // Budget Summary (pure integer paise arithmetic; requires verified ownership)
  router.get('/trips/:tripId/budget', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const tripId = req.params.tripId;
    if (!isValidUuid(tripId)) {
      res.status(400).json({ error: 'Invalid trip UUID.' });
      return;
    }

    const owned = getOwnedTrip(tripId, req.authUser!.user_id);
    if (!owned.trip) {
      res.status(owned.status ?? 403).json({ error: owned.error });
      return;
    }
    const trip = owned.trip;

    const totalDays = countTripDays(trip.departure_date, trip.return_date);
    const totalBudgetPaise = trip.daily_budget_paise * totalDays;

    const items = db
      .prepare(
        'SELECT day, start_time, end_time, cost_paise FROM itinerary_items WHERE trip_id = ?'
      )
      .all(tripId) as Array<{
      day: number;
      start_time: string;
      end_time: string;
      cost_paise: number;
    }>;

    const byDay = new Map<
      number,
      { count: number; minutes: number; costPaise: number }
    >();

    for (const item of items) {
      const entry = byDay.get(item.day) ?? { count: 0, minutes: 0, costPaise: 0 };
      const sMin = parseTimeToMinutes(item.start_time) ?? 0;
      const eMin = parseTimeToMinutes(item.end_time) ?? 0;
      entry.count += 1;
      entry.minutes += Math.max(0, eMin - sMin);
      entry.costPaise += Number(item.cost_paise);
      byDay.set(item.day, entry);
    }

    const days: DayBudgetSummary[] = [];
    let totalEstimatedPaise = 0;
    let totalMinutes = 0;

    for (let dayNum = 1; dayNum <= totalDays; dayNum += 1) {
      const agg = byDay.get(dayNum) ?? { count: 0, minutes: 0, costPaise: 0 };
      const remainingPaise = trip.daily_budget_paise - agg.costPaise;

      let status: DayBudgetSummary['status'] = 'under';
      if (remainingPaise < 0) {
        status = 'over';
      } else if (
        trip.daily_budget_paise > 0 &&
        agg.costPaise * 100 >= trip.daily_budget_paise * 85
      ) {
        status = 'near-limit';
      }

      days.push({
        day: dayNum,
        date: addDaysIso(trip.departure_date, dayNum - 1),
        activity_count: agg.count,
        total_minutes: agg.minutes,
        estimated_cost_paise: agg.costPaise,
        daily_budget_paise: trip.daily_budget_paise,
        remaining_paise: remainingPaise,
        status,
      });

      totalEstimatedPaise += agg.costPaise;
      totalMinutes += agg.minutes;
    }

    const remainingBudgetPaise = totalBudgetPaise - totalEstimatedPaise;
    let tripStatus: TripBudgetSummary['status'] = 'under';
    if (remainingBudgetPaise < 0) {
      tripStatus = 'over';
    } else if (
      totalBudgetPaise > 0 &&
      totalEstimatedPaise * 100 >= totalBudgetPaise * 85
    ) {
      tripStatus = 'near-limit';
    }

    const perTravelerPaise =
      trip.travelers > 0 ? Math.trunc(totalEstimatedPaise / trip.travelers) : totalEstimatedPaise;

    const summary: TripBudgetSummary = {
      trip,
      total_days: totalDays,
      total_budget_paise: totalBudgetPaise,
      total_estimated_paise: totalEstimatedPaise,
      remaining_budget_paise: remainingBudgetPaise,
      total_minutes: totalMinutes,
      per_traveler_estimated_paise: perTravelerPaise,
      status: tripStatus,
      days,
    };

    res.json(summary);
  });

  // Administrative seed reset: disabled in production and guarded by server-side secret in development
  router.post('/seed/reset', (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({ error: 'Database reset is disabled in production.' });
      return;
    }
    if (!verifyAdminResetSecret(req.header('x-admin-secret'))) {
      res.status(403).json({
        error: 'Administrative reset requires a valid server-configured secret.',
      });
      return;
    }
    const counts = seedDatabase(true);
    res.json({ ok: true, ...counts });
  });

  router.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return router;
}
