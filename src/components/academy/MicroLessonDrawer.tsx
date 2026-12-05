import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  GraduationCap,
  Lightbulb,
  Sigma,
  X
} from 'lucide-react';
import { MICRO_LESSONS } from '../../data/academyContent';
import type { MicroLessonKey } from '../../types/training';

interface MicroLessonDrawerProps {
  lessonKey: MicroLessonKey | null;
  onClose: () => void;
  onOpenGlossary?: (term?: string) => void;
  onOpenLab?: () => void;
}

/**
 * Short, factor-level lesson. Rendered through a portal so it behaves as a
 * viewport drawer even when opened from inside Risk Studio panels.
 */
export const MicroLessonDrawer: React.FC<MicroLessonDrawerProps> = ({
  lessonKey,
  onClose,
  onOpenGlossary,
  onOpenLab
}) => {
  const lesson = lessonKey ? MICRO_LESSONS[lessonKey] : null;

  useEffect(() => {
    if (!lessonKey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lessonKey, onClose]);

  if (!lesson || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100]">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Micro-lesson: ${lesson.title}`}
        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-zinc-800 bg-[#09090b] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 bg-[#070709] px-4 py-3.5">
          <div className="flex items-start gap-2.5">
            <div className="rounded-lg border border-cyan-800 bg-cyan-950 p-2 text-cyan-400">
              <GraduationCap className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[9px] font-mono font-bold uppercase tracking-[0.22em] text-cyan-500">
                Micro-lesson
              </div>
              <h2 className="mt-0.5 text-sm font-bold font-display text-white">{lesson.title}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase text-cyan-300">
                  {lesson.short}
                </span>
                {lesson.unitHint && (
                  <span className="text-[9.5px] font-mono text-zinc-500">{lesson.unitHint}</span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-white"
            aria-label="Close micro-lesson"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto custom-scrollbar p-4">
          <div className="rounded-xl border border-cyan-900/70 bg-cyan-950/20 p-3">
            <div className="flex items-start gap-2">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <p className="text-[12px] leading-relaxed text-cyan-100/90 font-sans">{lesson.oneLiner}</p>
            </div>
          </div>

          {lesson.formula && (
            <div className="rounded-xl border border-zinc-800 bg-[#050505] p-3">
              <div className="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-zinc-500">
                <Sigma className="h-3 w-3 text-cyan-400" /> Formula
              </div>
              <code className="mt-1.5 block font-mono text-[12px] text-emerald-300">{lesson.formula}</code>
            </div>
          )}

          <div>
            <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-zinc-500">
              Why it matters
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-zinc-300 font-sans">{lesson.whyItMatters}</p>
          </div>

          <div>
            <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-zinc-500">
              How to calibrate
            </div>
            <ul className="mt-1.5 space-y-1.5">
              {lesson.calibrate.map((item, index) => (
                <li key={index} className="flex items-start gap-2 text-[11px] leading-relaxed text-zinc-300 font-sans">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-emerald-800/70 bg-emerald-950/40 text-[8px] font-mono font-bold text-emerald-300">
                    {index + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-amber-900/60 bg-amber-950/15 p-3">
            <div className="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-amber-400">
              <AlertTriangle className="h-3 w-3" /> Common traps
            </div>
            <ul className="mt-1.5 space-y-1.5">
              {lesson.pitfalls.map((item, index) => (
                <li key={index} className="flex items-start gap-2 text-[11px] leading-relaxed text-amber-100/80 font-sans">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 bg-[#070709] p-3">
          {onOpenGlossary && lesson.glossaryTerm && (
            <button
              type="button"
              onClick={() => {
                onOpenGlossary(lesson.glossaryTerm);
                onClose();
              }}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-[10px] font-mono font-bold uppercase text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5 text-amber-400" /> Lexicon
            </button>
          )}
          {onOpenLab && (
            <button
              type="button"
              onClick={() => {
                onOpenLab();
                onClose();
              }}
              className="ml-auto flex items-center gap-1.5 rounded-lg border border-cyan-800 bg-cyan-950/40 px-2.5 py-2 text-[10px] font-mono font-bold uppercase text-cyan-300 hover:bg-cyan-900/60"
            >
              Open lab <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
};