import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Cpu,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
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
import {
  countDaysInclusive,
  formatDisplayDate,
  formatMinutes,
  formatPaiseExact,
  formatPaiseToINR,
  getDateForTripDay,
  paiseToRupeesInputString,
  parseRupeesStringToPaise,
  parseTimeToMinutes,
} from '../utils/format.ts';

interface ItineraryViewProps {
  activeTrip: Trip | null;
  places: CuratedPlace[];
  items: ItineraryItem[];
  loading: boolean;
  onAddCustomActivity: (payload: {
    title: string;
    category: CategoryTag;
    day: number;
    start_time: string;
    end_time: string;
    cost_paise: number;
    notes?: string;
  }) => Promise<void>;
  onUpdateItem: (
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
  ) => Promise<void>;
  onMoveItem: (
    itemId: string,
    payload: { direction?: 'up' | 'down'; targetDay?: number }
  ) => Promise<void>;
  onRemoveItem: (itemId: string) => Promise<void>;
  onApplySuggestedPlan: (
    day: number,
    slots: Array<{ place_id: string; start_time: string; end_time: string }>,
    mode: 'replace' | 'append'
  ) => Promise<void>;
  onNavigate: (view: ViewTab) => void;
}

const CATEGORIES: CategoryTag[] = ['Culture', 'Food', 'Nature', 'Budget/Free'];

