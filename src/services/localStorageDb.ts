import { SAMPLE_PLACES } from '../data/samplePlaces.ts';
import type {
  BudgetOverrunReport,
  CategoryTag,
  CuratedPlace,
  DayBudgetSummary,
  DayItinerarySuggestion,
  DayPlanSlot,
  DestinationSuggestion,
  InterestCategory,
  ItineraryItem,
  MockAiAssistantResponse,
  OverrunAlternative,
  Trip,
  TripBudgetSummary,
} from '../types.ts';
import {
  countDaysInclusive,
  formatPaiseToINR,
  getDateForTripDay,
  minutesToTimeString,
  parseTimeToMinutes,
} from '../utils/format.ts';

export const STORAGE_KEYS = {
  TRIPS: 'wanderai_trips',
  PLACES: 'wanderai_places',
  ITINERARY_ITEMS: 'wanderai_itinerary_items',
  PLACES_INITIALIZED: 'wanderai_places_initialized',
  PLACES_DATASET_VERSION: 'wanderai_places_version',
} as const;

const CURRENT_PLACES_DATASET_VERSION = '2026-24dest-240-v1';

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
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const INTEREST_FALLBACK_FROM_CATEGORY: Record<CategoryTag, InterestCategory> = {
  Culture: 'Culture',
  Food: 'Budget Food',
  Nature: 'Nature',
  'Budget/Free': 'Markets',
};

export function normalizeDestinationName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function generateUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function safeReadArray<T>(
  key: string,
  isValidItem: (raw: unknown) => raw is T
): { items: T[]; existed: boolean; corrupted: boolean } {
  const storage = getStorage();
  if (!storage) {
    return { items: [], existed: false, corrupted: false };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return { items: [], existed: false, corrupted: true };
  }

  if (raw === null) {
    return { items: [], existed: false, corrupted: false };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { items: [], existed: true, corrupted: true };
    }
    const valid = parsed.filter(isValidItem);
    return {
      items: valid,
      existed: true,
      corrupted: valid.length !== parsed.length,
    };
  } catch {
    return { items: [], existed: true, corrupted: true };
  }
}

