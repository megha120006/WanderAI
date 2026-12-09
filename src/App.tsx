import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addCuratedPlaceToItinerary,
  addCustomActivityToItinerary,
  applySuggestedPlan,
  createTrip,
  fetchBudgetSummary,
  fetchDestinations,
  fetchItinerary,
  fetchPlaces,
  fetchTrips,
  logoutUser,
  moveItineraryItem,
  removeItineraryItem,
  resetSamplePlaces,
  setAuthToken,
  setOnUnauthorized,
  swapItineraryItemToAlternative,
  updateItineraryItem,
  updateTrip,
} from './api/client.ts';
import { ActiveTripBar } from './components/ActiveTripBar.tsx';
import { AiAssistantModal } from './components/AiAssistantModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BudgetSummaryView } from './components/BudgetSummaryView.tsx';
import { ExplorePlacesView } from './components/ExplorePlacesView.tsx';
import { Header } from './components/Header.tsx';
import { ItineraryView } from './components/ItineraryView.tsx';
import { TripSetupView } from './components/TripSetupView.tsx';
import type {
  AuthResponse,
  AuthUser,
  CategoryTag,
  CuratedPlace,
  ItineraryItem,
  Trip,
  TripBudgetSummary,
  ViewTab,
} from './types.ts';

const ACTIVE_TRIP_PREF_KEY = 'wanderai_active_trip_id';

function readActiveTripPreference(): string | null {
  try {
    return globalThis.localStorage?.getItem(ACTIVE_TRIP_PREF_KEY) ?? null;
  } catch {
    return null;
  }
}

