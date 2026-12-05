import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Clock,
  Database,
  FileText,
  GitCompare,
  RefreshCw,
  Server,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  Layers,
  BarChart3
} from 'lucide-react';
import { AssetRegisterItem, FairScenario, SimulationHistoryEntry, SimulationResult, ThreatRegisterItem } from '../types/fair';
import { formatAmount } from '../utils/distributions';
import { getSimulationHistory } from '../services/sqliteService';
import { AssetThreatRegister } from './AssetThreatRegister';
import { SqliteManager } from './SqliteManager';

interface GovernanceVaultProps {
  scenarios: FairScenario[];
  results: Record<string, SimulationResult>;
  assets: AssetRegisterItem[];
  threats: ThreatRegisterItem[];
  activeScenario: FairScenario;
  onAddAsset: (item: AssetRegisterItem) => void;
  onAddThreat: (item: ThreatRegisterItem) => void;
  onDatabaseReloaded: () => void;
  onOpenPdfModal: () => void;
}

const fmt = (v: number, scenario?: FairScenario) =>
  formatAmount(v, scenario?.currency || '$', scenario?.unitScale || 1);

const ratingClasses: Record<string, string> = {
  VL: 'bg-emerald-950 text-emerald-300 border-emerald-800',
  L: 'bg-emerald-950 text-emerald-300 border-emerald-800',
  M: 'bg-amber-950 text-amber-300 border-amber-800',
  SG: 'bg-orange-950 text-orange-300 border-orange-800',
  H: 'bg-rose-950 text-rose-300 border-rose-800',
  SV: 'bg-rose-950 text-rose-200 border-rose-700'
};

interface DiffRow {
  label: string;
  left: string;
  right: string;
  delta: string;
  direction: 'up' | 'down' | 'flat';
  positiveIsGood?: boolean;
}

