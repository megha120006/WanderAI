import type {
  BudgetOverrunReport,
  CategoryTag,
  CuratedPlace,
  DayItinerarySuggestion,
  DayPlanSlot,
  DestinationSuggestion,
  ItineraryItem,
  MockAiAssistantResponse,
  OverrunAlternative,
  PlaceSuggestion,
  Trip,
} from '../types.ts';
import { formatPaiseToINR, minutesToTimeString, parseTimeToMinutes } from '../utils/format.ts';
import {
  generatePlaceSuggestionTip,
  normalizeDestinationName,
  normalizeMatchText,
} from '../utils/suggestions.ts';

interface MockAssistantInput {
  trip: Trip;
  totalDays: number;
  allPlaces: CuratedPlace[];
  currentItems: ItineraryItem[];
  preferences: CategoryTag[];
  maxDailyMinutes?: number;
}

function matchesPreferences(place: CuratedPlace, activePrefs: CategoryTag[]): boolean {
  const normPrefs = new Set(activePrefs.map((p) => normalizeMatchText(p)));
  const normCategory = normalizeMatchText(place.category);
  const normInterest = normalizeMatchText(place.interest ?? '');

  if (normPrefs.has(normCategory)) return true;
  if (normPrefs.has('food') && normInterest === 'budget food') return true;
  if (normPrefs.has('culture') && (normInterest === 'heritage' || normInterest === 'culture')) {
    return true;
  }
  if (normPrefs.has('budget/free') && (normInterest === 'markets' || place.estimated_cost_paise === 0)) {
    return true;
  }
  return false;
}

