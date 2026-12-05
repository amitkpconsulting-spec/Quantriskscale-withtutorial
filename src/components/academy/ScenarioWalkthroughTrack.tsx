import React from 'react';
import { ArrowRight, BookMarked, Layers, ShieldCheck } from 'lucide-react';
import { LessonSection } from './LessonSection';
import { QuizCard } from './QuizCard';
import { LearnThisTrigger } from './LearnThisTrigger';
import { SCENARIO_WALKTHROUGHS } from '../../data/academyContent';
import type { AcademyProgressApi } from '../../hooks/useAcademyProgress';
import type { FairScenario, SimulationResult } from '../../types/fair';
import { formatAmount } from '../../utils/distributions';
import { deriveGraphValues } from '../../utils/fairStudio';

interface ScenarioWalkthroughTrackProps {
  progress: AcademyProgressApi;
  scenarios: FairScenario[];
  results: Record<string, SimulationResult>;
  onOpenScenario: (scenarioId: string) => void;
}

export const ScenarioWalkthroughTrack: React.FC<ScenarioWalkthroughTrackProps> = ({
  progress,
  scenarios,
  results,
  onOpenScenario
}) => {
  return (
    <div className="space-y-4">
      {SCENARIO_WALKTHROUGHS.map((walkthrough, lessonIndex) => {
        const scenario = scenarios.find(item => item.id === walkthrough.scenarioId);
        const values = scenario ? deriveGraphValues(scenario.current) : null;
        const result = scenario ? results[scenario.id] : undefined;
        const fmt = (value: number) =>
          scenario ? formatAmount(value, scenario.currency, scenario.unitScale) : '—';

        return (
          <LessonSection
            key={walkthrough.lessonId}
            id={walkthrough.lessonId}
            index={lessonIndex + 1}
            title={walkthrough.title}
            summary={walkthrough.subtitle}
            progress={progress}
          >
            <div className="flex flex-wrap items-center gap-2">
              {walkthrough.focus.map(item => (
                <span
                  key={item}
                  className="rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[9px] font-mono uppercase tracking-wider text-zinc-400"
                >
                  {item}
                </span>
              ))}
              {scenario && (
                <button
                  type="button"
                  onClick={() => onOpenScenario(scenario.id)}
                  className="ml-auto flex items-center gap-1.5 rounded-lg border border-cyan-800/70 bg-cyan-950/30 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300 hover:bg-cyan-950/60"
                >
                  <Layers className="h-3.5 w-3.5" /> Open in Risk Studio
                </button>
              )}
            </div>

            {scenario ? (
              <div className="rounded-xl border border-zinc-800 bg-[#050505] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[8.5px] font-mono uppercase tracking-[0.18em] text-zinc-500">
                      {walkthrough.eyebrow}
                    </div>
                    <div className="truncate text-[11.5px] font-semibold text-zinc-100 font-sans">
                      {scenario.name}
                    </div>
                  </div>
                  <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[8.5px] font-mono uppercase text-zinc-400">
                    {scenario.unitLabel}
                  </span>
                </div>

                <div className="mt-2 grid gap-2 text-[10px] font-mono sm:grid-cols-2">
                  <div className="rounded border border-zinc-800 bg-[#09090b] px-2 py-1.5">
                    <span className="text-zinc-500">Asset · </span>
                    <span className="text-zinc-300">{scenario.asset}</span>
                  </div>
                  <div className="rounded border border-zinc-800 bg-[#09090b] px-2 py-1.5">
                    <span className="text-zinc-500">Threat · </span>
                    <span className="text-zinc-300">{scenario.threatCommunity}</span>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { label: 'LEF', value: values ? `${values.lefMode.toFixed(2)}/yr` : '—', key: 'LEF' as const },
                    {
                      label: 'PLM',
                      value: values ? fmt(values.plm.mode) : '—',
                      key: 'PLM' as const
                    },
                    {
                      label: 'SLEF',
                      value: values ? `${(values.slefFraction * 100).toFixed(0)}%` : '—',
                      key: 'SLEF' as const
                    },
                    { label: 'ALE', value: values ? fmt(values.aleMode) : '—', key: 'ALE' as const }
                  ].map(item => (
                    <div key={item.label} className="rounded-lg border border-zinc-800 bg-[#09090b] px-2 py-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[8px] font-mono uppercase text-zinc-500">{item.label}</span>
                        <LearnThisTrigger lessonKey={item.key} label="" className="px-1 py-0" />
                      </div>
                      <div className="mt-0.5 font-mono text-[10.5px] font-bold text-cyan-300">{item.value}</div>
                    </div>
                  ))}
                </div>

                {result && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-emerald-900/60 bg-emerald-950/15 px-2.5 py-1.5 font-mono text-[9.5px]">
                    <span className="flex items-center gap-1 text-emerald-400">
                      <ShieldCheck className="h-3 w-3" /> Committed run
                    </span>
                    <span className="text-zinc-400">
                      Mean <span className="text-white">{fmt(result.currentStats.mean)}</span>/yr
                    </span>
                    <span className="text-zinc-400">
                      P95 <span className="text-amber-300">{fmt(result.currentStats.p95)}</span>
                    </span>
                    <span className="text-zinc-500">{result.trialsCount.toLocaleString()} trials</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-amber-900/60 bg-amber-950/15 px-3 py-2.5 text-[10.5px] font-sans text-amber-100/85">
                This scenario is not loaded in the current browser database. Steps are still readable;
                metrics appear once the scenario is available in Risk Studio.
              </div>
            )}

            <ol className="space-y-3.5">
              {walkthrough.steps.map((step, index) => (
                <li key={step.title} className="relative pl-8">
                  <span className="absolute left-0 top-0 flex h-5 w-5 items-center justify-center rounded-full border border-cyan-800 bg-cyan-950/60 font-mono text-[9px] font-bold text-cyan-300">
                    {index + 1}
                  </span>
                  {index < walkthrough.steps.length - 1 && (
                    <span className="absolute left-[9.5px] top-6 h-[calc(100%-1rem)] w-px bg-zinc-800" />
                  )}
                  <h4 className="text-[11.5px] font-bold text-zinc-100 font-sans">{step.title}</h4>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400 font-sans">{step.body}</p>
                  <div className="mt-1.5 rounded-r border-l-2 border-cyan-700/70 bg-cyan-950/10 px-2 py-1.5">
                    <span className="font-mono text-[8.5px] font-bold uppercase tracking-wider text-cyan-400">
                      Look for ·{' '}
                    </span>
                    <span className="text-[10px] leading-relaxed text-cyan-100/75 font-sans">{step.lookFor}</span>
                  </div>
                </li>
              ))}
            </ol>

            <QuizCard
              prompt={walkthrough.question.prompt}
              options={walkthrough.question.options}
              explanation={walkthrough.question.explanation}
              onSolved={() => progress.complete(walkthrough.lessonId)}
            />

            {scenario && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#050505] px-3 py-2">
                <span className="flex items-center gap-1.5 text-[9.5px] font-mono text-zinc-500">
                  <BookMarked className="h-3.5 w-3.5 text-zinc-500" /> Scenario id · {scenario.id}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenScenario(scenario.id)}
                  className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300 hover:text-cyan-200"
                >
                  Inspect model <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </LessonSection>
        );
      })}
    </div>
  );
};