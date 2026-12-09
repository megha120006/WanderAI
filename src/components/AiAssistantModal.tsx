import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Cpu,
  Sparkles,
  X,
} from 'lucide-react';
import { fetchMockAiAssistant } from '../api/client.ts';
import type {
  CategoryTag,
  CuratedPlace,
  ItineraryItem,
  MockAiAssistantResponse,
  Trip,
  ViewTab,
} from '../types.ts';
import { formatMinutes, formatPaiseExact, formatPaiseToINR } from '../utils/format.ts';

interface AiAssistantModalProps {
  open: boolean;
  onClose: () => void;
  activeTrip: Trip | null;
  places: CuratedPlace[];
  items: ItineraryItem[];
  onApplySuggestedPlan: (
    day: number,
    slots: Array<{ place_id: string; start_time: string; end_time: string }>,
    mode: 'replace' | 'append'
  ) => Promise<void>;
  onSwapItem: (itemId: string, alternativePlaceId: string) => Promise<void>;
  onNavigate: (view: ViewTab) => void;
}

const CATEGORIES: CategoryTag[] = ['Culture', 'Food', 'Nature', 'Budget/Free'];

export function AiAssistantModal({
  open,
  onClose,
  activeTrip,
  items,
  onApplySuggestedPlan,
  onSwapItem,
  onNavigate,
}: AiAssistantModalProps) {
  const [preferences, setPreferences] = useState<CategoryTag[]>([
    'Culture',
    'Food',
    'Budget/Free',
  ]);
  const [data, setData] = useState<MockAiAssistantResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [applyingDay, setApplyingDay] = useState<number | null>(null);
  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !activeTrip) {
      setData(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchMockAiAssistant(activeTrip.trip_id, preferences, 420)
      .then((res) => {
        if (!cancelled) {
          setData(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to load sample suggestions from server.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeTrip, items, preferences]);

  if (!open) return null;

  function togglePreference(tag: CategoryTag) {
    setPreferences((prev) =>
      prev.includes(tag) ? prev.filter((p) => p !== tag) : [...prev, tag]
    );
  }

  async function handleApplyDay(day: number) {
    if (!activeTrip || !data) return;
    const plan = data.day_wise_itineraries.find((d) => d.day === day);
    if (!plan || plan.slots.length === 0) return;

    setApplyingDay(day);
    setError(null);
    try {
      await onApplySuggestedPlan(
        day,
        plan.slots.map((s) => ({
          place_id: s.place.place_id,
          start_time: s.start_time,
          end_time: s.end_time,
        })),
        'replace'
      );
      onClose();
      onNavigate('itinerary');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply suggested plan.');
    } finally {
      setApplyingDay(null);
    }
  }

  async function handleSwap(itemId: string, altPlaceId: string) {
    if (!activeTrip) return;
    setSwappingId(itemId);
    setError(null);
    try {
      await onSwapItem(itemId, altPlaceId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to swap activity.');
    } finally {
      setSwappingId(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sample-helper-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-white/15 bg-[#121926] p-6 shadow-2xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2
                id="sample-helper-modal-title"
                className="font-editorial text-2xl font-semibold text-[#F5F3EE]"
              >
                WanderAI Trip Helper
              </h2>
              {data ? (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    data.is_mock
                      ? 'border-amber-500/40 bg-amber-950/60 text-amber-300'
                      : 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                  }`}
                >
                  {data.is_mock ? (
                    <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {data.label}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DFC486]/40 bg-[#DFC486]/10 px-3 py-1 text-xs font-semibold text-[#DFC486]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Gemini AI Helper
                </span>
              )}
            </div>
            <p
              className={`mt-1.5 text-xs ${
                data?.is_mock ? 'text-amber-200/90' : 'text-slate-300'
              }`}
            >
              {data
                ? data.disclaimer
                : 'Powered by Gemini AI grounded in curated SQLite places, with automatic Mock Helper fallback.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trip Helper"
            className="rounded-full border border-white/15 bg-[#1B2436] p-2 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!activeTrip ? (
          <div className="py-8 text-center space-y-3">
            <p className="text-sm text-slate-300">
              Create or select a trip first so the helper can filter your budget and destination.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('trip-setup');
              }}
              className="rounded-full bg-[#DFC486] px-5 py-2 text-xs font-semibold text-[#111722]"
            >
              Go to Trip Setup
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0E1420] p-3.5">
              <span className="text-xs font-medium text-slate-300">
                Your Interests ({activeTrip.destination} · {formatPaiseToINR(activeTrip.daily_budget_paise)}/day):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((tag) => {
                  const active = preferences.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => togglePreference(tag)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#DFC486] text-[#111722] font-semibold'
                          : 'border border-white/15 bg-[#1B2436] text-slate-300 hover:text-white'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            {loading ? (
              <div className="rounded-xl border border-white/10 bg-[#0E1420] p-6 text-center text-xs text-slate-300">
                Generating recommendations with Gemini AI (with Mock Helper fallback)...
              </div>
            ) : !data ? null : (
              <div className="space-y-6">
                {data.fallback_suggestion && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-950/35 px-4 py-3 text-xs text-amber-200">
                    {data.fallback_suggestion}
                  </div>
                )}

                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DFC486]">
                    1. Destinations Matching Your Daily Budget ({formatPaiseToINR(activeTrip.daily_budget_paise)})
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {data.destination_suggestions.slice(0, 6).map((d) => (
                      <div
                        key={d.destination}
                        className="rounded-xl border border-white/10 bg-[#0E1420] p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-editorial text-base font-semibold text-[#F5F3EE]">
                            {d.destination}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              d.fits_budget ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {d.fits_budget ? 'Fits Budget' : 'Tight Cap'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          {d.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DFC486]">
                    2. Recommended Places in {activeTrip.destination}
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(data.place_suggestions ??
                      data.recommended_places.map((place) => ({
                        place,
                        tip: `${place.interest || place.category} · ${formatMinutes(place.visit_duration_minutes)}`,
                        is_fallback: false,
                      }))).map(({ place: p, tip }) => (
                      <div
                        key={p.place_id}
                        className="rounded-xl border border-white/10 bg-[#0E1420] px-3.5 py-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium text-[#F5F3EE] truncate">
                              {p.place_name}
                            </div>
                            <div className="text-slate-400">
                              {p.interest || p.category} · {formatMinutes(p.visit_duration_minutes)}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-[#DFC486] shrink-0">
                            {p.estimated_cost_paise === 0
                              ? 'Free'
                              : formatPaiseToINR(p.estimated_cost_paise)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{tip}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DFC486]">
                    3. Day-Wise Plans
                  </h3>
                  <div className="space-y-3">
                    {data.day_wise_itineraries.map((dayPlan) => (
                      <div
                        key={dayPlan.day}
                        className="rounded-xl border border-white/10 bg-[#0E1420] p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-semibold text-[#F5F3EE]">
                            Day {dayPlan.day} ·{' '}
                            <span className="font-mono text-[#DFC486]">
                              {formatPaiseToINR(dayPlan.total_cost_paise)}
                            </span>{' '}
                            ({formatMinutes(dayPlan.total_minutes)})
                          </div>
                          {dayPlan.slots.length > 0 && (
                            <button
                              type="button"
                              disabled={applyingDay === dayPlan.day}
                              onClick={() => handleApplyDay(dayPlan.day)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#DFC486] px-3 py-1 text-[11px] font-semibold text-[#111722] hover:bg-[#e8d199] disabled:opacity-60"
                            >
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              {applyingDay === dayPlan.day
                                ? 'Applying...'
                                : `Apply to Day ${dayPlan.day}`}
                            </button>
                          )}
                        </div>
                        {dayPlan.slots.length > 0 ? (
                          <div className="flex flex-wrap gap-2 text-[11px] text-slate-300">
                            {dayPlan.slots.map((s) => (
                              <span
                                key={s.place.place_id}
                                title={s.tip}
                                className="rounded-lg border border-white/10 bg-[#161F30] px-2.5 py-1"
                              >
                                <span className="font-mono text-slate-400">
                                  {s.start_time}–{s.end_time}
                                </span>{' '}
                                {s.place.place_name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">
                            {dayPlan.fallback_note ||
                              'No places fit within this daily budget cap.'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#DFC486]">
                    4. Budget Overrun Check & Cheaper Alternatives
                  </h3>
                  {data.overrun_reports.length === 0 ? (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      All scheduled days are currently within your daily budget of{' '}
                      {formatPaiseToINR(activeTrip.daily_budget_paise)}.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {data.overrun_reports.map((rep) => (
                        <div
                          key={rep.day}
                          className="rounded-xl border border-rose-500/35 bg-rose-950/30 p-3.5 space-y-2"
                        >
                          <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                            Day {rep.day} is over budget by{' '}
                            {formatPaiseToINR(rep.overrun_paise)} (
                            {formatPaiseExact(rep.overrun_paise)})
                          </div>
                          {rep.alternatives.map((alt) => (
                            <div
                              key={alt.item_id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0E1420] px-3 py-2 text-xs"
                            >
                              <span className="text-slate-300">
                                Swap <strong>{alt.item_title}</strong> →{' '}
                                <span className="text-[#DFC486]">
                                  {alt.alternative_place.place_name}
                                </span>{' '}
                                (saves {formatPaiseToINR(alt.savings_paise)})
                              </span>
                              <button
                                type="button"
                                disabled={swappingId === alt.item_id}
                                onClick={() =>
                                  handleSwap(alt.item_id, alt.alternative_place.place_id)
                                }
                                className="inline-flex items-center gap-1 rounded-full bg-[#DFC486] px-3 py-1 text-[11px] font-semibold text-[#111722] hover:bg-[#e8d199]"
                              >
                                <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                                {swappingId === alt.item_id ? 'Swapping...' : 'Swap'}
                              </button>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