function writeActiveTripPreference(tripId: string | null): void {
  try {
    if (!globalThis.localStorage) return;
    if (tripId) {
      globalThis.localStorage.setItem(ACTIVE_TRIP_PREF_KEY, tripId);
    } else {
      globalThis.localStorage.removeItem(ACTIVE_TRIP_PREF_KEY);
    }
  } catch {
    // Ignore storage quota errors for UI preference
  }
}

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authContextMessage, setAuthContextMessage] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<ViewTab>('trip-setup');
  const [tripFormMode, setTripFormMode] = useState<'create' | 'edit'>('create');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [places, setPlaces] = useState<CuratedPlace[]>([]);
  const [destinations, setDestinations] = useState<string[]>([]);
  const [destinationsLoading, setDestinationsLoading] = useState<boolean>(true);
  const [destinationsError, setDestinationsError] = useState<string | null>(null);
  const [selectedDestination, setSelectedDestination] = useState<string>('');
  const [selectedDestinationPlaces, setSelectedDestinationPlaces] = useState<CuratedPlace[]>([]);
  const [selectedDestinationPlacesLoading, setSelectedDestinationPlacesLoading] = useState<boolean>(false);
  const [selectedDestinationPlacesError, setSelectedDestinationPlacesError] = useState<string | null>(null);
  const [activeTripItems, setActiveTripItems] = useState<ItineraryItem[]>([]);
  const [budgetSummary, setBudgetSummary] = useState<TripBudgetSummary | null>(null);
  const [activeTripId, setActiveTripId] = useState<string | null>(null);

  const [itineraryLoading, setItineraryLoading] = useState<boolean>(false);
  const [budgetLoading, setBudgetLoading] = useState<boolean>(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState<boolean>(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const originInputRef = useRef<HTMLInputElement | null>(null);

  const openAuthModal = useCallback((contextMessage?: string) => {
    setAuthContextMessage(contextMessage ?? null);
    setAuthModalOpen(true);
  }, []);

  const handleAuthSuccess = useCallback((res: AuthResponse) => {
    setAuthToken(res.token);
    setAuthUser(res.user);
    setAuthModalOpen(false);
    setAuthContextMessage(null);
    setGlobalError(null);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await logoutUser();
    } catch {
      // Clear local memory state even if token already expired
    }
    setAuthToken(null);
    setAuthUser(null);
    setTrips([]);
    setActiveTripId(null);
    setActiveTripItems([]);
    setBudgetSummary(null);
    setBudgetError(null);
    setAiModalOpen(false);
    setTripFormMode('create');
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthUser(null);
      setTrips([]);
      setActiveTripId(null);
      setActiveTripItems([]);
      setBudgetSummary(null);
      setAiModalOpen(false);
      setAuthContextMessage('Your session expired. Please sign in again.');
      setAuthModalOpen(true);
    });
    return () => setOnUnauthorized(null);
  }, []);

  const selectActiveTrip = useCallback((tripId: string | null) => {
    setActiveTripId(tripId);
    writeActiveTripPreference(tripId);
  }, []);

  const refreshTripDetails = useCallback(async (tripId: string) => {
    setItineraryLoading(true);
    setBudgetLoading(true);
    setBudgetError(null);
    try {
      const [itineraryRes, budgetRes] = await Promise.all([
        fetchItinerary(tripId),
        fetchBudgetSummary(tripId),
      ]);
      setActiveTripItems(itineraryRes.items);
      setBudgetSummary(budgetRes);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to load trip itinerary and budget from database.';
      setBudgetError(message);
      setGlobalError(message);
      throw err;
    } finally {
      setItineraryLoading(false);
      setBudgetLoading(false);
    }
  }, []);

  const loadDestinations = useCallback(async () => {
    setDestinationsLoading(true);
    setDestinationsError(null);
    try {
      const res = await fetchDestinations();
      const uniqueMap = new Map<string, string>();
      for (const raw of res.destinations) {
        const cleaned = raw.trim().replace(/\s+/g, ' ');
        if (!cleaned) continue;
        const key = cleaned.toLowerCase();
        if (!uniqueMap.has(key)) uniqueMap.set(key, cleaned);
      }
      const sorted = Array.from(uniqueMap.values()).sort((a, b) =>
        a.localeCompare(b, 'en', { sensitivity: 'base' })
      );
      setDestinations(sorted);
    } catch (err) {
      setDestinations([]);
      setDestinationsError(
        err instanceof Error
          ? err.message
          : 'Failed to load destination cities from the database.'
      );
    } finally {
      setDestinationsLoading(false);
    }
  }, []);

  // Load public destination list and curated places catalog on startup (trips remain private behind authentication)
  useEffect(() => {
    let cancelled = false;

    async function loadCatalogFromBackend() {
      await loadDestinations();
      try {
        const placesRes = await fetchPlaces({});
        if (!cancelled) {
          setPlaces(placesRes.places);
        }
      } catch (err) {
        if (cancelled) return;
        setGlobalError(
          err instanceof Error
            ? `Database connection error: ${err.message}`
            : 'Unable to connect to the WanderAI backend server.'
        );
      }
    }

    void loadCatalogFromBackend();
    return () => {
      cancelled = true;
    };
  }, [loadDestinations]);

  // Load authenticated user's trips whenever signed-in user changes
  useEffect(() => {
    if (!authUser) {
      setTrips([]);
      setActiveTripId(null);
      return;
    }

    let cancelled = false;

    async function loadUserTrips() {
      try {
        const tripsRes = await fetchTrips();
        if (cancelled) return;

        setTrips(tripsRes.trips);
        const savedPref = readActiveTripPreference();
        const resolvedTripId =
          savedPref && tripsRes.trips.some((t) => t.trip_id === savedPref)
            ? savedPref
            : tripsRes.trips[0]?.trip_id ?? null;

        selectActiveTrip(resolvedTripId);
      } catch (err) {
        if (cancelled) return;
        setGlobalError(
          err instanceof Error
            ? `Unable to load your trips: ${err.message}`
            : 'Unable to load your trips.'
        );
      }
    }

    void loadUserTrips();
    return () => {
      cancelled = true;
    };
  }, [authUser, selectActiveTrip]);

  // Load itinerary and budget summary from SQLite whenever activeTripId changes
  useEffect(() => {
    if (!activeTripId) {
      setActiveTripItems([]);
      setBudgetSummary(null);
      setBudgetError(null);
      return;
    }

    let cancelled = false;
    setItineraryLoading(true);
    setBudgetLoading(true);
    setBudgetError(null);

    Promise.all([fetchItinerary(activeTripId), fetchBudgetSummary(activeTripId)])
      .then(([itineraryRes, budgetRes]) => {
        if (cancelled) return;
        setActiveTripItems(itineraryRes.items);
        setBudgetSummary(budgetRes);
      })
      .catch((err) => {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to load trip details from the database.';
        setBudgetError(message);
        setGlobalError(message);
      })
      .finally(() => {
        if (!cancelled) {
          setItineraryLoading(false);
          setBudgetLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTripId]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.trip_id === activeTripId) ?? null,
    [trips, activeTripId]
  );

  // Sync selectedDestination when activeTrip changes
  useEffect(() => {
    if (activeTrip?.destination) {
      setSelectedDestination(activeTrip.destination);
    }
  }, [activeTrip?.trip_id, activeTrip?.destination]);

  // Fetch places associated with the currently selected destination from the database
  useEffect(() => {
    const trimmedDest = selectedDestination.trim().replace(/\s+/g, ' ');
    if (!trimmedDest) {
      setSelectedDestinationPlaces([]);
      setSelectedDestinationPlacesError(null);
      setSelectedDestinationPlacesLoading(false);
      return;
    }

    let cancelled = false;
    setSelectedDestinationPlacesLoading(true);
    setSelectedDestinationPlacesError(null);

    fetchPlaces({ destination: trimmedDest })
      .then((res) => {
        if (!cancelled) {
          setSelectedDestinationPlaces(res.places);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSelectedDestinationPlaces([]);
          setSelectedDestinationPlacesError(
            err instanceof Error
              ? err.message
              : 'Failed to load places for the selected destination.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSelectedDestinationPlacesLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedDestination]);

  const sortedActiveTripItems = useMemo(
    () =>
      [...activeTripItems].sort(
        (a, b) =>
          a.day - b.day ||
          a.sequence - b.sequence ||
          a.start_time.localeCompare(b.start_time)
      ),
    [activeTripItems]
  );

  async function handleCreateTrip(payload: {
    owner_id: string;
    owner_name: string;
    origin: string;
    destination: string;
    departure_date: string;
    return_date: string;
    travelers: number;
    daily_budget_paise: number;
  }): Promise<string> {
    setGlobalError(null);
    try {
      const { trip } = await createTrip(payload);
      setTrips((prev) => [trip, ...prev.filter((t) => t.trip_id !== trip.trip_id)]);
      selectActiveTrip(trip.trip_id);
      return trip.trip_id;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to save trip to database.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleUpdateTrip(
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
  ): Promise<string> {
    setGlobalError(null);
    try {
      const { trip } = await updateTrip(tripId, payload);
      setTrips((prev) => prev.map((t) => (t.trip_id === tripId ? trip : t)));
      if (activeTripId === tripId) {
        await refreshTripDetails(tripId);
      }
      return trip.trip_id;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to update trip in database.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleAddPlaceToDay(placeId: string, day: number) {
    if (!activeTripId) return;
    setGlobalError(null);
    try {
      await addCuratedPlaceToItinerary(activeTripId, placeId, day);
      await refreshTripDetails(activeTripId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to save place to itinerary.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleAddCustomActivity(payload: {
    title: string;
    category: CategoryTag;
    day: number;
    start_time: string;
    end_time: string;
    cost_paise: number;
    notes?: string;
  }) {
    if (!activeTripId) return;
    setGlobalError(null);
    try {
      await addCustomActivityToItinerary(activeTripId, payload);
      await refreshTripDetails(activeTripId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to add activity to database.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleUpdateItem(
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
  ) {
    if (!activeTripId) return;
    setGlobalError(null);
    try {
      await updateItineraryItem(activeTripId, itemId, payload);
      await refreshTripDetails(activeTripId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to update itinerary item.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleMoveItem(
    itemId: string,
    payload: { direction?: 'up' | 'down'; targetDay?: number }
  ) {
    if (!activeTripId) return;
    setGlobalError(null);
    try {
      await moveItineraryItem(activeTripId, itemId, payload);
      await refreshTripDetails(activeTripId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to move itinerary item.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleRemoveItem(itemId: string) {
    if (!activeTripId) return;
    setGlobalError(null);
    try {
      await removeItineraryItem(activeTripId, itemId);
      await refreshTripDetails(activeTripId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to remove itinerary item.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleApplySuggestedPlan(
    day: number,
    slots: Array<{ place_id: string; start_time: string; end_time: string }>,
    mode: 'replace' | 'append'
  ) {
    if (!activeTripId) return;
    setGlobalError(null);
    try {
      await applySuggestedPlan(activeTripId, day, slots, mode);
      await refreshTripDetails(activeTripId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to apply suggested plan.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleSwapItem(itemId: string, alternativePlaceId: string) {
    if (!activeTripId) return;
    setGlobalError(null);
    try {
      await swapItineraryItemToAlternative(activeTripId, itemId, alternativePlaceId);
      await refreshTripDetails(activeTripId);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to swap itinerary item.';
      setGlobalError(message);
      throw err;
    }
  }

  async function handleResetSamplePlaces() {
    setGlobalError(null);
    try {
      const res = await resetSamplePlaces();
      setPlaces(res.places);
      await loadDestinations();
      return {
        restoredCount: res.restoredCount,
        duplicatesRemoved: res.duplicatesRemoved,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to reset sample places in database.';
      setGlobalError(message);
      throw err;
    }
  }

  function handleEditActiveTrip() {
    setTripFormMode('edit');
    setActiveView('trip-setup');
    setTimeout(() => {
      originInputRef.current?.focus();
    }, 50);
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F5F3EE]">
      <Header
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenAiAssistant={() => {
          if (!authUser) {
            openAuthModal('Sign in to use the AI Trip Helper with your trips.');
            return;
          }
          setAiModalOpen(true);
        }}
        authUser={authUser}
        onOpenAuthModal={() => openAuthModal()}
        onLogout={() => {
          void handleLogout();
        }}
      />

      <ActiveTripBar
        trips={trips}
        activeTrip={activeTrip}
        onSelectTrip={selectActiveTrip}
        onEditActiveTrip={handleEditActiveTrip}
      />

      <main>
        {globalError && (
          <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
            <div
              role="alert"
              className="flex items-center justify-between gap-4 rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200"
            >
              <span>{globalError}</span>
              <button
                type="button"
                onClick={() => setGlobalError(null)}
                className="font-medium underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {activeView === 'trip-setup' && (
          <TripSetupView
            authUser={authUser}
            onOpenAuthModal={openAuthModal}
            activeTrip={activeTrip}
            destinations={destinations}
            destinationsLoading={destinationsLoading}
            destinationsError={destinationsError}
            onRetryDestinations={() => {
              void loadDestinations();
            }}
            selectedDestination={selectedDestination}
            onSelectDestination={setSelectedDestination}
            selectedDestinationPlacesCount={selectedDestinationPlaces.length}
            selectedDestinationPlacesLoading={selectedDestinationPlacesLoading}
            selectedDestinationPlacesError={selectedDestinationPlacesError}
            formMode={tripFormMode}
            onChangeFormMode={setTripFormMode}
            originInputRef={originInputRef}
            onCreateTrip={handleCreateTrip}
            onUpdateTrip={handleUpdateTrip}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'explore-places' && (
          <ExplorePlacesView
            authUser={authUser}
            onOpenAuthModal={openAuthModal}
            activeTrip={activeTrip}
            selectedDestination={selectedDestination}
            places={places}
            itineraryItems={sortedActiveTripItems}
            onAddPlaceToDay={handleAddPlaceToDay}
            onResetSamplePlaces={handleResetSamplePlaces}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'itinerary' && (
          <ItineraryView
            activeTrip={activeTrip}
            places={places}
            items={sortedActiveTripItems}
            loading={itineraryLoading}
            onAddCustomActivity={handleAddCustomActivity}
            onUpdateItem={handleUpdateItem}
            onMoveItem={handleMoveItem}
            onRemoveItem={handleRemoveItem}
            onApplySuggestedPlan={handleApplySuggestedPlan}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'budget-summary' && (
          <BudgetSummaryView
            activeTrip={activeTrip}
            places={places}
            items={sortedActiveTripItems}
            summary={budgetSummary}
            loading={budgetLoading}
            error={budgetError}
            onSwapItem={handleSwapItem}
            onNavigate={setActiveView}
          />
        )}
      </main>

      <AiAssistantModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        activeTrip={activeTrip}
        places={places}
        items={sortedActiveTripItems}
        onApplySuggestedPlan={handleApplySuggestedPlan}
        onSwapItem={handleSwapItem}
        onNavigate={setActiveView}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthContextMessage(null);
        }}
        onAuthSuccess={handleAuthSuccess}
        contextMessage={authContextMessage}
      />
    </div>
  );
}
