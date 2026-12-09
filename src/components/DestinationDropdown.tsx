import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

interface DestinationDropdownProps {
  id?: string;
  value: string;
  destinations: string[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onChange: (city: string) => void;
  placeholder?: string;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

export function DestinationDropdown({
  id = 'trip-destination',
  value,
  destinations,
  loading,
  error,
  onRetry,
  onChange,
  placeholder = 'Select destination city',
}: DestinationDropdownProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Defensive deduplication + alphabetical sort (server also returns sorted unique list)
  const normalizedCities = useMemo(() => {
    const map = new Map<string, string>();
    for (const raw of destinations) {
      const cleaned = raw.trim().replace(/\s+/g, ' ');
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!map.has(key)) {
        map.set(key, cleaned);
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, 'en', { sensitivity: 'base' })
    );
  }, [destinations]);

  const filteredCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return normalizedCities;
    return normalizedCities.filter((city) => city.toLowerCase().includes(q));
  }, [normalizedCities, searchQuery]);

  const updateMenuPosition = useCallback(() => {
    const anchorEl = containerRef.current;
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;
    const spaceBelow = viewportHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
    const availableHeight = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(180, Math.min(300, availableHeight));
    const width = Math.min(rect.width, viewportWidth - 16);
    const left = Math.max(8, Math.min(rect.left, viewportWidth - width - 8));

    setCoords({
      top: openUpward ? rect.top - 6 : rect.bottom + 6,
      left,
      width,
      maxHeight,
      openUpward,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();

    const focusTimer = window.setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 10);

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function handleViewportChange() {
      updateMenuPosition();
    }

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) {
      setSearchQuery('');
      setHighlightedIndex(-1);
    } else if (filteredCities.length > 0) {
      const selectedIdx = filteredCities.findIndex(
        (c) => c.toLowerCase() === value.trim().toLowerCase()
      );
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
    } else {
      setHighlightedIndex(-1);
    }
  }, [open, filteredCities, value]);

  function selectCity(city: string) {
    onChange(city);
    setOpen(false);
    setSearchQuery('');
    triggerRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredCities.length === 0) return;
      setHighlightedIndex((prev) =>
        prev < filteredCities.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredCities.length === 0) return;
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : filteredCities.length - 1
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredCities.length) {
        selectCity(filteredCities[highlightedIndex]);
      } else if (filteredCities.length === 1) {
        selectCity(filteredCities[0]);
      }
    }
  }

  const displayValue = value.trim();

  const dropdownMenu =
    open && coords
      ? createPortal(
          <div
            ref={menuRef}
            id="destination-listbox"
            role="listbox"
            aria-label="Available destination cities"
            onKeyDown={handleKeyDown}
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className="z-50 overflow-hidden rounded-xl border border-white/15 bg-[#111722] shadow-2xl ring-1 ring-black/40"
          >
            {/* Search Box inside Dropdown */}
            <div className="border-b border-white/10 bg-[#0E1420] p-2">
              <div className="flex items-center gap-2 rounded-lg border border-white/12 bg-[#1B2436] px-2.5 py-1.5 focus-within:border-[#DFC486]">
                <Search
                  className="h-3.5 w-3.5 shrink-0 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Type city name to filter..."
                  aria-label="Search destination city"
                  className="w-full bg-transparent text-xs text-[#F5F3EE] placeholder:text-slate-500 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear city search"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef.current?.focus();
                    }}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Dropdown Body: Loading, Error, Empty, or Alphabetical City List */}
            <div
              style={{ maxHeight: `${Math.max(140, coords.maxHeight - 52)}px` }}
              className="overflow-y-auto overscroll-contain p-1.5"
            >
              {loading ? (
                <div className="flex items-center justify-center gap-2 px-3 py-6 text-xs text-slate-300">
                  <Loader2
                    className="h-4 w-4 animate-spin text-[#DFC486]"
                    aria-hidden="true"
                  />
                  <span>Loading destinations...</span>
                </div>
              ) : error ? (
                <div role="alert" className="space-y-2.5 p-3 text-xs text-rose-200">
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
                      aria-hidden="true"
                    />
                    <span>{error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-950/60 px-3 py-1 text-[11px] font-medium text-rose-100 hover:bg-rose-900/70"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              ) : normalizedCities.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-slate-400">
                  No destinations are currently available in the database.
                </div>
              ) : filteredCities.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-slate-400">
                  No cities match &ldquo;{searchQuery.trim()}&rdquo;.
                </div>
              ) : (
                filteredCities.map((city, idx) => {
                  const isSelected =
                    displayValue.toLowerCase() === city.toLowerCase();
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <button
                      key={city}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => selectCity(city)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-[#DFC486]/20 text-[#DFC486] font-semibold'
                          : isHighlighted
                          ? 'bg-white/10 text-[#F5F3EE]'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <span>{city}</span>
                      {isSelected && (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 text-[#DFC486]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative">
      <div
        className={`mt-1 flex w-full items-center gap-2 rounded-xl border bg-[#1B2436]/90 px-3 py-2 transition-colors ${
          open
            ? 'border-[#DFC486]'
            : 'border-white/12 hover:border-white/25 focus-within:border-[#DFC486]'
        }`}
      >
        <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <input
          ref={triggerRef}
          id={id}
          type="text"
          readOnly
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls="destination-listbox"
          value={displayValue}
          placeholder={loading ? 'Loading destinations...' : placeholder}
          onClick={() => setOpen((prev) => !prev)}
          onKeyDown={handleKeyDown}
          required
          className="w-full cursor-pointer bg-transparent text-xs uppercase text-[#F5F3EE] placeholder:normal-case placeholder:text-slate-500 focus:outline-none"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle destination list"
          onClick={() => setOpen((prev) => !prev)}
          className="shrink-0 text-slate-400 hover:text-[#DFC486] transition-colors"
        >
          {loading ? (
            <Loader2
              className="h-3.5 w-3.5 animate-spin text-[#DFC486]"
              aria-hidden="true"
            />
          ) : (
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                open ? 'rotate-180 text-[#DFC486]' : ''
              }`}
              aria-hidden="true"
            />
          )}
        </button>
      </div>

      {dropdownMenu}
    </div>
  );
}
