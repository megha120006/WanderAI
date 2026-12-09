import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowRightLeft, CheckCircle2, Cpu, Info, Sparkles } from 'lucide-react';
import { fetchMockAiAssistant } from '../api/client.ts';
import type {
  CuratedPlace,
  ItineraryItem,
  MockAiAssistantResponse,
  Trip,
  TripBudgetSummary,
  ViewTab,
} from '../types.ts';
import {
  formatDisplayDate,
  formatMinutes,
  formatPaiseExact,
  formatPaiseToINR,
} from '../utils/format.ts';

interface BudgetSummaryViewProps {
  activeTrip: Trip | null;
  places: CuratedPlace[];
  items: ItineraryItem[];
  summary: TripBudgetSummary | null;
  loading: boolean;
  error: string | null;
  onSwapItem: (itemId: string, alternativePlaceId: string) => Promise<void>;
  onNavigate: (view: ViewTab) => void;
}

function StatusLabel({ status }: { status: 'under' | 'near-limit' | 'over' }) {
  if (status === 'over') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-950/60 px-2.5 py-0.5 text-xs font-medium text-rose-300">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Over Budget
      </span>
    );
  }
  if (status === 'near-limit') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-950/60 px-2.5 py-0.5 text-xs font-medium text-amber-300">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Near Limit
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-950/60 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Under Budget
    </span>
  );
}

