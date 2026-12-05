import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import type { AcademyProgressApi } from '../../hooks/useAcademyProgress';

interface LessonSectionProps {
  id: string;
  index: number;
  title: string;
  summary: string;
  progress: AcademyProgressApi;
  children: React.ReactNode;
}

/**
 * Shared lesson chrome: numbered header, completion toggle and scroll anchor.
 * Each track stacks a few of these so progress is granular without a wizard.
 */
export const LessonSection: React.FC<LessonSectionProps> = ({
  id,
  index,
  title,
  summary,
  progress,
  children
}) => {
  const done = progress.isComplete(id);

  return (
    <section
      id={`lesson-${id}`}
      className="scroll-mt-4 overflow-hidden rounded-2xl border border-zinc-800 bg-[#09090b]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-800/80 bg-[#070709] px-4 py-3.5">
        <div className="min-w-0">
          <div className="text-[9px] font-mono font-bold uppercase tracking-[0.22em] text-cyan-500/80">
            Lesson {String(index).padStart(2, '0')}
          </div>
          <h2 className="mt-1 text-base lg:text-lg font-bold font-display text-white">{title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400 font-sans">{summary}</p>
        </div>
        <button
          type="button"
          onClick={() => (done ? progress.uncomplete(id) : progress.complete(id))}
          aria-pressed={done}
          className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider transition-colors ${
            done
              ? 'border-emerald-800/70 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-950/60'
              : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-cyan-700 hover:text-cyan-300'
          }`}
        >
          {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
          {done ? 'Completed' : 'Mark complete'}
        </button>
      </div>
      <div className="space-y-4 p-4 lg:p-5">{children}</div>
    </section>
  );
};