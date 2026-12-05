import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Gauge,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Play,
  Presentation,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
  Zap
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell
} from 'recharts';
import { FairScenario, SimulationResult } from '../types/fair';
import { formatAmount } from '../utils/distributions';
import {
  applySmeConfidence,
  BranchKey,
  getLeafEstimate,
  runSanityChecks,
  SME_CONFIDENCE_LEVELS
} from '../utils/fairStudio';
import { runSimulationAsync } from '../services/simulationRunner';
import { FairNodeGraph } from './FairNodeGraph';
import { NodeInspectorDrawer } from './NodeInspectorDrawer';

interface RiskStudioProps {
  scenario: FairScenario;
  result: SimulationResult | null;
  isSimulating: boolean;
  isBoardroom: boolean;
  onRunSimulation: () => void;
  onUpdateScenario: (updated: FairScenario, runFull?: boolean) => void;
  onOpenAiAssistant: () => void;
  onOpenNewSimulationModal: () => void;
  onOpenQuickTune: () => void;
  onOpenPdfModal: () => void;
  onOpenGlossary: (term?: string) => void;
  onToggleBoardroom: () => void;
}

const fmt = (value: number, scenario: FairScenario) =>
  formatAmount(value, scenario.currency, scenario.unitScale);

const RISK_LABEL: Record<string, string> = {
  VL: 'Very Low',
  L: 'Low',
  M: 'Moderate',
  SG: 'Significant',
  H: 'High',
  SV: 'Severe'
};

const KpiCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  tone: 'cyan' | 'amber' | 'rose' | 'emerald';
  icon: React.ReactNode;
  emphasis?: boolean;
}> = ({ label, value, sub, tone, icon, emphasis }) => {
  const tones: Record<string, string> = {
    cyan: 'text-cyan-300 border-cyan-900/70 bg-cyan-950/20',
    amber: 'text-amber-300 border-amber-900/70 bg-amber-950/20',
    rose: 'text-rose-300 border-rose-900/70 bg-rose-950/20',
    emerald: 'text-emerald-300 border-emerald-900/70 bg-emerald-950/20'
  };
  return (
    <div className={`rounded-xl border p-3 ${tones[tone]} ${emphasis ? 'ring-1 ring-white/10' : ''}`}>
      <div className="flex items-center justify-between">
        <span className="text-[9.5px] font-mono uppercase tracking-widest text-zinc-400 font-bold">{label}</span>
        {icon}
      </div>
      <div className="text-xl xl:text-2xl font-black font-display tracking-tight mt-1 text-white">{value}</div>
      <div className="text-[10px] font-mono text-zinc-400 mt-0.5">{sub}</div>
    </div>
  );
};

