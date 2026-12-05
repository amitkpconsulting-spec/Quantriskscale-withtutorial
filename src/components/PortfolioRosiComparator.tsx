import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Check,
  Layers,
  Play,
  Presentation,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Wallet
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
  Cell
} from 'recharts';
import { FairScenario, SimulationResult } from '../types/fair';
import { formatAmount } from '../utils/distributions';
import {
  currencyCode,
  currencyLabel,
  currencyUnitsPerUsd
} from '../utils/currency';
import {
  PORTFOLIO_CONTROLS,
  applyControlsToScenario,
  buildJointLec,
  buildRosiSummary,
  controlCostInCurrency
} from '../utils/fairStudio';
import { runSimulationAsync } from '../services/simulationRunner';

interface PortfolioRosiComparatorProps {
  scenarios: FairScenario[];
  results: Record<string, SimulationResult>;
  activeScenario: FairScenario;
  isBoardroom: boolean;
  onSelectScenario: (id: string) => void;
  onUpdateScenario: (updated: FairScenario, runFull?: boolean) => void;
  onRunSimulation: () => void;
  onOpenPdfModal: () => void;
}

const fmtScenario = (v: number, scenario: FairScenario) =>
  formatAmount(v, scenario.currency, scenario.unitScale);

/** Round insurance terms to a sensible step for the active currency. */
const roundInsurance = (value: number): number => {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1e7) return Math.round(value / 1e6) * 1e6;
  if (value >= 1e5) return Math.round(value / 1e4) * 1e4;
  return Math.round(value);
};