function safeWriteJson(key: string, value: unknown): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Failed to persist ${key} to localStorage:`, err);
  }
}

function isValidTrip(raw: unknown): raw is Trip {
  if (!raw || typeof raw !== 'object') return false;
  const t = raw as Record<string, unknown>;
  return (
    typeof t.trip_id === 'string' &&
    t.trip_id.length > 0 &&
    typeof t.owner_id === 'string' &&
    typeof t.owner_name === 'string' &&
    typeof t.origin === 'string' &&
    typeof t.destination === 'string' &&
    typeof t.departure_date === 'string' &&
    ISO_DATE_RE.test(t.departure_date) &&
    typeof t.return_date === 'string' &&
    ISO_DATE_RE.test(t.return_date) &&
    t.return_date >= t.departure_date &&
    typeof t.travelers === 'number' &&
    Number.isInteger(t.travelers) &&
    t.travelers >= 1 &&
    typeof t.daily_budget_paise === 'number' &&
    Number.isInteger(t.daily_budget_paise) &&
    t.daily_budget_paise >= 0 &&
    typeof t.total_budget_paise === 'number' &&
    Number.isInteger(t.total_budget_paise) &&
    t.total_budget_paise >= 0
  );
}

function isValidPlace(raw: unknown): raw is CuratedPlace {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Record<string, unknown>;
  const id = typeof p.place_id === 'string' ? p.place_id : typeof p.id === 'string' ? p.id : '';
  const name =
    typeof p.place_name === 'string'
      ? p.place_name
      : typeof p.name === 'string'
        ? p.name
        : '';
  const cost =
    typeof p.estimated_cost_paise === 'number'
      ? p.estimated_cost_paise
      : typeof p.estimated_cost === 'number'
        ? p.estimated_cost
        : -1;
  const minutes =
    typeof p.visit_duration_minutes === 'number'
      ? p.visit_duration_minutes
      : typeof p.visit_minutes === 'number'
        ? p.visit_minutes
        : 0;
  return (
    id.length > 0 &&
    typeof p.state === 'string' &&
    typeof p.destination === 'string' &&
    name.length > 0 &&
    typeof p.description === 'string' &&
    typeof p.category === 'string' &&
    VALID_CATEGORIES.has(p.category as CategoryTag) &&
    Number.isInteger(cost) &&
    cost >= 0 &&
    Number.isInteger(minutes) &&
    minutes > 0 &&
    typeof p.image_url === 'string'
  );
}

function normalizeStoredPlace(p: CuratedPlace): CuratedPlace {
  const raw = p as unknown as Record<string, unknown>;
  const id =
    typeof p.place_id === 'string' && p.place_id
      ? p.place_id
      : String(raw.id ?? '');
  const name =
    typeof p.place_name === 'string' && p.place_name
      ? p.place_name
      : String(raw.name ?? '');
  const cost =
    typeof p.estimated_cost_paise === 'number'
      ? p.estimated_cost_paise
      : Number(raw.estimated_cost ?? 0);
  const minutes =
    typeof p.visit_duration_minutes === 'number'
      ? p.visit_duration_minutes
      : Number(raw.visit_minutes ?? 60);
  const interest =
    typeof p.interest === 'string' && VALID_INTERESTS.has(p.interest as InterestCategory)
      ? (p.interest as InterestCategory)
      : INTEREST_FALLBACK_FROM_CATEGORY[p.category];

  return {
    ...p,
    place_id: id,
    id,
    place_name: name,
    name,
    interest,
    estimated_cost: cost,
    estimated_cost_paise: cost,
    visit_minutes: minutes,
    visit_duration_minutes: minutes,
  };
}

function isValidItineraryItem(raw: unknown): raw is ItineraryItem {
  if (!raw || typeof raw !== 'object') return false;
  const i = raw as Record<string, unknown>;
  return (
    typeof i.item_id === 'string' &&
    i.item_id.length > 0 &&
    typeof i.trip_id === 'string' &&
    i.trip_id.length > 0 &&
    (i.place_id === null || typeof i.place_id === 'string') &&
    typeof i.title === 'string' &&
    typeof i.destination === 'string' &&
    typeof i.category === 'string' &&
    VALID_CATEGORIES.has(i.category as CategoryTag) &&
    typeof i.day === 'number' &&
    Number.isInteger(i.day) &&
    i.day >= 1 &&
    typeof i.sequence === 'number' &&
    Number.isInteger(i.sequence) &&
    i.sequence >= 1 &&
    typeof i.start_time === 'string' &&
    typeof i.end_time === 'string' &&
    typeof i.cost_paise === 'number' &&
    Number.isInteger(i.cost_paise) &&
    i.cost_paise >= 0 &&
    typeof i.notes === 'string'
  );
}

function placeDedupKey(place: Pick<CuratedPlace, 'destination' | 'place_name'>): string {
  return `${place.destination.trim().toLowerCase()}::${place.place_name.trim().toLowerCase()}`;
}

export function loadTrips(): Trip[] {
  return safeReadArray(STORAGE_KEYS.TRIPS, isValidTrip).items;
}

export function saveTrips(trips: Trip[]): void {
  safeWriteJson(STORAGE_KEYS.TRIPS, trips);
}

export function loadPlaces(): CuratedPlace[] {
  return safeReadArray(STORAGE_KEYS.PLACES, isValidPlace).items.map(
    normalizeStoredPlace
  );
}

export function savePlaces(places: CuratedPlace[]): void {
  safeWriteJson(STORAGE_KEYS.PLACES, places);
}

export function loadItineraryItems(): ItineraryItem[] {
  return safeReadArray(STORAGE_KEYS.ITINERARY_ITEMS, isValidItineraryItem).items;
}

export function saveItineraryItems(items: ItineraryItem[]): void {
  safeWriteJson(STORAGE_KEYS.ITINERARY_ITEMS, items);
}

/**
 * Loads trips, places, and itinerary items from localStorage on startup.
 * Seeds sample places ONLY on first initialization (or dataset upgrade / corrupted places),
 * without ever overwriting existing trips or itinerary items on normal reloads.
 */
export function loadInitialData(): {
  trips: Trip[];
  places: CuratedPlace[];
  itineraryItems: ItineraryItem[];
} {
  const storage = getStorage();
  const tripsRes = safeReadArray(STORAGE_KEYS.TRIPS, isValidTrip);
  const placesRes = safeReadArray(STORAGE_KEYS.PLACES, isValidPlace);
  const itemsRes = safeReadArray(STORAGE_KEYS.ITINERARY_ITEMS, isValidItineraryItem);

  // Clean up legacy city_cache key if left over from an earlier session
  try {
    storage?.removeItem('wanderai_city_cache');
  } catch {
    // Ignore storage removal errors
  }

  let places = placesRes.items.map(normalizeStoredPlace);
  let initializedFlag = false;
  let storedVersion = '';
  try {
    initializedFlag = storage?.getItem(STORAGE_KEYS.PLACES_INITIALIZED) === '1';
    storedVersion = storage?.getItem(STORAGE_KEYS.PLACES_DATASET_VERSION) ?? '';
  } catch {
    initializedFlag = false;
    storedVersion = '';
  }

  if (
    (!placesRes.existed && !initializedFlag) ||
    (placesRes.corrupted && places.length === 0)
  ) {
    places = [...SAMPLE_PLACES];
    savePlaces(places);
    try {
      storage?.setItem(STORAGE_KEYS.PLACES_INITIALIZED, '1');
      storage?.setItem(
        STORAGE_KEYS.PLACES_DATASET_VERSION,
        CURRENT_PLACES_DATASET_VERSION
      );
    } catch {
      // Ignore storage quota issues
    }
  } else if (storedVersion !== CURRENT_PLACES_DATASET_VERSION) {
    // One-time upgrade to the 24-destination 240+ curated dataset without touching trips or itinerary_items
    const customNonSamplePlaces = places.filter(
      (p) =>
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4000-8000-00000000\d{4}$/i.test(p.place_id) &&
        !p.place_id.includes(':') &&
        !SAMPLE_PLACES.some((sp) => sp.place_id === p.place_id)
    );
    const seenIds = new Set<string>();
    const upgraded: CuratedPlace[] = [];
    for (const sp of SAMPLE_PLACES) {
      if (!seenIds.has(sp.place_id)) {
        seenIds.add(sp.place_id);
        upgraded.push(sp);
      }
    }
    for (const cp of customNonSamplePlaces) {
      if (!seenIds.has(cp.place_id)) {
        seenIds.add(cp.place_id);
        upgraded.push(cp);
      }
    }
    places = upgraded;
    savePlaces(places);
    try {
      storage?.setItem(STORAGE_KEYS.PLACES_INITIALIZED, '1');
      storage?.setItem(
        STORAGE_KEYS.PLACES_DATASET_VERSION,
        CURRENT_PLACES_DATASET_VERSION
      );
    } catch {
      // Ignore storage quota issues
    }
  }

  if (tripsRes.corrupted) {
    saveTrips(tripsRes.items);
  }
  if (itemsRes.corrupted) {
    saveItineraryItems(itemsRes.items);
  }

  return {
    trips: tripsRes.items,
    places,
    itineraryItems: itemsRes.items,
  };
}

/**
 * Restores the complete original 240+ curated sample place records,
 * removes duplicate sample IDs, and restores any modified or deleted sample records
 * WITHOUT modifying or deleting existing trips, itinerary_items, or daily budgets.
 */
export function resetSamplePlacesInStorage(): {
  places: CuratedPlace[];
  restoredCount: number;
  duplicatesRemoved: number;
} {
  const existingPlaces = loadPlaces();
  const sampleIds = new Set(SAMPLE_PLACES.map((p) => p.place_id));

  // Count duplicate sample IDs present before reset
  const seenSampleCounts = new Map<string, number>();
  let duplicatesRemoved = 0;
  for (const p of existingPlaces) {
    if (sampleIds.has(p.place_id)) {
      const count = seenSampleCounts.get(p.place_id) ?? 0;
      if (count >= 1) {
        duplicatesRemoved += 1;
      }
      seenSampleCounts.set(p.place_id, count + 1);
    }
  }

  // Preserve any custom non-sample places added outside the canonical sample IDs
  const customPlaces: CuratedPlace[] = [];
  const seenCustomIds = new Set<string>();
  for (const p of existingPlaces) {
    if (!sampleIds.has(p.place_id) && !seenCustomIds.has(p.place_id)) {
      seenCustomIds.add(p.place_id);
      customPlaces.push(p);
    }
  }

  const restoredPlaces = [...SAMPLE_PLACES, ...customPlaces];
  savePlaces(restoredPlaces);

  const storage = getStorage();
  try {
    storage?.setItem(STORAGE_KEYS.PLACES_INITIALIZED, '1');
    storage?.setItem(
      STORAGE_KEYS.PLACES_DATASET_VERSION,
      CURRENT_PLACES_DATASET_VERSION
    );
  } catch {
    // Ignore storage error
  }

  return {
    places: restoredPlaces,
    restoredCount: SAMPLE_PLACES.length,
    duplicatesRemoved,
  };
}

/**
 * Adds missing curated sample places into localStorage without deleting existing trips
 * or itinerary items and strictly preventing duplicate places.
 */
export function loadSamplePlacesIntoStorage(): {
  places: CuratedPlace[];
  addedCount: number;
  skippedCount: number;
} {
  const currentPlaces = loadPlaces();
  const seenIds = new Set(currentPlaces.map((p) => p.place_id));
  const seenKeys = new Set(currentPlaces.map((p) => placeDedupKey(p)));

  const merged = [...currentPlaces];
  let addedCount = 0;
  let skippedCount = 0;

  for (const sample of SAMPLE_PLACES) {
    const key = placeDedupKey(sample);
    if (seenIds.has(sample.place_id) || seenKeys.has(key)) {
      skippedCount += 1;
      continue;
    }
    seenIds.add(sample.place_id);
    seenKeys.add(key);
    merged.push(sample);
    addedCount += 1;
  }

  savePlaces(merged);
  const storage = getStorage();
  try {
    storage?.setItem(STORAGE_KEYS.PLACES_INITIALIZED, '1');
    storage?.setItem(
      STORAGE_KEYS.PLACES_DATASET_VERSION,
      CURRENT_PLACES_DATASET_VERSION
    );
  } catch {
    // Ignore storage error
  }

  return {
    places: merged,
    addedCount,
    skippedCount,
  };
}

export function getStateCitiesFromPlaces(
  places: CuratedPlace[]
): Array<{ state: string; destination: string }> {
  const seen = new Set<string>();
  const list: Array<{ state: string; destination: string }> = [];
  for (const p of places) {
    const key = `${p.state}::${p.destination}`;
    if (!seen.has(key)) {
      seen.add(key);
      list.push({ state: p.state, destination: p.destination });
    }
  }
  return list.sort(
    (a, b) =>
      a.state.localeCompare(b.state) || a.destination.localeCompare(b.destination)
  );
}

export function filterPlaces(
  places: CuratedPlace[],
  filters: {
    state?: string;
    destination?: string;
    category?: string;
    interest?: 'All' | InterestCategory;
    max_cost_paise?: number;
    q?: string;
  }
): CuratedPlace[] {
  const state = filters.state?.trim() ?? '';
  const normalizedDest = filters.destination
    ? normalizeDestinationName(filters.destination)
    : '';
  const category = filters.category?.trim() ?? '';
  const interest = filters.interest ?? 'All';
  const query = filters.q?.trim().toLowerCase() ?? '';
  const maxCost = filters.max_cost_paise;

  return places
    .filter((p) => {
      if (state && state !== 'All' && p.state.toLowerCase() !== state.toLowerCase()) {
        return false;
      }
      if (
        normalizedDest &&
        normalizedDest !== 'all' &&
        normalizeDestinationName(p.destination) !== normalizedDest
      ) {
        return false;
      }
      if (category && category !== 'All' && p.category !== category) {
        return false;
      }
      if (interest !== 'All' && p.interest !== interest) {
        return false;
      }
      if (maxCost !== undefined && p.estimated_cost_paise > maxCost) {
        return false;
      }
      if (query) {
        const haystack =
          `${p.place_name} ${p.name} ${p.destination} ${p.state} ${p.interest} ${p.description}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    })
    .sort(
      (a, b) =>
        a.state.localeCompare(b.state) ||
        a.destination.localeCompare(b.destination) ||
        a.estimated_cost_paise - b.estimated_cost_paise ||
        a.place_name.localeCompare(b.place_name)
    );
}

