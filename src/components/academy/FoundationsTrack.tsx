import React, { useMemo, useState } from 'react';
import { CheckCircle2, Compass, GitBranch, GraduationCap, Percent, Sigma } from 'lucide-react';
import { LessonSection } from './LessonSection';
import { QuizCard } from './QuizCard';
import {
  TAXONOMY_CORE_IDS,
  TAXONOMY_TREE
} from '../../data/academyContent';
import type { AcademyProgressApi } from '../../hooks/useAcademyProgress';
import type { MicroLessonKey, TaxonomyNode } from '../../types/training';
import type { FairScenario } from '../../types/fair';
import { formatAmount } from '../../utils/distributions';
import { deriveGraphValues } from '../../utils/fairStudio';

interface FoundationsTrackProps {
  progress: AcademyProgressApi;
  scenario: FairScenario;
  onOpenFactor: (key: MicroLessonKey) => void;
}

const DETAIL_BADGE: Record<TaxonomyNode['kind'], string> = {
  frequency: 'border-cyan-800/70 bg-cyan-950/40 text-cyan-300',
  magnitude: 'border-amber-800/70 bg-amber-950/40 text-amber-300',
  derived: 'border-violet-800/70 bg-violet-950/40 text-violet-300',
  leaf: 'border-zinc-700 bg-zinc-900 text-zinc-300'
};