const LecCard: React.FC<{ scenario: FairScenario; result: SimulationResult }> = ({ scenario, result }) => {
  const data = useMemo(
    () =>
      [...result.lossExceedanceCurve]
        .sort((a, b) => a.lossAmount - b.lossAmount)
        .map(p => ({
          loss: p.lossAmount,
          label: p.formattedLoss,
          current: Math.round(p.probabilityExceeding * 1000) / 10,
          proposed:
            p.proposedProbabilityExceeding !== undefined
              ? Math.round(p.proposedProbabilityExceeding * 1000) / 10
              : undefined
        })),
    [result]
  );

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wide">Loss Exceedance Curve</h3>
        </div>
        <div className="flex items-center gap-3 text-[9px] font-mono uppercase">
          <span className="flex items-center gap-1 text-cyan-400">
            <span className="w-2 h-2 rounded-full bg-cyan-400" /> Inherent
          </span>
          {result.proposedStats && (
            <span className="flex items-center gap-1 text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Residual
            </span>
          )}
        </div>
      </div>
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 10, left: 2, bottom: 2 }}>
            <defs>
              <linearGradient id="lecCur" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="lecProp" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#27272a" strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="loss"
              type="number"
              tickFormatter={v => fmt(v, scenario)}
              stroke="#52525b"
              tick={{ fill: '#a1a1aa', fontSize: 10, fontFamily: 'monospace' }}
              domain={['dataMin', 'dataMax']}
            />
            <YAxis
              stroke="#52525b"
              tick={{ fill: '#a1a1aa', fontSize: 10, fontFamily: 'monospace' }}
              domain={[0, 100]}
              tickFormatter={v => `${v}%`}
            />
            <Tooltip
              cursor={{ stroke: '#f59e0b', strokeDasharray: '3 3', strokeOpacity: 0.6 }}
              content={({ active, payload }: any) => {
                if (!active || !payload || payload.length === 0) return null;
                const p = payload[0]?.payload;
                return (
                  <div className="rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono text-[10px] shadow-xl">
                    <div className="text-zinc-400">Loss ≥ {p.label}</div>
                    <div className="text-cyan-300 mt-1">Inherent: {p.current}% chance</div>
                    {p.proposed !== undefined && <div className="text-emerald-300">Residual: {p.proposed}% chance</div>}
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="current"
              stroke="#22d3ee"
              strokeWidth={2}
              fill="url(#lecCur)"
              dot={false}
              activeDot={{ r: 4, fill: '#22d3ee' }}
            />
            {result.proposedStats && (
              <Area
                type="monotone"
                dataKey="proposed"
                stroke="#10b981"
                strokeWidth={2}
                strokeDasharray="4 3"
                fill="url(#lecProp)"
                dot={false}
                activeDot={{ r: 4, fill: '#10b981' }}
              />
            )}
            <ReferenceLine
              x={(scenario.riskTolerance.significantMax || 0)}
              stroke="#f59e0b"
              strokeDasharray="3 3"
              label={{ value: 'Tolerance', fill: '#f59e0b', fontSize: 9, position: 'insideTopRight' }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[10px] font-mono text-zinc-500 mt-1">
        Read right-to-left: each point is the chance the year’s loss exceeds that amount. Tolerance line = Significant threshold.
      </p>
    </div>
  );
};

const TornadoCard: React.FC<{ scenario: FairScenario; result: SimulationResult }> = ({ scenario, result }) => {
  const data = useMemo(() => {
    const mean = result.currentStats.mean;
    return [...result.sensitivities]
      .sort((a, b) => b.swingDelta - a.swingDelta)
      .slice(0, 8)
      .map(s => ({
        name: s.displayName.replace(/\s*\(.*\)/, ''),
        low: Math.round(s.swingLow - mean),
        high: Math.round(s.swingHigh - mean),
        swing: s.swingDelta,
        share: s.varianceContributionPct
      }))
      .reverse();
  }, [result]);

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-amber-400" />
          <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wide">Sensitivity Tornado (P95 VaR drivers)</h3>
        </div>
        <span className="text-[9px] font-mono text-zinc-500 uppercase">Δ vs mean ALE</span>
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" stackOffset="sign" margin={{ top: 4, right: 12, left: 4, bottom: 4 }}>
            <CartesianGrid stroke="#27272a" strokeDasharray="2 4" horizontal={false} />
            <XAxis
              type="number"
              stroke="#52525b"
              tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
              tickFormatter={v => fmt(v, scenario)}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={128}
              stroke="#52525b"
              tick={{ fill: '#d4d4d8', fontSize: 9.5, fontFamily: 'monospace' }}
            />
            <Tooltip
              content={({ active, payload }: any) => {
                if (!active || !payload || payload.length === 0) return null;
                const p = payload[0]?.payload;
                return (
                  <div className="rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono text-[10px] shadow-xl">
                    <div className="text-white font-bold">{p.name}</div>
                    <div className="text-cyan-300">P10 input → {fmt(p.low + result.currentStats.mean, scenario)} ALE</div>
                    <div className="text-amber-300">P90 input → {fmt(p.high + result.currentStats.mean, scenario)} ALE</div>
                    <div className="text-zinc-400 mt-1">Swing {fmt(p.swing, scenario)} · {p.share}% of variance</div>
                  </div>
                );
              }}
            />
            <ReferenceLine x={0} stroke="#71717a" />
            <Bar dataKey="low" stackId="s" fill="#0e7490" radius={[3, 0, 0, 3]}>
              {data.map((d, i) => (
                <Cell key={i} fill="#0e7490" />
              ))}
            </Bar>
            <Bar dataKey="high" stackId="s" fill="#f59e0b" radius={[0, 3, 3, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[10px] font-mono text-zinc-500 mt-1">
        Bars show how far mean ALE moves when each input is pinned at its P10 (cyan) or P90 (amber) anchor.
      </p>
    </div>
  );
};

const SanityBanner: React.FC<{ scenario: FairScenario; branchKey: BranchKey }> = ({ scenario, branchKey }) => {
  const findings = useMemo(() => runSanityChecks(scenario, branchKey), [scenario, branchKey]);
  const [expanded, setExpanded] = useState(false);
  if (findings.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-3 py-2 text-[11px] font-mono text-emerald-300">
        <BadgeCheck className="w-4 h-4 shrink-0" />
        <span>Pre-simulation sanity check passed — anchors are ordered and internally consistent.</span>
      </div>
    );
  }
  const errors = findings.filter(f => f.severity === 'error').length;
  const warns = findings.filter(f => f.severity === 'warn').length;
  const isBad = errors > 0;
  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        isBad ? 'border-rose-900/70 bg-rose-950/25' : 'border-amber-900/70 bg-amber-950/20'
      }`}
    >
      <button onClick={() => setExpanded(v => !v)} className="w-full flex items-center justify-between gap-2 text-left">
        <span className={`flex items-center gap-2 text-[11px] font-mono ${isBad ? 'text-rose-300' : 'text-amber-300'}`}>
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="font-bold">
            {findings.length} calibration finding{findings.length === 1 ? '' : 's'}
          </span>
          <span className="text-zinc-400">
            · {errors} error{errors === 1 ? '' : 's'} · {warns} warning{warns === 1 ? '' : 's'}
          </span>
        </span>
        {expanded ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
      </button>
      {expanded && (
        <ul className="mt-2 space-y-1.5 border-t border-zinc-800/70 pt-2">
          {findings.map(f => (
            <li key={f.id} className="flex items-start gap-2">
              {f.severity === 'error' ? (
                <XCircle className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" />
              ) : (
                <Info className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
              )}
              <div>
                <div className="text-[11px] font-semibold text-zinc-200">{f.title}</div>
                <div className="text-[10.5px] text-zinc-400 font-sans leading-snug">{f.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const BoardroomBrief: React.FC<{
  scenario: FairScenario;
  result: SimulationResult;
  onOpenPdfModal: () => void;
  onToggleBoardroom: () => void;
}> = ({ scenario, result, onOpenPdfModal, onToggleBoardroom }) => {
  const cur = result.currentStats;
  const prop = result.proposedStats;
  const topDriver = result.sensitivityReport?.topOverallDrivers?.[0];
  const tailDriver = result.sensitivityReport?.topTailLecDrivers?.[0];
  const rosi = result.returnOnControlInvestment;
  const reduction = result.riskReductionPct;

  return (
    <div className="p-5 lg:p-8 space-y-5 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-amber-500/80">Boardroom briefing</div>
          <h1 className="text-2xl lg:text-3xl font-black font-display text-[#f5efe6] mt-1">{scenario.name}</h1>
          <p className="text-xs font-mono text-[#b8a890] mt-1">
            {scenario.asset} · {scenario.threatCommunity} · {RISK_LABEL[result.currentRiskRating] || result.currentRiskRating} risk
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenPdfModal}
            className="px-3 py-2 rounded-lg bg-[#1a1510] border border-[rgba(120,90,40,0.55)] text-[#f5efe6] text-[11px] font-mono font-bold uppercase tracking-wider hover:border-amber-600"
          >
            Board PDF
          </button>
          <button
            onClick={onToggleBoardroom}
            className="px-3 py-2 rounded-lg bg-amber-950/60 border border-amber-800 text-amber-200 text-[11px] font-mono font-bold uppercase tracking-wider hover:bg-amber-900/60"
          >
            Exit
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[rgba(120,90,40,0.5)] bg-[#15120e] p-5">
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#b8a890]">Expected annual loss</div>
          <div className="text-4xl font-black font-display text-white mt-2">{fmt(cur.mean, scenario)}</div>
          <div className="text-xs font-mono text-[#8a7a65] mt-1">Budget for the average year, not the worst year.</div>
        </div>
        <div className="rounded-2xl border border-[rgba(120,90,40,0.5)] bg-[#15120e] p-5">
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#b8a890]">1-in-20 year loss</div>
          <div className="text-4xl font-black font-display text-amber-300 mt-2">{fmt(cur.p95, scenario)}</div>
          <div className="text-xs font-mono text-[#8a7a65] mt-1">Exceeded with 5% probability in any year.</div>
        </div>
        <div className="rounded-2xl border border-[rgba(120,90,40,0.5)] bg-[#15120e] p-5">
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#b8a890]">1-in-100 year loss</div>
          <div className="text-4xl font-black font-display text-rose-300 mt-2">{fmt(cur.p99, scenario)}</div>
          <div className="text-xs font-mono text-[#8a7a65] mt-1">The catastrophe scenario for capital planning.</div>
        </div>
      </div>

      {prop && (
        <div className="rounded-2xl border border-emerald-900/60 bg-[#10130f] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-500/80">Proposed control program</div>
              <div className="text-lg font-bold text-emerald-200 font-sans mt-1">
                Reduces expected loss by {reduction?.toFixed(1) ?? '0'}% — from {fmt(cur.mean, scenario)} to {fmt(prop.mean, scenario)} per year
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#b8a890]">Return on security investment</div>
              <div className={`text-3xl font-black font-display ${rosi !== undefined && rosi >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                {rosi !== undefined ? `${rosi.toFixed(0)}%` : '—'}
              </div>
            </div>
          </div>
          <div className="mt-4 h-3 rounded-full bg-[#0a0d09] border border-[rgba(16,185,129,0.25)] overflow-hidden">
            <div
              className="h-full bg-emerald-500/80"
              style={{ width: `${Math.max(2, Math.min(100, reduction || 0))}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono text-[#8a7a65] mt-1">
            <span>Inherent {fmt(cur.mean, scenario)}</span>
            <span>Residual {fmt(prop.mean, scenario)}</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[rgba(120,90,40,0.5)] bg-[#15120e] p-5">
          <div className="flex items-center gap-2 text-amber-400 text-[10px] font-mono uppercase tracking-widest">
            <TrendingUp className="w-3.5 h-3.5" /> What drives the number
          </div>
          <p className="text-sm text-[#f5efe6] font-sans mt-2 leading-relaxed">
            {topDriver
              ? `${topDriver.displayName} is the largest source of uncertainty, explaining ${topDriver.varianceContributionPct}% of the variance in annual loss.`
              : 'Run a full simulation to rank the drivers of annual loss.'}
          </p>
        </div>
        <div className="rounded-2xl border border-[rgba(120,90,40,0.5)] bg-[#15120e] p-5">
          <div className="flex items-center gap-2 text-rose-400 text-[10px] font-mono uppercase tracking-widest">
            <ShieldAlert className="w-3.5 h-3.5" /> What drives the tail
          </div>
          <p className="text-sm text-[#f5efe6] font-sans mt-2 leading-relaxed">
            {tailDriver
              ? `${tailDriver.displayName} governs the catastrophic tail. In the worst 10% of years it averages ${tailDriver.tailMeanRatio}× its normal value.`
              : 'Tail drivers appear after a high-fidelity simulation run.'}
          </p>
        </div>
        <div className="rounded-2xl border border-[rgba(120,90,40,0.5)] bg-[#15120e] p-5">
          <div className="flex items-center gap-2 text-cyan-400 text-[10px] font-mono uppercase tracking-widest">
            <CalendarClock className="w-3.5 h-3.5" /> Model provenance
          </div>
          <p className="text-sm text-[#f5efe6] font-sans mt-2 leading-relaxed">
            Open FAIR ontology · Monte Carlo simulation · {new Date(result.timestamp).toLocaleString()}.
            Findings are reproducible from the air-gapped seed.
          </p>
        </div>
      </div>
    </div>
  );
};

export const RiskStudio: React.FC<RiskStudioProps> = ({
  scenario,
  result,
  isSimulating,
  isBoardroom,
  onRunSimulation,
  onUpdateScenario,
  onOpenAiAssistant,
  onOpenNewSimulationModal,
  onOpenQuickTune,
  onOpenPdfModal,
  onOpenGlossary,
  onToggleBoardroom
}) => {
  const [branchKey, setBranchKey] = useState<BranchKey>('current');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<SimulationResult | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [graphExpanded, setGraphExpanded] = useState(false);

  // Escape restores the docked graph; lock background scroll while expanded.
  useEffect(() => {
    if (!graphExpanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setGraphExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [graphExpanded]);

  useEffect(() => {
    if (isBoardroom) setGraphExpanded(false);
  }, [isBoardroom]);

  useEffect(() => {
    setBranchKey(scenario.hasProposed ? branchKey : 'current');
  }, [scenario.hasProposed]);

  // Progressive 2,000-trial preview, debounced so dragging/typing never blocks the UI.
  useEffect(() => {
    let cancelled = false;
    setPreviewBusy(true);
    const timer = window.setTimeout(async () => {
      try {
        const preview = await runSimulationAsync(scenario, 2000);
        if (!cancelled) {
          setPreviewResult(preview);
          setPreviewBusy(false);
        }
      } catch {
        if (!cancelled) setPreviewBusy(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [scenario.updatedAt, scenario.current, scenario.proposed, scenario.hasProposed]);

  const effectiveResult = useMemo(() => {
    if (!result) return previewResult;
    if (!previewResult) return result;
    return previewResult.timestamp > result.timestamp ? previewResult : result;
  }, [result, previewResult]);

  const isPreview = !!(
    previewResult &&
    (!result || previewResult.timestamp > result.timestamp)
  );

  const activeGamma =
    getLeafEstimate(scenario[branchKey], 'TC')?.confidence ??
    getLeafEstimate(scenario[branchKey], 'CF')?.confidence ??
    4;
  const confidenceId =
    SME_CONFIDENCE_LEVELS.find(level => level.gamma === activeGamma)?.id ||
    (activeGamma <= 3 ? 'low' : activeGamma <= 5 ? 'standard' : 'high');

  const handleCommit = (updated: FairScenario) => {
    onUpdateScenario(updated, true);
  };

  const handleConfidence = (id: 'low' | 'standard' | 'high') => {
    const level = SME_CONFIDENCE_LEVELS.find(l => l.id === id);
    if (!level) return;
    onUpdateScenario(applySmeConfidence(scenario, level.gamma), true);
  };

  if (isBoardroom) {
    if (!effectiveResult) {
      return (
        <div className="p-10 text-center text-[#b8a890] font-mono text-sm">
          Run a simulation to generate the boardroom briefing.
        </div>
      );
    }
    return (
      <BoardroomBrief
        scenario={scenario}
        result={effectiveResult}
        onOpenPdfModal={onOpenPdfModal}
        onToggleBoardroom={onToggleBoardroom}
      />
    );
  }

  const cur = effectiveResult?.currentStats;
  const prop = effectiveResult?.proposedStats;

  return (
    <div className="h-full flex flex-col lg:flex-row overflow-y-auto custom-scrollbar lg:overflow-hidden">
      {/* LEFT — interactive FAIR ontology */}
      <section
        className={
          graphExpanded
            ? 'fixed inset-0 z-50 w-full h-full flex flex-col min-h-0 bg-[#070708]'
            : 'w-full lg:w-[38%] xl:w-[36%] border-b lg:border-b-0 lg:border-r border-zinc-800 flex flex-col min-h-0 bg-[#070708]'
        }
      >
        <div className="px-3.5 py-2.5 border-b border-zinc-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[9px] font-mono uppercase tracking-[0.18em] text-cyan-500/80">Risk Studio</div>
            <h2 className="text-sm font-bold text-white font-sans truncate">{scenario.name}</h2>
            <div className="text-[10px] font-mono text-zinc-500 truncate">
              {scenario.asset} · {scenario.threatCommunity}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex rounded-lg border border-zinc-700 overflow-hidden">
              <button
                onClick={() => setBranchKey('current')}
                className={`px-2 py-1 text-[9px] font-mono font-bold uppercase ${
                  branchKey === 'current' ? 'bg-cyan-950 text-cyan-300' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Inherent
              </button>
              <button
                onClick={() => setBranchKey('proposed')}
                disabled={!scenario.hasProposed}
                className={`px-2 py-1 text-[9px] font-mono font-bold uppercase disabled:opacity-40 ${
                  branchKey === 'proposed' ? 'bg-emerald-950 text-emerald-300' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Residual
              </button>
            </div>
            <button
              onClick={() => setGraphExpanded(v => !v)}
              title={graphExpanded ? 'Restore panel (Esc)' : 'Expand graph to full screen'}
              aria-label={graphExpanded ? 'Restore graph panel' : 'Expand graph to full screen'}
              aria-pressed={graphExpanded}
              className="flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 hover:border-cyan-700 text-zinc-300 hover:text-cyan-300 text-[9px] font-mono font-bold uppercase transition-colors"
            >
              {graphExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className={graphExpanded ? '' : 'hidden xl:inline'}>
                {graphExpanded ? 'Restore' : 'Expand'}
              </span>
            </button>
          </div>
        </div>

        {/* SME confidence calibration */}
        <div className="px-3.5 py-2 border-b border-zinc-800/70 flex items-center justify-between gap-2">
          <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">SME confidence → PERT γ</span>
          <div className="flex rounded-lg border border-zinc-700 overflow-hidden">
            {SME_CONFIDENCE_LEVELS.map(level => (
              <button
                key={level.id}
                onClick={() => handleConfidence(level.id)}
                title={level.hint}
                className={`px-2 py-1 text-[9px] font-mono font-bold uppercase transition-colors ${
                  confidenceId === level.id
                    ? 'bg-zinc-100 text-black'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                }`}
              >
                {level.label}
              </button>
            ))}
          </div>
        </div>

        <div className={`flex-1 overflow-hidden ${graphExpanded ? 'min-h-0' : 'min-h-[360px]'}`}>
          <FairNodeGraph
            scenario={scenario}
            result={effectiveResult}
            branchKey={branchKey}
            selectedKey={selectedKey}
            onSelectKey={setSelectedKey}
            expanded={graphExpanded}
          />
        </div>

        <NodeInspectorDrawer
          scenario={scenario}
          branchKey={branchKey}
          selectedKey={selectedKey}
          onClose={() => setSelectedKey(null)}
          onCommit={handleCommit}
          onOpenGlossary={onOpenGlossary}
        />
      </section>

      {/* RIGHT — live analytics */}
      <section className="flex-1 min-w-0 overflow-y-auto custom-scrollbar bg-[#070708]">
        <div className="p-3.5 lg:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[9px] font-mono font-black uppercase tracking-widest bg-zinc-900 border border-zinc-700 text-cyan-400">
                {isPreview ? 'Live preview · 2,000' : `Committed · ${(effectiveResult?.trialsCount || scenario.simulationsCount).toLocaleString()}`}
              </span>
              {previewBusy && (
                <span className="flex items-center gap-1 text-[10px] font-mono text-zinc-500">
                  <Activity className="w-3 h-3 animate-pulse text-cyan-500" /> recalculating
                </span>
              )}
              <span className="text-[10px] font-mono text-zinc-500">
                LEF {effectiveResult?.currentBranchCalculations.lefMean.toFixed(2) ?? '—'}/yr · Vuln{' '}
                {effectiveResult?.currentBranchCalculations.vulnMeanPct.toFixed(0) ?? '—'}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onOpenQuickTune}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-mono font-bold uppercase"
              >
                Quick tune
              </button>
              <button
                onClick={onRunSimulation}
                disabled={isSimulating}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-200 disabled:opacity-50 text-black text-[10px] font-black font-mono uppercase tracking-wider"
              >
                <Play className={`w-3 h-3 fill-black ${isSimulating ? 'animate-spin' : ''}`} />
                {isSimulating ? 'Running…' : `Run ${scenario.simulationsCount.toLocaleString()}`}
              </button>
            </div>
          </div>

          <SanityBanner scenario={scenario} branchKey={branchKey} />

          {cur ? (
            <>
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
                <KpiCard
                  label="ALE · mean"
                  value={fmt(cur.mean, scenario)}
                  sub={`${RISK_LABEL[effectiveResult!.currentRiskRating]} · per year`}
                  tone="cyan"
                  icon={<Activity className="w-4 h-4 text-cyan-400" />}
                  emphasis
                />
                <KpiCard
                  label="VaR · P95"
                  value={fmt(cur.p95, scenario)}
                  sub="1-in-20 year tail"
                  tone="amber"
                  icon={<TrendingUp className="w-4 h-4 text-amber-400" />}
                />
                <KpiCard
                  label="VaR · P99"
                  value={fmt(cur.p99, scenario)}
                  sub="1-in-100 year tail"
                  tone="rose"
                  icon={<ShieldAlert className="w-4 h-4 text-rose-400" />}
                />
                <KpiCard
                  label="ROSI"
                  value={
                    effectiveResult!.returnOnControlInvestment !== undefined
                      ? `${effectiveResult!.returnOnControlInvestment.toFixed(0)}%`
                      : '—'
                  }
                  sub={
                    prop
                      ? `${effectiveResult!.riskReductionPct?.toFixed(1)}% ALE reduction`
                      : 'Add a control program'
                  }
                  tone="emerald"
                  icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
                />
              </div>

              {prop && (
                <div className="rounded-xl border border-emerald-900/60 bg-emerald-950/15 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <Layers className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300 font-bold">
                      Residual ALE {fmt(prop.mean, scenario)}
                    </span>
                    <span className="text-zinc-500">
                      (−{effectiveResult!.riskReductionPct?.toFixed(1)}%) · P95 {fmt(prop.p95, scenario)}
                    </span>
                  </div>
                  <button
                    onClick={() => setBranchKey('proposed')}
                    className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase text-emerald-300 hover:text-emerald-200"
                  >
                    Inspect residual graph <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              )}

              <LecCard scenario={scenario} result={effectiveResult!} />
              <TornadoCard scenario={scenario} result={effectiveResult!} />

              <div className="flex flex-wrap items-center gap-2 pb-3">
                <button
                  onClick={onOpenAiAssistant}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-cyan-300 text-[10px] font-mono font-bold uppercase"
                >
                  <Sparkles className="w-3.5 h-3.5" /> AI advisory
                </button>
                <button
                  onClick={onOpenNewSimulationModal}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-mono font-bold uppercase"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" /> Guided intake
                </button>
                <button
                  onClick={() => onOpenGlossary('ALE')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-mono font-bold uppercase"
                >
                  <Info className="w-3.5 h-3.5 text-zinc-400" /> FAIR lexicon
                </button>
                <button
                  onClick={onToggleBoardroom}
                  className="ml-auto flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-950/50 hover:bg-amber-900/50 border border-amber-800 text-amber-300 text-[10px] font-mono font-bold uppercase"
                >
                  <Presentation className="w-3.5 h-3.5" /> Boardroom mode
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-8 text-center">
              <Activity className="w-8 h-8 text-cyan-500 mx-auto mb-2 animate-pulse" />
              <p className="text-sm text-zinc-300 font-sans">Calibrating the first 2,000-trial preview…</p>
              <p className="text-[11px] text-zinc-500 font-mono mt-1">Charts appear as soon as the worker returns.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