export interface TripPayload {
  owner_id: string;
  owner_name: string;
  origin: string;
  destination: string;
  departure_date: string;
  return_date: string;
  travelers: number;
  daily_budget_paise: number;
}

function validateTripPayload(payload: TripPayload): TripPayload {
  const owner_name = payload.owner_name.trim();
  const owner_id = payload.owner_id.trim();
  const origin = payload.origin.trim().replace(/\s+/g, ' ');
  const destination = payload.destination.trim().replace(/\s+/g, ' ');
  const departure_date = payload.departure_date.trim();
  const return_date = payload.return_date.trim();
  const travelers = Number(payload.travelers);
  const daily_budget_paise = Number(payload.daily_budget_paise);

  if (!owner_name) {
    throw new Error('Please enter your name to create an owner ID.');
  }
  if (!origin) {
    throw new Error('Starting location is required.');
  }
  if (!destination) {
    throw new Error('Destination is required.');
  }
  if (!ISO_DATE_RE.test(departure_date) || !ISO_DATE_RE.test(return_date)) {
    throw new Error('Both start date and end date must be valid dates.');
  }
  if (return_date < departure_date) {
    throw new Error('End date cannot be earlier than start date.');
  }
  if (!Number.isInteger(travelers) || travelers < 1) {
    throw new Error('Number of travelers must be at least one.');
  }
  if (!Number.isInteger(daily_budget_paise) || daily_budget_paise < 0) {
    throw new Error('Budget cannot be negative.');
  }
  const days = countDaysInclusive(departure_date, return_date);
  if (days > 60) {
    throw new Error('Trips are limited to 60 days maximum.');
  }

  return {
    owner_id: owner_id || 'student-traveler',
    owner_name,
    origin,
    destination,
    departure_date,
    return_date,
    travelers,
    daily_budget_paise,
  };
}

