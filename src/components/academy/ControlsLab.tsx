import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  GraduationCap,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { LessonSection } from './LessonSection';
import { QuizCard } from './QuizCard';
import type { AcademyProgressApi } from '../../hooks/useAcademyProgress';
import type { FairScenario, SimulationResult } from '../../types/fair';
import type { MicroLessonKey } from '../../types/training';
import {
  applyControlsToScenario,
  controlCostInCurrency,
  PORTFOLIO_CONTROLS
} from '../../utils/fairStudio';
import type { MitigatedScenario } from '../../utils/fairStudio';
import { formatAmount } from '../../utils/distributions';
import { runSimulationAsync } from '../../services/simulationRunner';

interface ControlsLabProps {
  progress: AcademyProgressApi;
  scenario: FairScenario;
  result: SimulationResult | null;
  onPromoteScenario: (scenario: FairScenario) => void;
  onOpenFactor: (key: MicroLessonKey) => void;
}

const CONTROL_LESSON: Record<string, MicroLessonKey> = {
  mfa: 'PoA',
  edr: 'RS',
  'immutable-backups': 'SLM',
  segmentation: 'CF',
  awareness: 'PoA',
  dlp: 'SLM_Fine',
  'ir-retainer': 'PLM_Resp'
};

export const ControlsLab: React.FC<ControlsLabProps> = ({
  progress,
  scenario,
  result,
  onPromoteScenario,
  onOpenFactor
}) => {
  const unitScale = scenario.unitScale || 1;
  const defaultBudget = Math.max(
    1,
    Math.round(controlCostInCurrency(500000, scenario) / unitScale)
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(['mfa', 'edr']);
  const [budgetUnits, setBudgetUnits] = useState<number>(defaultBudget);
  const [mitigated, setMitigated] = useState<MitigatedScenario | null>(null);
  const [runResult, setRunResult] = useState<SimulationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMitigated(null);
    setRunResult(null);
    setError(null);
    setBudgetUnits(defaultBudget);
  }, [scenario.id]);

  const fmt = (value: number) => formatAmount(value, scenario.currency, unitScale);

  const costs = useMemo(
    () =>
      Object.fromEntries(
        PORTFOLIO_CONTROLS.map(control => [
          control.id,
          controlCostInCurrency(control.annualCostUSD, scenario) / unitScale
        ])
      ) as Record<string, number>,
    [scenario]
  );

  const selectedControls = PORTFOLIO_CONTROLS.filter(control => selectedIds.includes(control.id));
  const selectedCost = selectedIds.reduce((sum, id) => sum + (costs[id] || 0), 0);
  const overBudget = selectedCost > budgetUnits;
  const budgetPct = budgetUnits > 0 ? Math.min(100, (selectedCost / budgetUnits) * 100) : 0;

  const toggleControl = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
    setRunResult(null);
    setMitigated(null);
    setError(null);
  };

  const autoFitBudget = () => {
    let remaining = budgetUnits;
    const picks: string[] = [];
    [...PORTFOLIO_CONTROLS]
      .sort((a, b) => (costs[a.id] || 0) - (costs[b.id] || 0))
      .forEach(control => {
        const cost = costs[control.id] || 0;
        if (cost <= remaining) {
          picks.push(control.id);
          remaining -= cost;
        }
      });
    setSelectedIds(picks);
    setRunResult(null);
    setMitigated(null);
  };

  const runPreview = async () => {
    if (selectedIds.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const mitigation = applyControlsToScenario(scenario, selectedIds);
      setMitigated(mitigation);
      const res = await runSimulationAsync(mitigation.scenario, 4000);
      setRunResult(res);
      progress.complete('ctl-budget');
    } catch (caught: any) {
      setError(caught instanceof Error ? caught.message : 'Simulation failed');
    } finally {
      setBusy(false);
    }
  };

  const promote = () => {
    if (selectedIds.length === 0) return;
    const mitigation = mitigated || applyControlsToScenario(scenario, selectedIds);
    progress.complete('ctl-promote');
    onPromoteScenario(mitigation.scenario);
  };

  const baselineMean = runResult?.currentStats.mean ?? result?.currentStats.mean ?? 0;
  const residualMean = runResult?.proposedStats?.mean;
  const reductionPct = runResult?.riskReductionPct;
  const rosi = runResult?.returnOnControlInvestment;

  const comparison = runResult
    ? [
        {
          name: 'Expected',
          inherent: runResult.currentStats.mean,
          residual: runResult.proposedStats?.mean ?? runResult.currentStats.mean
        },
        {
          name: '1-in-20 (P95)',
          inherent: runResult.currentStats.p95,
          residual: runResult.proposedStats?.p95 ?? runResult.currentStats.p95
        },
        {
          name: '1-in-100 (P99)',
          inherent: runResult.currentStats.p99,
          residual: runResult.proposedStats?.p99 ?? runResult.currentStats.p99
        }
      ]
    : [];

  return (
    <div className="space-y-4">
      <LessonSection
        id="ctl-map"
        index={1}
        title="Map controls to FAIR nodes"
        summary="Every control should move a specific frequency or magnitude input. If it does not, ROSI is a guess."
        progress={progress}
      >
        <div className="grid gap-2 sm:grid-cols-2">
          {PORTFOLIO_CONTROLS.map(control => {
            const lessonKey = CONTROL_LESSON[control.id];
            return (
              <div key={control.id} className="rounded-xl border border-zinc-800 bg-[#050505] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-zinc-100 font-sans">{control.name}</div>
                    <div className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-cyan-400">
                      {control.fairstNode}
                    </div>
                  </div>
                  <span className="shrink-0 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-zinc-300">
                    {fmt(costs[control.id] || 0)}/yr
                  </span>
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-zinc-400 font-sans">{control.description}</p>
                {lessonKey && (
                  <button
                    type="button"
                    onClick={() => onOpenFactor(lessonKey)}
                    className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-mono font-bold uppercase tracking-wider text-cyan-400 hover:text-cyan-300"
                  >
                    <GraduationCap className="h-3 w-3" /> Why this node
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-xl border border-cyan-900/60 bg-cyan-950/15 px-3 py-2.5">
          <p className="text-[10.5px] leading-relaxed text-cyan-100/85 font-sans">
            Costs are the catalogue USD figures converted with explicit planning rates, then expressed
            in <span className="font-mono">{scenario.unitLabel}</span>. That keeps ROSI in the same units
            as the loss model instead of comparing dollars with thousands of dollars.
          </p>
        </div>
      </LessonSection>

      <LessonSection
        id="ctl-budget"
        index={2}
        title="Budget, simulate, price the return"
        summary="Pick a portfolio within budget, then run the real Monte Carlo engine on the mitigated branch."
        progress={progress}
      >
        <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-zinc-500">
                Control catalogue · {scenario.name.split(':')[0]}
              </div>
              <button
                type="button"
                onClick={autoFitBudget}
                className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-300 hover:border-cyan-700 hover:text-cyan-300"
              >
                Fit to budget
              </button>
            </div>

            <div className="space-y-1.5">
              {PORTFOLIO_CONTROLS.map(control => {
                const selected = selectedIds.includes(control.id);
                const cost = costs[control.id] || 0;
                const unaffordable = !selected && cost > budgetUnits;
                return (
                  <button
                    key={control.id}
                    type="button"
                    onClick={() => toggleControl(control.id)}
                    className={`flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      selected
                        ? 'border-cyan-700 bg-cyan-950/25'
                        : 'border-zinc-800 bg-[#050505] hover:border-zinc-600'
                    } ${unaffordable ? 'opacity-60' : ''}`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        selected
                          ? 'border-cyan-500 bg-cyan-500 text-black'
                          : 'border-zinc-600 bg-transparent text-transparent'
                      }`}
                    >
                      <ShieldCheck className="h-3 w-3" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[10.5px] font-semibold text-zinc-100 font-sans">
                          {control.short}
                        </span>
                        <span className="font-mono text-[8.5px] uppercase tracking-wider text-cyan-500">
                          {control.fairstNode}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[9.5px] leading-relaxed text-zinc-500 font-sans">
                        {control.description}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-mono text-[9.5px] font-bold ${
                        unaffordable ? 'text-rose-400' : 'text-zinc-300'
                      }`}
                    >
                      {fmt(cost)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-zinc-800 bg-[#050505] p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                  <Wallet className="h-3.5 w-3.5 text-emerald-400" /> Annual control budget
                </div>
                <span className="font-mono text-[10px] font-bold text-emerald-300">{fmt(budgetUnits)}</span>
              </div>
              <input
                type="number"
                min={0}
                step={10}
                value={budgetUnits}
                onChange={event => {
                  setBudgetUnits(Math.max(0, Number(event.target.value) || 0));
                  setRunResult(null);
                  setMitigated(null);
                }}
                className="mt-1.5 w-full rounded border border-zinc-700 bg-[#09090b] px-2 py-1.5 font-mono text-[11px] text-white focus:border-cyan-500 focus:outline-none"
              />
              <div className="mt-2 h-2 overflow-hidden rounded-full border border-zinc-800 bg-zinc-950">
                <div
                  className={`h-full transition-all ${overBudget ? 'bg-rose-500' : 'bg-emerald-500'}`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between font-mono text-[9px]">
                <span className={overBudget ? 'text-rose-400' : 'text-zinc-400'}>
                  Selected {fmt(selectedCost)} · {selectedIds.length} controls
                </span>
                <span className="text-zinc-500">
                  {overBudget ? 'Over budget' : `${Math.round(100 - budgetPct)}% headroom`}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={runPreview}
              disabled={busy || selectedIds.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-2.5 text-[10px] font-black font-mono uppercase tracking-wider text-black transition-colors hover:bg-zinc-200 disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-3.5 w-3.5 fill-black" />}
              {busy ? 'Running 4,000 trials…' : 'Run mitigated simulation'}
            </button>

            {selectedIds.length === 0 && (
              <p className="text-center text-[9.5px] font-mono text-zinc-500">
                Select at least one control to run.
              </p>
            )}

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-900/70 bg-rose-950/20 px-2.5 py-2 text-[10px] text-rose-200 font-sans">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Inherent ALE', value: fmt(baselineMean), tone: 'text-cyan-300' },
                {
                  label: 'Residual ALE',
                  value: residualMean !== undefined ? fmt(residualMean) : '—',
                  tone: 'text-emerald-300'
                },
                {
                  label: 'Reduction',
                  value: reductionPct !== undefined ? `${reductionPct.toFixed(1)}%` : '—',
                  tone: 'text-amber-300'
                },
                {
                  label: 'ROSI',
                  value: rosi !== undefined ? `${rosi.toFixed(0)}%` : '—',
                  tone: rosi !== undefined && rosi >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }
              ].map(item => (
                <div key={item.label} className="rounded-lg border border-zinc-800 bg-[#050505] px-2.5 py-2">
                  <div className="text-[8.5px] font-mono uppercase tracking-wider text-zinc-500">{item.label}</div>
                  <div className={`mt-0.5 font-mono text-[11px] font-bold ${item.tone}`}>{item.value}</div>
                </div>
              ))}
            </div>

            {runResult && (
              <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3">
                <div className="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                  <TrendingUp className="h-3.5 w-3.5 text-cyan-400" /> Mean vs tail
                </div>
                <div className="mt-1 h-36 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparison} margin={{ top: 6, right: 8, left: 0, bottom: 0 }} barGap={2}>
                      <CartesianGrid stroke="#27272a" strokeDasharray="2 4" vertical={false} />
                      <XAxis
                        dataKey="name"
                        stroke="#52525b"
                        tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
                      />
                      <YAxis
                        tickFormatter={value => fmt(Number(value))}
                        stroke="#52525b"
                        tick={{ fill: '#a1a1aa', fontSize: 8, fontFamily: 'monospace' }}
                        width={54}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                        content={({ active, payload, label }: any) => {
                          if (!active || !payload?.length) return null;
                          return (
                            <div className="rounded-lg border border-zinc-700 bg-[#09090b] px-2.5 py-1.5 font-mono text-[10px] shadow-xl">
                              <div className="text-zinc-400">{label}</div>
                              <div className="text-cyan-300">Inherent · {fmt(payload[0]?.value || 0)}</div>
                              <div className="text-emerald-300">Residual · {fmt(payload[1]?.value || 0)}</div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="inherent" fill="#22d3ee" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="residual" fill="#10b981" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-1 flex items-center justify-between font-mono text-[8.5px] uppercase tracking-wider text-zinc-500">
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-cyan-400" /> Inherent
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" /> Residual
                  </span>
                  <span>{correctResultLabel(runResult.trialsCount)}</span>
                </div>
                <p className="mt-2 text-[9.5px] leading-relaxed text-zinc-500 font-sans">
                  ROSI = (risk reduction − annual control cost) ÷ annual control cost. A positive ROSI
                  means the program returns more than it costs at the simulated mean. Check the tail bars
                  before celebrating.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                const element = document.getElementById('lesson-ctl-promote');
                element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="flex items-center justify-center gap-1.5 text-[9.5px] font-mono font-bold uppercase tracking-wider text-zinc-500 hover:text-cyan-300"
            >
              Next: promote the model <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </LessonSection>

      <LessonSection
        id="ctl-promote"
        index={3}
        title="Promote to Risk Studio"
        summary="Carry the mitigated branch into the decision workspace, where it is saved to the local database."
        progress={progress}
      >
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-2">
            {[
              {
                title: 'What gets saved',
                text: 'The active scenario keeps its inherent branch and receives the selected controls as its proposed branch, with an annual control cost in scenario units.'
              },
              {
                title: 'What happens next',
                text: 'The app writes the updated scenario to local SQLite, re-runs the committed simulation, and opens Risk Studio on that model.'
              },
              {
                title: 'What to review',
                text: 'Check the sanity banner, the LEC and the sensitivity tornado. If the control lowers resistance strength instead of raising it, do not promote.'
              }
            ].map(item => (
              <div key={item.title} className="rounded-xl border border-zinc-800 bg-[#050505] p-3">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-violet-300">
                  {item.title}
                </div>
                <p className="mt-1 text-[10.5px] leading-relaxed text-zinc-400 font-sans">{item.text}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <div className="text-[11px] font-bold text-white font-sans">Promotion summary</div>
            </div>
            <div className="mt-3 space-y-1.5 font-mono text-[10px]">
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Scenario</span>
                <span className="truncate text-right text-zinc-200">{scenario.name.split(':')[0]}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Controls</span>
                <span className="text-zinc-200">{selectedControls.length}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Annual cost</span>
                <span className={overBudget ? 'text-rose-300' : 'text-emerald-300'}>{fmt(selectedCost)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Residual ALE</span>
                <span className="text-zinc-200">{residualMean !== undefined ? fmt(residualMean) : 'run the lab first'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">ROSI</span>
                <span className="text-zinc-200">{rosi !== undefined ? `${rosi.toFixed(0)}%` : '—'}</span>
              </div>
            </div>

            {overBudget && (
              <div className="mt-2 flex items-start gap-1.5 rounded border border-amber-900/70 bg-amber-950/20 px-2 py-1.5 text-[9.5px] text-amber-200 font-sans">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                The selection exceeds the budget bar, but you can still promote it as a what-if.
              </div>
            )}

            <button
              type="button"
              onClick={promote}
              disabled={selectedIds.length === 0}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-700 bg-violet-950/40 px-3 py-2.5 text-[10px] font-black font-mono uppercase tracking-wider text-violet-200 transition-colors hover:bg-violet-900/50 disabled:opacity-40"
            >
              Promote to Risk Studio <ArrowRight className="h-3.5 w-3.5" />
            </button>

            {!runResult && (
              <p className="mt-2 text-center text-[9px] font-mono text-zinc-500">
                Tip: run the lab in lesson 02 before promoting so the summary is populated.
              </p>
            )}
          </div>
        </div>

        <QuizCard
          prompt="Which result would make a control program a poor decision despite a lower mean ALE?"
          options={[
            { label: 'P95 and P99 barely move while the mean falls' },
            { label: 'ROSI is strongly negative after cost', correct: true },
            { label: 'Resistance strength rises' },
            { label: 'Contact frequency falls' }
          ]}
          explanation="ROSI compares the reduction with the cost. A negative ROSI means the program costs more than the loss it removes, even if it lowers the mean."
          onSolved={() => progress.complete('ctl-promote')}
        />
      </LessonSection>
    </div>
  );
};

function correctResultLabel(trials: number): string {
  return `${trials.toLocaleString()} trials`;
}