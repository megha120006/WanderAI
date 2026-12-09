import { useEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Navigation,
  Sparkles,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { DESTINATION_CATALOG } from '../data/samplePlaces.ts';
import type { AuthUser, Trip, ViewTab } from '../types.ts';
import {
  countDaysInclusive,
  formatPaiseExact,
  formatPaiseToINR,
  paiseToRupeesInputString,
  parseRupeesStringToPaise,
  slugifyOwnerId,
} from '../utils/format.ts';

interface TripSetupViewProps {
  authUser: AuthUser | null;
  onOpenAuthModal: (contextMessage?: string) => void;
  activeTrip: Trip | null;
  destinations: string[];
  formMode: 'create' | 'edit';
  onChangeFormMode: (mode: 'create' | 'edit') => void;
  originInputRef?: RefObject<HTMLInputElement | null>;
  onCreateTrip: (payload: {
    owner_id: string;
    owner_name: string;
    origin: string;
    destination: string;
    departure_date: string;
    return_date: string;
    travelers: number;
    daily_budget_paise: number;
  }) => Promise<string>;
  onUpdateTrip: (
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
  ) => Promise<string>;
  onNavigate: (view: ViewTab) => void;
}

const ORIGIN_SUGGESTIONS = ['Delhi', 'Mumbai', 'Bengaluru', 'Pune', 'Hyderabad', 'Kolkata'];

export function TripSetupView({
  authUser,
  onOpenAuthModal,
  activeTrip,
  destinations,
  formMode,
  onChangeFormMode,
  originInputRef,
  onCreateTrip,
  onUpdateTrip,
  onNavigate,
}: TripSetupViewProps) {
  const [ownerName, setOwnerName] = useState<string>(
    activeTrip?.owner_name || authUser?.name || ''
  );
  const [ownerIdOverride, setOwnerIdOverride] = useState<string>('');
  const [origin, setOrigin] = useState<string>(activeTrip?.origin || 'Delhi');
  const [destination, setDestination] = useState<string>(
    (activeTrip?.destination || destinations[0] || 'JAIPUR').toUpperCase()
  );
  const [departureDate, setDepartureDate] = useState<string>(
    activeTrip?.departure_date || '2026-12-22'
  );
  const [returnDate, setReturnDate] = useState<string>(
    activeTrip?.return_date || '2026-12-24'
  );
  const [travelersInput, setTravelersInput] = useState<string>(
    activeTrip ? String(activeTrip.travelers) : '2'
  );
  const [dailyBudgetRupees, setDailyBudgetRupees] = useState<string>(
    activeTrip ? paiseToRupeesInputString(activeTrip.daily_budget_paise) : '600'
  );

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [destDropdownOpen, setDestDropdownOpen] = useState(false);
  const [destSearchActive, setDestSearchActive] = useState(false);
  const destContainerRef = useRef<HTMLDivElement | null>(null);
  const lastSavedTripIdRef = useRef<string | null>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        destContainerRef.current &&
        !destContainerRef.current.contains(event.target as Node)
      ) {
        setDestDropdownOpen(false);
        setDestSearchActive(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    setFormError(null);
    if (lastSavedTripIdRef.current && lastSavedTripIdRef.current === activeTrip?.trip_id) {
      lastSavedTripIdRef.current = null;
      return;
    }
    setSuccessNotice(null);
    if (formMode === 'edit' && activeTrip) {
      setOwnerName(activeTrip.owner_name);
      setOwnerIdOverride(activeTrip.owner_id);
      setOrigin(activeTrip.origin);
      setDestination(activeTrip.destination.toUpperCase());
      setDepartureDate(activeTrip.departure_date);
      setReturnDate(activeTrip.return_date);
      setTravelersInput(String(activeTrip.travelers));
      setDailyBudgetRupees(paiseToRupeesInputString(activeTrip.daily_budget_paise));
    } else if (formMode === 'create') {
      setOwnerIdOverride('');
      if (authUser && !ownerName.trim()) {
        setOwnerName(authUser.name);
      }
    }
  }, [formMode, activeTrip, authUser]);

  const computedOwnerId = authUser
    ? authUser.user_id
    : ownerIdOverride.trim() || (ownerName.trim() ? slugifyOwnerId(ownerName) : '');
  const parsedPaise = parseRupeesStringToPaise(dailyBudgetRupees);
  const parsedTravelers = Number(travelersInput);
  const isTravelersInvalid =
    travelersInput.trim() !== '' &&
    (!Number.isInteger(parsedTravelers) || parsedTravelers < 1);
  const isBudgetNegative =
    dailyBudgetRupees.trim() !== '' &&
    (Number(dailyBudgetRupees) < 0 || parsedPaise === null);
  const isDateOrderInvalid = Boolean(
    departureDate && returnDate && returnDate < departureDate
  );
  const tripDays = isDateOrderInvalid
    ? 0
    : countDaysInclusive(departureDate, returnDate);
  const totalBudgetPaise =
    parsedPaise !== null && tripDays > 0 ? parsedPaise * tripDays : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSuccessNotice(null);

    if (!authUser) {
      onOpenAuthModal('Sign in or create a free account to save and manage your trip.');
      return;
    }

    if (!ownerName.trim()) {
      setFormError('Please enter your name for this trip.');
      return;
    }
    if (!origin.trim()) {
      setFormError('Please enter your starting location.');
      return;
    }
    if (!destination.trim()) {
      setFormError('Please enter a destination.');
      return;
    }
    if (!departureDate || !returnDate) {
      setFormError('Both departure date and return date are required.');
      return;
    }
    if (returnDate < departureDate) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }
    if (!Number.isInteger(parsedTravelers) || parsedTravelers < 1) {
      setFormError('Number of travelers must be at least one.');
      return;
    }
    if (parsedPaise === null || parsedPaise < 0) {
      setFormError('Budget cannot be negative. Enter a valid amount in rupees.');
      return;
    }

    const payload = {
      owner_id: computedOwnerId,
      owner_name: ownerName.trim(),
      origin: origin.trim(),
      destination: destination.trim(),
      departure_date: departureDate,
      return_date: returnDate,
      travelers: parsedTravelers,
      daily_budget_paise: parsedPaise,
    };

    setSubmitting(true);
    try {
      if (formMode === 'edit' && activeTrip) {
        const updatedId = await onUpdateTrip(activeTrip.trip_id, payload);
        lastSavedTripIdRef.current = updatedId;
        setSuccessNotice(
          `Updated ${payload.destination} trip (${tripDays}d · Total ${formatPaiseToINR(
            parsedPaise * tripDays
          )} / ${formatPaiseExact(parsedPaise * tripDays)}) · Trip ID: ${updatedId}`
        );
      } else {
        const createdId = await onCreateTrip(payload);
        lastSavedTripIdRef.current = createdId;
        setSuccessNotice(
          `Created ${payload.origin} → ${payload.destination} (${tripDays}d · Total ${formatPaiseToINR(
            parsedPaise * tripDays
          )} / ${formatPaiseExact(parsedPaise * tripDays)}) · Trip ID: ${createdId}`
        );
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save trip.');
    } finally {
      setSubmitting(false);
    }
  }

  const extraDestinations = useMemo(() => {
    const catalogSet = new Set(
      DESTINATION_CATALOG.flatMap((g) =>
        g.destinations.map((d) => d.destination.toLowerCase())
      )
    );
    return destinations.filter((d) => !catalogSet.has(d.toLowerCase()));
  }, [destinations]);

  const filteredDestinationGroups = useMemo(() => {
    const q = destSearchActive ? destination.trim().toLowerCase() : '';
    const groups = DESTINATION_CATALOG.map((group) => ({
      region: group.region,
      destinations: group.destinations.filter(
        (d) =>
          !q ||
          d.destination.toLowerCase().includes(q) ||
          d.state.toLowerCase().includes(q)
      ),
    })).filter((g) => g.destinations.length > 0);

    const customMatches = extraDestinations
      .filter((d) => !q || d.toLowerCase().includes(q))
      .map((d) => ({ destination: d, state: 'India' }));

    if (customMatches.length > 0) {
      groups.push({ region: 'Other Saved' as never, destinations: customMatches });
    }
    return groups;
  }, [destination, destSearchActive, extraDestinations]);

  return (
    <div>
      {/* Full-Bleed Sunset Hero Section preserving exact WanderAI visual design */}
      <section className="relative min-h-[calc(100vh-110px)] overflow-hidden">
        <img
          src="/assets/aistudio/Screenshot_2026-12-09_114648_a71bb184.png"
          alt="Airplane wing above sunset clouds"
          className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover object-[50%_46%] opacity-85"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B0F17]/92 via-[#0B0F17]/65 to-[#0B0F17]/55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0F17] via-transparent to-[#0B0F17]/35"
        />

        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
          {/* Left Hero Editorial Copy */}
          <div className="lg:col-span-6 space-y-6">
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-[#DFC486]" aria-hidden="true" />
              <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#DFC486]">
                AI-Crafted Journeys
              </span>
            </div>

            <h1 className="font-editorial text-5xl font-semibold leading-[1.04] tracking-tight text-[#F5F3EE] sm:text-6xl">
              The world is
              <br />
              yours
              <br />
              to <span className="italic font-normal text-[#DFC486]">discover.</span>
            </h1>

            <p className="max-w-lg text-base leading-relaxed text-slate-300">
              Less planning. More experiencing. Let intelligence guide your next journey with student-friendly routes and exact paise budgeting.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  onChangeFormMode('create');
                  originInputRef?.current?.focus();
                }}
                className="inline-flex items-center gap-2 rounded-full bg-[#DFC486] px-6 py-3 text-sm font-semibold text-[#111722] hover:bg-[#e8d199] transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Create Your Journey
              </button>

              <button
                type="button"
                onClick={() => onNavigate('explore-places')}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#121824]/75 px-6 py-3 text-sm font-medium text-[#F5F3EE] hover:bg-[#1B2436] transition-colors whitespace-nowrap shrink-0"
              >
                Explore Destinations
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Right Translucent Glass Trip Setup Card */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-white/15 bg-[#151D2B]/82 p-6 backdrop-blur-md shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-medium text-[#F5F3EE]">
                  <Sparkles className="h-4 w-4 text-[#DFC486]" aria-hidden="true" />
                  <span>Start planning — it takes two minutes</span>
                </div>

                {activeTrip && (
                  <div className="flex items-center gap-1 rounded-full border border-white/12 bg-[#0E1420]/80 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onChangeFormMode('create')}
                      className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                        formMode === 'create'
                          ? 'bg-[#DFC486] text-[#111722]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      New Trip
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeFormMode('edit')}
                      className={`rounded-full px-2.5 py-1 font-medium transition-colors ${
                        formMode === 'edit'
                          ? 'bg-[#DFC486] text-[#111722]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Edit Active
                    </button>
                  </div>
                )}
              </div>

              {!authUser && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DFC486]/35 bg-[#DFC486]/10 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-200">
                    Sign in to keep your trips private to your account.
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAuthModal('Sign in or create an account to save private trips.')
                    }
                    className="rounded-full bg-[#DFC486] px-3 py-1 text-[11px] font-semibold text-[#111722] hover:bg-[#e8d199] whitespace-nowrap"
                  >
                    Sign In / Register
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
                {/* Your Name & Verified Account ID */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="trip-owner-name"
                      className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
                    >
                      Your Name
                    </label>
                    <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[#1B2436]/90 px-3 py-2 focus-within:border-[#DFC486]">
                      <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <input
                        id="trip-owner-name"
                        type="text"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="e.g. Megha Mahato"
                        required
                        className="w-full bg-transparent text-xs text-[#F5F3EE] placeholder:text-slate-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="trip-owner-id"
                      className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
                    >
                      {authUser ? 'Account (Verified)' : 'Account'}
                    </label>
                    <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[#1B2436]/90 px-3 py-2">
                      <input
                        id="trip-owner-id"
                        type="text"
                        readOnly
                        value={authUser ? authUser.email : 'Sign in required'}
                        className="w-full bg-transparent font-mono text-xs text-[#DFC486] placeholder:text-slate-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* From & Destination (free text entry with curated suggestions) */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="trip-origin"
                      className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
                    >
                      From
                    </label>
                    <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[#1B2436]/90 px-3 py-2 focus-within:border-[#DFC486]">
                      <Navigation className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <input
                        id="trip-origin"
                        ref={originInputRef}
                        type="text"
                        list="origin-cities"
                        value={origin}
                        onChange={(e) => setOrigin(e.target.value)}
                        placeholder="Home city"
                        required
                        className="w-full bg-transparent text-xs text-[#F5F3EE] placeholder:text-slate-500 focus:outline-none"
                      />
                      <datalist id="origin-cities">
                        {ORIGIN_SUGGESTIONS.map((city) => (
                          <option key={city} value={city} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div ref={destContainerRef} className="relative">
                    <label
                      htmlFor="trip-destination"
                      className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
                    >
                      Destination (24 Cities)
                    </label>
                    <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[#1B2436]/90 px-3 py-2 focus-within:border-[#DFC486]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <input
                        id="trip-destination"
                        type="text"
                        role="combobox"
                        aria-expanded={destDropdownOpen}
                        aria-controls="destination-listbox"
                        aria-autocomplete="list"
                        value={destination}
                        onFocus={() => {
                          setDestDropdownOpen(true);
                          setDestSearchActive(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setDestDropdownOpen(false);
                            setDestSearchActive(false);
                          }
                        }}
                        onChange={(e) => {
                          const el = e.currentTarget;
                          const start = el.selectionStart;
                          const end = el.selectionEnd;
                          setDestination(el.value.toUpperCase());
                          setDestDropdownOpen(true);
                          setDestSearchActive(true);
                          if (start !== null && end !== null) {
                            requestAnimationFrame(() => {
                              if (document.activeElement === el) {
                                el.setSelectionRange(start, end);
                              }
                            });
                          }
                        }}
                        placeholder="SEARCH OR SELECT CITY"
                        required
                        className="w-full bg-transparent text-xs uppercase text-[#F5F3EE] placeholder:text-slate-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Toggle destination list"
                        onClick={() => {
                          setDestDropdownOpen((prev) => !prev);
                          setDestSearchActive(false);
                        }}
                        className="text-slate-400 hover:text-[#DFC486] transition-colors shrink-0"
                      >
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            destDropdownOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    {destDropdownOpen && (
                      <div
                        id="destination-listbox"
                        role="listbox"
                        aria-label="Indian destinations"
                        className="absolute left-0 right-0 z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-white/15 bg-[#111722] p-1.5 shadow-2xl"
                      >
                        {filteredDestinationGroups.length === 0 ? (
                          <div className="px-3 py-2 text-xs text-slate-400">
                            No matching curated city — you can still enter &ldquo;{destination}&rdquo;.
                          </div>
                        ) : (
                          filteredDestinationGroups.map((group) => (
                            <div key={group.region} className="mb-1.5 last:mb-0">
                              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#DFC486]/85">
                                {group.region}
                              </div>
                              {group.destinations.map((item) => {
                                const isSelected =
                                  destination.trim().toLowerCase() ===
                                  item.destination.toLowerCase();
                                return (
                                  <button
                                    key={item.destination}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                      setDestination(item.destination.toUpperCase());
                                      setDestDropdownOpen(false);
                                      setDestSearchActive(false);
                                      setFormError(null);
                                    }}
                                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                                      isSelected
                                        ? 'bg-[#DFC486]/20 text-[#DFC486] font-semibold'
                                        : 'text-slate-200 hover:bg-white/10'
                                    }`}
                                  >
                                    <span>{item.destination}</span>
                                    <span className="text-[11px] text-slate-400">
                                      {item.state}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Departure & Return Dates */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="trip-departure-date"
                      className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
                    >
                      Departure Date
                    </label>
                    <div className="mt-1 flex items-center gap-2 rounded-xl border border-white/12 bg-[#1B2436]/90 px-3 py-2 focus-within:border-[#DFC486]">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <input
                        id="trip-departure-date"
                        type="date"
                        value={departureDate}
                        onChange={(e) => {
                          setDepartureDate(e.target.value);
                          setFormError(null);
                        }}
                        required
                        className="w-full bg-transparent font-mono text-xs text-[#F5F3EE] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="trip-return-date"
                      className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
                    >
                      Return Date
                    </label>
                    <div
                      className={`mt-1 flex items-center gap-2 rounded-xl border bg-[#1B2436]/90 px-3 py-2 ${
                        isDateOrderInvalid
                          ? 'border-rose-500'
                          : 'border-white/12 focus-within:border-[#DFC486]'
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <input
                        id="trip-return-date"
                        type="date"
                        value={returnDate}
                        onChange={(e) => {
                          setReturnDate(e.target.value);
                          setFormError(null);
                        }}
                        required
                        aria-invalid={isDateOrderInvalid}
                        className="w-full bg-transparent font-mono text-xs text-[#F5F3EE] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Travelers & Daily Budget */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="trip-travelers"
                      className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
                    >
                      Travelers
                    </label>
                    <div
                      className={`mt-1 flex items-center gap-2 rounded-xl border bg-[#1B2436]/90 px-3 py-2 ${
                        isTravelersInvalid
                          ? 'border-rose-500'
                          : 'border-white/12 focus-within:border-[#DFC486]'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <input
                        id="trip-travelers"
                        type="number"
                        min="1"
                        step="1"
                        value={travelersInput}
                        onChange={(e) => setTravelersInput(e.target.value)}
                        required
                        className="w-full bg-transparent font-mono tabular-nums text-xs text-[#F5F3EE] focus:outline-none"
                      />
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {parsedTravelers === 1 ? 'traveller' : 'travellers'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="trip-daily-budget"
                        className="text-[11px] font-medium uppercase tracking-wider text-slate-400"
                      >
                        Daily Budget (₹)
                      </label>
                      <span className="font-mono tabular-nums text-[10px] text-[#DFC486]">
                        {parsedPaise !== null ? formatPaiseExact(parsedPaise) : 'Invalid'}
                      </span>
                    </div>
                    <div
                      className={`mt-1 flex items-center gap-2 rounded-xl border bg-[#1B2436]/90 px-3 py-2 ${
                        isBudgetNegative
                          ? 'border-rose-500'
                          : 'border-white/12 focus-within:border-[#DFC486]'
                      }`}
                    >
                      <Wallet className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="text-xs font-medium text-slate-400">₹</span>
                      <input
                        id="trip-daily-budget"
                        type="number"
                        step="0.01"
                        min="0"
                        value={dailyBudgetRupees}
                        onChange={(e) => setDailyBudgetRupees(e.target.value)}
                        placeholder="600.00"
                        required
                        className="w-full bg-transparent font-mono tabular-nums text-xs text-[#F5F3EE] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Trip Duration & Total Trip Budget Calculation */}
                {!isDateOrderInvalid && tripDays > 0 && totalBudgetPaise !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0E1420]/70 px-3.5 py-2 text-xs">
                    <span className="text-slate-300 tabular-nums">
                      Duration:{' '}
                      <strong className="text-[#F5F3EE]">
                        {tripDays} {tripDays === 1 ? 'day' : 'days'}
                      </strong>
                    </span>
                    <span className="font-mono tabular-nums text-[#DFC486]">
                      Total Trip Budget: {formatPaiseToINR(totalBudgetPaise)} (
                      {formatPaiseExact(totalBudgetPaise)})
                    </span>
                  </div>
                )}

                {isDateOrderInvalid && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                    <span>End date cannot be earlier than start date.</span>
                  </div>
                )}

                {formError && !isDateOrderInvalid && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                {successNotice && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3 py-2 text-xs text-emerald-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>{successNotice}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || isDateOrderInvalid}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#DFC486] px-5 py-3 text-sm font-semibold text-[#111722] hover:bg-[#e8d199] disabled:opacity-60 transition-colors"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {submitting
                    ? 'Saving Trip...'
                    : !authUser
                    ? 'Sign In & Generate Trip'
                    : formMode === 'edit'
                    ? 'Save Trip Changes'
                    : 'Generate Trip'}
                </button>

                <p className="text-center text-[11px] text-slate-400">
                  Free to plan · 1 Rupee = 100 Paise exact integer storage.
                </p>
              </form>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
