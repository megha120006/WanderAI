import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'travel_planner.db');

let dbInstance: DatabaseSync | null = null;

function createTables(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      session_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS trips (
      trip_id TEXT PRIMARY KEY,
      user_id TEXT,
      owner_id TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      departure_date TEXT NOT NULL,
      return_date TEXT NOT NULL,
      travelers INTEGER NOT NULL CHECK (travelers >= 1),
      daily_budget_paise BIGINT NOT NULL CHECK (daily_budget_paise >= 0),
      total_budget_paise BIGINT NOT NULL CHECK (total_budget_paise >= 0),
      CHECK (return_date >= departure_date)
    );

    CREATE TABLE IF NOT EXISTS curated_places (
      place_id TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      destination TEXT NOT NULL,
      place_name TEXT NOT NULL,
      description TEXT NOT NULL,
      interest TEXT NOT NULL DEFAULT 'Culture',
      category TEXT NOT NULL CHECK (category IN ('Culture', 'Food', 'Nature', 'Budget/Free')),
      estimated_cost_paise BIGINT NOT NULL CHECK (estimated_cost_paise >= 0),
      visit_duration_minutes INTEGER NOT NULL CHECK (visit_duration_minutes > 0),
      image_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS itinerary_items (
      item_id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      place_id TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('Culture', 'Food', 'Nature', 'Budget/Free')),
      day INTEGER NOT NULL CHECK (day >= 1),
      sequence INTEGER NOT NULL CHECK (sequence >= 1),
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      cost_paise BIGINT NOT NULL CHECK (cost_paise >= 0),
      notes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (trip_id) REFERENCES trips(trip_id) ON DELETE CASCADE,
      FOREIGN KEY (place_id) REFERENCES curated_places(place_id) ON DELETE SET NULL,
      CHECK (end_time > start_time)
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_trips_owner ON trips(owner_id);
    CREATE INDEX IF NOT EXISTS idx_curated_places_state_dest ON curated_places(state, destination, category);
    CREATE INDEX IF NOT EXISTS idx_itinerary_trip_day_seq ON itinerary_items(trip_id, day, sequence);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_itinerary_unique_trip_place
      ON itinerary_items(trip_id, place_id)
      WHERE place_id IS NOT NULL;
  `);
}

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  const existingTripCols = db.prepare('PRAGMA table_info(trips)').all() as Array<{
    name: string;
  }>;
  const hasRequiredColumns =
    existingTripCols.some((c) => c.name === 'trip_id') &&
    existingTripCols.some((c) => c.name === 'departure_date') &&
    existingTripCols.some((c) => c.name === 'total_budget_paise');

  if (existingTripCols.length > 0 && !hasRequiredColumns) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DROP TABLE IF EXISTS itinerary_items;
      DROP TABLE IF EXISTS curated_places;
      DROP TABLE IF EXISTS trips;
      PRAGMA foreign_keys = ON;
    `);
  }

  createTables(db);

  const refreshedTripCols = db.prepare('PRAGMA table_info(trips)').all() as Array<{
    name: string;
  }>;
  if (!refreshedTripCols.some((c) => c.name === 'user_id')) {
    db.exec('ALTER TABLE trips ADD COLUMN user_id TEXT;');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id);');

  const existingPlaceCols = db.prepare('PRAGMA table_info(curated_places)').all() as Array<{
    name: string;
  }>;
  if (!existingPlaceCols.some((c) => c.name === 'interest')) {
    db.exec("ALTER TABLE curated_places ADD COLUMN interest TEXT NOT NULL DEFAULT 'Culture';");
  }

  dbInstance = db;
  return db;
}

export function getDbPath(): string {
  return DB_PATH;
}
