import React from 'react';
import { Sun, Moon, Presentation } from 'lucide-react';
import { useTheme, ThemeMode } from '../context/ThemeContext';

interface ThemeToggleProps {
  compact?: boolean;
  className?: string;
}

const THEMES: { mode: ThemeMode; icon: typeof Moon; label: string; badge: string; badgeClass: string }[] = [
  { mode: 'deep-space', icon: Moon, label: 'Deep Space', badge: 'Dark', badgeClass: 'bg-zinc-800 text-cyan-400 border-zinc-700' },
  { mode: 'report-light', icon: Sun, label: 'Report Light', badge: 'Light / PDF', badgeClass: 'bg-amber-100 text-amber-900 border-amber-300' },
  { mode: 'boardroom', icon: Presentation, label: 'Boardroom', badge: 'Exec', badgeClass: 'bg-amber-900 text-amber-200 border-amber-700' },
];

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact = false, className = '' }) => {
  const { theme, setTheme } = useTheme();

  const currentIdx = THEMES.findIndex(t => t.mode === theme);
  const nextIdx = (currentIdx + 1) % THEMES.length;
  const next = THEMES[nextIdx];
  const cur = THEMES[currentIdx];

  return (
    <button
      onClick={() => setTheme(next.mode)}
      type="button"
      className={`group relative flex items-center space-x-1.5 px-2.5 py-1 rounded-lg transition-all duration-200 border text-xs font-mono font-bold uppercase tracking-wider ${
        theme === 'report-light'
          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300 shadow-sm'
          : theme === 'boardroom'
          ? 'bg-amber-950 hover:bg-amber-900 text-amber-200 border-amber-800 shadow-sm'
          : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border-zinc-700 shadow-sm'
      } ${className}`}
      title={`${cur.label} — click for ${next.label}`}
      aria-label="Toggle visual theme"
    >
      <cur.icon className={`w-3.5 h-3.5 transition-transform group-hover:rotate-12 duration-200 ${
        theme === 'report-light' ? 'text-amber-600' :
        theme === 'boardroom' ? 'text-amber-400' :
        'text-cyan-400'
      }`} />

      {!compact ? (
        <div className="flex items-center space-x-1.5">
          <span className="hidden sm:inline">{cur.label}</span>
          <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold border leading-none uppercase tracking-tight ${cur.badgeClass}`}>
            {cur.badge}
          </span>
        </div>
      ) : (
        <span className="sr-only">
          {cur.label} Mode — next: {next.label}
        </span>
      )}

      {/* Cycle indicator arrow */}
      {!compact && (
        <span className="text-[9px] text-zinc-500 opacity-0 group-hover:opacity-100 transition-opacity ml-0.5">
          →{next.badge}
        </span>
      )}
    </button>
  );
};