export const GovernanceVault: React.FC<GovernanceVaultProps> = ({
  scenarios,
  results,
  assets,
  threats,
  activeScenario,
  onAddAsset,
  onAddThreat,
  onDatabaseReloaded,
  onOpenPdfModal
}) => {
  const [activeTab, setActiveTab] = useState<'timeline' | 'catalogues'>('timeline');
  const [history, setHistory] = useState<SimulationHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const [showSql, setShowSql] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const entries = await getSimulationHistory();
      setHistory(entries);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const scenarioById = useMemo(() => {
    const map = new Map<string, FairScenario>();
    scenarios.forEach(s => map.set(s.id, s));
    return map;
  }, [scenarios]);

  const toggleRun = (id: string) => {
    setSelectedRunIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      const next = [...prev, id];
      return next.length > 2 ? next.slice(next.length - 2) : next;
    });
  };

  const selectedRuns = selectedRunIds
    .map(id => history.find(h => h.id === id))
    .filter((r): r is SimulationHistoryEntry => !!r);

  const diffRows = useMemo<DiffRow[]>(() => {
    if (selectedRuns.length !== 2) return [];
    const [a, b] = selectedRuns;
    const sa = scenarioById.get(a.scenarioId);
    const sb = scenarioById.get(b.scenarioId);
    const pa = a.params;
    const pb = b.params;
    const rows: DiffRow[] = [];

    const numeric = (
      label: string,
      va: number | undefined,
      vb: number | undefined,
      format: (v: number) => string
    ) => {
      if (va === undefined || vb === undefined) return;
      const delta = vb - va;
      rows.push({
        label,
        left: format(va),
        right: format(vb),
        delta: `${delta >= 0 ? '+' : ''}${format(delta)}`,
        direction: Math.abs(delta) < 1e-9 ? 'flat' : delta > 0 ? 'up' : 'down'
      });
    };

    if (pa && pb) {
      numeric('TEF (mode)', pa.tefMode, pb.tefMode, v => `${v.toFixed(2)}/yr`);
      numeric('Vulnerability', pa.vulnPct, pb.vulnPct, v => `${v.toFixed(1)}%`);
      numeric('Threat Capability', pa.threatCapabilityMode, pb.threatCapabilityMode, v => v.toFixed(0));
      numeric('Resistance Strength', pa.resistanceStrengthMode, pb.resistanceStrengthMode, v => v.toFixed(0));
      numeric('Primary Loss (mode)', pa.primaryLossMode, pb.primaryLossMode, v => fmt(v, sa || sb));
      numeric('Secondary Loss (mode)', pa.secondaryLossMode, pb.secondaryLossMode, v => fmt(v, sa || sb));
      numeric('SLEF (mode)', pa.slefMode, pb.slefMode, v => `${v.toFixed(1)}%`);
      numeric('Annual control cost', pa.proposedControlCost, pb.proposedControlCost, v => fmt(v, sa || sb));
    }

    numeric('ALE mean', a.curMean, b.curMean, v => fmt(v, sa || sb));
    numeric('VaR P90', a.curP90, b.curP90, v => fmt(v, sa || sb));
    numeric('VaR P95', a.curP95, b.curP95, v => fmt(v, sa || sb));
    if (a.propMean !== undefined && b.propMean !== undefined) {
      numeric('Residual ALE mean', a.propMean, b.propMean, v => fmt(v, sa || sb));
    }
    if (a.reductionPct !== undefined && b.reductionPct !== undefined) {
      numeric('Risk reduction', a.reductionPct, b.reductionPct, v => `${v.toFixed(1)}%`);
    }

    return rows;
  }, [selectedRuns, scenarioById]);

  const latestRunByScenario = useMemo(() => {
    const map = new Map<string, SimulationHistoryEntry>();
    for (const entry of history) {
      if (!map.has(entry.scenarioId)) map.set(entry.scenarioId, entry);
    }
    return map;
  }, [history]);

  return (
    <div className="p-3.5 lg:p-5 space-y-4 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-[9px] font-mono uppercase tracking-[0.18em] text-cyan-500/80">Governance &amp; Data Vault</div>
          <h1 className="text-xl font-black font-display text-white">Run History, Registers &amp; Board Reporting</h1>
          <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
            Every Monte Carlo run is persisted to air-gapped SQLite. Pick two runs to diff their parameters and VaR.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadHistory}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-mono font-bold uppercase"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={onOpenPdfModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black text-[10px] font-black font-mono uppercase tracking-wider"
          >
            <FileText className="w-3.5 h-3.5" /> Board PDF
          </button>
        </div>
      </div>

      {/* Vault summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {[
          { label: 'Scenarios stored', value: scenarios.length.toString(), icon: <Layers className="w-4 h-4 text-cyan-400" /> },
          { label: 'Runs persisted', value: history.length.toString(), icon: <BarChart3 className="w-4 h-4 text-amber-400" /> },
          { label: 'Assets catalogued', value: assets.length.toString(), icon: <Server className="w-4 h-4 text-emerald-400" /> },
          { label: 'Threat communities', value: threats.length.toString(), icon: <ShieldAlert className="w-4 h-4 text-rose-400" /> }
        ].map(card => (
          <div key={card.label} className="rounded-xl border border-zinc-800 bg-[#09090b] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">{card.label}</span>
              {card.icon}
            </div>
            <div className="text-xl font-black font-display text-white mt-1">{card.value}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1 bg-[#09090b] border border-zinc-800 rounded-xl p-1.5 w-fit">
        <button
          onClick={() => setActiveTab('timeline')}
          className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider transition-colors ${
            activeTab === 'timeline' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Run timeline &amp; diff
        </button>
        <button
          onClick={() => setActiveTab('catalogues')}
          className={`px-3 py-1.5 rounded-lg text-[10px] font-mono font-bold uppercase tracking-wider transition-colors ${
            activeTab === 'catalogues' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Asset &amp; threat catalogues
        </button>
      </div>

      {activeTab === 'timeline' && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
          {/* Timeline */}
          <div className="xl:col-span-3 rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wide">Simulation Run Timeline</h3>
              </div>
              <span className="text-[9px] font-mono uppercase text-zinc-500">
                {selectedRunIds.length}/2 selected for diff
              </span>
            </div>

            {loading && history.length === 0 ? (
              <div className="py-10 text-center text-[11px] font-mono text-zinc-500">Loading persisted runs…</div>
            ) : history.length === 0 ? (
              <div className="py-10 text-center">
                <Archive className="w-8 h-8 text-zinc-700 mx-auto mb-2" />
                <p className="text-sm text-zinc-300 font-sans">No runs persisted yet.</p>
                <p className="text-[10.5px] font-mono text-zinc-500 mt-1">
                  Run a simulation in Risk Studio — history is written automatically.
                </p>
              </div>
            ) : (
              <ol className="relative border-l border-zinc-800 ml-2 space-y-2.5">
                {history.slice(0, 40).map(entry => {
                  const scenario = scenarioById.get(entry.scenarioId);
                  const selected = selectedRunIds.includes(entry.id);
                  const rating = entry.rating || entry.params?.riskRating || 'M';
                  return (
                    <li key={entry.id} className="ml-4">
                      <span
                        className={`absolute -left-[7px] mt-2.5 w-3 h-3 rounded-full border-2 ${
                          selected ? 'bg-cyan-400 border-cyan-200' : 'bg-[#09090b] border-zinc-600'
                        }`}
                      />
                      <button
                        onClick={() => toggleRun(entry.id)}
                        className={`w-full text-left rounded-lg border px-3 py-2 transition-colors ${
                          selected
                            ? 'border-cyan-700 bg-cyan-950/25'
                            : 'border-zinc-800 bg-[#050505] hover:border-zinc-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-white font-sans truncate">
                              {scenario ? scenario.name : entry.scenarioId}
                            </div>
                            <div className="text-[9.5px] font-mono text-zinc-500 mt-0.5">
                              {new Date(entry.timestamp).toLocaleString()} · {entry.trials.toLocaleString()} trials ·{' '}
                              {scenario ? formatAmount(entry.curMean, scenario.currency, scenario.unitScale) : entry.curMean.toFixed(0)} ALE
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${ratingClasses[rating] || ratingClasses.M}`}>
                              {rating}
                            </span>
                            {selected && <span className="text-[9px] font-mono text-cyan-400 font-bold">DIFF</span>}
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 mt-1.5">
                          <div>
                            <div className="text-[8px] font-mono uppercase text-zinc-600">P90</div>
                            <div className="text-[10px] font-mono text-zinc-300">
                              {scenario ? formatAmount(entry.curP90, scenario.currency, scenario.unitScale) : entry.curP90.toFixed(0)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[8px] font-mono uppercase text-zinc-600">P95</div>
                            <div className="text-[10px] font-mono text-amber-300">
                              {scenario ? formatAmount(entry.curP95, scenario.currency, scenario.unitScale) : entry.curP95.toFixed(0)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[8px] font-mono uppercase text-zinc-600">Reduction</div>
                            <div className="text-[10px] font-mono text-emerald-300">
                              {entry.reductionPct !== undefined ? `${entry.reductionPct.toFixed(1)}%` : '—'}
                            </div>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Diff panel */}
          <div className="xl:col-span-2 rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
            <div className="flex items-center gap-2 mb-2">
              <GitCompare className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wide">Parameter &amp; VaR Diff</h3>
            </div>

            {selectedRuns.length !== 2 ? (
              <div className="py-8 text-center">
                <GitCompare className="w-7 h-7 text-zinc-700 mx-auto mb-2" />
                <p className="text-[11px] font-mono text-zinc-500">
                  Select exactly two runs on the timeline to compare parameters and Value-at-Risk.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  {selectedRuns.map((run, idx) => {
                    const scenario = scenarioById.get(run.scenarioId);
                    return (
                      <div key={run.id} className="rounded-lg border border-zinc-800 bg-[#050505] p-2">
                        <div className={`text-[8.5px] font-mono uppercase font-bold ${idx === 0 ? 'text-cyan-400' : 'text-amber-400'}`}>
                          Run {idx === 0 ? 'A · baseline' : 'B · comparison'}
                        </div>
                        <div className="text-[10px] font-sans text-white font-semibold truncate mt-0.5">
                          {scenario ? scenario.name.split(':')[0] : run.scenarioId}
                        </div>
                        <div className="text-[8.5px] font-mono text-zinc-500">
                          {new Date(run.timestamp).toLocaleDateString()} · {run.trials.toLocaleString()} trials
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="overflow-hidden rounded-lg border border-zinc-800">
                  <table className="w-full text-[10px] font-mono">
                    <thead className="bg-[#050505] text-zinc-500">
                      <tr>
                        <th className="text-left px-2 py-1.5 font-bold uppercase text-[8.5px]">Parameter</th>
                        <th className="text-right px-2 py-1.5 font-bold uppercase text-[8.5px]">A</th>
                        <th className="text-right px-2 py-1.5 font-bold uppercase text-[8.5px]">B</th>
                        <th className="text-right px-2 py-1.5 font-bold uppercase text-[8.5px]">Δ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diffRows.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-2 py-3 text-center text-zinc-500">
                            These runs have no parameter summary (legacy entries). VaR rows appear when present.
                          </td>
                        </tr>
                      )}
                      {diffRows.map(row => (
                        <tr key={row.label} className="border-t border-zinc-800/70">
                          <td className="px-2 py-1.5 text-zinc-300">{row.label}</td>
                          <td className="px-2 py-1.5 text-right text-cyan-300">{row.left}</td>
                          <td className="px-2 py-1.5 text-right text-amber-300">{row.right}</td>
                          <td
                            className={`px-2 py-1.5 text-right font-bold ${
                              row.direction === 'flat' ? 'text-zinc-500' : row.direction === 'up' ? 'text-rose-300' : 'text-emerald-300'
                            }`}
                          >
                            {row.delta}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[9px] font-mono text-zinc-600 mt-2">
                  Diff is computed from persisted parameter summaries — no Monte Carlo replay required.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === 'catalogues' && (
        <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3">
          <AssetThreatRegister
            assets={assets}
            threats={threats}
            currency={activeScenario.currency}
            onAddAsset={onAddAsset}
            onAddThreat={onAddThreat}
          />
        </div>
      )}

      {/* SQL power console */}
      <div className="rounded-xl border border-zinc-800 bg-[#09090b] overflow-hidden">
        <button
          onClick={() => setShowSql(v => !v)}
          className="w-full flex items-center justify-between px-3.5 py-2.5 hover:bg-zinc-900/50"
        >
          <span className="flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold text-white font-sans uppercase tracking-wide">SQLite SQL power console</span>
            <span className="text-[9px] font-mono text-zinc-500 uppercase">air-gapped WebAssembly</span>
          </span>
          {showSql ? <ChevronDown className="w-4 h-4 text-zinc-400" /> : <ChevronRight className="w-4 h-4 text-zinc-400" />}
        </button>
        {showSql && (
          <div className="border-t border-zinc-800 p-3">
            <SqliteManager onDatabaseReloaded={onDatabaseReloaded} />
          </div>
        )}
      </div>

      {/* Latest per scenario strip */}
      <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
        <div className="flex items-center gap-2 mb-2">
          <Archive className="w-4 h-4 text-zinc-400" />
          <h3 className="text-xs font-bold text-white font-sans uppercase tracking-wide">Latest persisted run per scenario</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
          {scenarios.map(scenario => {
            const run = latestRunByScenario.get(scenario.id);
            const live = results[scenario.id];
            return (
              <div key={scenario.id} className="rounded-lg border border-zinc-800 bg-[#050505] px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold text-zinc-200 font-sans truncate">{scenario.name.split(':')[0]}</span>
                  <span className="text-[8.5px] font-mono uppercase text-zinc-600">{scenario.category.split(' ')[0]}</span>
                </div>
                {run ? (
                  <div className="flex items-center justify-between text-[9.5px] font-mono mt-1">
                    <span className="text-zinc-500">{new Date(run.timestamp).toLocaleDateString()}</span>
                    <span className="text-cyan-300">
                      {formatAmount(run.curMean, scenario.currency, scenario.unitScale)} mean
                    </span>
                    <span className="text-amber-300">
                      {formatAmount(run.curP95, scenario.currency, scenario.unitScale)} P95
                    </span>
                  </div>
                ) : live ? (
                  <div className="flex items-center justify-between text-[9.5px] font-mono mt-1">
                    <span className="text-zinc-500">live only</span>
                    <span className="text-cyan-300">{formatAmount(live.currentStats.mean, scenario.currency, scenario.unitScale)} mean</span>
                  </div>
                ) : (
                  <div className="text-[9.5px] font-mono text-zinc-600 mt-1">No run recorded</div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
