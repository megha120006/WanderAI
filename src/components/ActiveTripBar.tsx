import { Pencil } from 'lucide-react';
import type { Trip } from '../types.ts';
import {
  countDaysInclusive,
  formatDisplayDate,
  formatPaiseExact,
  formatPaiseToINR,
} from '../utils/format.ts';

interface ActiveTripBarProps {
  trips: Trip[];
  activeTrip: Trip | null;
  onSelectTrip: (tripId: string) => void;
  onEditActiveTrip: () => void;
}

export function ActiveTripBar({
  trips,
  activeTrip,
  onSelectTrip,
  onEditActiveTrip,
}: ActiveTripBarProps) {
  const days = activeTrip
    ? countDaysInclusive(activeTrip.departure_date, activeTrip.return_date)
    : 0;

  return (
    <div className="border-b border-white/10 bg-[#0E1420]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-slate-300 whitespace-nowrap">Active Trip</span>
            {trips.length > 0 ? (
              <select
                value={activeTrip ? activeTrip.trip_id : ''}
                onChange={(e) => onSelectTrip(e.target.value)}
                aria-label="Select active trip"
                className="max-w-[300px] truncate rounded-lg border border-white/15 bg-[#161F30] px-2.5 py-1 text-xs font-medium text-[#F5F3EE] focus:border-[#DFC486] focus:outline-none"
              >
                {trips.map((t) => (
                  <option key={t.trip_id} value={t.trip_id}>
                    {t.origin} → {t.destination} ({t.owner_name})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs text-slate-400">No active trip yet</span>
            )}
          </label>

          {activeTrip && (
            <button
              type="button"
              onClick={onEditActiveTrip}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#161F30] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-[#DFC486]/50 hover:text-[#DFC486] transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="h-3 w-3" aria-hidden="true" />
              Edit Trip
            </button>
          )}
        </div>

        {activeTrip && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-slate-300">
              {activeTrip.owner_name}{' '}
              <span className="font-mono text-slate-500">({activeTrip.owner_id})</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#DFC486]">
              {activeTrip.origin} → {activeTrip.destination}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-300">
              {formatDisplayDate(activeTrip.departure_date)} – {formatDisplayDate(activeTrip.return_date)} ({days}d)
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-slate-300">
              {activeTrip.travelers} {activeTrip.travelers === 1 ? 'traveler' : 'travelers'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-medium text-[#F5F3EE]">
              {formatPaiseToINR(activeTrip.daily_budget_paise)}/day · Total{' '}
              {formatPaiseToINR(activeTrip.total_budget_paise)} ({formatPaiseExact(activeTrip.total_budget_paise)})
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
