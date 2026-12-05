import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  Compass,
  GraduationCap,
  RotateCcw,
  Route,
  Search,
  ShieldCheck,
  SlidersHorizontal
} from 'lucide-react';
import { useAcademyProgress } from '../../hooks/useAcademyProgress';
import {
  ACADEMY_LESSONS,
  ACADEMY_TRACKS,
  MICRO_LESSONS,
  TRACK_LESSONS
} from '../../data/academyContent';
import type {
  AcademyTrack,
  AcademyTrackId,
  MicroLessonKey,
  QuickJumpItem
} from '../../types/training';
import type { FairScenario, SimulationResult } from '../../types/fair';
import { QuickJumpDrawer } from './QuickJumpDrawer';
import { MicroLessonDrawer } from './MicroLessonDrawer';
import { FoundationsTrack } from './FoundationsTrack';
import { CalibrationLab } from './CalibrationLab';
import { ScenarioWalkthroughTrack } from './ScenarioWalkthroughTrack';
import { ControlsLab } from './ControlsLab';

interface AcademyHubProps {
  scenarios: FairScenario[];
  results: Record<string, SimulationResult>;
  activeScenario: FairScenario;
  activeResult: SimulationResult | null;
  onOpenScenario: (scenarioId: string) => void;
  onPromoteScenario: (scenario: FairScenario) => void;
  onOpenGlossary?: (term?: string) => void;
}

const TRACK_ICON: Record<AcademyTrackId, React.ComponentType<{ className?: string }>> = {
  foundations: Compass,
  calibration: SlidersHorizontal,
  scenarios: Route,
  controls: ShieldCheck
};

const ACCENT: Record<
  AcademyTrack['accent'],
  { text: string; border: string; bg: string; bar: string }
> = {
  cyan: {
    text: 'text-cyan-300',
    border: 'border-cyan-800/70',
    bg: 'bg-cyan-950/25',
    bar: 'bg-cyan-500'
  },
  amber: {
    text: 'text-amber-300',
    border: 'border-amber-800/70',
    bg: 'bg-amber-950/20',
    bar: 'bg-amber-500'
  },
  emerald: {
    text: 'text-emerald-300',
    border: 'border-emerald-800/70',
    bg: 'bg-emerald-950/20',
    bar: 'bg-emerald-500'
  },
  violet: {
    text: 'text-violet-300',
    border: 'border-violet-800/70',
    bg: 'bg-violet-950/20',
    bar: 'bg-violet-500'
  }
};

