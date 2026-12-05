import { useCallback, useEffect, useMemo, useState } from 'react';
import { ACADEMY_LESSONS } from '../data/academyContent';
import type { AcademyTrackId } from '../types/training';

const STORAGE_KEY = 'quantrisk.academy.progress.v1';

type CompletionMap = Record<string, string>;

function readProgress(): CompletionMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { lessons?: unknown };
    const lessons = parsed?.lessons;
    if (!lessons || typeof lessons !== 'object') return {};
    const cleaned: CompletionMap = {};
    for (const [id, value] of Object.entries(lessons as Record<string, unknown>)) {
      if (typeof value === 'string') cleaned[id] = value;
    }
    return cleaned;
  } catch {
    return {};
  }
}

export interface TrackProgress {
  completed: number;
  total: number;
  pct: number;
}

export interface AcademyProgressApi {
  isComplete: (lessonId: string) => boolean;
  complete: (lessonId: string) => void;
  uncomplete: (lessonId: string) => void;
  completedCount: number;
  totalCount: number;
  overallPct: number;
  trackStats: (trackId: AcademyTrackId) => TrackProgress;
  reset: () => void;
}

export function useAcademyProgress(): AcademyProgressApi {
  const [completed, setCompleted] = useState<CompletionMap>(() => readProgress());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, lessons: completed }));
    } catch {
      // Storage can be blocked in private or hardened environments; progress simply resets.
    }
  }, [completed]);

  const complete = useCallback((lessonId: string) => {
    setCompleted(prev => (prev[lessonId] ? prev : { ...prev, [lessonId]: new Date().toISOString() }));
  }, []);

  const uncomplete = useCallback((lessonId: string) => {
    setCompleted(prev => {
      if (!prev[lessonId]) return prev;
      const next = { ...prev };
      delete next[lessonId];
      return next;
    });
  }, []);

  const isComplete = useCallback((lessonId: string) => Boolean(completed[lessonId]), [completed]);

  const completedCount = useMemo(
    () => ACADEMY_LESSONS.filter(lesson => Boolean(completed[lesson.id])).length,
    [completed]
  );

  const totalCount = ACADEMY_LESSONS.length;
  const overallPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const trackStats = useCallback(
    (trackId: AcademyTrackId): TrackProgress => {
      const trackLessons = ACADEMY_LESSONS.filter(lesson => lesson.trackId === trackId);
      const done = trackLessons.filter(lesson => Boolean(completed[lesson.id])).length;
      return {
        completed: done,
        total: trackLessons.length,
        pct: trackLessons.length > 0 ? Math.round((done / trackLessons.length) * 100) : 0
      };
    },
    [completed]
  );

  const reset = useCallback(() => {
    setCompleted({});
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  return {
    isComplete,
    complete,
    uncomplete,
    completedCount,
    totalCount,
    overallPct,
    trackStats,
    reset
  };
}