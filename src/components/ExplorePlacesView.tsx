import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Compass,
  MapPin,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { fetchPlaces } from '../api/client.ts';
import type {
  AuthUser,
  CuratedPlace,
  InterestCategory,
  ItineraryItem,
  Trip,
  ViewTab,
} from '../types.ts';
import {
  countDaysInclusive,
  formatMinutes,
  formatPaiseExact,
  formatPaiseToINR,
} from '../utils/format.ts';
import { filterPlaces, normalizeDestinationName } from '../utils/suggestions.ts';

interface ExplorePlacesViewProps {
  authUser: AuthUser | null;
  onOpenAuthModal: (contextMessage?: string) => void;
  activeTrip: Trip | null;
  selectedDestination?: string;
  places: CuratedPlace[];
  itineraryItems: ItineraryItem[];
  onAddPlaceToDay: (placeId: string, day: number) => Promise<void>;
  onResetSamplePlaces: () => Promise<{ restoredCount: number; duplicatesRemoved: number }>;
  onNavigate: (view: ViewTab) => void;
}

const INTEREST_OPTIONS: Array<'All' | InterestCategory> = [
  'All',
  'Budget Food',
  'Heritage',
  'Nature',
  'Culture',
  'Markets',
];

export function ExplorePlacesView({
  authUser,
  onOpenAuthModal,
  activeTrip,
  selectedDestination = '',
  places: allPlaces,
  itineraryItems,
  onAddPlaceToDay,
  onResetSamplePlaces,
  onNavigate,
}: ExplorePlacesViewProps) {
  const [selectedInterest, setSelectedInterest] = useState<'All' | InterestCategory>(
    'All'
  );
  const [withinBudgetOnly, setWithinBudgetOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [targetDay, setTargetDay] = useState<number>(1);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [resetting, setResetting] = useState<boolean>(false);
  const [backendDestPlaces, setBackendDestPlaces] = useState<CuratedPlace[] | null>(null);
  const [destFetchFailed, setDestFetchFailed] = useState<boolean>(false);

  const effectiveDestination = activeTrip?.destination || selectedDestination.trim();

  const totalDays = activeTrip
    ? countDaysInclusive(activeTrip.departure_date, activeTrip.return_date)
    : 1;

  // Reset interest filter to 'All', clear search & day whenever active trip or destination changes
  useEffect(() => {
    setTargetDay(1);
    setSelectedInterest('All');
    setSearchQuery('');
    setError(null);
    setDestFetchFailed(false);
  }, [activeTrip?.trip_id, effectiveDestination]);

  // Fetch destination-scoped places directly from Express + SQLite backend
  useEffect(() => {
    if (!effectiveDestination) {
      setBackendDestPlaces(null);
      setDestFetchFailed(false);
      return;
    }

    let cancelled = false;
    setDestFetchFailed(false);
    const normalizedDest = effectiveDestination.trim().replace(/\s+/g, ' ');
    fetchPlaces({ destination: normalizedDest })
      .then((res) => {
        if (!cancelled) {
          setBackendDestPlaces(res.places);
          setDestFetchFailed(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setBackendDestPlaces(null);
          setDestFetchFailed(true);
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to load curated places for this destination.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveDestination, allPlaces]);

  // All curated places belonging strictly to the active destination
  const destinationPlaces = useMemo(() => {
    if (!effectiveDestination || destFetchFailed) return [];
    const targetNorm = normalizeDestinationName(effectiveDestination);
    if (!targetNorm) return [];
    const source = backendDestPlaces ?? allPlaces;
    return filterPlaces(source, {
      destination: effectiveDestination,
    }).filter((p) => normalizeDestinationName(p.destination) === targetNorm);
  }, [backendDestPlaces, destFetchFailed, allPlaces, effectiveDestination]);

  // Filter strictly within the selected destination by interest, budget cap, and name search
  const filteredPlaces = useMemo(() => {
    if (!effectiveDestination) return [];
    return filterPlaces(destinationPlaces, {
      destination: effectiveDestination,
      interest: selectedInterest,
      max_cost_paise:
        withinBudgetOnly && activeTrip ? activeTrip.daily_budget_paise : undefined,
      q: searchQuery,
    });
  }, [
    destinationPlaces,
    effectiveDestination,
    activeTrip,
    selectedInterest,
    withinBudgetOnly,
    searchQuery,
  ]);

  async function handleAdd(placeId: string) {
    if (!activeTrip) return;
    setAddingId(placeId);
    setError(null);
    try {
      await onAddPlaceToDay(placeId, targetDay);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not add place to itinerary.'
      );
    } finally {
      setAddingId(null);
    }
  }

  async function handleResetSamplePlaces() {
    if (!authUser) {
      onOpenAuthModal('Please sign in before restoring sample places.');
      return;
    }
    setError(null);
    setResetting(true);
    try {
      const { restoredCount, duplicatesRemoved } = await onResetSamplePlaces();
      const dupNote =
        duplicatesRemoved > 0
          ? ` Removed ${duplicatesRemoved} duplicate sample ${
              duplicatesRemoved === 1 ? 'record' : 'records'
            }.`
          : '';
      setResetNotice(
        `Restored all ${restoredCount} curated sample places across 24 Indian destinations.${dupNote} Existing trips, itinerary items, and budgets were preserved.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to reset sample places.'
      );
    } finally {
      setResetting(false);
    }
  }

  if (!effectiveDestination) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-white/10 bg-[#121926] p-10 text-center space-y-4">
          <h1 className="font-editorial text-2xl font-semibold text-[#F5F3EE]">
            No Active Trip Selected
          </h1>
          <p className="mx-auto max-w-md text-sm text-slate-400">
            Select a destination city on Trip Setup first so Explore Places can show attractions for your trip.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {!authUser && (
              <button
                type="button"
                onClick={() =>
                  onOpenAuthModal('Sign in or create an account to plan and explore trips.')
                }
                className="rounded-full bg-[#DFC486] px-5 py-2.5 text-xs font-semibold text-[#111722] hover:bg-[#e8d199]"
              >
                Sign In / Create Account
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('trip-setup')}
              className={
                authUser
                  ? 'rounded-full bg-[#DFC486] px-5 py-2.5 text-xs font-semibold text-[#111722] hover:bg-[#e8d199]'
                  : 'rounded-full border border-white/15 bg-[#1B2436] px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-[#243047]'
              }
            >
              Go to Trip Setup
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={handleResetSamplePlaces}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1B2436] px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-[#243047] disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {resetting ? 'Resetting...' : 'Reset Sample Places'}
            </button>
          </div>
          {resetNotice && (
            <p role="status" className="text-xs text-emerald-300">
              {resetNotice}
            </p>
          )}
        </div>
      </div>
    );
  }

  const displayDestination = effectiveDestination.trim().replace(/\s+/g, ' ');

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#F5F3EE]">
            Explore <span className="italic font-normal text-[#DFC486]">Places</span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Curated attractions in {displayDestination} with student-budget estimates (approximate; verify ticket counters locally).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={resetting}
            onClick={handleResetSamplePlaces}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DFC486]/45 bg-[#121926] px-4 py-2 text-xs font-semibold text-[#DFC486] hover:bg-[#1B2436] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {resetting ? 'Resetting...' : 'Reset Sample Places'}
          </button>

          <div className="flex items-center gap-3 rounded-full border border-white/15 bg-[#121926] px-4 py-2">
            <label
              htmlFor="explore-target-day"
              className="text-xs font-medium text-slate-300 whitespace-nowrap"
            >
              Add to Day
            </label>
            <select
              id="explore-target-day"
              value={targetDay}
              onChange={(e) => setTargetDay(Number(e.target.value))}
              className="rounded-lg border border-white/15 bg-[#1B2436] px-2.5 py-1 font-mono text-xs font-medium text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
            >
              {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onNavigate('itinerary')}
              className="text-xs font-medium text-[#DFC486] hover:underline whitespace-nowrap shrink-0"
            >
              View Itinerary
            </button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar strictly scoped to Active Destination */}
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#121926] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DFC486]/35 bg-[#0B0F17] px-3.5 py-1.5 text-xs">
              <MapPin className="h-3.5 w-3.5 text-[#DFC486]" aria-hidden="true" />
              <span className="text-slate-400">Destination:</span>
              <span className="font-semibold text-[#F5F3EE]">
                {displayDestination}
              </span>
            </div>

            {/* Interest category filters */}
            <div className="flex flex-wrap items-center gap-1 rounded-full bg-[#0B0F17] p-1 border border-white/10">
              {INTEREST_OPTIONS.map((interest) => {
                const active = selectedInterest === interest;
                return (
                  <button
                    key={interest}
                    type="button"
                    onClick={() => setSelectedInterest(interest)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-white/15 text-[#DFC486] font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {interest}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeTrip && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={withinBudgetOnly}
                  onChange={(e) => setWithinBudgetOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#DFC486]"
                />
                Within {formatPaiseToINR(activeTrip.daily_budget_paise)} daily cap
              </label>
            )}

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search attractions in ${displayDestination}...`}
                aria-label={`Search attractions in ${displayDestination}`}
                className="w-full rounded-full border border-white/15 bg-[#0B0F17] py-1.5 pl-10 pr-4 text-sm text-[#F5F3EE] placeholder:text-slate-500 focus:border-[#DFC486] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {resetNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-4 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-4 py-3 text-xs text-emerald-200"
        >
          <span>{resetNotice}</span>
          <button
            type="button"
            onClick={() => setResetNotice(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {/* Heading Above Places List */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
        <h2 className="font-editorial text-xl font-semibold text-[#F5F3EE]">
          Discover <span className="text-[#DFC486]">{displayDestination}</span>
        </h2>
        <span className="text-xs font-medium text-slate-400 tabular-nums">
          {filteredPlaces.length} matching{' '}
          {filteredPlaces.length === 1 ? 'place' : 'places'} (
          {destinationPlaces.length} total in {displayDestination})
        </span>
      </div>

      {/* Places Data Table or Scoped Empty State */}
      <div className="rounded-2xl border border-white/10 bg-[#121926] overflow-hidden">
        {destinationPlaces.length === 0 ? (
          <div className="p-10 text-center space-y-4">
            <p className="text-base font-medium text-[#F5F3EE]">
              No curated places available for {displayDestination} yet.
            </p>
            <p className="mx-auto max-w-md text-xs text-slate-400">
              Choose any of the 24 supported Indian destinations on Trip Setup, or click Reset Sample Places if curated records were removed locally.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('trip-setup')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#DFC486] px-5 py-2 text-xs font-semibold text-[#111722] hover:bg-[#e8d199]"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Explore Sample Destinations
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetSamplePlaces}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1B2436] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#243047] disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {resetting ? 'Resetting...' : 'Reset Sample Places'}
              </button>
            </div>
          </div>
        ) : filteredPlaces.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-[#F5F3EE]">
              No matching places in {displayDestination}
            </p>
            <p className="text-xs text-slate-400">
              Clear your interest, daily budget cap, or search filter to view all{' '}
              {destinationPlaces.length} places in {displayDestination}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedInterest('All');
                setWithinBudgetOnly(false);
                setSearchQuery('');
              }}
              className="rounded-full border border-white/15 bg-[#1B2436] px-4 py-1.5 text-xs font-medium text-[#DFC486] hover:bg-[#243047]"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-3.5">
              <span className="text-xs font-medium text-slate-400 tabular-nums">
                Showing {filteredPlaces.length} of {destinationPlaces.length} places in{' '}
                {displayDestination}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0E1420] text-xs font-medium text-slate-400">
                    <th className="px-6 py-3">Place</th>
                    <th className="px-4 py-3">City / State</th>
                    <th className="px-4 py-3">Interest</th>
                    <th className="px-4 py-3 text-right">Visit Duration</th>
                    <th className="px-4 py-3 text-right">Approx. Est. Cost</th>
                    <th className="px-6 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-sm">
                  {filteredPlaces.map((place) => {
                    const existingItem = itineraryItems.find(
                      (item) => item.place_id === place.place_id
                    );
                    const isAlreadyAdded = Boolean(existingItem);

                    return (
                      <tr
                        key={place.place_id}
                        className="hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="px-6 py-3.5">
                          <div className="flex items-start gap-3">
                            <img
                              src={place.image_url}
                              alt={`${place.interest} icon`}
                              className="mt-0.5 h-10 w-10 shrink-0 rounded-lg border border-white/10 bg-[#0E1420] object-cover"
                            />
                            <div>
                              <div className="font-medium text-[#F5F3EE]">
                                {place.place_name}
                              </div>
                              <div className="mt-0.5 text-xs text-slate-400 max-w-md">
                                {place.description}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-300 whitespace-nowrap">
                          <div className="font-medium text-slate-200">
                            {place.destination}
                          </div>
                          <div className="text-slate-500">{place.state}</div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-300 whitespace-nowrap">
                          <span className="font-medium text-[#DFC486]">
                            {place.interest}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs text-slate-300 whitespace-nowrap">
                          {place.visit_duration_minutes} min (
                          {formatMinutes(place.visit_duration_minutes)})
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="font-mono tabular-nums text-sm font-medium text-[#F5F3EE]">
                            {place.estimated_cost_paise === 0
                              ? '₹0.00 (Free)'
                              : `Approx. ${formatPaiseToINR(place.estimated_cost_paise)}`}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-slate-400">
                            {formatPaiseExact(place.estimated_cost_paise)} · est.
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={
                              !activeTrip || isAlreadyAdded || addingId === place.place_id
                            }
                            onClick={() => void handleAdd(place.place_id)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                              isAlreadyAdded
                                ? 'border border-emerald-500/40 bg-emerald-950/60 text-emerald-300 cursor-default'
                                : 'bg-[#DFC486] text-[#111722] font-semibold hover:bg-[#e8d199] disabled:opacity-50'
                            }`}
                          >
                            {isAlreadyAdded ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Added (Day {existingItem?.day})
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                {addingId === place.place_id
                                  ? 'Adding...'
                                  : `Add to Itinerary (Day ${targetDay})`}
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
