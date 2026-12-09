import type {
  AuthResponse,
  AuthUser,
  CategoryTag,
  CuratedPlace,
  ItineraryItem,
  MockAiAssistantResponse,
  Trip,
  TripBudgetSummary,
} from '../types.ts';

// Kept strictly in JS memory (never persisted to localStorage/sessionStorage)
let authToken: string | null = null;
let unauthorizedListener: (() => void) | null = null;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setOnUnauthorized(listener: (() => void) | null): void {
  unauthorizedListener = listener;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    if (response.status === 401 && authToken && !url.startsWith('/api/auth/')) {
      authToken = null;
      unauthorizedListener?.();
    }
    throw new ApiError(data.error || `Request failed (${response.status})`, response.status);
  }
  return data;
}

export function registerUser(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return requestJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return requestJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logoutUser(): Promise<{ ok: boolean }> {
  return requestJson('/api/auth/logout', {
    method: 'POST',
  });
}

export function fetchCurrentUser(): Promise<{ user: AuthUser }> {
  return requestJson('/api/auth/me');
}

export function fetchTrips(): Promise<{ trips: Trip[] }> {
  return requestJson('/api/trips');
}

export function createTrip(payload: {
  trip_id?: string;
  owner_id: string;
  owner_name: string;
  origin: string;
  destination: string;
  departure_date: string;
  return_date: string;
  travelers: number;
  daily_budget_paise: number;
}): Promise<{ trip: Trip }> {
  return requestJson('/api/trips', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTrip(
  tripId: string,
  payload: {
    owner_id: string;
    owner_name: string;
    origin: string;
    destination: string;
    departure_date: string;
    return_date: string;
    travelers: number;
    daily_budget_paise: number;
  }
): Promise<{ trip: Trip }> {
  return requestJson(`/api/trips/${tripId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteTrip(tripId: string): Promise<{ deleted: boolean }> {
  return requestJson(`/api/trips/${tripId}`, {
    method: 'DELETE',
  });
}

export function fetchDestinations(): Promise<{ destinations: string[] }> {
  return requestJson('/api/places/destinations');
}

export function fetchPlaces(filters: {
  state?: string;
  destination?: string;
  category?: string;
  interest?: string;
  max_cost_paise?: number;
  q?: string;
}): Promise<{
  places: CuratedPlace[];
  destinations: string[];
  states: string[];
  stateCities: Array<{ state: string; destination: string }>;
}> {
  const searchParams = new URLSearchParams();
  if (filters.state && filters.state !== 'All') {
    searchParams.set('state', filters.state);
  }
  if (filters.destination && filters.destination !== 'All') {
    searchParams.set('destination', filters.destination);
  }
  if (filters.category && filters.category !== 'All') {
    searchParams.set('category', filters.category);
  }
  if (filters.interest && filters.interest !== 'All') {
    searchParams.set('interest', filters.interest);
  }
  if (filters.max_cost_paise !== undefined) {
    searchParams.set('max_cost_paise', String(filters.max_cost_paise));
  }
  if (filters.q?.trim()) {
    searchParams.set('q', filters.q.trim());
  }
  const qs = searchParams.toString();
  return requestJson(`/api/places${qs ? `?${qs}` : ''}`);
}

export function resetSamplePlaces(): Promise<{
  ok: boolean;
  restoredCount: number;
  duplicatesRemoved: number;
  placesCount: number;
  places: CuratedPlace[];
}> {
  return requestJson('/api/places/reset', {
    method: 'POST',
  });
}

export function fetchItinerary(tripId: string): Promise<{
  trip: Trip;
  total_days: number;
  items: ItineraryItem[];
}> {
  return requestJson(`/api/trips/${tripId}/itinerary`);
}

export function addCuratedPlaceToItinerary(
  tripId: string,
  placeId: string,
  day: number
): Promise<{ item: ItineraryItem }> {
  return requestJson(`/api/trips/${tripId}/itinerary`, {
    method: 'POST',
    body: JSON.stringify({ place_id: placeId, day }),
  });
}

export function addCustomActivityToItinerary(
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
): Promise<{ item: ItineraryItem }> {
  return requestJson(`/api/trips/${tripId}/itinerary`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateItineraryItem(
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
): Promise<{ ok: boolean }> {
  return requestJson(`/api/trips/${tripId}/itinerary/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function moveItineraryItem(
  tripId: string,
  itemId: string,
  payload: { direction?: 'up' | 'down'; targetDay?: number }
): Promise<{ ok: boolean }> {
  return requestJson(`/api/trips/${tripId}/itinerary/${itemId}/move`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function removeItineraryItem(
  tripId: string,
  itemId: string
): Promise<{ deleted: boolean }> {
  return requestJson(`/api/trips/${tripId}/itinerary/${itemId}`, {
    method: 'DELETE',
  });
}

export function fetchMockAiAssistant(
  tripId: string,
  preferences: CategoryTag[],
  maxDailyMinutes = 420
): Promise<MockAiAssistantResponse> {
  return requestJson(`/api/trips/${tripId}/ai-assistant`, {
    method: 'POST',
    body: JSON.stringify({ preferences, max_daily_minutes: maxDailyMinutes }),
  });
}

export const fetchAiAssistant = fetchMockAiAssistant;

export function applySuggestedPlan(
  tripId: string,
  day: number,
  slots: Array<{ place_id: string; start_time: string; end_time: string }>,
  mode: 'replace' | 'append'
): Promise<{ ok: boolean }> {
  return requestJson(`/api/trips/${tripId}/itinerary/apply-plan`, {
    method: 'POST',
    body: JSON.stringify({ day, slots, mode }),
  });
}

export function swapItineraryItemToAlternative(
  tripId: string,
  itemId: string,
  alternativePlaceId: string
): Promise<{ ok: boolean }> {
  return requestJson(`/api/trips/${tripId}/itinerary/${itemId}/swap`, {
    method: 'POST',
    body: JSON.stringify({ alternative_place_id: alternativePlaceId }),
  });
}

export function fetchBudgetSummary(tripId: string): Promise<TripBudgetSummary> {
  return requestJson(`/api/trips/${tripId}/budget`);
}
