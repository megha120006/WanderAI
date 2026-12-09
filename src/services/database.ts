import type { PostgrestError } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/supabase.ts';
import type {
  SupabaseItineraryItemInsert,
  SupabaseItineraryItemRow,
  SupabasePlaceRow,
  SupabaseTripInsert,
  SupabaseTripRow,
  SupabaseTripUpdate,
} from '../types/database.ts';
import { parseRupeesStringToPaise, parseTimeToMinutes } from '../utils/format.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface CreateTripFormInput {
  user_id?: string | null;
  source_city: string;
  destination: string;
  departure_date: string;
  return_date: string;
  budget_rupees?: string;
  budget_paise?: number;
  number_of_travellers: number;
  travel_mode?: string | null;
  travel_preferences?: string[];
}

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase is not configured yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables.'
    );
  }
  return client;
}

function formatDatabaseError(error: PostgrestError | Error | unknown, fallback: string): Error {
  if (error && typeof error === 'object' && 'code' in error) {
    const pgErr = error as PostgrestError;
    if (pgErr.code === '23514') {
      return new Error('Trip data failed database validation constraints.');
    }
    if (pgErr.code === '23502') {
      return new Error('One or more required database fields were missing.');
    }
    if (pgErr.code === '23503') {
      return new Error('Referenced trip or place record does not exist.');
    }
    if (pgErr.code === '42501') {
      return new Error(
        'Access denied by Row Level Security policy. Sign in or verify RLS configuration.'
      );
    }
    if (pgErr.message) {
      return new Error(pgErr.message);
    }
  }
  if (error instanceof Error) {
    return error;
  }
  return new Error(fallback);
}

/**
 * Validates trip inputs and converts rupees to exact integer paise (if supplied as rupees).
 */
export function validateAndPrepareTripInsert(input: CreateTripFormInput): SupabaseTripInsert {
  const sourceCity = input.source_city.trim();
  const destination = input.destination.trim();
  const departureDate = input.departure_date.trim();
  const returnDate = input.return_date.trim();
  const travellers = Number(input.number_of_travellers);

  if (!sourceCity) {
    throw new Error('Source city is required.');
  }
  if (!destination) {
    throw new Error('Destination is required.');
  }
  if (!ISO_DATE_RE.test(departureDate) || !ISO_DATE_RE.test(returnDate)) {
    throw new Error('Departure date and return date must be valid YYYY-MM-DD dates.');
  }
  if (returnDate < departureDate) {
    throw new Error('Return date cannot be earlier than departure date.');
  }
  if (!Number.isInteger(travellers) || travellers < 1) {
    throw new Error('Number of travellers must be at least 1.');
  }

  let budgetPaise: number | null = null;
  if (typeof input.budget_rupees === 'string') {
    budgetPaise = parseRupeesStringToPaise(input.budget_rupees);
  } else if (typeof input.budget_paise === 'number') {
    budgetPaise = Number.isInteger(input.budget_paise) ? input.budget_paise : null;
  }

  if (budgetPaise === null || budgetPaise < 0) {
    throw new Error('Budget must be a non-negative integer amount in paise.');
  }

  const userId =
    input.user_id && UUID_RE.test(input.user_id.trim()) ? input.user_id.trim() : null;

  return {
    user_id: userId,
    source_city: sourceCity,
    destination,
    departure_date: departureDate,
    return_date: returnDate,
    budget_paise: budgetPaise,
    number_of_travellers: travellers,
    travel_mode: input.travel_mode?.trim() ? input.travel_mode.trim() : null,
    travel_preferences: Array.isArray(input.travel_preferences)
      ? input.travel_preferences.map((p) => p.trim()).filter(Boolean)
      : [],
  };
}

export async function insertTrip(input: CreateTripFormInput): Promise<SupabaseTripRow> {
  const payload = validateAndPrepareTripInsert(input);
  const client = requireClient();

  const { data, error } = await client
    .from('trips')
    .insert(payload)
    .select('*')
    .single();

  if (error || !data) {
    throw formatDatabaseError(error, 'Failed to create trip in Supabase.');
  }

  return data;
}

export async function getTripById(tripId: string): Promise<SupabaseTripRow | null> {
  if (!UUID_RE.test(tripId)) {
    throw new Error('Invalid trip UUID.');
  }
  const client = requireClient();
  const { data, error } = await client
    .from('trips')
    .select('*')
    .eq('id', tripId)
    .maybeSingle();

  if (error) {
    throw formatDatabaseError(error, 'Failed to fetch trip from Supabase.');
  }
  return data;
}