export const PortfolioRosiComparator: React.FC<PortfolioRosiComparatorProps> = ({
  scenarios,
  results,
  activeScenario,
  isBoardroom,
  onSelectScenario,
  onUpdateScenario,
  onRunSimulation,
  onOpenPdfModal
}) => {
  // A joint LEC is only meaningful when every member shares a currency and
  // unit scale, otherwise ₹ and $ (or $k) samples would be summed silently.
  const portfolioPool = useMemo(
    () =>
      scenarios.filter(
        s =>
          currencyCode(s.currency) === currencyCode(activeScenario.currency) &&
          s.unitScale === activeScenario.unitScale
      ),
    [scenarios, activeScenario.currency, activeScenario.unitScale]
  );
  const excludedCount = scenarios.length - portfolioPool.length;
  const excludedCurrencyCount = useMemo(() => {
    const others = scenarios.filter(s => !portfolioPool.some(p => p.id === s.id));
    return new Set(others.map(s => `${s.currency} · ${s.unitScale}`)).size;
  }, [scenarios, portfolioPool]);

  // Insurance terms are absolute amounts, so derive them from the active
  // scenario's tolerance bands rather than the legacy USD-scale defaults.
  const insuranceDefaults = useMemo(() => {
    const scale = activeScenario.unitScale || 1;
    const retention = roundInsurance(activeScenario.riskTolerance.moderateMax * scale);
    const limit = roundInsurance(activeScenario.riskTolerance.highMax * scale);
    return {
      retention,
      limit: Math.max(retention * 5, limit, retention)
    };
  }, [
    activeScenario.id,
    activeScenario.unitScale,
    activeScenario.riskTolerance.moderateMax,
    activeScenario.riskTolerance.highMax
  ]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const ordered = [
      activeScenario,
      ...scenarios.filter(
        s =>
          s.id !== activeScenario.id &&
          currencyCode(s.currency) === currencyCode(activeScenario.currency) &&
          s.unitScale === activeScenario.unitScale
      )
    ];
    return ordered.slice(0, 3).map(s => s.id);
  });
  const [selectedControls, setSelectedControls] = useState<string[]>(['mfa', 'edr', 'immutable-backups']);
  const [retention, setRetention] = useState<number>(() => insuranceDefaults.retention);
  const [limit, setLimit] = useState<number>(() => insuranceDefaults.limit);
  const [mitigatedResult, setMitigatedResult] = useState<SimulationResult | null>(null);
  const [portfolioPreviews, setPortfolioPreviews] = useState<Record<string, SimulationResult>>({});
  const [computing, setComputing] = useState(false);

  const activeResult = results[activeScenario.id] || null;
  const mitigated = useMemo(
    () => applyControlsToScenario(activeScenario, selectedControls),
    [activeScenario, selectedControls]
  );

  // Fill in 2k-trial previews for selected portfolio members that have not
  // been fully simulated yet, so the joint LEC is never silently empty.
  useEffect(() => {
    let cancelled = false;
    const missing = selectedIds.filter(id => !results[id] && !portfolioPreviews[id]);
    if (missing.length === 0) return;
    (async () => {
      for (const id of missing) {
        const scenario = scenarios.find(s => s.id === id);
        if (!scenario) continue;
        try {
          const preview = await runSimulationAsync(scenario, 2000);
          if (cancelled) return;
          setPortfolioPreviews(prev => ({ ...prev, [id]: preview }));
        } catch {
          // Leave the scenario out; the empty-state hint covers it.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedIds, scenarios, results]);

  // Preview the mitigated branch (2,000 trials) whenever controls or the model change.
  useEffect(() => {
    let cancelled = false;
    if (selectedControls.length === 0) {
      setMitigatedResult(null);
      return;
    }
    setComputing(true);
    const timer = window.setTimeout(async () => {
      try {
        const r = await runSimulationAsync(mitigated.scenario, 2000);
        if (!cancelled) {
          setMitigatedResult(r);
          setComputing(false);
        }
      } catch {
        if (!cancelled) setComputing(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selectedControls, activeScenario.updatedAt, mitigated.scenario]);

  useEffect(() => {
    setSelectedIds(prev => {
      const valid = prev.filter(id => portfolioPool.some(s => s.id === id));
      const activeInPool = portfolioPool.some(s => s.id === activeScenario.id);
      if (!activeInPool) {
        return valid.length > 0 ? valid.slice(0, 5) : portfolioPool.slice(0, 3).map(s => s.id);
      }
      if (valid.length === 0) return portfolioPool.slice(0, 3).map(s => s.id);
      if (!valid.includes(activeScenario.id)) {
        return [activeScenario.id, ...valid].slice(0, 5);
      }
      return valid;
    });
  }, [portfolioPool, activeScenario.id]);

  // Re-anchor insurance terms when the active scenario (or its tolerance) changes.
  useEffect(() => {
    setRetention(insuranceDefaults.retention);
    setLimit(insuranceDefaults.limit);
  }, [insuranceDefaults.retention, insuranceDefaults.limit]);

  const toggleScenario = (id: string) => {
    setSelectedIds(prev => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter(x => x !== id) : prev;
      }
      const next = [...prev, id];
      return next.slice(-5);
    });
  };

  const toggleControl = (id: string) => {
    setSelectedControls(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const fmtJoint = (v: number) => formatAmount(v, activeScenario.currency, 1);
  const fmtControlCost = (annualCostUSD: number) =>
    formatAmount(controlCostInCurrency(annualCostUSD, activeScenario), activeScenario.currency, 1);

  const joint = useMemo(() => {
    const selectedResults = selectedIds
      .map(id => {
        const scenario = scenarios.find(s => s.id === id);
        const result = results[id] || portfolioPreviews[id];
        if (!scenario || !result) return null;
        // Guard the joint curve against mixed currencies/unit scales.
        if (
          currencyCode(scenario.currency) !== currencyCode(activeScenario.currency) ||
          scenario.unitScale !== activeScenario.unitScale
        ) {
          return null;
        }
        const scale = scenario.unitScale || 1;
        return {
          ...result,
          sampledPointsCur: result.sampledPointsCur.map(p => ({ ...p, totalAle: p.totalAle * scale }))
        } as SimulationResult;
      })
      .filter((r): r is SimulationResult => !!r);

    return buildJointLec(selectedResults, { retention, limit }, v =>
      formatAmount(v, activeScenario.currency, 1)
    );
  }, [
    selectedIds,
    scenarios,
    results,
    portfolioPreviews,
    retention,
    limit,
    activeScenario.currency,
    activeScenario.unitScale
  ]);

  const rosi = useMemo(() => {
    const residual = mitigatedResult?.proposedBranchCalculations;
    const current = activeResult?.currentBranchCalculations;
    return buildRosiSummary(current, residual, mitigated.annualControlCostUnits);
  }, [activeResult, mitigatedResult, mitigated.annualControlCostUnits]);

  const jointChips = portfolioPool;

  if (isBoardroom) {
    return (
      <div className="p-5 lg:p-8 max-w-6xl mx-auto space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-amber-500/80">Portfolio briefing</div>
            <h1 className="text-2xl lg:text-3xl font-black font-display text-[#f5efe6] mt-1">Control investment &amp; ROSI</h1>
            <p className="text-xs font-mono text-[#b8a890] mt-1">
              {selectedControls.length} controls · {mitigated.appliedControls.map(c => c.short).join(', ') || 'no controls selected'}
            </p>
          </div>
          <button
            onClick={onOpenPdfModal}
            className="px-3 py-2 rounded-lg bg-[#1a1510] border border-[rgba(120,90,40,0.55)] text-[#f5efe6] text-[11px] font-mono font-bold uppercase tracking-wider"
          >
            Board PDF
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Inherent ALE', value: fmtScenario(rosi.inherentAle, activeScenario), tone: 'text-white' },
            { label: 'Residual ALE', value: fmtScenario(rosi.residualAle, activeScenario), tone: 'text-emerald-300' },
            { label: 'Annual control cost', value: fmtScenario(rosi.annualControlCost, activeScenario), tone: 'text-rose-300' },
            {
              label: 'Net benefit / ROSI',
              value: `${fmtScenario(rosi.netBenefit, activeScenario)} · ${rosi.rosi !== null ? rosi.rosi.toFixed(0) + '%' : '—'}`,
              tone: rosi.netBenefit >= 0 ? 'text-cyan-300' : 'text-rose-300'
            }
          ].map(card => (
            <div key={card.label} className="rounded-2xl border border-[rgba(120,90,40,0.5)] bg-[#15120e] p-5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#b8a890]">{card.label}</div>
              <div className={`text-2xl font-black font-display mt-2 ${card.tone}`}>{card.value}</div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[rgba(120,90,40,0.5)] bg-[#15120e] p-5">
          <div className="text-[10px] font-mono uppercase tracking-widest text-[#b8a890] mb-2">ROSI waterfall</div>
          <RosiWaterfall rosi={rosi} scenario={activeScenario} height={240} />
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 lg:p-5 space-y-4 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[9px] font-mono uppercase tracking-[0.18em] text-cyan-500/80">Portfolio &amp; ROSI</div>
          <h1 className="text-xl font-black font-display text-white">Control-to-FAIR Portfolio Comparator</h1>
          <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
            Controls are mapped to FAIR nodes — not flat percentage discounts. Joint LEC carries an insurance overlay.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onRunSimulation}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black text-[10px] font-black font-mono uppercase tracking-wider"
          >
            <Play className="w-3 h-3 fill-black" /> Run active full sim
          </button>
          <button
            onClick={() => onUpdateScenario(mitigated.scenario, true)}
            disabled={selectedControls.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-40 border border-emerald-700/70 text-emerald-300 text-[10px] font-mono font-bold uppercase"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Promote to proposed
          </button>
        </div>
      </div>

      {/* Portfolio scenario selection */}
      <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[9.5px] font-mono uppercase tracking-widest text-zinc-400 font-bold">
            Joint portfolio · {currencyLabel(activeScenario.currency)}{' '}
            {activeScenario.unitLabel} · select up to 5
          </span>
          <span className="text-[9px] font-mono text-zinc-500">
            {joint.scenarioCount} included · {joint.sampleSize.toLocaleString()} aligned samples
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {jointChips.map(s => {
            const active = selectedIds.includes(s.id);
            return (
              <button
                key={s.id}
                onClick={() => toggleScenario(s.id)}
                className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono transition-colors ${
                  active
                    ? 'bg-cyan-950/70 border-cyan-700 text-cyan-200'
                    : 'bg-zinc-900/60 border-zinc-700 text-zinc-400 hover:text-white'
                }`}
                title={s.name}
              >
                <span className="font-bold">{s.name.split(':')[0]}</span>
                <span className="text-zinc-500 ml-1">· {s.category.split(' ')[0]}</span>
              </button>
            );
          })}
        </div>
        {excludedCount > 0 && (
          <p className="mt-1.5 text-[9px] font-mono text-amber-400/80">
            {excludedCount} scenario{excludedCount === 1 ? '' : 's'} from {excludedCurrencyCount} other
            currency/scale {excludedCurrencyCount === 1 ? 'set' : 'sets'}{' '}
            {excludedCount === 1 ? 'is' : 'are'} excluded — a joint LEC cannot mix{' '}
            {currencyLabel(activeScenario.currency)} with other currencies.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        {/* Joint LEC + insurance */}
        <div className="xl:col-span-3 rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wide">Joint Loss Exceedance Curve</h3>
            </div>
            <div className="flex items-center gap-3 text-[9px] font-mono uppercase">
              <span className="flex items-center gap-1 text-cyan-400"><span className="w-2 h-2 rounded-full bg-cyan-400" /> Gross</span>
              <span className="flex items-center gap-1 text-emerald-400"><span className="w-2 h-2 rounded-full bg-emerald-400" /> Net of insurance</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-2">
            <div className="rounded-lg border border-zinc-800 bg-[#050505] px-2.5 py-1.5">
              <div className="text-[8.5px] font-mono uppercase text-zinc-500">Portfolio mean</div>
              <div className="text-sm font-black text-white font-display">{fmtJoint(joint.grossMean)}</div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#050505] px-2.5 py-1.5">
              <div className="text-[8.5px] font-mono uppercase text-zinc-500">Gross P95</div>
              <div className="text-sm font-black text-amber-300 font-display">{fmtJoint(joint.grossP95)}</div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#050505] px-2.5 py-1.5">
              <div className="text-[8.5px] font-mono uppercase text-zinc-500">Net P95</div>
              <div className="text-sm font-black text-emerald-300 font-display">
                {joint.netP95 !== undefined ? fmtJoint(joint.netP95) : '—'}
              </div>
            </div>
          </div>

          {joint.scenarioCount === 0 ? (
            <div className="h-56 w-full flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-800 bg-[#050505] px-6 text-center">
              <Activity className="w-5 h-5 text-cyan-500 animate-pulse" />
              <p className="text-[11px] font-mono text-zinc-400">
                Running 2,000-trial previews for the selected portfolio…
              </p>
              <p className="text-[10px] font-mono text-zinc-600">
                The joint curve appears as soon as scenarios have results.
              </p>
            </div>
          ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={joint.points} margin={{ top: 4, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="jointGross" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="jointNet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#27272a" strokeDasharray="2 4" vertical={false} />
                <XAxis
                  dataKey="exceedancePct"
                  type="number"
                  stroke="#52525b"
                  tickFormatter={v => `${v}%`}
                  tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
                  domain={['dataMin', 'dataMax']}
                  reversed
                />
                <YAxis
                  stroke="#52525b"
                  tickFormatter={fmtJoint}
                  tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
                  domain={[0, 'auto']}
                  width={54}
                />
                <Tooltip
                  content={({ active, payload }: any) => {
                    if (!active || !payload || !payload.length) return null;
                    const p = payload[0].payload;
                    return (
                      <div className="rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono text-[10px] shadow-xl">
                        <div className="text-zinc-400">Exceedance {p.exceedancePct}%</div>
                        <div className="text-cyan-300 mt-1">Gross {p.grossFormatted}</div>
                        {p.netFormatted && <div className="text-emerald-300">Net {p.netFormatted}</div>}
                      </div>
                    );
                  }}
                />
                <Area type="monotone" dataKey="gross" stroke="#22d3ee" strokeWidth={2} fill="url(#jointGross)" dot={false} />
                {joint.netP95 !== undefined && (
                  <Area
                    dataKey="net"
                    stroke="#10b981"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    fill="url(#jointNet)"
                    dot={false}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-2">
            <span className="text-[9px] font-mono uppercase text-zinc-500 flex items-center gap-1">
              <Wallet className="w-3 h-3" /> Insurance overlay
            </span>
            <label className="flex items-center gap-1 text-[9px] font-mono text-zinc-400">
              Retention
              <input
                type="number"
                value={retention}
                step={retention >= 1e7 ? 1_000_000 : 100_000}
                onChange={e => setRetention(Math.max(0, Number(e.target.value) || 0))}
                className="w-28 bg-[#050505] border border-zinc-700 rounded px-1.5 py-1 text-[10px] text-white focus:outline-none focus:border-cyan-500"
              />
              <span className="text-zinc-600">{formatAmount(retention, activeScenario.currency, 1)}</span>
            </label>
            <label className="flex items-center gap-1 text-[9px] font-mono text-zinc-400">
              Limit
              <input
                type="number"
                value={limit}
                step={limit >= 1e8 ? 10_000_000 : limit >= 1e7 ? 1_000_000 : 100_000}
                onChange={e => setLimit(Math.max(0, Number(e.target.value) || 0))}
                className="w-32 bg-[#050505] border border-zinc-700 rounded px-1.5 py-1 text-[10px] text-white focus:outline-none focus:border-cyan-500"
              />
              <span className="text-zinc-600">{formatAmount(limit, activeScenario.currency, 1)}</span>
            </label>
            <span className="text-[9px] font-mono text-zinc-600">
              Absolute terms sized to the tolerance bands · independence assumption
            </span>
          </div>
        </div>

        {/* ROSI waterfall */}
        <div className="xl:col-span-2 rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <TrendingDown className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wide">ROSI Waterfall</h3>
            </div>
            <span className="text-[9px] font-mono text-zinc-500">
              {computing ? 'recomputing…' : `${mitigated.appliedControls.length} controls`}
            </span>
          </div>
          <div className="text-[10px] font-mono text-zinc-500 mb-1">
            {activeScenario.name.split(':')[0]} · cost {fmtScenario(rosi.annualControlCost, activeScenario)}/yr
          </div>
          <RosiWaterfall rosi={rosi} scenario={activeScenario} height={200} />
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div className="rounded-lg border border-zinc-800 bg-[#050505] px-2.5 py-1.5">
              <div className="text-[8.5px] font-mono uppercase text-zinc-500">Risk reduction</div>
              <div className="text-sm font-black text-emerald-300 font-display">
                {fmtScenario(rosi.riskReduction, activeScenario)}
              </div>
              <div className="text-[9px] font-mono text-zinc-500">{rosi.riskReductionPct.toFixed(1)}% of inherent ALE</div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#050505] px-2.5 py-1.5">
              <div className="text-[8.5px] font-mono uppercase text-zinc-500">ROSI</div>
              <div className={`text-sm font-black font-display ${rosi.rosi !== null && rosi.rosi >= 0 ? 'text-cyan-300' : 'text-rose-300'}`}>
                {rosi.rosi !== null ? `${rosi.rosi.toFixed(0)}%` : '—'}
              </div>
              <div className="text-[9px] font-mono text-zinc-500">(reduction − cost) ÷ cost</div>
            </div>
          </div>
        </div>
      </div>

      {/* Controls mapped to FAIR nodes */}
      <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wide">Control-to-FAIR node mapping</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-mono text-zinc-500 uppercase">
              Annual cost{' '}
              {fmtControlCost(mitigated.appliedControls.reduce((a, c) => a + c.annualCostUSD, 0))}
            </span>
            <button
              onClick={() => setSelectedControls([])}
              className="text-[9px] font-mono uppercase text-zinc-500 hover:text-white"
            >
              Clear
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
          {PORTFOLIO_CONTROLS.map(control => {
            const on = selectedControls.includes(control.id);
            return (
              <button
                key={control.id}
                onClick={() => toggleControl(control.id)}
                className={`text-left rounded-lg border p-2.5 transition-colors ${
                  on
                    ? 'border-emerald-700/80 bg-emerald-950/25'
                    : 'border-zinc-800 bg-[#050505] hover:border-zinc-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center ${
                        on ? 'bg-emerald-500 border-emerald-400' : 'border-zinc-600'
                      }`}
                    >
                      {on && <Check className="w-3 h-3 text-black" />}
                    </span>
                    <span className={`text-[11px] font-bold font-sans ${on ? 'text-emerald-200' : 'text-zinc-200'}`}>
                      {control.name}
                    </span>
                  </div>
                  <span className="text-[9px] font-mono text-zinc-500 shrink-0">
                    {fmtControlCost(control.annualCostUSD)}/yr
                  </span>
                </div>
                <div className="mt-1 text-[9.5px] font-mono text-cyan-400/80 flex items-center gap-1">
                  <ArrowRight className="w-2.5 h-2.5" /> {control.fairstNode}
                </div>
                <p className="text-[10px] text-zinc-500 font-sans mt-0.5 leading-snug">{control.description}</p>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-zinc-800 pt-2">
          <p className="text-[9.5px] font-mono text-zinc-500">
            Toggling recomputes residual risk at 2,000 trials; promoting saves the proposed branch for the full run.
            {currencyCode(activeScenario.currency) !== 'USD' &&
              ` Catalogue costs converted at ${currencyUnitsPerUsd(activeScenario.currency)} ${currencyCode(activeScenario.currency)}/USD planning rate.`}
          </p>
          <button
            onClick={() => onSelectScenario(activeScenario.id)}
            className="text-[9px] font-mono uppercase text-zinc-500 hover:text-white flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3 text-amber-400" /> active: {activeScenario.name.split(':')[0]}
          </button>
        </div>
      </div>
    </div>
  );
};

const RosiWaterfall: React.FC<{
  rosi: ReturnType<typeof buildRosiSummary>;
  scenario: FairScenario;
  height: number;
}> = ({ rosi, scenario, height }) => {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rosi.stages} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="#27272a" strokeDasharray="2 4" vertical={false} />
          <XAxis
            dataKey="stage"
            stroke="#52525b"
            tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
            interval={0}
          />
          <YAxis
            stroke="#52525b"
            tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
            tickFormatter={v => fmtScenario(v, scenario)}
          />
          <Tooltip
            content={({ active, payload }: any) => {
              if (!active || !payload || !payload.length) return null;
              const p = payload[0]?.payload;
              const value = p.kind === 'total' || p.kind === 'net' ? p.span : p.kind === 'reduction' ? -p.span : p.span;
              return (
                <div className="rounded-lg border border-zinc-700 bg-[#09090b] px-3 py-2 font-mono text-[10px] shadow-xl">
                  <div className="text-white font-bold">{p.stage}</div>
                  <div className="text-cyan-300 mt-1">
                    {fmtScenario(Math.abs(value), scenario)} {p.kind === 'reduction' ? 'reduced' : p.kind === 'cost' ? 'spent' : ''}
                  </div>
                </div>
              );
            }}
          />
          <Bar dataKey="base" stackId="w" fill="transparent" isAnimationActive={false} />
          <Bar dataKey="span" stackId="w" radius={[3, 3, 0, 0]} isAnimationActive={false}>
            {rosi.stages.map((s, i) => (
              <Cell key={i} fill={s.color} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