export function createTripInStorage(payload: TripPayload): {
  trip: Trip;
  trips: Trip[];
} {
  const valid = validateTripPayload(payload);
  const totalDays = countDaysInclusive(valid.departure_date, valid.return_date);
  const trip: Trip = {
    trip_id: generateUuid(),
    ...valid,
    total_budget_paise: valid.daily_budget_paise * totalDays,
  };

  const trips = [trip, ...loadTrips()];
  saveTrips(trips);
  return { trip, trips };
}

export function updateTripInStorage(
  tripId: string,
  payload: TripPayload
): {
  trip: Trip;
  trips: Trip[];
  itineraryItems: ItineraryItem[];
} {
  const valid = validateTripPayload(payload);
  const currentTrips = loadTrips();
  const existing = currentTrips.find((t) => t.trip_id === tripId);
  if (!existing) {
    throw new Error('Trip not found.');
  }

  const totalDays = countDaysInclusive(valid.departure_date, valid.return_date);
  const updatedTrip: Trip = {
    trip_id: tripId,
    ...valid,
    total_budget_paise: valid.daily_budget_paise * totalDays,
  };

  const trips = currentTrips.map((t) => (t.trip_id === tripId ? updatedTrip : t));
  saveTrips(trips);

  // Clamp any itinerary items beyond new trip duration onto the last valid day and re-sequence
  const currentItems = loadItineraryItems();
  let modifiedItems = false;
  const updatedItems = currentItems.map((item) => {
    if (item.trip_id === tripId && item.day > totalDays) {
      modifiedItems = true;
      return { ...item, day: totalDays };
    }
    return item;
  });

  const normalizedItems = modifiedItems
    ? normalizeSequencesForTrip(updatedItems, tripId)
    : currentItems;
  if (modifiedItems) {
    saveItineraryItems(normalizedItems);
  }

  return {
    trip: updatedTrip,
    trips,
    itineraryItems: normalizedItems,
  };
}

function normalizeSequencesForTrip(
  allItems: ItineraryItem[],
  tripId: string
): ItineraryItem[] {
  const others = allItems.filter((i) => i.trip_id !== tripId);
  const tripItems = allItems.filter((i) => i.trip_id === tripId);

  const byDay = new Map<number, ItineraryItem[]>();
  for (const item of tripItems) {
    const list = byDay.get(item.day) ?? [];
    list.push(item);
    byDay.set(item.day, list);
  }

  const resequenced: ItineraryItem[] = [];
  for (const [, list] of Array.from(byDay.entries()).sort((a, b) => a[0] - b[0])) {
    list
      .sort(
        (a, b) =>
          a.sequence - b.sequence ||
          a.start_time.localeCompare(b.start_time) ||
          a.item_id.localeCompare(b.item_id)
      )
      .forEach((item, idx) => {
        resequenced.push({ ...item, sequence: idx + 1 });
      });
  }

  return [...others, ...resequenced];
}