export function runMockAiAssistant({
  trip,
  totalDays,
  allPlaces,
  currentItems,
  preferences,
  maxDailyMinutes = 420,
}: MockAssistantInput): MockAiAssistantResponse {
  const activePrefs: CategoryTag[] =
    preferences.length > 0
      ? preferences
      : ['Culture', 'Food', 'Nature', 'Budget/Free'];

  // 1. Suggest destinations based on daily_budget_paise
  const placesByDest = new Map<string, CuratedPlace[]>();
  for (const p of allPlaces) {
    const list = placesByDest.get(p.destination) ?? [];
    list.push(p);
    placesByDest.set(p.destination, list);
  }

  const destination_suggestions: DestinationSuggestion[] = Array.from(placesByDest.entries())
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

  // 2. Match destination case-insensitively & ignore extra spaces; provide clear fallback if unmatched
  const targetDestNorm = normalizeDestinationName(trip.destination);
  const matchingDestPlaces = allPlaces.filter(
    (p) => normalizeDestinationName(p.destination) === targetDestNorm
  );
  const usedDestinationFallback = matchingDestPlaces.length === 0;
  const destPlaces = usedDestinationFallback ? allPlaces : matchingDestPlaces;

  const withinBudgetMatches = [...destPlaces]
    .filter((p) => p.estimated_cost_paise <= trip.daily_budget_paise)
    .sort((a, b) => {
      const aPref = matchesPreferences(a, activePrefs) ? 0 : 1;
      const bPref = matchesPreferences(b, activePrefs) ? 0 : 1;
      if (aPref !== bPref) return aPref - bPref;
      return (
        a.estimated_cost_paise - b.estimated_cost_paise ||
        a.visit_duration_minutes - b.visit_duration_minutes
      );
    });

  const usedBudgetFallback = withinBudgetMatches.length === 0 && destPlaces.length > 0;
  const recommended_places = (
    withinBudgetMatches.length > 0
      ? withinBudgetMatches
      : [...destPlaces].sort(
          (a, b) =>
            a.estimated_cost_paise - b.estimated_cost_paise ||
            a.visit_duration_minutes - b.visit_duration_minutes
        )
  ).slice(0, 6);

  const place_suggestions: PlaceSuggestion[] = recommended_places.map((place) => {
    const tipInfo = generatePlaceSuggestionTip(place, trip.daily_budget_paise);
    return {
      place,
      tip: tipInfo.tip,
      is_fallback: tipInfo.is_fallback || usedDestinationFallback || usedBudgetFallback,
    };
  });

  // 3. Suggest day-wise itineraries (Day 1..N) without duplicates
  const day_wise_itineraries: DayItinerarySuggestion[] = [];
  const usedGlobalIds = new Set<string>();

  for (let dayNum = 1; dayNum <= totalDays; dayNum += 1) {
    let remainingBudget = trip.daily_budget_paise;
    let remainingMins = maxDailyMinutes;
    let cursorMinute = 9 * 60;
    const slots: DayPlanSlot[] = [];

    const pool = destPlaces.filter((p) => !usedGlobalIds.has(p.place_id));
    const orderedPool = [...pool].sort((a, b) => {
      const aPref = matchesPreferences(a, activePrefs) ? 0 : 1;
      const bPref = matchesPreferences(b, activePrefs) ? 0 : 1;
      if (aPref !== bPref) return aPref - bPref;
      return (
        a.estimated_cost_paise - b.estimated_cost_paise ||
        a.visit_duration_minutes - b.visit_duration_minutes
      );
    });

    for (const place of orderedPool) {
      if (slots.length >= 4) break;
      if (
        place.estimated_cost_paise <= remainingBudget &&
        place.visit_duration_minutes <= remainingMins &&
        cursorMinute + place.visit_duration_minutes <= 21 * 60
      ) {
        const startTime = minutesToTimeString(cursorMinute);
        const endTime = minutesToTimeString(cursorMinute + place.visit_duration_minutes);
        const tipInfo = generatePlaceSuggestionTip(place, trip.daily_budget_paise);
        slots.push({
          place,
          start_time: startTime,
          end_time: endTime,
          tip: tipInfo.tip,
          is_fallback: tipInfo.is_fallback || usedDestinationFallback,
        });
        usedGlobalIds.add(place.place_id);
        remainingBudget -= place.estimated_cost_paise;
        remainingMins -= place.visit_duration_minutes;
        cursorMinute += place.visit_duration_minutes + 30;
      }
    }

    const fallbackNote =
      slots.length === 0
        ? pool.length === 0
          ? `All curated places in ${trip.destination} are already allocated to earlier days — add a custom local walk or street-food stop for Day ${dayNum}.`
          : `Remaining curated places exceed your ${formatPaiseToINR(trip.daily_budget_paise)} daily budget cap — add a free custom walk or raise the daily cap in Trip Setup.`
        : undefined;

    day_wise_itineraries.push({
      day: dayNum,
      slots,
      total_cost_paise: slots.reduce((s, slot) => s + slot.place.estimated_cost_paise, 0),
      total_minutes: slots.reduce((s, slot) => s + slot.place.visit_duration_minutes, 0),
      fallback_note: fallbackNote,
    });
  }

  // 4 & 5. Identify budget overruns and recommend cheaper alternatives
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
        const cheaperCandidate = destPlaces
          .filter(
            (p) => !usedAltIds.has(p.place_id) && p.estimated_cost_paise < item.cost_paise
          )
          .sort((a, b) => {
            const aSame =
              normalizeMatchText(a.category) === normalizeMatchText(item.category) ? 0 : 1;
            const bSame =
              normalizeMatchText(b.category) === normalizeMatchText(item.category) ? 0 : 1;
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

  let fallbackSuggestion: string | undefined;
  if (usedDestinationFallback) {
    fallbackSuggestion = `No curated sample places matched "${trip.destination}" specifically — showing lowest-cost fallback sample places across India so you still receive budget-friendly tips.`;
  } else if (usedBudgetFallback) {
    fallbackSuggestion = `No places in ${trip.destination} fit strictly under ${formatPaiseToINR(trip.daily_budget_paise)}/day — showing the lowest-cost fallback picks in ${trip.destination}.`;
  }

  return {
    is_mock: true,
    source: 'mock-fallback',
    label: 'Mock Helper (Sample Suggestions)',
    disclaimer:
      'Deterministic rule-based mock suggestions generated from curated SQLite sample places (not an external Gemini AI call).',
    used_destination_fallback: usedDestinationFallback,
    fallback_suggestion: fallbackSuggestion,
    destination_suggestions,
    recommended_places,
    place_suggestions,
    day_wise_itineraries,
    overrun_reports,
  };
}

export function getNextAvailableSlotForDay(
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