export function BudgetSummaryView({
  activeTrip,
  places,
  items,
  summary,
  loading,
  error,
  onSwapItem,
  onNavigate,
}: BudgetSummaryViewProps) {
  const [swappingId, setSwappingId] = useState<string | null>(null);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [sampleSuggestions, setSampleSuggestions] = useState<MockAiAssistantResponse | null>(
    null
  );

  useEffect(() => {
    if (!activeTrip) {
      setSampleSuggestions(null);
      return;
    }

    let cancelled = false;
    fetchMockAiAssistant(activeTrip.trip_id, ['Budget/Free', 'Culture', 'Food', 'Nature'])
      .then((res) => {
        if (!cancelled) {
          setSampleSuggestions(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSampleSuggestions(null);
          setSwapError(
            err instanceof Error ? err.message : 'Unable to load budget alternatives.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTrip?.trip_id, activeTrip?.daily_budget_paise, items]);

  async function handleSwap(itemId: string, altPlaceId: string) {
    if (!activeTrip) return;
    setSwappingId(itemId);
    setSwapError(null);
    try {
      await onSwapItem(itemId, altPlaceId);
    } catch (err) {
      setSwapError(err instanceof Error ? err.message : 'Unable to swap activity.');
    } finally {
      setSwappingId(null);
    }
  }

  if (!activeTrip) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-white/10 bg-[#121926] p-10 text-center">
          <h1 className="font-editorial text-2xl font-semibold text-[#F5F3EE]">
            No Active Trip Selected
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Create or select a trip in Trip Setup to inspect its automatic paise budget breakdown.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('trip-setup')}
            className="mt-5 rounded-full bg-[#DFC486] px-5 py-2.5 text-sm font-semibold text-[#111722] hover:bg-[#e8d199]"
          >
            Go to Trip Setup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#F5F3EE]">
            Budget Summary —{' '}
            <span className="italic font-normal text-[#DFC486]">
              {activeTrip.destination}
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Total trip budget (`daily_budget_paise × {summary?.total_days ?? 0} days`), total estimated spend, and remaining balance in rupees and paise.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('itinerary')}
          className="rounded-full border border-white/15 bg-[#121926] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#1B2436] whitespace-nowrap shrink-0"
        >
          Edit Itinerary
        </button>
      </div>

      {(error || swapError) && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200"
        >
          {error || swapError}
        </div>
      )}

      {loading || !summary ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl border border-white/10 bg-[#121926] p-5">
              <div className="h-3 w-24 rounded bg-white/10" />
              <div className="mt-4 h-6 w-32 rounded bg-white/5" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* 4-column KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-[#121926] p-5">
              <div className="text-xs font-medium text-slate-400">
                Total Trip Budget ({summary.total_days} days)
              </div>
              <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#F5F3EE]">
                {formatPaiseToINR(summary.total_budget_paise)}
              </div>
              <div className="mt-1 font-mono tabular-nums text-xs text-slate-400">
                {formatPaiseExact(summary.total_budget_paise)} ·{' '}
                {formatPaiseToINR(summary.trip.daily_budget_paise)}/day
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121926] p-5">
              <div className="text-xs font-medium text-slate-400">
                Total Estimated Cost
              </div>
              <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#DFC486]">
                {formatPaiseToINR(summary.total_estimated_paise)}
              </div>
              <div className="mt-1 font-mono tabular-nums text-xs text-slate-400">
                {formatPaiseExact(summary.total_estimated_paise)} ·{' '}
                {formatMinutes(summary.total_minutes)}
              </div>
            </div>

            <div
              className={`rounded-2xl border p-5 ${
                summary.remaining_budget_paise < 0
                  ? 'border-rose-500/40 bg-rose-950/35'
                  : 'border-emerald-500/35 bg-emerald-950/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {summary.remaining_budget_paise < 0
                    ? 'Total Budget Exceeded'
                    : 'Remaining Budget'}
                </span>
                <StatusLabel status={summary.status} />
              </div>
              <div
                className={`mt-2 font-mono tabular-nums text-2xl font-semibold ${
                  summary.remaining_budget_paise < 0
                    ? 'text-rose-300'
                    : 'text-emerald-300'
                }`}
              >
                {summary.remaining_budget_paise < 0
                  ? formatPaiseToINR(Math.abs(summary.remaining_budget_paise))
                  : formatPaiseToINR(summary.remaining_budget_paise)}
              </div>
              <div className="mt-1 font-mono tabular-nums text-xs text-slate-400">
                {summary.remaining_budget_paise < 0
                  ? `Over by ${formatPaiseExact(Math.abs(summary.remaining_budget_paise))}`
                  : formatPaiseExact(summary.remaining_budget_paise)}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121926] p-5">
              <div className="text-xs font-medium text-slate-400">
                Per-Traveler Share ({summary.trip.travelers} travelers)
              </div>
              <div className="mt-2 font-mono tabular-nums text-2xl font-semibold text-[#F5F3EE]">
                {formatPaiseToINR(summary.per_traveler_estimated_paise)}
              </div>
              <div className="mt-1 font-mono tabular-nums text-xs text-slate-400">
                {formatPaiseExact(summary.per_traveler_estimated_paise)} avg/person
              </div>
            </div>
          </div>

          {/* Explicit Total Budget Exceeded Warning Banner */}
          {summary.remaining_budget_paise < 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/45 bg-rose-950/50 px-5 py-4 text-xs text-rose-200"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>
                  Estimated itinerary expenses ({formatPaiseToINR(summary.total_estimated_paise)} /{' '}
                  {formatPaiseExact(summary.total_estimated_paise)}) exceed your total trip budget (
                  {formatPaiseToINR(summary.total_budget_paise)}) by{' '}
                  <strong className="font-mono text-rose-100">
                    {formatPaiseToINR(Math.abs(summary.remaining_budget_paise))} (
                    {formatPaiseExact(Math.abs(summary.remaining_budget_paise))})
                  </strong>
                  .
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('itinerary')}
                className="rounded-full bg-rose-200 px-3.5 py-1.5 text-[11px] font-semibold text-rose-950 hover:bg-white"
              >
                Adjust Itinerary
              </button>
            </div>
          )}

          {/* Rule-Based Overrun & Cheaper Alternatives Section (Sample Suggestions) */}
          {sampleSuggestions && sampleSuggestions.overrun_reports.length > 0 && (
            <section
              aria-labelledby="overrun-alternatives-heading"
              className="rounded-2xl border border-rose-500/35 bg-[#191420] p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    id="overrun-alternatives-heading"
                    className="font-editorial text-xl font-semibold text-[#F5F3EE]"
                  >
                    Budget Overruns & Cheaper Alternatives
                  </h2>
                  <p className="mt-1 text-xs text-slate-400">
                    {sampleSuggestions.disclaimer}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                    sampleSuggestions.is_mock
                      ? 'border-amber-500/40 bg-amber-950/60 text-amber-300'
                      : 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                  }`}
                >
                  {sampleSuggestions.is_mock ? (
                    <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {sampleSuggestions.label}
                </span>
              </div>

              <div className="space-y-3">
                {sampleSuggestions.overrun_reports.map((report) => (
                  <div
                    key={report.day}
                    className="rounded-xl border border-white/10 bg-[#121926] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-rose-300">
                        Day {report.day} exceeds daily cap by{' '}
                        <span className="font-mono">
                          {formatPaiseToINR(report.overrun_paise)} ({formatPaiseExact(report.overrun_paise)})
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {formatPaiseToINR(report.estimated_cost_paise)} /{' '}
                        {formatPaiseToINR(report.daily_budget_paise)}
                      </span>
                    </div>

                    {report.alternatives.length > 0 ? (
                      <div className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0E1420]">
                        {report.alternatives.map((alt) => (
                          <div
                            key={alt.item_id}
                            className="flex flex-col gap-2 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <div className="text-slate-300">
                                Replace <span className="font-medium text-white">{alt.item_title}</span>{' '}
                                <span className="font-mono text-rose-300">
                                  ({formatPaiseToINR(alt.item_cost_paise)})
                                </span>{' '}
                                with{' '}
                                <span className="font-medium text-[#DFC486]">
                                  {alt.alternative_place.place_name}
                                </span>{' '}
                                <span className="font-mono text-emerald-300">
                                  ({formatPaiseToINR(alt.alternative_place.estimated_cost_paise)})
                                </span>
                              </div>
                              <div className="mt-0.5 text-slate-400 font-mono tabular-nums">
                                Saves {formatPaiseToINR(alt.savings_paise)} ({formatPaiseExact(alt.savings_paise)})
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={swappingId === alt.item_id}
                              onClick={() => handleSwap(alt.item_id, alt.alternative_place.place_id)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#DFC486] px-3 py-1.5 text-xs font-semibold text-[#111722] hover:bg-[#e8d199] disabled:opacity-60 whitespace-nowrap shrink-0"
                            >
                              <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                              {swappingId === alt.item_id ? 'Swapping...' : 'Swap to Alternative'}
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        Consider removing or editing custom activity costs on Day {report.day}.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Visual Per-Day Utilization Bars */}
          <section
            aria-labelledby="daily-utilization-heading"
            className="rounded-2xl border border-white/10 bg-[#121926] p-6"
          >
            <h2
              id="daily-utilization-heading"
              className="font-editorial text-xl font-semibold text-[#F5F3EE]"
            >
              Daily Cost vs. Budget Cap
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Bar width shows scheduled activity spend relative to your daily limit of{' '}
              <span className="font-mono font-medium text-[#DFC486]">
                {formatPaiseToINR(summary.trip.daily_budget_paise)}
              </span>
              .
            </p>

            <div className="mt-5 space-y-4">
              {summary.days.map((d) => {
                const ratio =
                  d.daily_budget_paise > 0
                    ? Math.trunc((d.estimated_cost_paise * 100) / d.daily_budget_paise)
                    : d.estimated_cost_paise > 0
                    ? 100
                    : 0;
                const clampedWidth = Math.min(100, ratio);
                const barColor =
                  d.status === 'over'
                    ? 'bg-rose-500'
                    : d.status === 'near-limit'
                    ? 'bg-amber-400'
                    : 'bg-[#DFC486]';

                return (
                  <div key={d.day} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#F5F3EE]">Day {d.day}</span>
                        <span className="text-slate-400 font-mono tabular-nums">
                          {formatDisplayDate(d.date)}
                        </span>
                        <span className="text-white/20">·</span>
                        <span className="text-slate-300 tabular-nums">
                          {d.activity_count} {d.activity_count === 1 ? 'activity' : 'activities'}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-200">
                        {formatPaiseToINR(d.estimated_cost_paise)} /{' '}
                        {formatPaiseToINR(d.daily_budget_paise)} ({ratio}%)
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${clampedWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Per-Day Ledger Table */}
          <section
            aria-labelledby="daily-ledger-heading"
            className="rounded-2xl border border-white/10 bg-[#121926] overflow-hidden"
          >
            <div className="border-b border-white/10 px-6 py-4">
              <h2
                id="daily-ledger-heading"
                className="font-editorial text-xl font-semibold text-[#F5F3EE]"
              >
                Per-Day Budget Ledger
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0E1420] text-xs font-medium text-slate-400">
                    <th className="px-6 py-3">Day</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Activities</th>
                    <th className="px-4 py-3 text-right">Duration</th>
                    <th className="px-4 py-3 text-right">Estimated Cost</th>
                    <th className="px-4 py-3 text-right">Daily Budget</th>
                    <th className="px-4 py-3 text-right">Remaining / Overspend</th>
                    <th className="px-6 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-sm">
                  {summary.days.map((d) => (
                    <tr key={d.day} className="hover:bg-white/[0.03]">
                      <td className="px-6 py-3.5 font-semibold text-[#F5F3EE] whitespace-nowrap">
                        Day {d.day}
                      </td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap">
                        {formatDisplayDate(d.date)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs text-slate-300">
                        {d.activity_count}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs text-slate-300 whitespace-nowrap">
                        {formatMinutes(d.total_minutes)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="font-mono tabular-nums font-medium text-[#F5F3EE]">
                          {formatPaiseToINR(d.estimated_cost_paise)}
                        </div>
                        <div className="font-mono tabular-nums text-xs text-slate-400">
                          {formatPaiseExact(d.estimated_cost_paise)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="font-mono tabular-nums text-slate-300">
                          {formatPaiseToINR(d.daily_budget_paise)}
                        </div>
                        <div className="font-mono tabular-nums text-xs text-slate-400">
                          {formatPaiseExact(d.daily_budget_paise)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div
                          className={`font-mono tabular-nums font-semibold ${
                            d.remaining_paise < 0
                              ? 'text-rose-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {d.remaining_paise < 0
                            ? `-${formatPaiseToINR(Math.abs(d.remaining_paise))}`
                            : `+${formatPaiseToINR(d.remaining_paise)}`}
                        </div>
                        <div className="font-mono tabular-nums text-xs text-slate-400">
                          {d.remaining_paise < 0
                            ? `Over by ${formatPaiseExact(Math.abs(d.remaining_paise))}`
                            : `${formatPaiseExact(d.remaining_paise)} left`}
                        </div>
                      </td>
                      <td className="px-6 py-3.5 text-right whitespace-nowrap">
                        <StatusLabel status={d.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