function getNextAvailableSlot(
  dayItems: ItineraryItem[],
  durationMinutes: number
): { start_time: string; end_time: string } {
  let startMin = 9 * 60;
  for (const item of dayItems) {
    const endMin = parseTimeToMinutes(item.end_time);
    if (endMin !== null && endMin + 30 > startMin) {
      startMin = endMin + 30;
    }
  }
  const safeDuration = Math.max(15, Math.min(360, durationMinutes));
  if (startMin + safeDuration > 23 * 60 + 55) {
    startMin = Math.max(0, 23 * 60 + 55 - safeDuration);
  }
  return {
    start_time: minutesToTimeString(startMin),
    end_time: minutesToTimeString(startMin + safeDuration),
  };
}

export function addCuratedPlaceToStorage(
  tripId: string,
  placeId: string,
  day: number
): { item: ItineraryItem; itineraryItems: ItineraryItem[] } {
  const trips = loadTrips();
  const trip = trips.find((t) => t.trip_id === tripId);
  if (!trip) {
    throw new Error('Itinerary item must belong to an existing trip.');
  }
  const totalDays = countDaysInclusive(trip.departure_date, trip.return_date);
  if (!Number.isInteger(day) || day < 1 || day > totalDays) {
    throw new Error(`Day must be between 1 and ${totalDays}.`);
  }

  const places = loadPlaces();
  const place = places.find((p) => p.place_id === placeId);
  if (!place) {
    throw new Error('Selected place was not found.');
  }

  const allItems = loadItineraryItems();
  const duplicate = allItems.find(
    (i) => i.trip_id === tripId && i.place_id === placeId
  );
  if (duplicate) {
    throw new Error(`"${place.place_name}" is already in Day ${duplicate.day} of this trip.`);
  }

  const dayItems = allItems
    .filter((i) => i.trip_id === tripId && i.day === day)
    .sort((a, b) => a.sequence - b.sequence);
  const slot = getNextAvailableSlot(dayItems, place.visit_duration_minutes);

  const newItem: ItineraryItem = {
    item_id: generateUuid(),
    trip_id: tripId,
    place_id: place.place_id,
    title: place.place_name,
    destination: place.destination,
    category: place.category,
    day,
    sequence: dayItems.length + 1,
    start_time: slot.start_time,
    end_time: slot.end_time,
    cost_paise: place.estimated_cost_paise,
    notes: '',
  };

  const nextItems = normalizeSequencesForTrip([...allItems, newItem], tripId);
  saveItineraryItems(nextItems);
  return { item: newItem, itineraryItems: nextItems };
}

export function addCustomActivityToStorage(
  tripId: string,
  payload: {
    title: string;
    category: CategoryTag;
    day: number;
    start_time: string;
    end_time: string;
    cost_paise: number;
    notes?: string;
  }
): { item: ItineraryItem; itineraryItems: ItineraryItem[] } {
  const trip = loadTrips().find((t) => t.trip_id === tripId);
  if (!trip) {
    throw new Error('Itinerary item must belong to an existing trip.');
  }
  const totalDays = countDaysInclusive(trip.departure_date, trip.return_date);
  if (!Number.isInteger(payload.day) || payload.day < 1 || payload.day > totalDays) {
    throw new Error(`Day must be between 1 and ${totalDays}.`);
  }
  const title = payload.title.trim();
  if (!title) {
    throw new Error('Activity title is required.');
  }
  const sMin = parseTimeToMinutes(payload.start_time);
  const eMin = parseTimeToMinutes(payload.end_time);
  if (sMin === null || eMin === null || eMin <= sMin) {
    throw new Error('Activity end time must be after its start time.');
  }
  if (!Number.isInteger(payload.cost_paise) || payload.cost_paise < 0) {
    throw new Error('Activity cost cannot be negative.');
  }

  const allItems = loadItineraryItems();
  const dayItems = allItems.filter(
    (i) => i.trip_id === tripId && i.day === payload.day
  );

  const newItem: ItineraryItem = {
    item_id: generateUuid(),
    trip_id: tripId,
    place_id: null,
    title,
    destination: trip.destination,
    category: payload.category,
    day: payload.day,
    sequence: dayItems.length + 1,
    start_time: payload.start_time,
    end_time: payload.end_time,
    cost_paise: payload.cost_paise,
    notes: payload.notes?.trim() ?? '',
  };

  const nextItems = normalizeSequencesForTrip([...allItems, newItem], tripId);
  saveItineraryItems(nextItems);
  return { item: newItem, itineraryItems: nextItems };
}

