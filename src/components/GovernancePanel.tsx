import React, { useState, useEffect } from 'react';
import {
  History,
  Database,
  Shield,
  AlertCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Download,
  Play,
  RefreshCw
} from 'lucide-react';
import { FairScenario, SimulationResult, AssetRegisterItem, ThreatRegisterItem, ScenarioSnapshot } from '../types/fair';
import { executeSqlQuery } from '../services/sqliteService';
import { formatAmount } from '../utils/distributions';

interface GovernancePanelProps {
  scenarios: FairScenario[];
  simulations: Record<string, SimulationResult>;
  assets: AssetRegisterItem[];
  threats: ThreatRegisterItem[];
  onNavigateToBuilder?: () => void;
  onOpenPdfModal?: () => void;
}

type ActiveTab = 'run-history' | 'registers' | 'sql-console';

export const GovernancePanel: React.FC<GovernancePanelProps> = ({
  scenarios,
  simulations,
  assets,
  threats,
  onNavigateToBuilder,
  onOpenPdfModal
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('run-history');
  const [snapshotsByScenario, setSnapshotsByScenario] = useState<Record<string, ScenarioSnapshot[]>>({});
  const [isLoadingSnapshots, setIsLoadingSnapshots] = useState<boolean>(true);
  const [expandedRegister, setExpandedRegister] = useState<'assets' | 'threats' | null>(null);
  const [sqlQuery, setSqlQuery] = useState<string>('SELECT id, name, asset, threat_community, status FROM scenarios;');
  const [sqlResult, setSqlResult] = useState<any>(null);
  const [isExecutingSql, setIsExecutingSql] = useState<boolean>(false);

  // Fetch all snapshots for all scenarios
  useEffect(() => {
    const loadAllSnapshots = async () => {
      setIsLoadingSnapshots(true);
      const allSnapshots: Record<string, ScenarioSnapshot[]> = {};

      for (const scenario of scenarios) {
        try {
          const db = await import('../services/sqliteService');
          const snaps = await db.getScenarioSnapshots(scenario.id);
          if (snaps && snaps.length > 0) {
            allSnapshots[scenario.id] = snaps;
          }
        } catch (err) {
          console.warn('Failed to load snapshots for scenario:', scenario.id, err);
        }
      }

      setSnapshotsByScenario(allSnapshots);
      setIsLoadingSnapshots(false);
    };

    if (scenarios.length > 0) {
      loadAllSnapshots();
    } else {
      setIsLoadingSnapshots(false);
    }
  }, [scenarios]);

  // Fetch all snapshots for timeline (aggregate)
  const allSnapshots: ScenarioSnapshot[] = (Object.values(snapshotsByScenario) as ScenarioSnapshot[][])
    .flat()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const handleRunSql = async () => {
    if (!sqlQuery.trim()) return;
    setIsExecutingSql(true);
    try {
      const result = await executeSqlQuery(sqlQuery);
      setSqlResult(result);
    } catch (err) {
      console.error('SQL execution error:', err);
      setSqlResult({ columns: ['Error'], values: [[String(err)]], rowCount: 0 });
    } finally {
      setIsExecutingSql(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, { color: string; label: string }> = {
      'Draft': { color: 'bg-zinc-700 text-zinc-300', label: 'Draft' },
      'Approved': { color: 'bg-emerald-900 text-emerald-300', label: 'Approved' },
      'Archived': { color: 'bg-rose-900 text-rose-300', label: 'Archived' }
    };
    const cfg = config[status] || config['Draft'];
    return <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${cfg.color}`}>{cfg.label}</span>;
  };

  const getRiskRatingColor = (rating: string) => {
    const colors: Record<string, string> = {
      'VL': 'text-emerald-400 bg-emerald-950',
      'L': 'text-emerald-400 bg-emerald-950',
      'M': 'text-amber-400 bg-amber-950',
      'SG': 'text-orange-400 bg-orange-950',
      'H': 'text-rose-400 bg-rose-950',
      'SV': 'text-rose-300 bg-rose-900'
    };
    return colors[rating] || 'text-zinc-400 bg-zinc-800';
  };

  return (
    <div className="p-4 lg:p-6 w-full space-y-6 min-h-full">
      {/* Header with PDF Export Button */}
      <div className="w-full bg-[#09090b] bg-gradient-to-r from-[#09090b] via-[#0d0e14] to-[#09090b] border border-zinc-800 rounded-xl p-5 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-black text-white font-display uppercase tracking-tight">Governance & Data Vault</h2>
          <p className="text-xs text-zinc-400 font-mono mt-1">
            Run history timeline, asset/threat registers, and SQLite query console
          </p>
        </div>
        <div className="flex items-center space-x-3">
          {onOpenPdfModal && (
            <button
              onClick={onOpenPdfModal}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-black font-black font-display text-xs uppercase tracking-wider flex items-center space-x-2 shadow-lg transition-all"
            >
              <Download className="w-4 h-4" />
              <span>Export Board PDF</span>
            </button>
          )}
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-[#09090b] border border-zinc-800 rounded-xl p-2 font-mono">
        <div className="flex space-x-1">
          {(['run-history', 'registers', 'sql-console'] as ActiveTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 px-4 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === tab
                  ? 'bg-cyan-600 text-black shadow-md'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
            >
              {tab === 'run-history' && (
                <>
                  <History className="w-3.5 h-3.5 inline mr-1.5" />
                  <span>Run History</span>
                </>
              )}
              {tab === 'registers' && (
                <>
                  <Shield className="w-3.5 h-3.5 inline mr-1.5" />
                  <span>Registers</span>
                </>
              )}
              {tab === 'sql-console' && (
                <>
                  <Database className="w-3.5 h-3.5 inline mr-1.5" />
                  <span>SQL Console</span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-[#09090b] border border-zinc-800 rounded-xl p-5 shadow-xl">
        {/* Run History Tab - Vertical Timeline */}
        {activeTab === 'run-history' && (
          <div className="space-y-4">
            <h3 className="text-sm font-black text-white font-display uppercase tracking-wider flex items-center space-x-2">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>Run History Timeline</span>
            </h3>

            {isLoadingSnapshots ? (
              <div className="p-8 text-center text-zinc-500">
                <RefreshCw className="w-6 h-6 mx-auto text-zinc-600 animate-spin" />
                <p className="text-sm mt-2">Loading snapshot history...</p>
              </div>
            ) : allSnapshots.length === 0 ? (
              <div className="p-8 text-center text-zinc-500">
                <AlertCircle className="w-8 h-8 mx-auto text-zinc-600" />
                <p className="text-sm">No run history available.</p>
                <p className="text-xs text-zinc-600 mt-1">Complete simulations to populate the timeline.</p>
              </div>
            ) : (
              <div className="relative">
                {/* Vertical timeline line */}
                <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-zinc-800" />

                {allSnapshots.map((snap, idx) => {
                  const scenario = scenarios.find(s => s.id === snap.scenarioId);
                  const result = simulations[snap.scenarioId];
                  return (
                    <div
                      key={snap.id}
                      className="relative pl-10 mb-6 last:mb-0"
                    >
                      {/* Timeline dot */}
                      <div className="absolute left-0 flex-1 w-8 h-8 rounded-full bg-cyan-600 border-2 border-[#09090b] flex items-center justify-center shadow-lg" />
                      <div className="bg-[#050505] border border-zinc-800 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center space-x-2">
                            <span className="text-xs font-bold text-zinc-400 uppercase tracking-wider">v{snap.versionNumber}</span>
                            {scenario && getStatusBadge(scenario.status)}
                            {result && (
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getRiskRatingColor(result.currentRiskRating)}`}>
                                {result.currentRiskRating}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-zinc-500 font-mono">
                            {new Date(snap.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-white mb-1">{snap.note || 'Run completed'}</h4>
                        <div className="grid grid-cols-3 gap-4 text-xs text-zinc-400 font-mono">
                          <div>
                            <span className="text-zinc-600">TEF</span>
                            <span className="text-white font-mono">{snap.summary.tefMode.toFixed(1)}/yr</span>
                          </div>
                          <div>
                            <span className="text-zinc-600">ALE</span>
                            <span className="text-white font-mono">{formatAmount(snap.summary.primaryLossMode, scenario?.currency || '$', scenario?.unitScale || 1)}</span>
                          </div>
                          <div>
                            <span className="text-zinc-600">Sims</span>
                            <span className="text-white font-mono">{snap.simulationsCount.toLocaleString()}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Registers Tab - Collapsible Asset & Threat Tables */}
        {activeTab === 'registers' && (
          <div className="space-y-4">
            <h3 className="text-sm font-black text-white font-display uppercase tracking-wider flex items-center space-x-2 mb-4">
              <Shield className="w-4 h-4 text-cyan-400" />
              <span>Asset & Threat Catalogues</span>
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Asset Register */}
              <div className="bg-[#050505] border border-zinc-800 rounded-xl">
                <button
                  onClick={() => setExpandedRegister(expandedRegister === 'assets' ? null : 'assets')}
                  className="w-full px-4 py-3 flex items-center justify-between border-b border-zinc-800 hover:bg-[#09090b] transition-colors"
                >
                  <div className="flex items-center space-x-2">
                    <Database className="w-4 h-4 text-cyan-400" />
                    <span className="text-sm font-bold text-white">Asset Register ({assets.length})</span>
                  </div>
                  {expandedRegister === 'assets' ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                </button>
                {expandedRegister === 'assets' && (
                  <div className="p-4 max-h-[300px] overflow-y-auto">
                    {assets.length === 0 ? (
                      <p className="text-xs text-zinc-500 text-center py-4">No assets registered.</p>
                    ) : (
                      <table className="w-full text-xs font-mono">
                        <thead className="sticky top-0 bg-zinc-900 border-b border-zinc-800">
                          <tr>
                            <th className="py-2 px-3 text-left text-zinc-400">Name</th>
                            <th className="py-2 px-3 text-left text-zinc-400">Category</th>
                            <th className="py-2 px-3 text-right text-zinc-400">Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60">
                          {assets.map((asset) => (
                            <tr key={asset.id} className="hover:bg-zinc-800/40">
                              <td className="py-2 px-3 text-white">{asset.name}</td>
                              <td className="py-2 px-3 text-zinc-300">{asset.category}</td>
                              <td className="py-2 px-3 text-right text-emerald-400 font-mono">{formatAmount(asset.estimatedValue, '$', 1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>

              {/* Threat Register */}
              <div className="bg-[#050505] border border-zinc-800 rounded-xl">
                <button
                  onClick={() => setExpandedRegister(expandedRegister === 'threats' ? null : 'threats')}
                  className="w-full px-4 py-3 flex items-center justify-between border-b border-zinc-800 hover:bg-[#09090b] transition-colors"
                >
                  <div className="flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 text-rose-400" />
                    <span className="text-sm font-bold text-white">Threat Register ({threats.length})</span>
                  </div>
                  {expandedRegister === 'threats' ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
                </button>
                {expandedRegister === 'threats' && (
                  <div className="p-4 max-h-[300px] overflow-y-auto">
                    {threats.length === 0 ? (
                      <p className="text-xs text-zinc-500 text-center py-4">No threats registered.</p>
                    ) : (
                      <table className="w-full text-xs font-mono">
                        <thead className="sticky top-0 bg-zinc-900 border-b border-zinc-800">
                          <tr>
                            <th className="py-2 px-3 text-left text-zinc-400">Name</th>
                            <th className="py-2 px-3 text-left text-zinc-400">Category</th>
                            <th className="py-2 px-3 text-left text-zinc-400">T-Cap</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/60">
                          {threats.map((threat) => (
                            <tr key={threat.id} className="hover:bg-zinc-800/40">
                              <td className="py-2 px-3 text-white">{threat.name}</td>
                              <td className="py-2 px-3 text-xs text-zinc-300">{threat.category}</td>
                              <td className="py-2 px-3 text-xs text-amber-400 font-mono">{threat.capabilityLevel}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* SQL Console Tab - Inline from SqliteManager */}
        {activeTab === 'sql-console' && (
          <div className="space-y-4">
            <h3 className="text-sm font-black text-white font-display uppercase tracking-wider flex items-center space-x-2">
              <Database className="w-4 h-4 text-cyan-400" />
              <span>SQLite Query Console</span>
            </h3>

            <div>
              <textarea
                value={sqlQuery}
                onChange={(e) => setSqlQuery(e.target.value)}
                rows={3}
                className="w-full bg-[#050505] border border-zinc-700 rounded-lg p-3 text-white font-mono text-xs focus:border-cyan-500 focus:outline-none leading-relaxed"
                placeholder="SELECT * FROM scenarios WHERE status = 'Approved';"
              />
            </div>

            <button
              onClick={handleRunSql}
              disabled={isExecutingSql}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-black font-black font-display text-xs uppercase tracking-wider flex items-center space-x-2 shadow transition-all active:scale-98"
            >
              <Play className="w-3.5 h-3.5 fill-black" />
              <span>{isExecutingSql ? 'Executing...' : 'Execute SQL'}</span>
            </button>

            {sqlResult && (
              <div className="mt-4 border-t border-zinc-800 pt-3">
                <div className="flex items-center justify-between text-xs text-zinc-400 font-mono">
                  <span>{sqlResult.rowCount} rows returned</span>
                  <span>Time: {sqlResult.executionTimeMs} ms</span>
                </div>
                <div className="mt-2 overflow-x-auto max-h-[280px] overflow-y-auto border border-zinc-800 rounded-lg bg-[#050505]">
                  <table className="w-full text-xs text-left">
                    <thead className="sticky top-0 bg-zinc-900 border-b border-zinc-800 text-zinc-400 font-mono uppercase text-[10px] tracking-wider">
                      <tr>
                        {sqlResult.columns.map((col: string, idx: number) => (
                          <th key={idx} className="py-2.5 px-3">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60 font-mono text-zinc-200">
                      {sqlResult.values && sqlResult.values.map((row: any[], rIdx: number) => (
                        <tr key={rIdx} className="hover:bg-zinc-800/40">
                          {row.map((cell: any, cIdx: number) => (
                            <td key={cIdx} className="py-2 px-3 whitespace-nowrap max-w-[280px] truncate text-[11px]">
                              {cell === null ? <span className="text-zinc-600">NULL</span> : String(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};