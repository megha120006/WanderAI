import { SAMPLE_PLACES } from '../data/samplePlaces.ts';
import { getDb } from './database.ts';

export const CURATED_PLACES = SAMPLE_PLACES;

function upsertSamplePlaces(): { restoredCount: number; duplicatesRemoved: number } {
  const db = getDb();

  const upsertPlace = db.prepare(`
    INSERT INTO curated_places (
      place_id,
      state,
      destination,
      place_name,
      description,
      interest,
      category,
      estimated_cost_paise,
      visit_duration_minutes,
      image_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(place_id) DO UPDATE SET
      state = excluded.state,
      destination = excluded.destination,
      place_name = excluded.place_name,
      description = excluded.description,
      interest = excluded.interest,
      category = excluded.category,
      estimated_cost_paise = excluded.estimated_cost_paise,
      visit_duration_minutes = excluded.visit_duration_minutes,
      image_url = excluded.image_url
  `);

  db.exec('BEGIN IMMEDIATE;');
  try {
    const sampleIdSet = new Set(SAMPLE_PLACES.map((p) => p.place_id));
    const unreferencedPlaces = db
      .prepare(
        `SELECT place_id FROM curated_places
         WHERE place_id NOT IN (
           SELECT place_id FROM itinerary_items WHERE place_id IS NOT NULL
         )`
      )
      .all() as Array<{ place_id: string }>;

    const deleteLegacy = db.prepare('DELETE FROM curated_places WHERE place_id = ?');
    for (const row of unreferencedPlaces) {
      if (!sampleIdSet.has(row.place_id)) {
        deleteLegacy.run(row.place_id);
      }
    }

    for (const item of SAMPLE_PLACES) {
      upsertPlace.run(
        item.place_id,
        item.state,
        item.destination,
        item.place_name,
        item.description,
        item.interest,
        item.category,
        item.estimated_cost_paise,
        item.visit_duration_minutes,
        item.image_url
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    restoredCount: SAMPLE_PLACES.length,
    duplicatesRemoved: 0,
  };
}

export function resetCuratedPlacesOnly(): {
  restoredCount: number;
  duplicatesRemoved: number;
  placesCount: number;
} {
  const db = getDb();
  const { restoredCount, duplicatesRemoved } = upsertSamplePlaces();
  const finalPlaces = db
    .prepare('SELECT COUNT(*) AS count FROM curated_places')
    .get() as { count: number };

  return {
    restoredCount,
    duplicatesRemoved,
    placesCount: finalPlaces.count,
  };
}

export function seedDatabase(forceReset = false): { placesCount: number; tripsCount: number } {
  const db = getDb();

  if (forceReset) {
    db.exec('DELETE FROM itinerary_items; DELETE FROM trips; DELETE FROM curated_places;');
  }

  upsertSamplePlaces();

  const finalPlaces = db
    .prepare('SELECT COUNT(*) AS count FROM curated_places')
    .get() as { count: number };
  const finalTrips = db
    .prepare('SELECT COUNT(*) AS count FROM trips')
    .get() as { count: number };

  return { placesCount: finalPlaces.count, tripsCount: finalTrips.count };
}