export function updateItineraryItemInStorage(
  tripId: string,
  itemId: string,
  payload: {
    title: string;
    category: CategoryTag;
    day: number;
    start_time: string;
    end_time: string;
    cost_paise: number;
    notes: string;
  }
): ItineraryItem[] {
  const trip = loadTrips().find((t) => t.trip_id === tripId);
  if (!trip) {
    throw new Error('Trip not found.');
  }
  const totalDays = countDaysInclusive(trip.departure_date, trip.return_date);
  if (!Number.isInteger(payload.day) || payload.day < 1 || payload.day > totalDays) {
    throw new Error(`Day must be between 1 and ${totalDays}.`);
  }
  const title = payload.title.trim();
  if (!title) {
    throw new Error('Activity title is required.');
  }
  const sMin = parseTimeToMinutes(payload.start_time);
  const eMin = parseTimeToMinutes(payload.end_time);
  if (sMin === null || eMin === null || eMin <= sMin) {
    throw new Error('Activity end time must be after its start time.');
  }
  if (!Number.isInteger(payload.cost_paise) || payload.cost_paise < 0) {
    throw new Error('Activity cost cannot be negative.');
  }

  const allItems = loadItineraryItems();
  const target = allItems.find(
    (i) => i.item_id === itemId && i.trip_id === tripId
  );
  if (!target) {
    throw new Error('Itinerary item not found.');
  }

  const targetDayCount = allItems.filter(
    (i) => i.trip_id === tripId && i.day === payload.day && i.item_id !== itemId
  ).length;

  const updated = allItems.map((i) => {
    if (i.item_id !== itemId || i.trip_id !== tripId) return i;
    return {
      ...i,
      title,
      category: payload.category,
      day: payload.day,
      sequence: payload.day !== target.day ? targetDayCount + 1 : i.sequence,
      start_time: payload.start_time,
      end_time: payload.end_time,
      cost_paise: payload.cost_paise,
      notes: payload.notes.trim(),
    };
  });

  const normalized = normalizeSequencesForTrip(updated, tripId);
  saveItineraryItems(normalized);
  return normalized;
}

export function moveItineraryItemInStorage(
  tripId: string,
  itemId: string,
  payload: { direction?: 'up' | 'down'; targetDay?: number }
): ItineraryItem[] {
  const trip = loadTrips().find((t) => t.trip_id === tripId);
  if (!trip) {
    throw new Error('Trip not found.');
  }
  const totalDays = countDaysInclusive(trip.departure_date, trip.return_date);

  const allItems = loadItineraryItems();
  const target = allItems.find(
    (i) => i.item_id === itemId && i.trip_id === tripId
  );
  if (!target) {
    throw new Error('Itinerary item not found.');
  }

  let updated = [...allItems];

  if (payload.targetDay !== undefined) {
    const destDay = Number(payload.targetDay);
    if (!Number.isInteger(destDay) || destDay < 1 || destDay > totalDays) {
      throw new Error(`Day must be between 1 and ${totalDays}.`);
    }
    if (destDay !== target.day) {
      const destCount = updated.filter(
        (i) => i.trip_id === tripId && i.day === destDay
      ).length;
      updated = updated.map((i) =>
        i.item_id === itemId
          ? { ...i, day: destDay, sequence: destCount + 1 }
          : i
      );
    }
  } else if (payload.direction === 'up' || payload.direction === 'down') {
    const dayItems = updated
      .filter((i) => i.trip_id === tripId && i.day === target.day)
      .sort((a, b) => a.sequence - b.sequence);
    const idx = dayItems.findIndex((i) => i.item_id === itemId);
    const swapIdx = payload.direction === 'up' ? idx - 1 : idx + 1;
    if (idx !== -1 && swapIdx >= 0 && swapIdx < dayItems.length) {
      const a = dayItems[idx];
      const b = dayItems[swapIdx];
      updated = updated.map((i) => {
        if (i.item_id === a.item_id) return { ...i, sequence: b.sequence };
        if (i.item_id === b.item_id) return { ...i, sequence: a.sequence };
        return i;
      });
    }
  } else {
    throw new Error('Specify direction ("up" | "down") or targetDay.');
  }

  const normalized = normalizeSequencesForTrip(updated, tripId);
  saveItineraryItems(normalized);
  return normalized;
}

export function removeItineraryItemInStorage(
  tripId: string,
  itemId: string
): ItineraryItem[] {
  const allItems = loadItineraryItems();
  const filtered = allItems.filter(
    (i) => !(i.trip_id === tripId && i.item_id === itemId)
  );
  const normalized = normalizeSequencesForTrip(filtered, tripId);
  saveItineraryItems(normalized);
  return normalized;
}

export function applySuggestedPlanToStorage(
  tripId: string,
  day: number,
  slots: Array<{ place_id: string; start_time: string; end_time: string }>,
  mode: 'replace' | 'append'
): ItineraryItem[] {
  const trip = loadTrips().find((t) => t.trip_id === tripId);
  if (!trip) {
    throw new Error('Trip not found.');
  }
  const totalDays = countDaysInclusive(trip.departure_date, trip.return_date);
  if (!Number.isInteger(day) || day < 1 || day > totalDays) {
    throw new Error(`Day must be between 1 and ${totalDays}.`);
  }

  const placesById = new Map(loadPlaces().map((p) => [p.place_id, p]));
  let allItems = loadItineraryItems();

  if (mode === 'replace') {
    allItems = allItems.filter((i) => !(i.trip_id === tripId && i.day === day));
  }

  const existingPlaceIds = new Set(
    allItems
      .filter((i) => i.trip_id === tripId && i.place_id)
      .map((i) => i.place_id as string)
  );
  let seq =
    allItems.filter((i) => i.trip_id === tripId && i.day === day).length + 1;

  const added: ItineraryItem[] = [];
  for (const s of slots) {
    const place = placesById.get(s.place_id);
    if (!place || existingPlaceIds.has(place.place_id)) continue;
    existingPlaceIds.add(place.place_id);
    added.push({
      item_id: generateUuid(),
      trip_id: tripId,
      place_id: place.place_id,
      title: place.place_name,
      destination: place.destination,
      category: place.category,
      day,
      sequence: seq,
      start_time: s.start_time,
      end_time: s.end_time,
      cost_paise: place.estimated_cost_paise,
      notes: 'Added via (Sample Suggestions)',
    });
    seq += 1;
  }

  const normalized = normalizeSequencesForTrip([...allItems, ...added], tripId);
  saveItineraryItems(normalized);
  return normalized;
}

