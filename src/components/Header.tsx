import { Compass, LogIn, LogOut, Sparkles, UserCheck } from 'lucide-react';
import type { AuthUser, ViewTab } from '../types.ts';

interface HeaderProps {
  activeView: ViewTab;
  onSelectView: (view: ViewTab) => void;
  onOpenAiAssistant: () => void;
  authUser: AuthUser | null;
  onOpenAuthModal: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: ViewTab; label: string }> = [
  { id: 'trip-setup', label: 'Trip Setup' },
  { id: 'explore-places', label: 'Explore Places' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'budget-summary', label: 'Budget Summary' },
];

export function Header({
  activeView,
  onSelectView,
  onOpenAiAssistant,
  authUser,
  onOpenAuthModal,
  onLogout,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#111722]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Zone 1: Brand mark matching WanderAI */}
        <button
          type="button"
          onClick={() => onSelectView('trip-setup')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DFC486]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DFC486]/45 bg-[#DFC486]/10 text-[#DFC486]">
            <Compass className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-editorial text-lg font-semibold tracking-tight text-[#F5F3EE]">
            Wander<span className="text-[#DFC486]">AI</span>
          </span>
        </button>

        {/* Zone 2: Navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-1.5 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`rounded-full px-4 py-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DFC486] ${
                  isActive
                    ? 'bg-white/10 text-[#DFC486] font-medium'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Account Controls & Primary Trip Helper CTA */}
        <div className="flex items-center gap-2 shrink-0">
          {authUser ? (
            <div className="flex items-center gap-2">
              <span
                title={authUser.email}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#161F30] px-3 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#DFC486]" aria-hidden="true" />
                <span className="max-w-[120px] truncate">{authUser.name}</span>
              </span>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#161F30] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#DFC486]/50 hover:text-[#DFC486] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DFC486]/45 bg-[#161F30] px-3.5 py-2 text-xs font-semibold text-[#DFC486] hover:bg-[#1E293D] transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAiAssistant}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#DFC486] px-4 py-2 text-xs font-semibold text-[#111722] whitespace-nowrap shrink-0 hover:bg-[#e8d199] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DFC486]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            AI Trip Helper
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-2 overflow-x-auto border-t border-white/10 px-4 py-2 text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`rounded-full px-3 py-1 whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-white/10 text-[#DFC486]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
