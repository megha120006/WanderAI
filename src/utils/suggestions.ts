import type { CuratedPlace, InterestCategory } from '../types.ts';
import { formatMinutes, formatPaiseExact, formatPaiseToINR } from './format.ts';

export function normalizeMatchText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeDestinationName(value: string): string {
  return normalizeMatchText(value);
}

export function filterPlaces(
  places: CuratedPlace[],
  filters: {
    state?: string;
    destination?: string;
    category?: string;
    interest?: 'All' | InterestCategory | string;
    max_cost_paise?: number;
    q?: string;
  }
): CuratedPlace[] {
  const state = filters.state ? normalizeMatchText(filters.state) : '';
  const normalizedDest = filters.destination
    ? normalizeDestinationName(filters.destination)
    : '';
  const category = filters.category ? normalizeMatchText(filters.category) : '';
  const interest = filters.interest ? normalizeMatchText(filters.interest) : 'all';
  const query = filters.q ? normalizeMatchText(filters.q) : '';
  const maxCost = filters.max_cost_paise;

  return places
    .filter((p) => {
      if (state && state !== 'all' && normalizeMatchText(p.state) !== state) {
        return false;
      }
      if (
        normalizedDest &&
        normalizedDest !== 'all' &&
        normalizeDestinationName(p.destination) !== normalizedDest
      ) {
        return false;
      }
      if (category && category !== 'all' && normalizeMatchText(p.category) !== category) {
        return false;
      }
      if (interest && interest !== 'all' && normalizeMatchText(p.interest) !== interest) {
        return false;
      }
      if (maxCost !== undefined && p.estimated_cost_paise > maxCost) {
        return false;
      }
      if (query) {
        const haystack = normalizeMatchText(
          `${p.place_name} ${p.name} ${p.destination} ${p.state} ${p.interest} ${p.description}`
        );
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

export interface PlaceTipResult {
  tip: string;
  is_fallback: boolean;
}

/**
 * Generates a deterministic, student-budget travel tip for ANY place using
 * case-insensitive matching on destination, place name, and interest, plus
 * exact integer paise cost & visit_minutes. Always provides a clear fallback tip.
 */
export function generatePlaceSuggestionTip(
  place: Pick<
    CuratedPlace,
    | 'destination'
    | 'place_name'
    | 'name'
    | 'interest'
    | 'category'
    | 'estimated_cost_paise'
    | 'estimated_cost'
    | 'visit_duration_minutes'
    | 'visit_minutes'
  >,
  dailyBudgetPaise?: number
): PlaceTipResult {
  const dest = (place.destination || '').trim().replace(/\s+/g, ' ');
  const placeName = (place.place_name || place.name || 'this stop').trim().replace(/\s+/g, ' ');
  const normInterest = normalizeMatchText(place.interest || place.category || '');
  const normPlace = normalizeMatchText(placeName);
  const costPaise = Number.isInteger(place.estimated_cost_paise)
    ? place.estimated_cost_paise
    : Number(place.estimated_cost ?? 0);
  const visitMinutes = Number.isInteger(place.visit_duration_minutes) && place.visit_duration_minutes > 0
    ? place.visit_duration_minutes
    : Math.max(30, Number(place.visit_minutes ?? 60));

  const costLabel =
    costPaise === 0
      ? '₹0.00 (0 paise · free entry)'
      : `${formatPaiseToINR(costPaise)} (${formatPaiseExact(costPaise)})`;

  const durationLabel = `${visitMinutes} min (${formatMinutes(visitMinutes)})`;
  const pacingHint =
    visitMinutes <= 45
      ? 'Quick stop — easy to pair with nearby sights.'
      : visitMinutes <= 90
        ? 'Ideal mid-morning or late-afternoon block.'
        : 'Allow a dedicated half-day window with water and breaks.';

  const budgetNote =
    dailyBudgetPaise !== undefined && dailyBudgetPaise >= 0
      ? costPaise === 0
        ? 'Keeps 100% of your daily cap free for food or transit.'
        : costPaise <= dailyBudgetPaise
          ? `Fits inside your ${formatPaiseToINR(dailyBudgetPaise)}/day cap.`
          : `Exceeds your ${formatPaiseToINR(dailyBudgetPaise)}/day cap — balance with free stops.`
      : '';

  // Interest-based & keyword-aware tips (case-insensitive)
  if (normInterest === 'budget food' || normInterest === 'food' || normPlace.includes('food') || normPlace.includes('chai') || normPlace.includes('street')) {
    return {
      is_fallback: false,
      tip: `${placeName}${dest ? ` (${dest})` : ''}: Budget Food pick around ${costLabel} for ${durationLabel}. ${pacingHint} Share plates with friends or visit busy student stalls for fresh, low-cost meals. ${budgetNote}`.trim(),
    };
  }

  if (normInterest === 'heritage' || normPlace.includes('fort') || normPlace.includes('palace') || normPlace.includes('temple') || normPlace.includes('memorial') || normPlace.includes('tomb')) {
    return {
      is_fallback: false,
      tip: `${placeName}${dest ? ` (${dest})` : ''}: Heritage stop at approx. ${costLabel} over ${durationLabel}. ${pacingHint} Visit right at opening hours and carry a valid student ID for ASI/monument concessions. ${budgetNote}`.trim(),
    };
  }

  if (normInterest === 'nature' || normPlace.includes('lake') || normPlace.includes('beach') || normPlace.includes('park') || normPlace.includes('falls') || normPlace.includes('hill') || normPlace.includes('viewpoint')) {
    return {
      is_fallback: false,
      tip: `${placeName}${dest ? ` (${dest})` : ''}: Nature spot at approx. ${costLabel} for ${durationLabel}. ${pacingHint} Go around sunrise or golden hour to avoid peak heat and use shared local transit. ${budgetNote}`.trim(),
    };
  }

  if (normInterest === 'culture' || normPlace.includes('museum') || normPlace.includes('gallery') || normPlace.includes('ashram') || normPlace.includes('ghat')) {
    return {
      is_fallback: false,
      tip: `${placeName}${dest ? ` (${dest})` : ''}: Culture highlight at approx. ${costLabel} for ${durationLabel}. ${pacingHint} Check weekly closed days and student ticket discounts at the counter. ${budgetNote}`.trim(),
    };
  }

  if (normInterest === 'markets' || normInterest === 'budget/free' || normPlace.includes('bazaar') || normPlace.includes('market') || normPlace.includes('chowk')) {
    return {
      is_fallback: false,
      tip: `${placeName}${dest ? ` (${dest})` : ''}: Local Market stop with approx. ${costLabel} optional spend for ${durationLabel}. ${pacingHint} Browsing is free — set a strict cash limit before shopping. ${budgetNote}`.trim(),
    };
  }

  // Explicit fallback suggestion whenever a place has no specific interest/keyword match
  return {
    is_fallback: true,
    tip: `General tip for ${placeName}${dest ? ` in ${dest}` : ''}: Est. ${costLabel} · ${durationLabel}. ${pacingHint} Confirm local timings and student discounts on arrival. ${budgetNote}`.trim(),
  };
}