export function swapItineraryItemInStorage(
  tripId: string,
  itemId: string,
  alternativePlaceId: string
): ItineraryItem[] {
  const allItems = loadItineraryItems();
  const target = allItems.find(
    (i) => i.item_id === itemId && i.trip_id === tripId
  );
  if (!target) {
    throw new Error('Itinerary item not found.');
  }
  const duplicate = allItems.find(
    (i) =>
      i.trip_id === tripId &&
      i.place_id === alternativePlaceId &&
      i.item_id !== itemId
  );
  if (duplicate) {
    throw new Error('That alternative place is already in your itinerary.');
  }

  const place = loadPlaces().find((p) => p.place_id === alternativePlaceId);
  if (!place) {
    throw new Error('Alternative place not found.');
  }

  const startMin = parseTimeToMinutes(target.start_time) ?? 9 * 60;
  const endMin = Math.min(23 * 60 + 55, startMin + place.visit_duration_minutes);
  const endTime = minutesToTimeString(endMin);

  const updated = allItems.map((i) =>
    i.item_id === itemId && i.trip_id === tripId
      ? {
          ...i,
          place_id: place.place_id,
          title: place.place_name,
          destination: place.destination,
          category: place.category,
          end_time: endTime,
          cost_paise: place.estimated_cost_paise,
          notes: 'Swapped to cheaper alternative (Sample Suggestions)',
        }
      : i
  );

  saveItineraryItems(updated);
  return updated;
}

/**
 * Computes integer-only paise budget summary from current trip & itinerary items.
 */
