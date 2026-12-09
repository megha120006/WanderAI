export type CategoryTag = 'Culture' | 'Food' | 'Nature' | 'Budget/Free';

export type InterestCategory =
  | 'Budget Food'
  | 'Heritage'
  | 'Nature'
  | 'Culture'
  | 'Markets';

export type ViewTab = 'trip-setup' | 'explore-places' | 'itinerary' | 'budget-summary';

export interface CuratedPlaceRecord {
  id: string;
  destination: string;
  name: string;
  interest: InterestCategory;
  estimated_cost: number; // integer paise (>= 0)
  visit_minutes: number;  // integer minutes (30..240)
}

export interface AuthUser {
  user_id: string;
  email: string;
  name: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
  expires_at: number;
}

export interface Trip {
  trip_id: string; // UUID
  user_id?: string | null;
  owner_id: string;
  owner_name: string;
  origin: string;
  destination: string;
  departure_date: string; // YYYY-MM-DD
  return_date: string;    // YYYY-MM-DD
  travelers: number;
  daily_budget_paise: number; // BIGINT integer paise (>= 0)
  total_budget_paise: number; // BIGINT integer paise (= daily_budget_paise * duration)
}

export interface CuratedPlace {
  place_id: string;
  id: string;
  state: string;
  destination: string;
  place_name: string;
  name: string;
  description: string;
  interest: InterestCategory;
  category: CategoryTag;
  estimated_cost: number; // BIGINT integer paise (>= 0)
  estimated_cost_paise: number; // BIGINT integer paise (>= 0)
  visit_minutes: number;
  visit_duration_minutes: number;
  image_url: string;
}

export interface ItineraryItem {
  item_id: string; // UUID
  trip_id: string; // UUID FK -> trips.trip_id
  place_id: string | null; // UUID FK -> curated_places.place_id
  title: string;
  destination: string;
  category: CategoryTag;
  day: number;
  sequence: number;
  start_time: string; // HH:MM
  end_time: string;   // HH:MM
  cost_paise: number; // BIGINT integer paise (>= 0)
  notes: string;
}

export interface DayBudgetSummary {
  day: number;
  date: string;
  activity_count: number;
  total_minutes: number;
  estimated_cost_paise: number;
  daily_budget_paise: number;
  remaining_paise: number;
  status: 'under' | 'near-limit' | 'over';
}

export interface TripBudgetSummary {
  trip: Trip;
  total_days: number;
  total_budget_paise: number;
  total_estimated_paise: number;
  remaining_budget_paise: number;
  total_minutes: number;
  per_traveler_estimated_paise: number;
  status: 'under' | 'near-limit' | 'over';
  days: DayBudgetSummary[];
}

export interface DestinationSuggestion {
  destination: string;
  average_place_cost_paise: number;
  free_places_count: number;
  estimated_daily_paise: number;
  fits_budget: boolean;
  reason: string;
}

export interface DayPlanSlot {
  place: CuratedPlace;
  start_time: string;
  end_time: string;
  tip?: string;
  is_fallback?: boolean;
}

export interface DayItinerarySuggestion {
  day: number;
  slots: DayPlanSlot[];
  total_cost_paise: number;
  total_minutes: number;
  fallback_note?: string;
}

export interface PlaceSuggestion {
  place: CuratedPlace;
  tip: string;
  is_fallback: boolean;
}

export interface OverrunAlternative {
  item_id: string;
  item_title: string;
  item_cost_paise: number;
  day: number;
  alternative_place: CuratedPlace;
  savings_paise: number;
}

export interface BudgetOverrunReport {
  day: number;
  daily_budget_paise: number;
  estimated_cost_paise: number;
  overrun_paise: number;
  alternatives: OverrunAlternative[];
}

export type AiAssistantSource = 'gemini' | 'mock-fallback';

export interface MockAiAssistantResponse {
  is_mock: boolean;
  source?: AiAssistantSource;
  model?: string;
  fallback_reason?: string;
  label: string;
  disclaimer: string;
  used_destination_fallback?: boolean;
  fallback_suggestion?: string;
  destination_suggestions: DestinationSuggestion[];
  recommended_places: CuratedPlace[];
  place_suggestions?: PlaceSuggestion[];
  day_wise_itineraries: DayItinerarySuggestion[];
  overrun_reports: BudgetOverrunReport[];
}

export type AiAssistantResponse = MockAiAssistantResponse;