export async function listTrips(): Promise<SupabaseTripRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('trips')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw formatDatabaseError(error, 'Failed to load trips from Supabase.');
  }
  return data ?? [];
}

export async function updateTripById(
  tripId: string,
  updates: SupabaseTripUpdate
): Promise<SupabaseTripRow> {
  if (!UUID_RE.test(tripId)) {
    throw new Error('Invalid trip UUID.');
  }
  if (
    updates.departure_date &&
    updates.return_date &&
    updates.return_date < updates.departure_date
  ) {
    throw new Error('Return date cannot be earlier than departure date.');
  }
  if (
    updates.number_of_travellers !== undefined &&
    (!Number.isInteger(updates.number_of_travellers) || updates.number_of_travellers < 1)
  ) {
    throw new Error('Number of travellers must be at least 1.');
  }
  if (
    updates.budget_paise !== undefined &&
    (!Number.isInteger(updates.budget_paise) || updates.budget_paise < 0)
  ) {
    throw new Error('Budget cannot be negative.');
  }

  const client = requireClient();
  const { data, error } = await client
    .from('trips')
    .update(updates)
    .eq('id', tripId)
    .select('*')
    .single();

  if (error || !data) {
    throw formatDatabaseError(error, 'Failed to update trip in Supabase.');
  }
  return data;
}

export async function deleteTripById(tripId: string): Promise<void> {
  if (!UUID_RE.test(tripId)) {
    throw new Error('Invalid trip UUID.');
  }
  const client = requireClient();
  const { error } = await client.from('trips').delete().eq('id', tripId);

  if (error) {
    throw formatDatabaseError(error, 'Failed to delete trip from Supabase.');
  }
}

export async function listPlaces(filters?: {
  city?: string;
  category?: string;
}): Promise<SupabasePlaceRow[]> {
  const client = requireClient();
  let query = client.from('places').select('*');

  if (filters?.city?.trim()) {
    query = query.ilike('city', filters.city.trim());
  }
  if (filters?.category?.trim()) {
    query = query.eq('category', filters.category.trim());
  }

  const { data, error } = await query.order('city', { ascending: true }).order('name', {
    ascending: true,
  });

  if (error) {
    throw formatDatabaseError(error, 'Failed to fetch places from Supabase.');
  }
  return data ?? [];
}

export async function listItineraryItemsByTrip(
  tripId: string
): Promise<SupabaseItineraryItemRow[]> {
  if (!UUID_RE.test(tripId)) {
    throw new Error('Invalid trip UUID.');
  }
  const client = requireClient();
  const { data, error } = await client
    .from('itinerary_items')
    .select('*')
    .eq('trip_id', tripId)
    .order('visit_date', { ascending: true })
    .order('sequence_number', { ascending: true, nullsFirst: false });

  if (error) {
    throw formatDatabaseError(error, 'Failed to fetch itinerary items from Supabase.');
  }
  return data ?? [];
}

export async function insertItineraryItem(
  input: SupabaseItineraryItemInsert
): Promise<SupabaseItineraryItemRow> {
  if (!UUID_RE.test(input.trip_id)) {
    throw new Error('Itinerary item must belong to a valid trip UUID.');
  }
  if (!input.activity_name.trim()) {
    throw new Error('Activity name is required.');
  }
  if (!ISO_DATE_RE.test(input.visit_date)) {
    throw new Error('Visit date must be a valid YYYY-MM-DD date.');
  }

  const costPaise = input.estimated_cost_paise ?? 0;
  if (!Number.isInteger(costPaise) || costPaise < 0) {
    throw new Error('Estimated cost cannot be negative.');
  }

  if (input.start_time && input.end_time) {
    const startMin = parseTimeToMinutes(input.start_time.slice(0, 5));
    const endMin = parseTimeToMinutes(input.end_time.slice(0, 5));
    if (startMin === null || endMin === null || endMin <= startMin) {
      throw new Error('Activity end time must be later than start time.');
    }
  }

  const client = requireClient();
  const { data, error } = await client
    .from('itinerary_items')
    .insert({
      ...input,
      activity_name: input.activity_name.trim(),
      estimated_cost_paise: costPaise,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw formatDatabaseError(error, 'Failed to save itinerary item to Supabase.');
  }
  return data;
}

export async function deleteItineraryItemById(itemId: string): Promise<void> {
  if (!UUID_RE.test(itemId)) {
    throw new Error('Invalid itinerary item UUID.');
  }
  const client = requireClient();
  const { error } = await client.from('itinerary_items').delete().eq('id', itemId);

  if (error) {
    throw formatDatabaseError(error, 'Failed to delete itinerary item from Supabase.');
  }
}
