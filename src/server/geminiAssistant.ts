import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  BudgetOverrunReport,
  CategoryTag,
  CuratedPlace,
  DayItinerarySuggestion,
  DayPlanSlot,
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
import { runMockAiAssistant } from './aiPlanner.ts';

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const SECONDARY_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const DEFAULT_GEMINI_TIMEOUT_MS = 22_000;

export interface AiAssistantInput {
  trip: Trip;
  totalDays: number;
  allPlaces: CuratedPlace[];
  currentItems: ItineraryItem[];
  preferences: CategoryTag[];
  maxDailyMinutes?: number;
  timeoutMs?: number;
}

interface GeminiRecommendedPlace {
  place_id?: unknown;
  reason?: unknown;
}

interface GeminiSlot {
  place_id?: unknown;
  start_time?: unknown;
  end_time?: unknown;
  estimated_visit_minutes?: unknown;
  reason?: unknown;
}

interface GeminiDayPlan {
  day?: unknown;
  slots?: unknown;
  fallback_note?: unknown;
}

interface GeminiOverrunAlt {
  item_id?: unknown;
  alternative_place_id?: unknown;
  reason?: unknown;
}

interface GeminiStructuredPayload {
  summary_note?: unknown;
  recommended_places?: unknown;
  day_wise_itineraries?: unknown;
  overrun_alternatives?: unknown;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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

function selectFallbackCandidates(
  allPlaces: CuratedPlace[],
  activePrefs: CategoryTag[],
  dailyBudgetPaise: number,
  limit = 24
): CuratedPlace[] {
  const ordered = [...allPlaces].sort((a, b) => {
    const aFits = a.estimated_cost_paise <= dailyBudgetPaise ? 0 : 1;
    const bFits = b.estimated_cost_paise <= dailyBudgetPaise ? 0 : 1;
    if (aFits !== bFits) return aFits - bFits;
    const aPref = matchesPreferences(a, activePrefs) ? 0 : 1;
    const bPref = matchesPreferences(b, activePrefs) ? 0 : 1;
    if (aPref !== bPref) return aPref - bPref;
    return (
      a.estimated_cost_paise - b.estimated_cost_paise ||
      a.visit_duration_minutes - b.visit_duration_minutes
    );
  });

  // Pick up to 2 places per destination first for broad India coverage
  const picked: CuratedPlace[] = [];
  const usedIds = new Set<string>();
  const perDestCount = new Map<string, number>();

  for (const place of ordered) {
    if (picked.length >= limit) break;
    const count = perDestCount.get(place.destination) ?? 0;
    if (count < 2) {
      picked.push(place);
      usedIds.add(place.place_id);
      perDestCount.set(place.destination, count + 1);
    }
  }

  for (const place of ordered) {
    if (picked.length >= limit) break;
    if (!usedIds.has(place.place_id)) {
      picked.push(place);
      usedIds.add(place.place_id);
    }
  }

  return picked;
}

async function withTimeout<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      task(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Gemini API request timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function buildFallbackResponse(
  input: AiAssistantInput,
  reason: string
): MockAiAssistantResponse {
  const mock = runMockAiAssistant(input);
  return {
    ...mock,
    is_mock: true,
    source: 'mock-fallback',
    fallback_reason: reason,
    label: 'Mock Helper (Sample Suggestions)',
    disclaimer: `Fallback mode active (${reason}). Showing deterministic rule-based suggestions from curated SQLite places.`,
  };
}

export async function runAiAssistantWithGemini(
  input: AiAssistantInput
): Promise<MockAiAssistantResponse> {
  const ai = getGeminiClient();
  if (!ai) {
    return buildFallbackResponse(input, 'GEMINI_API_KEY not configured on server');
  }

  const {
    trip,
    totalDays,
    allPlaces,
    currentItems,
    preferences,
    maxDailyMinutes = 420,
    timeoutMs = DEFAULT_GEMINI_TIMEOUT_MS,
  } = input;

  const activePrefs: CategoryTag[] =
    preferences.length > 0
      ? preferences
      : ['Culture', 'Food', 'Nature', 'Budget/Free'];

  // Deterministic baseline ensures exact integer paise destination summaries & overrun calculations
  const baseline = runMockAiAssistant({
    trip,
    totalDays,
    allPlaces,
    currentItems,
    preferences: activePrefs,
    maxDailyMinutes,
  });

  const targetDestNorm = normalizeDestinationName(trip.destination);
  const matchingDestPlaces = allPlaces.filter(
    (p) => normalizeDestinationName(p.destination) === targetDestNorm
  );
  const usedDestinationFallback = matchingDestPlaces.length === 0;

  const candidatePlaces = usedDestinationFallback
    ? selectFallbackCandidates(allPlaces, activePrefs, trip.daily_budget_paise, 24)
    : matchingDestPlaces;

  if (candidatePlaces.length === 0) {
    return buildFallbackResponse(input, 'No curated places available in database');
  }

  const allowedPlaceMap = new Map<string, CuratedPlace>(
    candidatePlaces.map((p) => [p.place_id, p])
  );

  // Identify over-budget days and expensive items for Gemini overrun advice
  const overBudgetDays: Array<{
    day: number;
    day_cost_paise: number;
    daily_budget_paise: number;
    overrun_paise: number;
    items: Array<{
      item_id: string;
      title: string;
      category: string;
      cost_paise: number;
    }>;
  }> = [];

  for (let dayNum = 1; dayNum <= totalDays; dayNum += 1) {
    const dayItems = currentItems.filter((item) => item.day === dayNum);
    const dayCost = dayItems.reduce((sum, item) => sum + item.cost_paise, 0);
    if (dayCost > trip.daily_budget_paise) {
      overBudgetDays.push({
        day: dayNum,
        day_cost_paise: dayCost,
        daily_budget_paise: trip.daily_budget_paise,
        overrun_paise: dayCost - trip.daily_budget_paise,
        items: dayItems
          .filter((i) => i.cost_paise > 0)
          .sort((a, b) => b.cost_paise - a.cost_paise)
          .map((i) => ({
            item_id: i.item_id,
            title: i.title,
            category: i.category,
            cost_paise: i.cost_paise,
          })),
      });
    }
  }

  const compactCandidates = candidatePlaces.map((p) => ({
    place_id: p.place_id,
    place_name: p.place_name,
    destination: p.destination,
    category: p.category,
    interest: p.interest,
    estimated_cost_paise: p.estimated_cost_paise,
    visit_duration_minutes: p.visit_duration_minutes,
    summary: p.description.slice(0, 90),
  }));

  const existingTripPlaceIds = currentItems
    .map((i) => i.place_id)
    .filter((id): id is string => Boolean(id));

  const promptPayload = {
    trip: {
      origin: trip.origin,
      destination: trip.destination,
      departure_date: trip.departure_date,
      return_date: trip.return_date,
      total_days: totalDays,
      travelers: trip.travelers,
      daily_budget_paise: trip.daily_budget_paise,
      daily_budget_inr: formatPaiseToINR(trip.daily_budget_paise),
      total_budget_paise: trip.total_budget_paise,
      total_budget_inr: formatPaiseToINR(trip.total_budget_paise),
      max_daily_minutes: maxDailyMinutes,
      user_interests: activePrefs,
    },
    destination_matched: !usedDestinationFallback,
    used_destination_fallback: usedDestinationFallback,
    existing_itinerary_place_ids: existingTripPlaceIds,
    over_budget_days: overBudgetDays,
    candidate_places: compactCandidates,
  };

  const systemInstruction = [
    'You are WanderAI, a budget-conscious Indian student travel planner.',
    'All monetary values are in integer paise (100 paise = ₹1 INR).',
    'STRICT GROUNDING RULES:',
    '1. ONLY use exact place_id values from candidate_places. NEVER invent, alter, or guess any place_id.',
    '2. If destination_matched is true, every place_id MUST belong to the selected destination (all candidate_places already match).',
    '3. If destination_matched is false, clearly state in summary_note that no curated places matched the destination and you are providing cross-India budget fallback suggestions.',
    '4. Respect daily_budget_paise and total_budget_paise: the sum of estimated_cost_paise for slots in each day MUST NOT exceed daily_budget_paise, and total across all days MUST NOT exceed total_budget_paise.',
    '5. If daily_budget_paise is smaller than all candidate_places costs, recommend the lowest-cost fallback picks in recommended_places and leave day slots empty with a helpful fallback_note.',
    '6. Never duplicate a place_id across days in day_wise_itineraries.',
    '7. Provide realistic visit duration estimates (estimated_visit_minutes between 30 and 240) and non-overlapping HH:MM slots between 09:00 and 21:00 with at least 30 minutes transit buffer.',
    '8. Keep each reason concise (1 short sentence, under 18 words) explaining why it fits interests, budget, and timing.',
    '9. For over_budget_days, suggest alternative_place_id from candidate_places (not in existing_itinerary_place_ids) whose estimated_cost_paise is strictly lower than the item cost_paise.',
  ].join('\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      summary_note: { type: Type.STRING },
      recommended_places: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            place_id: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ['place_id', 'reason'],
        },
      },
      day_wise_itineraries: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            day: { type: Type.INTEGER },
            slots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  place_id: { type: Type.STRING },
                  start_time: { type: Type.STRING },
                  end_time: { type: Type.STRING },
                  estimated_visit_minutes: { type: Type.INTEGER },
                  reason: { type: Type.STRING },
                },
                required: [
                  'place_id',
                  'start_time',
                  'end_time',
                  'estimated_visit_minutes',
                  'reason',
                ],
              },
            },
            fallback_note: { type: Type.STRING },
          },
          required: ['day', 'slots'],
        },
      },
      overrun_alternatives: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            item_id: { type: Type.STRING },
            alternative_place_id: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ['item_id', 'alternative_place_id', 'reason'],
        },
      },
    },
    required: [
      'summary_note',
      'recommended_places',
      'day_wise_itineraries',
      'overrun_alternatives',
    ],
  };

  let parsed: GeminiStructuredPayload;
  let activeModel = PRIMARY_GEMINI_MODEL;

  try {
    const modelsToTry = [PRIMARY_GEMINI_MODEL, SECONDARY_GEMINI_MODEL];
    let lastErr: unknown;
    let rawText = '';

    const startedAt = Date.now();
    for (let attempt = 0; attempt < modelsToTry.length; attempt += 1) {
      const elapsed = Date.now() - startedAt;
      const remainingTimeout = timeoutMs - elapsed;
      if (remainingTimeout <= 500) {
        throw lastErr instanceof Error
          ? lastErr
          : new Error(`Gemini API request timed out after ${timeoutMs}ms`);
      }

      const candidateModel = modelsToTry[attempt];
      const thinkingLevel =
        candidateModel === SECONDARY_GEMINI_MODEL
          ? ThinkingLevel.MINIMAL
          : ThinkingLevel.LOW;
      const attemptTimeout = Math.min(remainingTimeout, 10_000);

      try {
        const response = await withTimeout(
          (abortSignal) =>
            ai.models.generateContent({
              model: candidateModel,
              contents: `Plan this trip using ONLY candidate_places:\n${JSON.stringify(promptPayload)}`,
              config: {
                abortSignal,
                systemInstruction,
                thinkingConfig: { thinkingLevel },
                responseMimeType: 'application/json',
                responseSchema,
              },
            }),
          attemptTimeout
        );
        rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error('Gemini returned an empty response.');
        }
        activeModel = candidateModel;
        break;
      } catch (attemptErr) {
        lastErr = attemptErr;
        const errMsg = attemptErr instanceof Error ? attemptErr.message : String(attemptErr);
        console.warn(`[WanderAI] Gemini attempt ${attempt + 1} (${candidateModel}) failed:`, errMsg);
        const isRetryable =
          errMsg.includes('503') ||
          errMsg.includes('UNAVAILABLE') ||
          errMsg.includes('429') ||
          errMsg.includes('500') ||
          errMsg.includes('timed out');
        if (!isRetryable || attempt === modelsToTry.length - 1) {
          throw attemptErr;
        }
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
      }
    }

    const jsonObj = JSON.parse(rawText) as unknown;
    if (!jsonObj || typeof jsonObj !== 'object' || Array.isArray(jsonObj)) {
      throw new Error('Gemini response is not a JSON object.');
    }
    parsed = jsonObj as GeminiStructuredPayload;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    console.warn('[WanderAI] Gemini call failed, falling back to Mock Helper:', message);
    return buildFallbackResponse(input, message);
  }

  // Validate and hydrate recommended_places using strictly valid curated place IDs
  const withinBudgetCandidates = candidatePlaces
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
  const usedBudgetFallback = withinBudgetCandidates.length === 0;

  const rawRecs = Array.isArray(parsed.recommended_places)
    ? (parsed.recommended_places as GeminiRecommendedPlace[])
    : [];

  const placeSuggestions: PlaceSuggestion[] = [];
  const seenRecIds = new Set<string>();
  let validGeminiPlaceCount = 0;

  for (const item of rawRecs) {
    if (placeSuggestions.length >= 6) break;
    const pid = typeof item?.place_id === 'string' ? item.place_id.trim() : '';
    const place = allowedPlaceMap.get(pid);
    if (!place || seenRecIds.has(place.place_id)) continue;

    validGeminiPlaceCount += 1;

    // Enforce budget constraint when cheaper places exist in the destination
    if (!usedBudgetFallback && place.estimated_cost_paise > trip.daily_budget_paise) {
      continue;
    }

    seenRecIds.add(place.place_id);
    const rawReason = typeof item?.reason === 'string' ? item.reason.trim() : '';
    const fallbackTip = generatePlaceSuggestionTip(place, trip.daily_budget_paise).tip;
    placeSuggestions.push({
      place,
      tip: rawReason || fallbackTip,
      is_fallback: usedDestinationFallback || usedBudgetFallback,
    });
  }

  // Validate day-wise itineraries from Gemini
  const rawDayList = Array.isArray(parsed.day_wise_itineraries)
    ? (parsed.day_wise_itineraries as GeminiDayPlan[])
    : [];
  const rawDayByNumber = new Map<number, GeminiDayPlan>();
  for (const entry of rawDayList) {
    const dayNum = Number(entry?.day);
    if (Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= totalDays && !rawDayByNumber.has(dayNum)) {
      rawDayByNumber.set(dayNum, entry);
    }
  }

  const dayWiseItineraries: DayItinerarySuggestion[] = [];
  const usedGlobalSlotIds = new Set<string>();
  let remainingTotalBudget = trip.total_budget_paise;

  for (let dayNum = 1; dayNum <= totalDays; dayNum += 1) {
    const rawDay = rawDayByNumber.get(dayNum);
    const rawSlots = Array.isArray(rawDay?.slots) ? (rawDay.slots as GeminiSlot[]) : [];

    let remainingDayBudget = Math.min(trip.daily_budget_paise, remainingTotalBudget);
    let remainingMins = maxDailyMinutes;
    let cursorMinute = 9 * 60;
    const validatedSlots: DayPlanSlot[] = [];

    for (const rawSlot of rawSlots) {
      if (validatedSlots.length >= 4) break;
      const pid = typeof rawSlot?.place_id === 'string' ? rawSlot.place_id.trim() : '';
      const place = allowedPlaceMap.get(pid);
      if (!place) continue;

      validGeminiPlaceCount += 1;
      if (usedGlobalSlotIds.has(place.place_id)) continue;

      const rawDuration = Number(rawSlot?.estimated_visit_minutes);
      const estimatedMinutes =
        Number.isInteger(rawDuration) && rawDuration >= 30 && rawDuration <= 240
          ? rawDuration
          : place.visit_duration_minutes;

      if (
        place.estimated_cost_paise > remainingDayBudget ||
        estimatedMinutes > remainingMins
      ) {
        continue;
      }

      const parsedStart =
        typeof rawSlot?.start_time === 'string'
          ? parseTimeToMinutes(rawSlot.start_time.trim())
          : null;
      const parsedEnd =
        typeof rawSlot?.end_time === 'string'
          ? parseTimeToMinutes(rawSlot.end_time.trim())
          : null;

      let slotStartMin = cursorMinute;
      let slotEndMin = cursorMinute + estimatedMinutes;

      if (
        parsedStart !== null &&
        parsedStart >= cursorMinute &&
        parsedStart <= 20 * 60 &&
        parsedEnd !== null &&
        parsedEnd > parsedStart
      ) {
        const span = parsedEnd - parsedStart;
        const boundedSpan = span >= 30 && span <= remainingMins ? span : estimatedMinutes;
        slotStartMin = parsedStart;
        slotEndMin = parsedStart + boundedSpan;
      }

      if (slotEndMin > 21 * 60) {
        continue;
      }

      const slotDuration = slotEndMin - slotStartMin;
      const reason = typeof rawSlot?.reason === 'string' ? rawSlot.reason.trim() : '';
      const tip =
        reason || generatePlaceSuggestionTip(place, trip.daily_budget_paise).tip;

      validatedSlots.push({
        place,
        start_time: minutesToTimeString(slotStartMin),
        end_time: minutesToTimeString(slotEndMin),
        tip,
        is_fallback: usedDestinationFallback,
      });

      usedGlobalSlotIds.add(place.place_id);
      remainingDayBudget -= place.estimated_cost_paise;
      remainingTotalBudget -= place.estimated_cost_paise;
      remainingMins -= slotDuration;
      cursorMinute = slotEndMin + 30;
    }

    const rawNote =
      typeof rawDay?.fallback_note === 'string' ? rawDay.fallback_note.trim() : '';
    const fallbackNote =
      validatedSlots.length === 0
        ? rawNote ||
          `No curated places in ${trip.destination} fit within your ${formatPaiseToINR(trip.daily_budget_paise)} daily budget cap for Day ${dayNum}.`
        : undefined;

    const totalDayCostPaise = validatedSlots.reduce(
      (sum, slot) => sum + slot.place.estimated_cost_paise,
      0
    );
    const totalDayMinutes = validatedSlots.reduce((sum, slot) => {
      const s = parseTimeToMinutes(slot.start_time) ?? 0;
      const e = parseTimeToMinutes(slot.end_time) ?? 0;
      return sum + Math.max(0, e - s);
    }, 0);

    dayWiseItineraries.push({
      day: dayNum,
      slots: validatedSlots,
      total_cost_paise: totalDayCostPaise,
      total_minutes: totalDayMinutes,
      fallback_note: fallbackNote,
    });
  }

  // If Gemini failed to reference any valid curated place ID, treat as invalid and fall back
  if (validGeminiPlaceCount === 0) {
    console.warn('[WanderAI] Gemini returned zero valid curated place IDs; using Mock Helper fallback.');
    return buildFallbackResponse(
      input,
      'Gemini response contained no valid curated place IDs'
    );
  }

  // Backfill recommended_places strictly from allowed budget-valid candidates if Gemini's recommendations were filtered for budget
  if (placeSuggestions.length === 0) {
    const backfillPool =
      withinBudgetCandidates.length > 0
        ? withinBudgetCandidates
        : [...candidatePlaces].sort(
            (a, b) =>
              a.estimated_cost_paise - b.estimated_cost_paise ||
              a.visit_duration_minutes - b.visit_duration_minutes
          );

    for (const place of backfillPool.slice(0, 6)) {
      placeSuggestions.push({
        place,
        tip: generatePlaceSuggestionTip(place, trip.daily_budget_paise).tip,
        is_fallback: usedDestinationFallback || usedBudgetFallback,
      });
    }
  }

  const recommendedPlaces = placeSuggestions.map((ps) => ps.place);

  // Merge Gemini's overrun alternatives with strict integer-paise validation & deterministic fallback
  const rawAlts = Array.isArray(parsed.overrun_alternatives)
    ? (parsed.overrun_alternatives as GeminiOverrunAlt[])
    : [];
  const geminiAltByItemId = new Map<string, { place: CuratedPlace; reason: string }>();

  const existingTripPlaceIdSet = new Set<string>(existingTripPlaceIds);
  for (const alt of rawAlts) {
    const itemId = typeof alt?.item_id === 'string' ? alt.item_id.trim() : '';
    const altPlaceId =
      typeof alt?.alternative_place_id === 'string'
        ? alt.alternative_place_id.trim()
        : '';
    const altPlace = allowedPlaceMap.get(altPlaceId);
    if (!itemId || !altPlace || existingTripPlaceIdSet.has(altPlace.place_id)) {
      continue;
    }
    const reason = typeof alt?.reason === 'string' ? alt.reason.trim() : '';
    geminiAltByItemId.set(itemId, { place: altPlace, reason });
  }

  const overrunReports: BudgetOverrunReport[] = [];
  for (const obDay of overBudgetDays) {
    const usedAltIds = new Set<string>(existingTripPlaceIds);
    const alternatives: OverrunAlternative[] = [];

    for (const item of obDay.items) {
      const geminiChoice = geminiAltByItemId.get(item.item_id);
      if (
        geminiChoice &&
        !usedAltIds.has(geminiChoice.place.place_id) &&
        geminiChoice.place.estimated_cost_paise < item.cost_paise
      ) {
        usedAltIds.add(geminiChoice.place.place_id);
        alternatives.push({
          item_id: item.item_id,
          item_title: item.title,
          item_cost_paise: item.cost_paise,
          day: obDay.day,
          alternative_place: geminiChoice.place,
          savings_paise: item.cost_paise - geminiChoice.place.estimated_cost_paise,
        });
        continue;
      }

      const deterministicAlt = candidatePlaces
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

      if (deterministicAlt) {
        usedAltIds.add(deterministicAlt.place_id);
        alternatives.push({
          item_id: item.item_id,
          item_title: item.title,
          item_cost_paise: item.cost_paise,
          day: obDay.day,
          alternative_place: deterministicAlt,
          savings_paise: item.cost_paise - deterministicAlt.estimated_cost_paise,
        });
      }
    }

    overrunReports.push({
      day: obDay.day,
      daily_budget_paise: obDay.daily_budget_paise,
      estimated_cost_paise: obDay.day_cost_paise,
      overrun_paise: obDay.overrun_paise,
      alternatives,
    });
  }

  const summaryNote =
    typeof parsed.summary_note === 'string' ? parsed.summary_note.trim() : '';

  let fallbackSuggestion: string | undefined;
  if (usedDestinationFallback) {
    fallbackSuggestion = `No curated sample places matched "${trip.destination}" specifically — Gemini selected lowest-cost fallback curated places across India.`;
  } else if (usedBudgetFallback) {
    fallbackSuggestion = `No places in ${trip.destination} fit strictly under ${formatPaiseToINR(trip.daily_budget_paise)}/day — showing the lowest-cost curated picks in ${trip.destination}.`;
  }

  return {
    is_mock: false,
    source: 'gemini',
    model: activeModel,
    label: 'Gemini AI Helper',
    disclaimer:
      summaryNote ||
      `AI-powered itinerary and budget recommendations generated by Gemini (${activeModel}) from curated SQLite places.`,
    used_destination_fallback: usedDestinationFallback,
    fallback_suggestion: fallbackSuggestion,
    destination_suggestions: baseline.destination_suggestions,
    recommended_places: recommendedPlaces,
    place_suggestions: placeSuggestions,
    day_wise_itineraries: dayWiseItineraries,
    overrun_reports: overrunReports,
  };
}