export function computeBudgetSummary(
  trip: Trip,
  tripItems: ItineraryItem[]
): TripBudgetSummary {
  const totalDays = countDaysInclusive(trip.departure_date, trip.return_date);
  const totalBudgetPaise = trip.daily_budget_paise * totalDays;

  const byDay = new Map<
    number,
    { count: number; minutes: number; costPaise: number }
  >();

  for (const item of tripItems) {
    const entry = byDay.get(item.day) ?? { count: 0, minutes: 0, costPaise: 0 };
    const sMin = parseTimeToMinutes(item.start_time) ?? 0;
    const eMin = parseTimeToMinutes(item.end_time) ?? 0;
    entry.count += 1;
    entry.minutes += Math.max(0, eMin - sMin);
    entry.costPaise += item.cost_paise;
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
      date: getDateForTripDay(trip.departure_date, dayNum),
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
    trip.travelers > 0
      ? Math.trunc(totalEstimatedPaise / trip.travelers)
      : totalEstimatedPaise;

  return {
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
}

/**
 * Deterministic rule-based helper strictly labelled "(Sample Suggestions)".
 * Does NOT call any external AI or Gemini API.
 */
export function computeSampleSuggestions(
  trip: Trip,
  allPlaces: CuratedPlace[],
  currentItems: ItineraryItem[],
  preferences: CategoryTag[],
  maxDailyMinutes = 420
): MockAiAssistantResponse {
  const totalDays = countDaysInclusive(trip.departure_date, trip.return_date);
  const activePrefs: CategoryTag[] =
    preferences.length > 0
      ? preferences
      : ['Culture', 'Food', 'Nature', 'Budget/Free'];

  const placesByDest = new Map<string, CuratedPlace[]>();
  for (const p of allPlaces) {
    const list = placesByDest.get(p.destination) ?? [];
    list.push(p);
    placesByDest.set(p.destination, list);
  }

  const destination_suggestions: DestinationSuggestion[] = Array.from(
    placesByDest.entries()
  )
    .map(([dest, list]) => {
      const totalCost = list.reduce((sum, p) => sum + p.estimated_cost_paise, 0);
      const avgCost = list.length > 0 ? Math.trunc(totalCost / list.length) : 0;
      const freeCount = list.filter((p) => p.estimated_cost_paise === 0).length;
      const sortedCheapest = [...list].sort(
        (a, b) => a.estimated_cost_paise - b.estimated_cost_paise
      );
      const sampleDaily = sortedCheapest
        .slice(0, Math.min(3, sortedCheapest.length))
        .reduce((sum, p) => sum + p.estimated_cost_paise, 0);
      const fits = sampleDaily <= trip.daily_budget_paise;

      return {
        destination: dest,
        average_place_cost_paise: avgCost,
        free_places_count: freeCount,
        estimated_daily_paise: sampleDaily,
        fits_budget: fits,
        reason: fits
          ? `${freeCount} free stops and avg ${formatPaiseToINR(avgCost)}/stop fit within your ${formatPaiseToINR(trip.daily_budget_paise)} daily budget.`
          : `Typical 3-stop day (~${formatPaiseToINR(sampleDaily)}) exceeds your ${formatPaiseToINR(trip.daily_budget_paise)} daily cap; prioritize free stops.`,
      };
    })
    .sort((a, b) => {
      if (a.fits_budget !== b.fits_budget) return a.fits_budget ? -1 : 1;
      return a.estimated_daily_paise - b.estimated_daily_paise;
    });

  const targetDestNorm = normalizeDestinationName(trip.destination);
  const destPlaces = allPlaces.filter(
    (p) => normalizeDestinationName(p.destination) === targetDestNorm
  );
  const poolForTrip = destPlaces.length > 0 ? destPlaces : allPlaces;

  const recommended_places = [...poolForTrip]
    .filter((p) => p.estimated_cost_paise <= trip.daily_budget_paise)
    .sort((a, b) => {
      const aPref = activePrefs.includes(a.category) ? 0 : 1;
      const bPref = activePrefs.includes(b.category) ? 0 : 1;
      if (aPref !== bPref) return aPref - bPref;
      return (
        a.estimated_cost_paise - b.estimated_cost_paise ||
        a.visit_duration_minutes - b.visit_duration_minutes
      );
    })
    .slice(0, 6);

  const day_wise_itineraries: DayItinerarySuggestion[] = [];
  const usedGlobalIds = new Set<string>();

  for (let dayNum = 1; dayNum <= totalDays; dayNum += 1) {
    let remainingBudget = trip.daily_budget_paise;
    let remainingMins = maxDailyMinutes;
    let cursorMinute = 9 * 60;
    const slots: DayPlanSlot[] = [];

    const orderedPool = [...poolForTrip]
      .filter((p) => !usedGlobalIds.has(p.place_id))
      .sort((a, b) => {
        const aPref = activePrefs.includes(a.category) ? 0 : 1;
        const bPref = activePrefs.includes(b.category) ? 0 : 1;
        if (aPref !== bPref) return aPref - bPref;
        return a.estimated_cost_paise - b.estimated_cost_paise;
      });

    for (const place of orderedPool) {
      if (slots.length >= 4) break;
      if (
        place.estimated_cost_paise <= remainingBudget &&
        place.visit_duration_minutes <= remainingMins &&
        cursorMinute + place.visit_duration_minutes <= 21 * 60
      ) {
        slots.push({
          place,
          start_time: minutesToTimeString(cursorMinute),
          end_time: minutesToTimeString(cursorMinute + place.visit_duration_minutes),
        });
        usedGlobalIds.add(place.place_id);
        remainingBudget -= place.estimated_cost_paise;
        remainingMins -= place.visit_duration_minutes;
        cursorMinute += place.visit_duration_minutes + 30;
      }
    }

    day_wise_itineraries.push({
      day: dayNum,
      slots,
      total_cost_paise: slots.reduce((s, slot) => s + slot.place.estimated_cost_paise, 0),
      total_minutes: slots.reduce((s, slot) => s + slot.place.visit_duration_minutes, 0),
    });
  }

  const overrun_reports: BudgetOverrunReport[] = [];
  const tripExistingPlaceIds = new Set<string>(
    currentItems.map((i) => i.place_id).filter((id): id is string => Boolean(id))
  );

  for (let dayNum = 1; dayNum <= totalDays; dayNum += 1) {
    const dayItems = currentItems.filter((item) => item.day === dayNum);
    const dayCost = dayItems.reduce((sum, item) => sum + item.cost_paise, 0);

    if (dayCost > trip.daily_budget_paise) {
      const overrunPaise = dayCost - trip.daily_budget_paise;
      const alternatives: OverrunAlternative[] = [];
      const expensiveItems = [...dayItems]
        .filter((item) => item.cost_paise > 0)
        .sort((a, b) => b.cost_paise - a.cost_paise);
      const usedAltIds = new Set<string>(tripExistingPlaceIds);

      for (const item of expensiveItems) {
        const cheaperCandidate = poolForTrip
          .filter(
            (p) => !usedAltIds.has(p.place_id) && p.estimated_cost_paise < item.cost_paise
          )
          .sort((a, b) => {
            const aSame = a.category === item.category ? 0 : 1;
            const bSame = b.category === item.category ? 0 : 1;
            if (aSame !== bSame) return aSame - bSame;
            return a.estimated_cost_paise - b.estimated_cost_paise;
          })[0];

        if (cheaperCandidate) {
          usedAltIds.add(cheaperCandidate.place_id);
          alternatives.push({
            item_id: item.item_id,
            item_title: item.title,
            item_cost_paise: item.cost_paise,
            day: dayNum,
            alternative_place: cheaperCandidate,
            savings_paise: item.cost_paise - cheaperCandidate.estimated_cost_paise,
          });
        }
      }

      overrun_reports.push({
        day: dayNum,
        daily_budget_paise: trip.daily_budget_paise,
        estimated_cost_paise: dayCost,
        overrun_paise: overrunPaise,
        alternatives,
      });
    }
  }

  return {
    is_mock: true,
    label: '(Sample Suggestions)',
    disclaimer:
      'Static rule-based recommendations generated from your curated sample places (Sample Suggestions). No external AI or live API is used.',
    destination_suggestions,
    recommended_places,
    day_wise_itineraries,
    overrun_reports,
  };
}
