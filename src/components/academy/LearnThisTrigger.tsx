import React, { useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { MicroLessonDrawer } from './MicroLessonDrawer';
import type { MicroLessonKey } from '../../types/training';

interface LearnThisTriggerProps {
  lessonKey: MicroLessonKey;
  onOpenGlossary?: (term?: string) => void;
  label?: string;
  className?: string;
}

/**
 * Drop-in "Learn this" affordance used beside factor editors and taxonomy nodes.
 * It owns its drawer so callers do not need to manage extra state.
 */
export const LearnThisTrigger: React.FC<LearnThisTriggerProps> = ({
  lessonKey,
  onOpenGlossary,
  label = 'Learn',
  className = ''
}) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={event => {
          event.stopPropagation();
          setOpen(true);
        }}
        title={`Micro-lesson: ${lessonKey}`}
        className={`inline-flex items-center gap-1 rounded-md border border-cyan-800/70 bg-cyan-950/30 px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider text-cyan-300 transition-colors hover:border-cyan-600 hover:bg-cyan-950/60 hover:text-cyan-200 ${className}`}
      >
        <GraduationCap className="h-3 w-3" />
        {label}
      </button>
      {open && (
        <MicroLessonDrawer
          lessonKey={lessonKey}
          onClose={() => setOpen(false)}
          onOpenGlossary={onOpenGlossary}
        />
      )}
    </>
  );
};