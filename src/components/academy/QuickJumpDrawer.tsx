import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Compass,
  CornerDownLeft,
  Layers,
  Search,
  Sigma,
  X
} from 'lucide-react';
import type { QuickJumpItem } from '../../types/training';

interface QuickJumpDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: QuickJumpItem[];
  onSelect: (item: QuickJumpItem) => void;
}

const KIND_META = {
  track: { label: 'Track', icon: Compass, className: 'border-violet-800/70 bg-violet-950/40 text-violet-300' },
  lesson: { label: 'Lesson', icon: BookOpen, className: 'border-cyan-800/70 bg-cyan-950/40 text-cyan-300' },
  factor: { label: 'Factor', icon: Sigma, className: 'border-amber-800/70 bg-amber-950/40 text-amber-300' },
  scenario: { label: 'Scenario', icon: Layers, className: 'border-emerald-800/70 bg-emerald-950/40 text-emerald-300' }
} as const;

export const QuickJumpDrawer: React.FC<QuickJumpDrawerProps> = ({ isOpen, onClose, items, onSelect }) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(item =>
      `${item.title} ${item.subtitle} ${item.kind}`.toLowerCase().includes(needle)
    );
  }, [items, query]);

  if (!isOpen || typeof document === 'undefined') return null;

  const choose = (item: QuickJumpItem | undefined) => {
    if (!item) return;
    onSelect(item);
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex(prev => Math.min(filtered.length - 1, prev + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex(prev => Math.max(0, prev - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(filtered[activeIndex]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-start justify-center px-4 pt-[10vh]">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Academy quick jump"
        className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-700 bg-[#09090b] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-zinc-800 bg-[#050505] px-3 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-cyan-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Jump to a lesson, factor, track or scenario..."
            className="w-full bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none font-mono"
          />
          <kbd className="hidden shrink-0 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[9px] font-mono text-zinc-400 sm:block">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-white xl:hidden"
            aria-label="Close quick jump"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto custom-scrollbar p-1.5">
          {filtered.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-zinc-400 font-sans">No matches for “{query}”.</p>
              <p className="mt-1 text-[10px] font-mono text-zinc-600">
                Try “PERT”, “SLEF”, “DPDPA” or “ROSI”.
              </p>
            </div>
          ) : (
            filtered.map((item, index) => {
              const meta = KIND_META[item.kind];
              const Icon = meta.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(item)}
                  className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    index === activeIndex ? 'bg-cyan-950/40 ring-1 ring-cyan-800/70' : 'hover:bg-zinc-900'
                  }`}
                >
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${meta.className}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-semibold text-zinc-100 font-sans">
                      {item.title}
                    </span>
                    <span className="block truncate text-[10px] text-zinc-500 font-mono">{item.subtitle}</span>
                  </span>
                  <span className="shrink-0 text-[8.5px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                    {meta.label}
                  </span>
                  {index === activeIndex && <CornerDownLeft className="h-3 w-3 shrink-0 text-cyan-400" />}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-800 bg-[#050505] px-3 py-2 text-[9px] font-mono text-zinc-500">
          <span>{filtered.length} destinations</span>
          <span className="hidden sm:inline">↑↓ navigate · ↵ open · esc close</span>
        </div>
      </div>
    </div>,
    document.body
  );
};