export function ItineraryView({
  activeTrip,
  places,
  items,
  loading,
  onAddCustomActivity,
  onUpdateItem,
  onMoveItem,
  onRemoveItem,
  onApplySuggestedPlan,
  onNavigate,
}: ItineraryViewProps) {
  const [selectedDay, setSelectedDay] = useState<number | 'all'>(1);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add custom activity form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<CategoryTag>('Culture');
  const [newStartTime, setNewStartTime] = useState('10:00');
  const [newEndTime, setNewEndTime] = useState('11:30');
  const [newCostRupees, setNewCostRupees] = useState('0');
  const [newNotes, setNewNotes] = useState('');
  const [addingActivity, setAddingActivity] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<CategoryTag>('Culture');
  const [editDay, setEditDay] = useState<number>(1);
  const [editStartTime, setEditStartTime] = useState('09:00');
  const [editEndTime, setEditEndTime] = useState('10:00');
  const [editCostRupees, setEditCostRupees] = useState('0');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Trip Helper (Sample Suggestions) state
  const [aiPrefs, setAiPrefs] = useState<CategoryTag[]>(['Culture', 'Food']);
  const [aiResponse, setAiResponse] = useState<MockAiAssistantResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [applyingPlan, setApplyingPlan] = useState(false);

  const totalDays = activeTrip
    ? countDaysInclusive(activeTrip.departure_date, activeTrip.return_date)
    : 0;

  useEffect(() => {
    setSelectedDay(1);
    setEditingId(null);
    setShowAddForm(false);
    setAiResponse(null);
    setActionError(null);
  }, [activeTrip?.trip_id]);

  if (!activeTrip) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-white/10 bg-[#121926] p-10 text-center">
          <h1 className="font-editorial text-2xl font-semibold text-[#F5F3EE]">
            No Active Trip Selected
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Create a trip in Trip Setup before building your day-by-day itinerary.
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

  const targetDayForActions = selectedDay === 'all' ? 1 : selectedDay;
  const visibleDays =
    selectedDay === 'all'
      ? Array.from({ length: totalDays }, (_, i) => i + 1)
      : [selectedDay];

  function beginEdit(item: ItineraryItem) {
    setActionError(null);
    setEditingId(item.item_id);
    setEditTitle(item.title);
    setEditCategory(item.category);
    setEditDay(item.day);
    setEditStartTime(item.start_time);
    setEditEndTime(item.end_time);
    setEditCostRupees(paiseToRupeesInputString(item.cost_paise));
    setEditNotes(item.notes);
  }

  async function handleAddCustomActivity(e: FormEvent) {
    e.preventDefault();
    if (!activeTrip) return;
    setActionError(null);

    if (!newTitle.trim()) {
      setActionError('Activity title is required.');
      return;
    }
    const sMin = parseTimeToMinutes(newStartTime);
    const eMin = parseTimeToMinutes(newEndTime);
    if (sMin === null || eMin === null || eMin <= sMin) {
      setActionError('Activity end time must be after its start time.');
      return;
    }
    const costPaise = parseRupeesStringToPaise(newCostRupees);
    if (costPaise === null || costPaise < 0) {
      setActionError('Budget and activity cost cannot be negative.');
      return;
    }

    setAddingActivity(true);
    try {
      await onAddCustomActivity({
        title: newTitle.trim(),
        category: newCategory,
        day: targetDayForActions,
        start_time: newStartTime,
        end_time: newEndTime,
        cost_paise: costPaise,
        notes: newNotes.trim(),
      });
      setNewTitle('');
      setNewCostRupees('0');
      setNewNotes('');
      setShowAddForm(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add activity.');
    } finally {
      setAddingActivity(false);
    }
  }

  async function handleSaveEdit(itemId: string) {
    if (!activeTrip) return;
    setActionError(null);

    if (!editTitle.trim()) {
      setActionError('Activity title is required.');
      return;
    }
    const sMin = parseTimeToMinutes(editStartTime);
    const eMin = parseTimeToMinutes(editEndTime);
    if (sMin === null || eMin === null || eMin <= sMin) {
      setActionError('Activity end time must be after its start time.');
      return;
    }
    const costPaise = parseRupeesStringToPaise(editCostRupees);
    if (costPaise === null || costPaise < 0) {
      setActionError('Activity cost cannot be negative.');
      return;
    }

    setSavingEdit(true);
    try {
      await onUpdateItem(itemId, {
        title: editTitle.trim(),
        category: editCategory,
        day: editDay,
        start_time: editStartTime,
        end_time: editEndTime,
        cost_paise: costPaise,
        notes: editNotes.trim(),
      });
      setEditingId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update activity.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleRunSampleSuggestions() {
    if (!activeTrip) return;
    setAiLoading(true);
    setActionError(null);
    try {
      const res = await fetchMockAiAssistant(activeTrip.trip_id, aiPrefs, 420);
      setAiResponse(res);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to load sample suggestions.'
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleApplyDaySuggestion(mode: 'replace' | 'append') {
    if (!activeTrip || !aiResponse) return;
    const dayPlan = aiResponse.day_wise_itineraries.find(
      (d) => d.day === targetDayForActions
    );
    if (!dayPlan || dayPlan.slots.length === 0) return;

    setApplyingPlan(true);
    setActionError(null);
    try {
      await onApplySuggestedPlan(
        targetDayForActions,
        dayPlan.slots.map((s) => ({
          place_id: s.place.place_id,
          start_time: s.start_time,
          end_time: s.end_time,
        })),
        mode
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to apply day plan.');
    } finally {
      setApplyingPlan(false);
    }
  }

  function togglePref(pref: CategoryTag) {
    setAiPrefs((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref]
    );
  }

  const selectedDayAiPlan = aiResponse?.day_wise_itineraries.find(
    (d) => d.day === targetDayForActions
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#F5F3EE]">
            Itinerary —{' '}
            <span className="italic font-normal text-[#DFC486]">
              {activeTrip.destination}
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Selected places grouped by day and ordered by sequence. Move places between days, reorder sequence, or add and remove activities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setActionError(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#DFC486] px-4 py-2 text-xs font-semibold text-[#111722] hover:bg-[#e8d199] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {showAddForm
              ? 'Close Activity Form'
              : `Add Activity (Day ${targetDayForActions})`}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('explore-places')}
            className="rounded-full border border-white/15 bg-[#121926] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#1B2436] whitespace-nowrap shrink-0"
          >
            Explore Curated Places
          </button>
        </div>
      </div>

      {/* Day Tabs + All Days Grouped Option */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#121926] p-3">
        <button
          type="button"
          onClick={() => {
            setSelectedDay('all');
            setEditingId(null);
          }}
          className={`rounded-full px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            selectedDay === 'all'
              ? 'bg-[#DFC486] text-[#111722] font-semibold'
              : 'bg-[#1B2436] text-slate-300 hover:bg-[#243047]'
          }`}
        >
          All Days ({items.length})
        </button>

        {Array.from({ length: totalDays }, (_, i) => i + 1).map((dayNum) => {
          const count = items.filter((item) => item.day === dayNum).length;
          const isCurrent = selectedDay === dayNum;
          const dayDate = getDateForTripDay(activeTrip.departure_date, dayNum);

          return (
            <button
              key={dayNum}
              type="button"
              onClick={() => {
                setSelectedDay(dayNum);
                setEditingId(null);
              }}
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isCurrent
                  ? 'bg-[#DFC486] text-[#111722] font-semibold'
                  : 'bg-[#1B2436] text-slate-300 hover:bg-[#243047]'
              }`}
            >
              <span>Day {dayNum}</span>
              <span className={isCurrent ? 'text-[#111722]/75' : 'text-slate-400'}>
                {formatDisplayDate(dayDate)} · {count}
              </span>
            </button>
          );
        })}
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200"
        >
          {actionError}
        </div>
      )}

      {/* Add Custom Activity Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddCustomActivity}
          noValidate
          className="rounded-2xl border border-[#DFC486]/30 bg-[#151D2B] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-lg font-semibold text-[#F5F3EE]">
              Add Activity to Day {targetDayForActions}
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              aria-label="Close activity form"
              className="text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Activity Title
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Sunrise Chai & Walk"
                required
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0E1420] px-3 py-2 text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as CategoryTag)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0E1420] px-3 py-2 text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
              >
                {CATEGORIES.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Start – End Time
              </label>
              <div className="mt-1 flex items-center gap-1.5">
                <input
                  type="time"
                  value={newStartTime}
                  onChange={(e) => setNewStartTime(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/15 bg-[#0E1420] px-2 py-2 font-mono text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
                />
                <input
                  type="time"
                  value={newEndTime}
                  onChange={(e) => setNewEndTime(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/15 bg-[#0E1420] px-2 py-2 font-mono text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Cost (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newCostRupees}
                onChange={(e) => setNewCostRupees(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-white/15 bg-[#0E1420] px-3 py-2 font-mono tabular-nums text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Optional notes (e.g., carry student ID)"
              className="flex-1 min-w-[220px] rounded-xl border border-white/15 bg-[#0E1420] px-3 py-2 text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
            />
            <button
              type="submit"
              disabled={addingActivity}
              className="rounded-full bg-[#DFC486] px-5 py-2 text-xs font-semibold text-[#111722] hover:bg-[#e8d199] disabled:opacity-60"
            >
              {addingActivity ? 'Adding...' : 'Save Activity'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: Day-Grouped Activities List */}
        <div className="lg:col-span-7 space-y-6">
          {visibleDays.map((dayNum) => {
            const dayItems = items
              .filter((item) => item.day === dayNum)
              .sort(
                (a, b) =>
                  a.sequence - b.sequence || a.start_time.localeCompare(b.start_time)
              );

            const dayCostPaise = dayItems.reduce((sum, item) => sum + item.cost_paise, 0);
            const dayMinutes = dayItems.reduce((sum, item) => {
              const s = parseTimeToMinutes(item.start_time) ?? 0;
              const e = parseTimeToMinutes(item.end_time) ?? 0;
              return sum + Math.max(0, e - s);
            }, 0);
            const dayRemainingPaise = activeTrip.daily_budget_paise - dayCostPaise;

            return (
              <section
                key={dayNum}
                aria-labelledby={`day-heading-${dayNum}`}
                className="rounded-2xl border border-white/10 bg-[#121926] overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-4">
                  <div>
                    <h2
                      id={`day-heading-${dayNum}`}
                      className="font-editorial text-xl font-semibold text-[#F5F3EE]"
                    >
                      Day {dayNum} Schedule
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                      {formatDisplayDate(getDateForTripDay(activeTrip.departure_date, dayNum))} ·{' '}
                      {formatMinutes(dayMinutes)} · {formatPaiseToINR(dayCostPaise)} (
                      {formatPaiseExact(dayCostPaise)})
                    </p>
                  </div>

                  <div
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium font-mono tabular-nums ${
                      dayRemainingPaise < 0
                        ? 'border-rose-500/40 bg-rose-950/60 text-rose-300'
                        : 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                    }`}
                  >
                    {dayRemainingPaise < 0 ? (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Over by {formatPaiseToINR(Math.abs(dayRemainingPaise))}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {formatPaiseToINR(dayRemainingPaise)} left
                      </>
                    )}
                  </div>
                </div>

                {loading ? (
                  <div className="divide-y divide-white/10">
                    {Array.from({ length: 2 }).map((_, idx) => (
                      <div key={idx} className="px-6 py-4">
                        <div className="h-4 w-48 rounded bg-white/10" />
                        <div className="mt-2 h-3 w-32 rounded bg-white/5" />
                      </div>
                    ))}
                  </div>
                ) : dayItems.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm font-medium text-[#F5F3EE]">
                      No activities scheduled for Day {dayNum}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Add places from Explore Places or shift an activity here using its Day selector.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/10">
                    {dayItems.map((item, idx) => {
                      const isFirst = idx === 0;
                      const isLast = idx === dayItems.length - 1;
                      const isBusy = busyItemId === item.item_id;
                      const isEditing = editingId === item.item_id;

                      if (isEditing) {
                        return (
                          <div key={item.item_id} className="bg-[#161F30] px-6 py-4 space-y-3">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                placeholder="Activity title"
                                className="rounded-lg border border-white/15 bg-[#0E1420] px-3 py-1.5 text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
                              />
                              <div className="flex items-center gap-2">
                                <select
                                  value={editCategory}
                                  onChange={(e) =>
                                    setEditCategory(e.target.value as CategoryTag)
                                  }
                                  className="flex-1 rounded-lg border border-white/15 bg-[#0E1420] px-2.5 py-1.5 text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
                                >
                                  {CATEGORIES.map((tag) => (
                                    <option key={tag} value={tag}>
                                      {tag}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={editDay}
                                  onChange={(e) => setEditDay(Number(e.target.value))}
                                  className="rounded-lg border border-white/15 bg-[#0E1420] px-2.5 py-1.5 font-mono text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
                                >
                                  {Array.from({ length: totalDays }, (_, i) => i + 1).map(
                                    (d) => (
                                      <option key={d} value={d}>
                                        Day {d}
                                      </option>
                                    )
                                  )}
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="time"
                                  value={editStartTime}
                                  onChange={(e) => setEditStartTime(e.target.value)}
                                  className="w-full rounded-lg border border-white/15 bg-[#0E1420] px-2 py-1.5 font-mono text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
                                />
                                <span className="text-xs text-slate-400">–</span>
                                <input
                                  type="time"
                                  value={editEndTime}
                                  onChange={(e) => setEditEndTime(e.target.value)}
                                  className="w-full rounded-lg border border-white/15 bg-[#0E1420] px-2 py-1.5 font-mono text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
                                />
                              </div>

                              <div className="flex items-center rounded-lg border border-white/15 bg-[#0E1420] px-2.5 py-1.5">
                                <span className="text-xs text-slate-400 mr-1">₹</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={editCostRupees}
                                  onChange={(e) => setEditCostRupees(e.target.value)}
                                  className="w-full bg-transparent font-mono tabular-nums text-xs text-[#F5F3EE] focus:outline-none"
                                />
                              </div>

                              <input
                                type="text"
                                value={editNotes}
                                onChange={(e) => setEditNotes(e.target.value)}
                                placeholder="Notes"
                                className="rounded-lg border border-white/15 bg-[#0E1420] px-2.5 py-1.5 text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
                              />
                            </div>

                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-300 hover:bg-white/5"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingEdit}
                                onClick={() => handleSaveEdit(item.item_id)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#DFC486] px-3.5 py-1 text-xs font-semibold text-[#111722] hover:bg-[#e8d199]"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                {savingEdit ? 'Saving...' : 'Save'}
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={item.item_id}
                          className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-white/[0.03] transition-colors"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#DFC486]/35 bg-[#DFC486]/10 font-mono tabular-nums text-xs font-semibold text-[#DFC486]">
                              {item.sequence}
                            </span>
                            <div className="min-w-0">
                              <div className="font-medium text-[#F5F3EE] truncate">
                                {item.title}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                <span className="font-mono tabular-nums text-slate-300">
                                  {item.start_time}–{item.end_time}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{item.category}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-[#DFC486] font-medium">
                                  {item.cost_paise === 0
                                    ? '₹0.00 (Free)'
                                    : formatPaiseToINR(item.cost_paise)}{' '}
                                  ({formatPaiseExact(item.cost_paise)})
                                </span>
                              </div>
                              {item.notes && (
                                <p className="mt-1 text-xs text-slate-500">{item.notes}</p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => beginEdit(item)}
                              aria-label={`Edit ${item.title}`}
                              title="Edit activity"
                              className="rounded-lg border border-white/15 bg-[#1B2436] p-1.5 text-slate-300 hover:border-[#DFC486]/50 hover:text-[#DFC486] disabled:opacity-35"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              disabled={isFirst || isBusy}
                              onClick={async () => {
                                setBusyItemId(item.item_id);
                                setActionError(null);
                                try {
                                  await onMoveItem(item.item_id, { direction: 'up' });
                                } catch (err) {
                                  setActionError(
                                    err instanceof Error ? err.message : 'Failed to move activity up.'
                                  );
                                } finally {
                                  setBusyItemId(null);
                                }
                              }}
                              aria-label={`Move ${item.title} up`}
                              title="Move up"
                              className="rounded-lg border border-white/15 bg-[#1B2436] p-1.5 text-slate-300 hover:bg-[#243047] disabled:opacity-35"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            <button
                              type="button"
                              disabled={isLast || isBusy}
                              onClick={async () => {
                                setBusyItemId(item.item_id);
                                setActionError(null);
                                try {
                                  await onMoveItem(item.item_id, { direction: 'down' });
                                } catch (err) {
                                  setActionError(
                                    err instanceof Error ? err.message : 'Failed to move activity down.'
                                  );
                                } finally {
                                  setBusyItemId(null);
                                }
                              }}
                              aria-label={`Move ${item.title} down`}
                              title="Move down"
                              className="rounded-lg border border-white/15 bg-[#1B2436] p-1.5 text-slate-300 hover:bg-[#243047] disabled:opacity-35"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>

                            {/* Quick Move Between Days Selector */}
                            <select
                              value={item.day}
                              disabled={isBusy || totalDays <= 1}
                              aria-label={`Move ${item.title} to another day`}
                              onChange={async (e) => {
                                const newDay = Number(e.target.value);
                                if (newDay !== item.day) {
                                  setBusyItemId(item.item_id);
                                  setActionError(null);
                                  try {
                                    await onMoveItem(item.item_id, { targetDay: newDay });
                                  } catch (err) {
                                    setActionError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Failed to move activity to another day.'
                                    );
                                  } finally {
                                    setBusyItemId(null);
                                  }
                                }
                              }}
                              className="rounded-lg border border-white/15 bg-[#1B2436] px-2 py-1 font-mono text-xs text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none disabled:opacity-45"
                            >
                              {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => (
                                <option key={d} value={d}>
                                  Day {d}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyItemId(item.item_id);
                                setActionError(null);
                                try {
                                  await onRemoveItem(item.item_id);
                                } catch (err) {
                                  setActionError(
                                    err instanceof Error ? err.message : 'Failed to remove activity.'
                                  );
                                } finally {
                                  setBusyItemId(null);
                                }
                              }}
                              aria-label={`Delete ${item.title}`}
                              title="Remove activity"
                              className="rounded-lg border border-white/15 bg-[#1B2436] p-1.5 text-slate-400 hover:border-rose-500/40 hover:bg-rose-950/60 hover:text-rose-300 disabled:opacity-35"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Right: Rule-Based Day Planner (Sample Suggestions) */}
        <aside
          aria-labelledby="ai-suggest-heading"
          className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#151D2B] p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="ai-suggest-heading"
                className="font-editorial text-xl font-semibold text-[#F5F3EE]"
              >
                Trip Helper
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                AI-powered schedule from curated places constrained to{' '}
                <span className="font-mono font-medium text-[#DFC486]">
                  {formatPaiseToINR(activeTrip.daily_budget_paise)}
                </span>
                /day.
              </p>
            </div>
            {aiResponse ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                  aiResponse.is_mock
                    ? 'border-amber-500/40 bg-amber-950/60 text-amber-300'
                    : 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                }`}
              >
                {aiResponse.is_mock ? (
                  <Cpu className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                )}
                {aiResponse.label}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#DFC486]/40 bg-[#DFC486]/10 px-2.5 py-1 text-[11px] font-semibold text-[#DFC486] whitespace-nowrap shrink-0">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Gemini AI Helper
              </span>
            )}
          </div>

          <div>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Preferences
            </span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CATEGORIES.map((pref) => {
                const selected = aiPrefs.includes(pref);
                return (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => togglePref(pref)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-[#DFC486] text-[#111722] font-semibold'
                        : 'border border-white/15 bg-[#1B2436] text-slate-300 hover:text-white'
                    }`}
                  >
                    {pref}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={aiLoading}
            onClick={handleRunSampleSuggestions}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#DFC486] px-5 py-3 text-sm font-semibold text-[#111722] hover:bg-[#e8d199] disabled:opacity-60 transition-colors"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {aiLoading
              ? 'Generating Plan...'
              : `Suggest Day ${targetDayForActions} Plan`}
          </button>

          {aiResponse && selectedDayAiPlan && (
            <div className="space-y-4 border-t border-white/10 pt-4">
              <div
                className={`rounded-xl border px-3 py-2 text-[11px] space-y-1 ${
                  aiResponse.is_mock
                    ? 'border-amber-500/30 bg-amber-950/35 text-amber-200'
                    : 'border-emerald-500/30 bg-emerald-950/35 text-emerald-200'
                }`}
              >
                <div>
                  <strong className="font-semibold">{aiResponse.label}:</strong>{' '}
                  {aiResponse.disclaimer}
                </div>
                {aiResponse.fallback_suggestion && (
                  <div className="text-amber-100">{aiResponse.fallback_suggestion}</div>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-300 font-mono tabular-nums">
                <span>Day {targetDayForActions} Proposal</span>
                <span className="text-[#DFC486]">
                  {formatPaiseToINR(selectedDayAiPlan.total_cost_paise)} ·{' '}
                  {formatMinutes(selectedDayAiPlan.total_minutes)}
                </span>
              </div>

              {selectedDayAiPlan.slots.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-[#0E1420] px-3.5 py-2.5 text-xs text-slate-300">
                  {selectedDayAiPlan.fallback_note ||
                    'No curated places fit inside the current daily budget. Try adding a free walking stop or adjusting your daily cap.'}
                </p>
              ) : (
                <>
                  <ol className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0E1420]">
                    {selectedDayAiPlan.slots.map((slot, idx) => (
                      <li
                        key={slot.place.place_id}
                        className="px-3.5 py-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium text-[#F5F3EE] truncate">
                              {idx + 1}. {slot.place.place_name}
                            </div>
                            <div className="text-slate-400 font-mono tabular-nums">
                              {slot.start_time}–{slot.end_time} · {slot.place.interest || slot.place.category}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0 text-[#DFC486]">
                            {slot.place.estimated_cost_paise === 0
                              ? '₹0.00'
                              : formatPaiseToINR(slot.place.estimated_cost_paise)}
                          </div>
                        </div>
                        {slot.tip && (
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            {slot.tip}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      disabled={applyingPlan}
                      onClick={() => handleApplyDaySuggestion('replace')}
                      className="flex-1 rounded-full bg-[#DFC486] px-4 py-2 text-xs font-semibold text-[#111722] hover:bg-[#e8d199] disabled:opacity-60"
                    >
                      {applyingPlan ? 'Applying...' : `Replace Day ${targetDayForActions}`}
                    </button>
                    <button
                      type="button"
                      disabled={applyingPlan}
                      onClick={() => handleApplyDaySuggestion('append')}
                      className="flex-1 rounded-full border border-white/15 bg-[#1B2436] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#243047] disabled:opacity-60"
                    >
                      Append to Day {targetDayForActions}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