export const AcademyHub: React.FC<AcademyHubProps> = ({
  scenarios,
  results,
  activeScenario,
  activeResult,
  onOpenScenario,
  onPromoteScenario,
  onOpenGlossary
}) => {
  const progress = useAcademyProgress();
  const [activeTrack, setActiveTrack] = useState<AcademyTrackId>('foundations');
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [microKey, setMicroKey] = useState<MicroLessonKey | null>(null);
  const [pendingLesson, setPendingLesson] = useState<string | null>(null);

  const currentTrack = ACADEMY_TRACKS.find(track => track.id === activeTrack) || ACADEMY_TRACKS[0];
  const currentStats = progress.trackStats(activeTrack);

  const goToLesson = (trackId: AcademyTrackId, lessonId: string) => {
    setActiveTrack(trackId);
    setPendingLesson(lessonId);
  };

  useEffect(() => {
    if (!pendingLesson) return;
    const timer = window.setTimeout(() => {
      document.getElementById(`lesson-${pendingLesson}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
      setPendingLesson(null);
    }, 40);
    return () => window.clearTimeout(timer);
  }, [pendingLesson, activeTrack]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuickJumpOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const quickJumpItems = useMemo<QuickJumpItem[]>(() => {
    const trackItems: QuickJumpItem[] = ACADEMY_TRACKS.map(track => ({
      id: `track-${track.id}`,
      kind: 'track',
      title: `${track.index} · ${track.title}`,
      subtitle: track.tagline,
      trackId: track.id
    }));
    const lessonItems: QuickJumpItem[] = ACADEMY_LESSONS.map(lesson => ({
      id: `lesson-${lesson.id}`,
      kind: 'lesson',
      title: lesson.title,
      subtitle: lesson.summary,
      trackId: lesson.trackId,
      lessonId: lesson.id
    }));
    const factorItems: QuickJumpItem[] = Object.values(MICRO_LESSONS).map(lesson => ({
      id: `factor-${lesson.key}`,
      kind: 'factor',
      title: lesson.title,
      subtitle: `${lesson.short} · ${lesson.oneLiner}`,
      factorKey: lesson.key
    }));
    const scenarioItems: QuickJumpItem[] = scenarios.map(scenario => ({
      id: `scenario-${scenario.id}`,
      kind: 'scenario',
      title: scenario.name,
      subtitle: `${scenario.category} · ${scenario.asset}`,
      scenarioId: scenario.id
    }));
    return [...trackItems, ...lessonItems, ...factorItems, ...scenarioItems];
  }, [scenarios]);

  const handleJump = (item: QuickJumpItem) => {
    if (item.kind === 'track' && item.trackId) {
      setActiveTrack(item.trackId);
    } else if (item.kind === 'lesson' && item.trackId && item.lessonId) {
      goToLesson(item.trackId, item.lessonId);
    } else if (item.kind === 'factor' && item.factorKey) {
      setMicroKey(item.factorKey);
    } else if (item.kind === 'scenario' && item.scenarioId) {
      onOpenScenario(item.scenarioId);
    }
  };

  const nextTrack = ACADEMY_TRACKS[ACADEMY_TRACKS.findIndex(track => track.id === activeTrack) + 1];

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#050505]">
      <header className="border-b border-zinc-800 bg-[#070709] px-4 py-3.5 lg:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="rounded-xl border border-cyan-800 bg-cyan-950 p-2.5 text-cyan-400">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-mono font-bold uppercase tracking-[0.24em] text-cyan-500">
                QuantRisk Academy
              </div>
              <h1 className="text-lg font-black font-display text-white lg:text-xl">FAIR Academy</h1>
              <p className="mt-0.5 max-w-xl text-[10.5px] leading-relaxed text-zinc-400 font-sans">
                Learn the ontology, calibrate the math, stress a control program, then promote it into
                Risk Studio. Progress is stored in this browser only.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[150px]">
              <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider">
                <span className="text-zinc-500">Overall</span>
                <span className="font-bold text-cyan-300">
                  {progress.completedCount}/{progress.totalCount} · {progress.overallPct}%
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-cyan-500 transition-all"
                  style={{ width: `${progress.overallPct}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setQuickJumpOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-2 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-300 transition-colors hover:border-cyan-700 hover:text-cyan-300"
            >
              <Search className="h-3.5 w-3.5 text-cyan-400" />
              Quick jump
              <kbd className="rounded border border-zinc-700 bg-zinc-950 px-1 py-0.5 text-[8.5px] text-zinc-400">
                ⌘K
              </kbd>
            </button>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <aside className="max-h-[42vh] w-full shrink-0 overflow-y-auto custom-scrollbar border-b border-zinc-800 bg-[#070709] p-3 lg:max-h-none lg:w-64 lg:border-b-0 lg:border-r">
          <div className="px-1 pb-1.5 text-[9px] font-mono font-bold uppercase tracking-[0.2em] text-zinc-500">
            Tracks
          </div>

          <div className="space-y-1">
            {ACADEMY_TRACKS.map(track => {
              const stats = progress.trackStats(track.id);
              const accent = ACCENT[track.accent];
              const Icon = TRACK_ICON[track.id];
              const isActive = activeTrack === track.id;
              return (
                <div key={track.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTrack(track.id)}
                    className={`flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? `${accent.border} ${accent.bg}`
                        : 'border-transparent hover:border-zinc-800 hover:bg-zinc-900/60'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                        isActive ? `${accent.border} ${accent.bg}` : 'border-zinc-800 bg-zinc-900'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${isActive ? accent.text : 'text-zinc-500'}`} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-1">
                        <span
                          className={`truncate text-[11px] font-bold font-sans ${
                            isActive ? 'text-white' : 'text-zinc-300'
                          }`}
                        >
                          {track.index} · {track.title}
                        </span>
                        <span className="shrink-0 font-mono text-[8.5px] text-zinc-500">
                          {stats.completed}/{stats.total}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[9px] font-mono text-zinc-500">
                        {track.tagline}
                      </span>
                      <span className="mt-1 block h-1 overflow-hidden rounded-full bg-zinc-800">
                        <span
                          className={`block h-full rounded-full ${accent.bar}`}
                          style={{ width: `${stats.pct}%` }}
                        />
                      </span>
                    </span>
                  </button>

                  {isActive && (
                    <div className="ml-4 mt-1 space-y-0.5 border-l border-zinc-800 pl-2">
                      {TRACK_LESSONS(track.id).map(lesson => {
                        const done = progress.isComplete(lesson.id);
                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => goToLesson(track.id, lesson.id)}
                            className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[9.5px] transition-colors hover:bg-zinc-900"
                          >
                            {done ? (
                              <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
                            ) : (
                              <Circle className="h-3 w-3 shrink-0 text-zinc-600" />
                            )}
                            <span className={`truncate ${done ? 'text-zinc-500 line-through' : 'text-zinc-400'}`}>
                              {lesson.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3 border-t border-zinc-800 pt-2">
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Reset all Academy progress in this browser?')) {
                  progress.reset();
                }
              }}
              className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-[9px] font-mono uppercase tracking-wider text-zinc-500 hover:text-zinc-300"
            >
              <RotateCcw className="h-3 w-3" /> Reset progress
            </button>
          </div>
        </aside>

        <main className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
          <div className="mx-auto max-w-5xl space-y-4 p-4 lg:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[9px] font-mono font-bold uppercase tracking-[0.22em] text-zinc-500">
                  Track {currentTrack.index} · {currentTrack.tagline}
                </div>
                <h2 className={`mt-0.5 text-lg font-black font-display ${ACCENT[currentTrack.accent].text}`}>
                  {currentTrack.title}
                </h2>
                <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-zinc-400 font-sans">
                  {currentTrack.description}
                </p>
              </div>
              <div className="shrink-0 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-1.5 text-right">
                <div className="text-[8.5px] font-mono uppercase tracking-wider text-zinc-500">
                  Track progress
                </div>
                <div className="font-mono text-[11px] font-bold text-white">
                  {currentStats.completed}/{currentStats.total} lessons
                </div>
              </div>
            </div>

            {activeTrack === 'foundations' && (
              <FoundationsTrack progress={progress} scenario={activeScenario} onOpenFactor={setMicroKey} />
            )}
            {activeTrack === 'calibration' && (
              <CalibrationLab
                progress={progress}
                scenario={activeScenario}
                result={activeResult}
                onOpenFactor={setMicroKey}
              />
            )}
            {activeTrack === 'scenarios' && (
              <ScenarioWalkthroughTrack
                progress={progress}
                scenarios={scenarios}
                results={results}
                onOpenScenario={onOpenScenario}
              />
            )}
            {activeTrack === 'controls' && (
              <ControlsLab
                progress={progress}
                scenario={activeScenario}
                result={activeResult}
                onPromoteScenario={onPromoteScenario}
                onOpenFactor={setMicroKey}
              />
            )}

            {nextTrack && (
              <button
                type="button"
                onClick={() => setActiveTrack(nextTrack.id)}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#070709] px-4 py-3 text-left transition-colors hover:border-cyan-800"
              >
                <span>
                  <span className="block text-[8.5px] font-mono uppercase tracking-[0.18em] text-zinc-500">
                    Next track
                  </span>
                  <span className="mt-0.5 block text-[12px] font-bold text-zinc-200 font-sans">
                    {nextTrack.index} · {nextTrack.title}
                  </span>
                  <span className="block text-[9px] font-mono text-zinc-500">{nextTrack.tagline}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-cyan-400" />
              </button>
            )}

            <p className="pb-2 text-center text-[9px] font-mono uppercase tracking-wider text-zinc-600">
              {progress.completedCount} of {progress.totalCount} lessons complete · progress stored locally
            </p>
          </div>
        </main>
      </div>

      <QuickJumpDrawer
        isOpen={quickJumpOpen}
        onClose={() => setQuickJumpOpen(false)}
        items={quickJumpItems}
        onSelect={handleJump}
      />

      <MicroLessonDrawer
        lessonKey={microKey}
        onClose={() => setMicroKey(null)}
        onOpenGlossary={onOpenGlossary}
        onOpenLab={() => {
          setMicroKey(null);
          goToLesson('calibration', 'cal-pert-lab');
        }}
      />
    </div>
  );
};