export const FoundationsTrack: React.FC<FoundationsTrackProps> = ({
  progress,
  scenario,
  onOpenFactor
}) => {
  const [selected, setSelected] = useState<TaxonomyNode>(TAXONOMY_TREE[0]);
  const [explored, setExplored] = useState<Set<string>>(() => new Set(['LEF']));

  const values = useMemo(() => deriveGraphValues(scenario.current), [scenario]);
  const fmt = (value: number) => formatAmount(value, scenario.currency, scenario.unitScale);
  const coreExplored = TAXONOMY_CORE_IDS.filter(id => explored.has(id)).length;

  const handleSelect = (node: TaxonomyNode) => {
    setSelected(node);
    setExplored(prev => {
      if (prev.has(node.id)) return prev;
      const next = new Set(prev);
      next.add(node.id);
      if (TAXONOMY_CORE_IDS.every(id => next.has(id))) {
        progress.complete('fx-taxonomy');
      }
      return next;
    });
  };

  const renderNode = (node: TaxonomyNode, depth = 0): React.ReactNode => (
    <div key={node.id}>
      <button
        type="button"
        onClick={() => handleSelect(node)}
        className={`flex w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors ${
          selected.id === node.id
            ? 'border-cyan-700 bg-cyan-950/40'
            : 'border-transparent hover:border-zinc-700 hover:bg-zinc-900/70'
        }`}
        style={{ marginLeft: depth * 10 }}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            node.kind === 'frequency'
              ? 'bg-cyan-400'
              : node.kind === 'magnitude'
              ? 'bg-amber-400'
              : node.kind === 'derived'
              ? 'bg-violet-400'
              : 'bg-zinc-500'
          }`}
        />
        <span className="w-11 shrink-0 font-mono text-[9px] font-bold uppercase text-zinc-400">
          {node.short}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] font-sans text-zinc-200">{node.label}</span>
        {explored.has(node.id) && <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />}
      </button>
      {node.children && (
        <div className="ml-3 border-l border-zinc-800/70 pl-1">
          {node.children.map(child => renderNode(child, depth + 1))}
        </div>
      )}
    </div>
  );

  const effectiveSecondary = values.slm.mode * values.slefFraction;

  return (
    <div className="space-y-4">
      <LessonSection
        id="fx-taxonomy"
        index={1}
        title="The FAIR taxonomy, node by node"
        summary="Explore the O-RT tree. Open the six core concepts to complete the lesson."
        progress={progress}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#050505] px-3 py-2">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
            <Compass className="h-3.5 w-3.5 text-cyan-400" />
            Core concepts explored
          </div>
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-cyan-500 transition-all"
                style={{ width: `${(coreExplored / TAXONOMY_CORE_IDS.length) * 100}%` }}
              />
            </div>
            <span className="font-mono text-[10px] font-bold text-cyan-300">
              {coreExplored}/{TAXONOMY_CORE_IDS.length}
            </span>
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-xl border border-zinc-800 bg-[#050505] p-2">
            {TAXONOMY_TREE.map(node => renderNode(node))}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#050505] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span
                  className={`inline-flex rounded border px-1.5 py-0.5 text-[8.5px] font-mono font-bold uppercase tracking-wider ${DETAIL_BADGE[selected.kind]}`}
                >
                  {selected.kind === 'leaf' ? 'Estimate' : selected.kind}
                </span>
                <h3 className="mt-2 text-sm font-bold font-display text-white">{selected.label}</h3>
              </div>
              <GitBranch className="h-4 w-4 shrink-0 text-zinc-600" />
            </div>

            <p className="mt-2 text-[11.5px] leading-relaxed text-zinc-300 font-sans">{selected.definition}</p>

            {selected.formula && (
              <div className="mt-3 rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-2">
                <div className="flex items-center gap-1 text-[8.5px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                  <Sigma className="h-3 w-3" /> Formula
                </div>
                <code className="mt-1 block font-mono text-[11px] text-emerald-300">{selected.formula}</code>
              </div>
            )}

            <div className="mt-3">
              <div className="text-[8.5px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                Calibration note
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-zinc-400 font-sans">{selected.calibration}</p>
            </div>

            {selected.lessonKey && (
              <button
                type="button"
                onClick={() => onOpenFactor(selected.lessonKey!)}
                className="mt-3 flex items-center gap-1.5 rounded-lg border border-cyan-800/70 bg-cyan-950/30 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300 hover:bg-cyan-950/60"
              >
                <GraduationCap className="h-3.5 w-3.5" /> Open micro-lesson
              </button>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-zinc-500">
              Active scenario · {scenario.name.split(':')[0]}
            </div>
            <span className="text-[9px] font-mono text-zinc-500">{scenario.unitLabel}</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: 'TEF', value: `${values.tef.mode.toFixed(2)}/yr` },
              { label: 'Vuln', value: `${(values.vulnProbability * 100).toFixed(1)}%` },
              { label: 'LEF', value: `${values.lefMode.toFixed(2)}/yr` },
              { label: 'ALE', value: fmt(values.aleMode) }
            ].map(item => (
              <div key={item.label} className="rounded-lg border border-zinc-800 bg-[#050505] px-2 py-1.5">
                <div className="text-[8.5px] font-mono uppercase text-zinc-500">{item.label}</div>
                <div className="mt-0.5 font-mono text-[11px] font-bold text-cyan-300">{item.value}</div>
              </div>
            ))}
          </div>
        </div>
      </LessonSection>

      <LessonSection
        id="fx-frequency"
        index={2}
        title="The frequency chain"
        summary="TEF = CF x PoA. LEF = TEF x Vulnerability. Trace it on the scenario above."
        progress={progress}
      >
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            { label: 'Threat event frequency', formula: 'TEF = CF x PoA', note: 'Contacts that become action' },
            { label: 'Vulnerability', formula: 'Vuln = P(TC > RS)', note: 'Actions that become loss' },
            { label: 'Loss event frequency', formula: 'LEF = TEF x Vuln', note: 'Loss events per year' }
          ].map(item => (
            <div key={item.label} className="rounded-xl border border-zinc-800 bg-[#050505] p-3">
              <div className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">{item.label}</div>
              <code className="mt-1 block font-mono text-[11px] text-emerald-300">{item.formula}</code>
              <p className="mt-1 text-[10px] text-zinc-500 font-sans">{item.note}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-cyan-900/60 bg-cyan-950/15 p-3.5">
          <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-cyan-400">
            Worked example · current branch
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <div>
              <div className="text-[9px] font-mono text-zinc-500">TEF</div>
              <div className="font-mono text-sm font-bold text-white">{values.tef.mode.toFixed(2)}<span className="ml-1 text-[9px] text-zinc-500">/yr</span></div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-zinc-500">Vulnerability</div>
              <div className="font-mono text-sm font-bold text-white">{(values.vulnProbability * 100).toFixed(1)}<span className="ml-1 text-[9px] text-zinc-500">%</span></div>
            </div>
            <div>
              <div className="text-[9px] font-mono text-zinc-500">LEF</div>
              <div className="font-mono text-sm font-bold text-cyan-300">
                {values.lefMode.toFixed(2)}<span className="ml-1 text-[9px] text-zinc-500">events/yr</span>
              </div>
            </div>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-cyan-100/80 font-sans">
            The same three numbers appear on the Risk Studio graph. Raising resistance strength lowers
            vulnerability, which lowers LEF without touching exposure or intent.
          </p>
        </div>

        <QuizCard
          prompt="Which change lowers loss event frequency while leaving contact frequency untouched?"
          options={[
            { label: 'Raising Resistance Strength', correct: true },
            { label: 'Lowering Probability of Action' },
            { label: 'Increasing secondary loss frequency' },
            { label: 'Raising the fines anchor' }
          ]}
          explanation="Resistance strength opposes threat capability inside the vulnerability test. Lowering PoA would also lower TEF, but it changes intent rather than control strength. SLEF and fines live in magnitude."
          onSolved={() => progress.complete('fx-frequency')}
        />
      </LessonSection>

      <LessonSection
        id="fx-magnitude"
        index={3}
        title="The magnitude chain"
        summary="PLM + SLEF x SLM = LM. Secondary loss is the tail, not a rounding error."
        progress={progress}
      >
        <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-2">
            {[
              { label: 'Primary loss (PLM)', value: fmt(values.plm.mode), note: 'Your costs per event' },
              {
                label: 'Secondary weight (SLEF)',
                value: `${(values.slefFraction * 100).toFixed(0)}%`,
                note: 'Chance of a stakeholder cascade'
              },
              {
                label: 'Effective secondary contribution',
                value: fmt(effectiveSecondary),
                note: 'SLEF x SLM, weighted before it enters LM'
              },
              { label: 'Loss magnitude (LM)', value: fmt(values.lm.mode), note: 'Per primary event' },
              { label: 'ALE', value: `${fmt(values.aleMode)} / yr`, note: 'LEF x LM' }
            ].map(item => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-[#050505] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-mono text-zinc-300">{item.label}</div>
                  <div className="text-[9px] text-zinc-500 font-sans">{item.note}</div>
                </div>
                <div className="shrink-0 font-mono text-[11px] font-bold text-amber-300">{item.value}</div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-amber-900/60 bg-amber-950/15 p-3.5">
            <div className="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-amber-400">
              <Percent className="h-3 w-3" /> Why the tail lives here
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-amber-100/85 font-sans">
              A primary event only reaches the secondary branch when SLEF fires. At{' '}
              <span className="font-mono font-bold text-amber-300">
                {(values.slefFraction * 100).toFixed(0)}%
              </span>{' '}
              , the model already expects most incidents to become stakeholder events. That is why
              secondary fines, litigation and churn can dominate P95 and P99 even when PLM looks
              manageable.
            </p>
            <p className="mt-2 text-[10px] leading-relaxed text-zinc-500 font-sans">
              Operational telemetry (downtime hours, records exposed) is simulated per event for
              recovery planning. It is not added again to ALE.
            </p>
          </div>
        </div>

        <QuizCard
          prompt="Which node is a probability expressed as a percentage, not a currency amount?"
          options={[
            { label: 'Secondary Loss Magnitude' },
            { label: 'Secondary Loss Event Frequency', correct: true },
            { label: 'Primary Loss Magnitude' },
            { label: 'Annualized Loss Exposure' }
          ]}
          explanation="SLEF is the probability that a primary event cascades into secondary loss, entered as a percentage. SLM, PLM and ALE are currency values."
          onSolved={() => progress.complete('fx-magnitude')}
        />
      </LessonSection>
    </div>
  );
};