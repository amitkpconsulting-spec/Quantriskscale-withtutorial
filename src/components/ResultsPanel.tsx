import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  AreaChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  BarChart,
  Cell,
  ScatterChart,
  Scatter
} from 'recharts';
import {
  TrendingDown,
  TrendingUp,
  AlertOctagon,
  Clock,
  Database,
  Activity,
  ArrowRight,
  ShieldCheck,
  Zap,
  Info,
  CheckCircle2,
  Sparkles,
  BarChart3,
  Scale,
  FileText,
  Plus,
  HelpCircle,
  BookOpen,
  Sliders,
  Download,
  Search,
  Filter,
  Layers,
  Target,
  Wallet,
  TrendingDown as TrendingDownIcon
} from 'lucide-react';
import { FairScenario, SimulationResult, PercentileStats, HistogramBin, LossExceedancePoint } from '../types/fair';
import { formatAmount } from '../utils/distributions';
import { RiskGauge } from './RiskGauge';
import {
  HistogramCustomTooltip,
  LecCustomTooltip,
  LossFormsCustomTooltip
} from './FairChartTooltips';
import { SensitivityTornadoViewer } from './SensitivityTornadoViewer';
import { D3FatTailHistogram } from './D3FatTailHistogram';

type ChartTab = 'histogram' | 'lec' | 'forms' | 'sensitivity' | 'heatmap' | 'scatter';

interface ResultsPanelProps {
  scenario: FairScenario;
  result: SimulationResult | null;
  onRunSimulation: () => void;
  isSimulating: boolean;
  activeChartTab: ChartTab;
  onTabChange: (tab: string) => void;
  isBoardroom: boolean;
}

const CHART_TABS: { id: ChartTab; label: string; boardroomLabel: string; icon: React.ReactNode }[] = [
  { id: 'histogram', label: 'Loss Distribution', boardroomLabel: 'Distribution', icon: <Activity className="w-3.5 h-3.5" /> },
  { id: 'lec', label: 'Loss Exceedance (LEC)', boardroomLabel: 'Exceedance', icon: <TrendingDown className="w-3.5 h-3.5" /> },
  { id: 'forms', label: 'Loss Forms Breakdown', boardroomLabel: 'Loss Forms', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'sensitivity', label: 'Sensitivity & Tornado', boardroomLabel: 'Sensitivity', icon: <Scale className="w-3.5 h-3.5" /> },
  { id: 'heatmap', label: 'Risk Heatmap', boardroomLabel: 'Heatmap', icon: <Target className="w-3.5 h-3.5" /> },
  { id: 'scatter', label: 'Scatter & Correlation', boardroomLabel: 'Scatter', icon: <Zap className="w-3.5 h-3.5" /> }
];

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  scenario,
  result,
  onRunSimulation,
  isSimulating,
  activeChartTab,
  onTabChange,
  isBoardroom
}) => {
  const [histogramEngine, setHistogramEngine] = useState<'d3' | 'classic'>('d3');
  const [logScaleLec, setLogScaleLec] = useState<boolean>(false);
  const [ciLevel, setCiLevel] = useState<'90' | '80' | '99'>('90');
  const [showPercentileGuideBar, setShowPercentileGuideBar] = useState<boolean>(!isBoardroom);
  const [selectedPercentileGuide, setSelectedPercentileGuide] = useState<'P10' | 'P50' | 'MEAN' | 'P90' | 'P95' | 'P99' | 'CI' | null>(isBoardroom ? null : 'P90');

  // Empty state when no result
  if (!result) {
    return (
      <div className="w-full flex flex-col items-center justify-center min-h-[500px] p-8 text-center">
        <div className="w-20 h-20 rounded-2xl bg-cyan-950/60 border border-cyan-500/30 flex items-center justify-center mb-6 text-cyan-400">
          <Activity className="w-10 h-10 animate-pulse" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">{isBoardroom ? 'Executive View' : 'Simulation Results'}</h2>
        <p className="text-sm text-slate-400 max-w-md mb-6">
          Run a Monte Carlo simulation for <strong className="text-white">{scenario.name}</strong> to compute ALE, Value at Risk, and loss distributions.
        </p>
        <button
          onClick={onRunSimulation}
          disabled={isSimulating}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold text-sm shadow-lg shadow-cyan-950/50 flex items-center space-x-2 transition-all active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Zap className="w-4 h-4" />
          <span>Execute {scenario.simulationsCount.toLocaleString()} Trial Monte Carlo</span>
        </button>
        {isBoardroom && (
          <p className="text-xs text-slate-500 mt-4 font-mono">
            Results will display as executive KPIs with plain-English takeaways
          </p>
        )}
      </div>
    );
  }

  // Extract data
  const cur = result.currentStats;
  const prop = result.proposedStats;
  const hasProposed = scenario.hasProposed && !!prop;
  const targetPct = scenario.riskTolerance.targetPercentile || 90;
  const targetLoss = targetPct === 95 ? cur.p95 : cur.p90;
  const propTargetLoss = hasProposed ? (targetPct === 95 ? prop!.p95 : prop!.p90) : undefined;

  // Confidence interval helper
  const getCiBounds = useMemo(() => {
    return (stats: PercentileStats) => {
      if (ciLevel === '80') {
        return { lower: stats.p10, upper: stats.p90, label: '80% CI (10th–90th)' };
      }
      if (ciLevel === '99') {
        return { lower: stats.min, upper: stats.p99, label: '99% CI (Min–99th)' };
      }
      const lower = stats.p05 !== undefined ? stats.p05 : stats.p10;
      return { lower, upper: stats.p95, label: '90% CI (5th–95th)' };
    };
  }, [ciLevel]);

  const aleCi = getCiBounds(cur);
  const propCi = hasProposed ? getCiBounds(prop!) : null;
  const lefCi = getCiBounds(result.currentLefStats);
  const downtimeCi = getCiBounds(result.currentDowntimeStats);
  const dataLossCi = getCiBounds(result.currentDataLossStats);

  // ROSI calculation
  const rosi = result.returnOnControlInvestment;

  // Loss Forms Data
  const lossFormsData = useMemo(() => [
    {
      form: 'Productivity',
      Current_Primary: scenario.current.primaryLoss.productivity.mode,
      Current_Secondary: scenario.current.secondaryLoss.productivity.mode,
      Proposed_Primary: scenario.proposed?.primaryLoss.productivity.mode || 0,
      Proposed_Secondary: scenario.proposed?.secondaryLoss.productivity.mode || 0
    },
    {
      form: 'Response',
      Current_Primary: scenario.current.primaryLoss.response.mode,
      Current_Secondary: scenario.current.secondaryLoss.response.mode,
      Proposed_Primary: scenario.proposed?.primaryLoss.response.mode || 0,
      Proposed_Secondary: scenario.proposed?.secondaryLoss.response.mode || 0
    },
    {
      form: 'Replacement',
      Current_Primary: scenario.current.primaryLoss.replacement.mode,
      Current_Secondary: scenario.current.secondaryLoss.replacement.mode,
      Proposed_Primary: scenario.proposed?.primaryLoss.replacement.mode || 0,
      Proposed_Secondary: scenario.proposed?.secondaryLoss.replacement.mode || 0
    },
    {
      form: 'Fines & Judg.',
      Current_Primary: scenario.current.primaryLoss.finesAndJudgements.mode,
      Current_Secondary: scenario.current.secondaryLoss.finesAndJudgements.mode,
      Proposed_Primary: scenario.proposed?.primaryLoss.finesAndJudgements.mode || 0,
      Proposed_Secondary: scenario.proposed?.secondaryLoss.finesAndJudgements.mode || 0
    },
    {
      form: 'Comp. Adv.',
      Current_Primary: scenario.current.primaryLoss.competitiveAdvantage.mode,
      Current_Secondary: scenario.current.secondaryLoss.competitiveAdvantage.mode,
      Proposed_Primary: scenario.proposed?.primaryLoss.competitiveAdvantage.mode || 0,
      Proposed_Secondary: scenario.proposed?.secondaryLoss.competitiveAdvantage.mode || 0
    },
    {
      form: 'Reputation',
      Current_Primary: scenario.current.primaryLoss.reputation.mode,
      Current_Secondary: scenario.current.secondaryLoss.reputation.mode,
      Proposed_Primary: scenario.proposed?.primaryLoss.reputation.mode || 0,
      Proposed_Secondary: scenario.proposed?.secondaryLoss.reputation.mode || 0
    }
  ], [scenario]);

  // Scatter plot data (sampled points for correlation view)
  const scatterData = useMemo(() => {
    const points = result.sampledPointsCur.slice(0, 500);
    return points.map((p, i) => ({
      x: p.lef,
      y: p.totalAle,
      primary: p.primaryAle,
      secondary: p.secondaryAle,
      downtime: p.serviceDowntimeHours,
      dataLoss: p.dataRecordsLoss,
      id: i
    }));
  }, [result.sampledPointsCur]);

  // ---- BOARDROOM EXECUTIVE KPI RIBBON ----
  const BoardroomKpiRibbon = () => {
    const riskReduction = hasProposed ? result.riskReductionPct : 0;
    const riskReductionDollar = hasProposed ? result.riskReductionDollar : 0;
    const controlCost = scenario.proposedControlCost || 0;
    const netBenefit = riskReductionDollar - controlCost;

    return (
      <div className="w-full grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4 p-4 bg-gradient-to-r from-zinc-950/80 via-zinc-900/90 to-zinc-950/80 border border-zinc-800 rounded-xl shadow-xl">
        {/* ALE */}
        <div className="flex flex-col items-center p-3 bg-zinc-900/50 border border-zinc-800 rounded-lg">
          <div className="flex items-center space-x-1.5 text-xs font-mono text-zinc-400 mb-1">
            <Database className="w-3.5 h-3.5" />
            <span className="uppercase tracking-wider">Annual Loss Exposure</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-cyan-400 font-mono">
            {formatAmount(cur.mean, scenario.currency, scenario.unitScale)}
            <span className="text-xs font-normal text-zinc-400 ml-1">/yr</span>
          </div>
          <div className="text-[10px] text-zinc-500 font-mono mt-1">
            Expected average across {scenario.simulationsCount.toLocaleString()} trials
          </div>
        </div>

        {/* P95 VaR */}
        <div className="flex flex-col items-center p-3 bg-zinc-900/50 border border-amber-800/40 rounded-lg">
          <div className="flex items-center space-x-1.5 text-xs font-mono text-zinc-400 mb-1">
            <AlertOctagon className="w-3.5 h-3.5 text-amber-400" />
            <span className="uppercase tracking-wider">P95 Value at Risk</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono">
            {formatAmount(cur.p95, scenario.currency, scenario.unitScale)}
          </div>
          <div className="text-[10px] text-zinc-500 font-mono mt-1">
            1-in-20 year severe loss event
          </div>
        </div>

        {/* P99 VaR */}
        <div className="flex flex-col items-center p-3 bg-zinc-900/50 border border-rose-800/40 rounded-lg">
          <div className="flex items-center space-x-1.5 text-xs font-mono text-zinc-400 mb-1">
            <AlertOctagon className="w-3.5 h-3.5 text-rose-400" />
            <span className="uppercase tracking-wider">P99 Catastrophe</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-rose-400 font-mono">
            {formatAmount(cur.p99, scenario.currency, scenario.unitScale)}
          </div>
          <div className="text-[10px] text-zinc-500 font-mono mt-1">
            1-in-100 year extreme tail event
          </div>
        </div>

        {/* ROSI / Risk Reduction */}
        <div className={`flex flex-col items-center p-3 rounded-lg ${
          hasProposed
            ? 'bg-zinc-900/50 border border-emerald-800/40'
            : 'bg-zinc-900/50 border border-zinc-800'
        }`}>
          <div className="flex items-center space-x-1.5 text-xs font-mono text-zinc-400 mb-1">
            <Wallet className={`w-3.5 h-3.5 ${hasProposed ? 'text-emerald-400' : ''}`} />
            <span className="uppercase tracking-wider">{hasProposed ? 'Return on Security Investment' : 'No Mitigation Modeled'}</span>
          </div>
          {hasProposed ? (
            <>
              <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono">
                {rosi !== undefined ? `${rosi.toFixed(0)}%` : 'N/A'}
              </div>
              <div className="text-[10px] text-zinc-500 font-mono mt-1">
                {riskReduction > 0
                  ? `Risk reduced ${riskReduction}% (${formatAmount(riskReductionDollar, scenario.currency, scenario.unitScale)})`
                  : 'No reduction'}
                {controlCost > 0 && (
                  <span className="block text-[10px] text-zinc-500 font-mono">
                    Control cost: {formatAmount(controlCost, scenario.currency, scenario.unitScale)}/yr
                  </span>
                )}
                {netBenefit !== undefined && (
                  <span className={`block text-[10px] font-mono ${netBenefit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    Net benefit: {formatAmount(netBenefit, scenario.currency, scenario.unitScale)}/yr
                  </span>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="text-2xl sm:text-3xl font-black text-zinc-500 font-mono">—</div>
              <div className="text-[10px] text-zinc-500 font-mono mt-1">
                Enable What-If to measure ROSI
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  // ---- CHART TAB BAR ----
  const ChartTabBar = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-3 pb-3 border-b border-zinc-800">
      <div className="flex items-center space-x-1 bg-[#050505] p-1 rounded-lg border border-zinc-800 font-display" role="tablist">
        {CHART_TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            role="tab"
            aria-selected={activeChartTab === tab.id}
            className={`px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider transition-all flex items-center space-x-1.5 ${
              activeChartTab === tab.id
                ? 'bg-white text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {tab.icon}
            <span>{isBoardroom ? tab.boardroomLabel : tab.label}</span>
          </button>
        ))}
      </div>

      {!isBoardroom && (
        <div className="flex items-center space-x-3">
          {activeChartTab === 'histogram' && (
            <div className="flex items-center space-x-1 bg-[#050505] p-1 rounded-lg border border-zinc-800 text-[11px] font-mono">
              <button
                onClick={() => setHistogramEngine('d3')}
                className={`px-2.5 py-1 rounded font-bold uppercase transition-all flex items-center space-x-1.5 ${
                  histogramEngine === 'd3'
                    ? 'bg-cyan-500 text-black font-black shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="D3.js Interactive Kernel Density & Fat-Tail Analyzer"
              >
                <Activity className="w-3 h-3 text-current" />
                <span>D3 Density</span>
              </button>
              <button
                onClick={() => setHistogramEngine('classic')}
                className={`px-2.5 py-1 rounded font-bold uppercase transition-all ${
                  histogramEngine === 'classic'
                    ? 'bg-white text-black font-bold shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="Classic Recharts Histogram"
              >
                Classic Bins
              </button>
            </div>
          )}

          {activeChartTab === 'lec' && (
            <label className="flex items-center space-x-2 text-xs text-zinc-400 font-mono cursor-pointer uppercase">
              <input
                type="checkbox"
                checked={logScaleLec}
                onChange={(e) => setLogScaleLec(e.target.checked)}
                className="rounded bg-zinc-900 border-zinc-700 text-cyan-500 focus:ring-0"
              />
              <span>Log Scale</span>
            </label>
          )}

          <button
            onClick={() => setShowPercentileGuideBar(!showPercentileGuideBar)}
            className={`px-2.5 py-1 rounded text-[11px] font-mono font-bold uppercase tracking-wider border flex items-center space-x-1.5 transition-all ${
              showPercentileGuideBar
                ? 'bg-cyan-950/80 border-cyan-500 text-cyan-300'
                : 'bg-zinc-900 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
            title="Toggle Open FAIR Percentiles Explainer Guide"
          >
            <BookOpen className="w-3 h-3 text-cyan-400" />
            <span>FAIR Percentile Guide</span>
          </button>
        </div>
      )}

      {isBoardroom && (
        <div className="flex items-center space-x-2 text-xs text-zinc-400 font-mono">
          <span className="px-2 py-1 bg-zinc-900 border border-zinc-700 rounded">
            {scenario.simulationsCount.toLocaleString()} trials
          </span>
        </div>
      )}
    </div>
  );

  // ---- PERCENTILE GUIDE BAR (hidden in boardroom mode) ----
  const PercentileGuideBar = () => {
    if (!showPercentileGuideBar || isBoardroom) return null;

    return (
      <div className="mb-3 p-3 bg-[#050505] rounded-lg border border-zinc-800/90 text-xs font-mono animate-in fade-in duration-150">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] text-zinc-400 font-bold uppercase tracking-wider flex items-center space-x-1.5">
            <Info className="w-3.5 h-3.5 text-cyan-400" />
            <span>Interactive Open FAIR Percentile Definitions:</span>
          </span>
          <span className="text-[10px] text-zinc-400">Click any percentile to inspect meaning</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setSelectedPercentileGuide(selectedPercentileGuide === 'P10' ? null : 'P10')}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
              selectedPercentileGuide === 'P10'
                ? 'bg-cyan-500 text-black border-cyan-400 shadow-sm'
                : 'bg-zinc-900/90 text-cyan-400 border-zinc-700 hover:border-cyan-600/60'
            }`}
          >
            P10 ({formatAmount(cur.p10, scenario.currency, scenario.unitScale)})
          </button>
          <button
            onClick={() => setSelectedPercentileGuide(selectedPercentileGuide === 'P50' ? null : 'P50')}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
              selectedPercentileGuide === 'P50'
                ? 'bg-blue-500 text-black border-blue-400 shadow-sm'
                : 'bg-zinc-900/90 text-blue-400 border-zinc-700 hover:border-blue-600/60'
            }`}
          >
            P50 Median ({formatAmount(cur.p50, scenario.currency, scenario.unitScale)})
          </button>
          <button
            onClick={() => setSelectedPercentileGuide(selectedPercentileGuide === 'MEAN' ? null : 'MEAN')}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
              selectedPercentileGuide === 'MEAN'
                ? 'bg-emerald-500 text-black border-emerald-400 shadow-sm'
                : 'bg-zinc-900/90 text-emerald-400 border-zinc-700 hover:border-emerald-600/60'
            }`}
          >
            ALE Mean ({formatAmount(cur.mean, scenario.currency, scenario.unitScale)})
          </button>
          <button
            onClick={() => setSelectedPercentileGuide(selectedPercentileGuide === 'P90' ? null : 'P90')}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
              selectedPercentileGuide === 'P90'
                ? 'bg-amber-500 text-black border-amber-400 shadow-sm'
                : 'bg-zinc-900/90 text-amber-400 border-zinc-700 hover:border-amber-600/60'
            }`}
          >
            P90 VaR ({formatAmount(cur.p90, scenario.currency, scenario.unitScale)})
          </button>
          <button
            onClick={() => setSelectedPercentileGuide(selectedPercentileGuide === 'P95' ? null : 'P95')}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
              selectedPercentileGuide === 'P95'
                ? 'bg-rose-500 text-white border-rose-400 shadow-sm'
                : 'bg-zinc-900/90 text-rose-400 border-zinc-700 hover:border-rose-600/60'
            }`}
          >
            P95 Tail ({formatAmount(cur.p95, scenario.currency, scenario.unitScale)})
          </button>
          <button
            onClick={() => setSelectedPercentileGuide(selectedPercentileGuide === 'P99' ? null : 'P99')}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
              selectedPercentileGuide === 'P99'
                ? 'bg-red-600 text-white border-red-500 shadow-sm'
                : 'bg-zinc-900/90 text-red-400 border-zinc-700 hover:border-red-600/60'
            }`}
          >
            P99 Catastrophe ({formatAmount(cur.p99, scenario.currency, scenario.unitScale)})
          </button>
          <button
            onClick={() => setSelectedPercentileGuide(selectedPercentileGuide === 'CI' ? null : 'CI')}
            className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-all ${
              selectedPercentileGuide === 'CI'
                ? 'bg-purple-500 text-white border-purple-400 shadow-sm'
                : 'bg-zinc-900/90 text-purple-400 border-zinc-700 hover:border-purple-600/60'
            }`}
          >
            90% CI [{formatAmount(cur.p05, scenario.currency, scenario.unitScale)} – {formatAmount(cur.p95, scenario.currency, scenario.unitScale)}]
          </button>
        </div>

        {selectedPercentileGuide && (
          <div className="mt-2.5 p-2.5 rounded bg-zinc-900/95 border border-zinc-700/80 text-[11px] text-zinc-300 font-sans leading-relaxed animate-in fade-in duration-150">
            {selectedPercentileGuide === 'P10' && (
              <div>
                <strong className="text-cyan-400 font-mono">P10 (10th Percentile / Low-End Floor): </strong>
                In Open FAIR, 90% of simulation iterations will suffer losses <em>greater</em> than {formatAmount(cur.p10, scenario.currency, scenario.unitScale)}. It represents the optimistic baseline floor where threat agents rarely act or controls contain initial contact quickly.
              </div>
            )}
            {selectedPercentileGuide === 'P50' && (
              <div>
                <strong className="text-blue-400 font-mono">P50 (Median Annual Loss): </strong>
                The exact 50/50 midpoint in the Monte Carlo loss distribution. In half of all simulated years, losses will be below {formatAmount(cur.p50, scenario.currency, scenario.unitScale)}, and in half they will be higher. Unlike the mean, it is not skewed by extreme tail catastrophes.
              </div>
            )}
            {selectedPercentileGuide === 'MEAN' && (
              <div>
                <strong className="text-emerald-400 font-mono">Expected Mean (ALE - Annualized Loss Exposure): </strong>
                The mathematical expected average across all {scenario.simulationsCount.toLocaleString()} trials ({formatAmount(cur.mean, scenario.currency, scenario.unitScale)}). Used for multi-year cost-benefit analysis and comparing directly with security control budgets.
              </div>
            )}
            {selectedPercentileGuide === 'P90' && (
              <div>
                <strong className="text-amber-400 font-mono">P90 (Value at Risk - VaR): </strong>
                The core Open FAIR executive benchmark ({formatAmount(cur.p90, scenario.currency, scenario.unitScale)}). There is a 90% confidence that annual losses will <em>not</em> exceed this amount (i.e. only a 10% chance, or a 1-in-10 year event). Used by CISOs and Boards to set cyber capital reserves and cyber insurance coverage limits.
              </div>
            )}
            {selectedPercentileGuide === 'P95' && (
              <div>
                <strong className="text-rose-400 font-mono">P95 (Tail Risk / 90% CI Upper Bound): </strong>
                Represents a severe 1-in-20 year loss event ({formatAmount(cur.p95, scenario.currency, scenario.unitScale)}). In this scenario, primary controls are bypassed and compounding secondary loss forms (GDPR/regulatory fines, customer churn, forensics) take place.
              </div>
            )}
            {selectedPercentileGuide === 'P99' && (
              <div>
                <strong className="text-red-400 font-mono">P99 (Extreme Tail Catastrophe): </strong>
                Represents a 1-in-100 year black-swan catastrophe threshold ({formatAmount(cur.p99, scenario.currency, scenario.unitScale)}). Used by risk committees to stress-test business continuity and enterprise solvency.
              </div>
            )}
            {selectedPercentileGuide === 'CI' && (
              <div>
                <strong className="text-purple-400 font-mono">90% Confidence Interval Range (5th to 95th Percentile): </strong>
                Captures 90% of all simulated outcomes between {formatAmount(cur.p05, scenario.currency, scenario.unitScale)} and {formatAmount(cur.p95, scenario.currency, scenario.unitScale)}. Demonstrates calibrated uncertainty and parameter dispersion in the PERT distributions.
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // ---- CHART CONTENT RENDERER ----
  const ChartContent = () => {
    const lecData = result.lossExceedanceCurve;

    switch (activeChartTab) {
      case 'histogram':
        return (
          <div className="h-[380px] w-full">
            {histogramEngine === 'd3' ? (
              <D3FatTailHistogram
                scenario={scenario}
                result={result}
                embedded={true}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={result.currentHistogram} margin={{ top: 10, right: 30, left: 10, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis
                    dataKey="binLabel"
                    stroke="#71717a"
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono' }}
                    interval={2}
                    angle={-25}
                    textAnchor="end"
                  />
                  <YAxis
                    stroke="#71717a"
                    tick={{ fontSize: 10, fontFamily: 'JetBrains Mono' }}
                    label={{ value: 'Trial Count', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }}
                  />
                  <YAxis
                    orientation="right"
                    stroke="#f43f5e"
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: '#f43f5e', fontFamily: 'JetBrains Mono' }}
                    label={{ value: 'Cumulative %', angle: 90, position: 'insideRight', fill: '#f43f5e', fontSize: 11 }}
                  />
                  <Tooltip
                    content={(props: any) => (
                      <HistogramCustomTooltip
                        {...props}
                        currency={scenario.currency}
                        unitScale={scenario.unitScale}
                        totalTrials={scenario.simulationsCount}
                        stats={cur}
                        proposedStats={prop}
                      />
                    )}
                  />
                  <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontFamily: 'JetBrains Mono' }} />
                  <Bar
                    dataKey="count"
                    name="Current Simulation Trials"
                    fill="#06b6d4"
                    radius={[2, 2, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="cumulativeFrequency"
                    name="Cumulative Frequency (%)"
                    stroke="#f43f5e"
                    strokeWidth={2.5}
                    dot={false}
                    yAxisId={1}
                  />
                  {hasProposed && prop && (
                    <>
                      <Bar
                        dataKey="count"
                        data={result.proposedHistogram}
                        name="Proposed Residual Trials"
                        fill="#10b981"
                        radius={[2, 2, 0, 0]}
                        opacity={0.6}
                      />
                    </>
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        );

      case 'lec':
        return (
          <ResponsiveContainer width="100%" height={380}>
            <AreaChart data={lecData} margin={{ top: 10, right: 30, left: 10, bottom: 25 }}>
              <defs>
                <linearGradient id="currentLecGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="proposedLecGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis
                dataKey="formattedLoss"
                stroke="#71717a"
                tick={{ fontSize: 10, fontFamily: 'JetBrains Mono' }}
                interval={3}
                angle={-25}
                textAnchor="end"
              />
              <YAxis
                stroke="#71717a"
                domain={logScaleLec ? undefined : [0, 1]}
                type={logScaleLec ? 'number' : undefined}
                scale={logScaleLec ? 'log' : 'auto'}
                tick={{ fontSize: 10, fontFamily: 'JetBrains Mono' }}
                tickFormatter={(v) => logScaleLec ? `${(v * 100).toFixed(2)}%` : `${(v * 100).toFixed(0)}%`}
                label={{ value: 'Exceedance Probability P(Loss > x)', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }}
              />
              <Tooltip
                content={(props: any) => (
                  <LecCustomTooltip
                    {...props}
                    currency={scenario.currency}
                    unitScale={scenario.unitScale}
                    stats={cur}
                    proposedStats={prop}
                    targetPercentile={targetPct}
                  />
                )}
              />
              <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontFamily: 'JetBrains Mono' }} />
              <Area
                type="monotone"
                dataKey="probabilityExceeding"
                name={isBoardroom ? 'Current Risk' : 'Current State LEC'}
                stroke="#ef4444"
                strokeWidth={2.5}
                fill="url(#currentLecGrad)"
              />
              {hasProposed && (
                <Area
                  type="monotone"
                  dataKey="proposedProbabilityExceeding"
                  name={isBoardroom ? 'Mitigated Risk' : 'Proposed State LEC (Mitigated)'}
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#proposedLecGrad)"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        );

      case 'forms':
        return (
          <ResponsiveContainer width="100%" height={380}>
            <ComposedChart data={lossFormsData} margin={{ top: 10, right: 30, left: 10, bottom: 15 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
              <XAxis dataKey="form" stroke="#71717a" tick={{ fontSize: 11, fontFamily: 'JetBrains Mono' }} />
              <YAxis stroke="#71717a" tick={{ fontSize: 10, fontFamily: 'JetBrains Mono' }} tickFormatter={(v) => formatAmount(v, scenario.currency, scenario.unitScale)} />
              <Tooltip
                content={(props: any) => (
                  <LossFormsCustomTooltip
                    {...props}
                    currency={scenario.currency}
                    unitScale={scenario.unitScale}
                  />
                )}
              />
              <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontFamily: 'JetBrains Mono' }} />
              <Bar dataKey="Current_Primary" name="Current Primary" fill="#06b6d4" stackId="cur" />
              <Bar dataKey="Current_Secondary" name="Current Secondary" fill="#f43f5e" stackId="cur" />
              {hasProposed && (
                <>
                  <Bar dataKey="Proposed_Primary" name="Proposed Primary" fill="#10b981" stackId="prop" />
                  <Bar dataKey="Proposed_Secondary" name="Proposed Secondary" fill="#84cc16" stackId="prop" />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        );

      case 'sensitivity':
        return (
          <div className="h-[380px] overflow-y-auto pr-1">
            <SensitivityTornadoViewer
              scenario={scenario}
              result={result}
              compact={true}
            />
          </div>
        );

      case 'heatmap':
        return (
          <div className="h-[380px] flex flex-col justify-between space-y-3 font-mono">
            <div className="flex items-center justify-between text-xs text-zinc-400 pb-2 border-b border-zinc-800">
              <div className="flex items-center space-x-2">
                <span className="font-bold text-white uppercase">2D Monte Carlo Trial Density & Matrix Position</span>
                <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-300 border border-cyan-800 text-[10px]">
                  Rating: {result.currentRiskRating}
                </span>
              </div>
              <span className="text-[11px] text-zinc-400">
                Expected: {result.currentLefStats.mean.toFixed(2)}/yr × {formatAmount(result.currentBranchCalculations.plmMean, scenario.currency, scenario.unitScale)}
              </span>
            </div>

            <div className="relative flex-1 bg-[#050505] rounded-lg border border-zinc-800/90 overflow-hidden p-4 select-none">
              <div className="absolute inset-4 grid grid-cols-5 grid-rows-5 gap-1 opacity-20 pointer-events-none">
                <div className="bg-rose-500/30 rounded border border-rose-500/40"></div>
                <div className="bg-rose-500/40 rounded border border-rose-500/40"></div>
                <div className="bg-rose-500/50 rounded border border-rose-500/50"></div>
                <div className="bg-rose-600/70 rounded border border-rose-600/70"></div>
                <div className="bg-rose-700/80 rounded border border-rose-700/80"></div>
                <div className="bg-orange-500/30 rounded border border-orange-500/40"></div>
                <div className="bg-orange-500/40 rounded border border-orange-500/40"></div>
                <div className="bg-rose-500/40 rounded border border-rose-500/40"></div>
                <div className="bg-rose-500/60 rounded border border-rose-500/60"></div>
                <div className="bg-rose-600/70 rounded border border-rose-600/70"></div>
                <div className="bg-cyan-500/20 rounded border border-cyan-500/30"></div>
                <div className="bg-cyan-500/30 rounded border border-cyan-500/30"></div>
                <div className="bg-amber-500/40 rounded border border-amber-500/40"></div>
                <div className="bg-orange-500/50 rounded border border-orange-500/50"></div>
                <div className="bg-rose-500/60 rounded border border-rose-500/60"></div>
                <div className="bg-emerald-500/20 rounded border border-emerald-500/30"></div>
                <div className="bg-emerald-500/30 rounded border border-emerald-500/30"></div>
                <div className="bg-cyan-500/30 rounded border border-cyan-500/30"></div>
                <div className="bg-amber-500/40 rounded border border-amber-500/40"></div>
                <div className="bg-orange-500/50 rounded border border-orange-500/50"></div>
                <div className="bg-emerald-500/20 rounded border border-emerald-500/30"></div>
                <div className="bg-emerald-500/20 rounded border border-emerald-500/30"></div>
                <div className="bg-emerald-500/30 rounded border border-emerald-500/30"></div>
                <div className="bg-cyan-500/30 rounded border border-cyan-500/30"></div>
                <div className="bg-amber-500/40 rounded border border-amber-500/40"></div>
              </div>

              <svg className="absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path d="M 5 20 Q 30 60 90 95" fill="none" stroke="#06b6d4" strokeWidth="0.8" strokeDasharray="2,2" opacity="0.5" />
                <path d="M 20 10 Q 55 45 95 75" fill="none" stroke="#f59e0b" strokeWidth="0.8" strokeDasharray="2,2" opacity="0.5" />
                <path d="M 40 5 Q 75 30 98 50" fill="none" stroke="#f43f5e" strokeWidth="1" strokeDasharray="2,2" opacity="0.6" />
                <g>
                  <circle cx="58" cy="42" r="5" fill="#38bdf8" opacity="0.3" className="animate-ping" />
                  <circle cx="58" cy="42" r="3.5" fill="#f43f5e" stroke="#ffffff" strokeWidth="1" />
                  <text x="64" y="44" fill="#38bdf8" fontSize="3.5" fontWeight="bold" fontFamily="ui-monospace, monospace">
                    Current: {formatAmount(cur.mean, scenario.currency, scenario.unitScale)}/yr
                  </text>
                </g>
                {hasProposed && prop && (
                  <g>
                    <line x1="58" y1="42" x2="32" y2="70" stroke="#10b981" strokeWidth="1.2" strokeDasharray="2,2" />
                    <rect x="30" y="68" width="4" height="4" rx="1" fill="#10b981" stroke="#ffffff" strokeWidth="0.8" />
                    <text x="36" y="72" fill="#10b981" fontSize="3.5" fontWeight="bold" fontFamily="ui-monospace, monospace">
                      Proposed: {formatAmount(prop.mean, scenario.currency, scenario.unitScale)}/yr (-{result.riskReductionPct}%)
                    </text>
                  </g>
                )}
              </svg>

              <div className="absolute left-1 top-4 bottom-4 flex flex-col justify-between text-[9px] text-zinc-500 font-bold">
                <span>Critical LEF</span>
                <span>Mod LEF</span>
                <span>Low LEF</span>
              </div>
              <div className="absolute bottom-1 left-4 right-4 flex justify-between text-[9px] text-zinc-500 font-bold">
                <span>Low Loss</span>
                <span>Moderate Loss</span>
                <span>Severe Loss</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-zinc-400 pt-1">
              <span className="text-[11px]">Loss Event Frequency × Single Event Loss Exposure</span>
              <span className="text-cyan-400 font-bold text-[11px]">Iso-ALE Contours</span>
            </div>
          </div>
        );

      case 'scatter':
        return (
          <ResponsiveContainer width="100%" height={380}>
            <ScatterChart margin={{ top: 10, right: 30, left: 50, bottom: 45 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis
                type="number"
                stroke="#71717a"
                tick={{ fontSize: 10, fontFamily: 'JetBrains Mono' }}
                label={{ value: 'Loss Event Frequency (LEF)', position: 'insideBottom', offset: -25, fill: '#71717a', fontSize: 11 }}
              />
              <YAxis
                stroke="#71717a"
                tick={{ fontSize: 10, fontFamily: 'JetBrains Mono' }}
                tickFormatter={(v) => formatAmount(v, scenario.currency, scenario.unitScale)}
                label={{ value: 'Total ALE', angle: -90, position: 'insideLeft', fill: '#71717a', fontSize: 11 }}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload || !payload.length) return null;
                  const point = payload[0].payload;
                  return (
                    <div className="bg-[#09090b] border border-zinc-700 p-3 rounded-lg font-mono text-xs text-white shadow-xl">
                      <div className="font-bold text-sm text-cyan-300">Monte Carlo Trial #{point.id}</div>
                      <div className="mt-1 text-zinc-300">
                        LEF: <strong className="text-white">{point.x.toFixed(2)}/yr</strong>
                      </div>
                      <div className="text-zinc-300">
                        Total ALE: <strong className="text-white">{formatAmount(point.y, scenario.currency, scenario.unitScale)}</strong>
                      </div>
                      <div className="text-zinc-400 text-[11px]">
                        Primary: {formatAmount(point.primary, scenario.currency, scenario.unitScale)} | Secondary: {formatAmount(point.secondary, scenario.currency, scenario.unitScale)}
                      </div>
                      <div className="text-zinc-500 text-[10px] mt-1">
                        Downtime: {point.downtime.toFixed(1)} hrs | Data: {point.dataLoss.toFixed(0)}k records
                      </div>
                    </div>
                  );
                }}
              />
              <Legend verticalAlign="top" height={36} wrapperStyle={{ fontSize: '12px', fontFamily: 'JetBrains Mono' }} />
              <Scatter
                name="Monte Carlo Trials"
                data={scatterData}
                fill="#06b6d4"
                stroke="#06b6d4"
                shape="circle"
                size={6}
                opacity={0.5}
              />
            </ScatterChart>
          </ResponsiveContainer>
        );

      default:
        return null;
    }
  };

  // ---- BOARDROOM TAKEAWAYS PANEL ----
  const BoardroomTakeaways = () => {
    if (!isBoardroom) return null;

    const riskReduction = hasProposed ? result.riskReductionPct : 0;
    const riskReductionDollar = hasProposed ? result.riskReductionDollar : 0;
    const controlCost = scenario.proposedControlCost || 0;
    const netBenefit = riskReductionDollar - controlCost;

    // Generate plain-English takeaways
    const takeaways = [
      {
        icon: <Target className="w-4 h-4" />,
        color: 'text-cyan-400',
        title: 'Expected Annual Loss',
        description: `On average, this scenario costs ${formatAmount(cur.mean, scenario.currency, scenario.unitScale)} per year. This is your baseline budget planning figure.`
      },
      {
        icon: <AlertOctagon className="w-4 h-4" />,
        color: 'text-amber-400',
        title: 'Worst Realistic Case (P95)',
        description: `In a severe year (1 in 20 chance), losses could reach ${formatAmount(cur.p95, scenario.currency, scenario.unitScale)}. This should drive your insurance coverage and capital reserves.`
      },
      {
        icon: <ShieldCheck className="w-4 h-4" />,
        color: 'text-emerald-400',
        title: hasProposed ? 'Mitigation Impact' : 'No Mitigation Modeled',
        description: hasProposed
          ? `The proposed controls reduce risk by ${riskReduction}% (${formatAmount(riskReductionDollar, scenario.currency, scenario.unitScale)}/yr). ${netBenefit >= 0 ? 'Net positive ROI.' : 'Controls cost more than risk reduction.'}`
          : 'Enable What-If mode to see how controls change the risk profile and calculate return on investment.'
      }
    ];

    // Add ROSI waterfall if proposed
    const rosiWaterfall = hasProposed && rosi !== undefined ? (
      <div className="mt-4 p-4 bg-zinc-900/50 border border-emerald-800/40 rounded-xl">
        <h4 className="text-sm font-bold text-emerald-400 flex items-center space-x-2 mb-3">
          <TrendingDownIcon className="w-4 h-4" />
          <span>ROSI Waterfall Summary</span>
        </h4>
        <div className="space-y-2 text-sm font-mono">
          <div className="flex justify-between text-zinc-300">
            <span>Baseline ALE</span>
            <span className="text-white">{formatAmount(cur.mean, scenario.currency, scenario.unitScale)}/yr</span>
          </div>
          <div className="flex justify-between text-emerald-400">
            <span>Risk Reduction</span>
            <span className="font-bold">-{formatAmount(riskReductionDollar, scenario.currency, scenario.unitScale)}/yr</span>
          </div>
          <div className="flex justify-between text-rose-400 border-t border-zinc-800 pt-2">
            <span>Control Cost</span>
            <span className="font-bold">+{formatAmount(controlCost, scenario.currency, scenario.unitScale)}/yr</span>
          </div>
          <div className="flex justify-between text-white font-bold text-lg border-t-2 border-zinc-700 pt-2">
            <span>Net Annual Benefit</span>
            <span className={netBenefit >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {formatAmount(netBenefit, scenario.currency, scenario.unitScale)}/yr
            </span>
          </div>
          <div className="text-xs text-zinc-500 pt-1">
            ROSI: {rosi.toFixed(0)}% | Payback: {controlCost > 0 && riskReductionDollar > 0 ? (controlCost / riskReductionDollar).toFixed(1) : 'N/A'} years
          </div>
        </div>
      </div>
    ) : null;

    return (
      <div className="mb-4 space-y-3">
        <h3 className="text-sm font-bold text-white font-display uppercase tracking-wider flex items-center space-x-2">
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <span>Executive Takeaways</span>
        </h3>
        <div className="space-y-2">
          {takeaways.map((takeaway, idx) => (
            <div key={idx} className="p-4 bg-zinc-900/50 border border-zinc-800 rounded-xl flex items-start space-x-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${takeaway.color} bg-opacity-20`}>
                {takeaway.icon}
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="font-semibold text-white mb-1">{takeaway.title}</h4>
                <p className="text-sm text-zinc-300 leading-relaxed">{takeaway.description}</p>
              </div>
            </div>
          ))}
        </div>
        {rosiWaterfall}
      </div>
    );
  };

  // ---- MAIN RENDER ----
  return (
    <div className="w-full h-full flex flex-col overflow-hidden">
      {/* Boardroom KPI Ribbon */}
      {isBoardroom && <BoardroomKpiRibbon />}

      {/* Boardroom Takeaways */}
      {isBoardroom && <BoardroomTakeaways />}

      {/* Standard Header (when not boardroom) */}
      {!isBoardroom && (
        <div className="w-full bg-[#09090b] bg-gradient-to-r from-[#09090b] via-[#0d0e14] to-[#09090b] border border-zinc-800 rounded-xl p-4 mb-4 shadow-2xl relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(6,182,212,0.08),rgba(255,255,255,0))] pointer-events-none" />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10 w-full">
            <div className="flex-1 min-w-0">
              <div className="flex items-center space-x-2 mb-1.5 font-mono">
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-zinc-900 text-cyan-400 border border-zinc-700">
                  {scenario.category}
                </span>
                <span className="text-xs text-zinc-400 font-medium">ASSET: <strong className="text-white font-bold">{scenario.asset}</strong></span>
                <span className="text-zinc-600">•</span>
                <span className="text-xs text-zinc-400 font-medium">THREAT: <strong className="text-white font-bold">{scenario.threatCommunity}</strong></span>
              </div>
              <h2 className="text-xl font-black font-display text-white tracking-tight uppercase truncate">{scenario.name}</h2>
            </div>
            <div className="flex items-center space-x-2 shrink-0 font-mono">
              <span className="px-2 py-1 rounded text-[11px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800">
                {scenario.simulationsCount.toLocaleString()} Trials
              </span>
              <button
                onClick={onRunSimulation}
                disabled={isSimulating}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold text-sm shadow-lg shadow-cyan-950/50 flex items-center space-x-2 transition-all active:scale-98 disabled:opacity-50"
              >
                <Zap className="w-4 h-4" />
                <span>Re-Run Simulation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chart Tab Bar */}
      <ChartTabBar />

      {/* Percentile Guide Bar */}
      <PercentileGuideBar />

      {/* Chart Content */}
      <div className="flex-1 bg-[#09090b] border border-zinc-800 rounded-xl p-4 lg:p-5 shadow-2xl flex flex-col min-h-0">
        <ChartContent />
      </div>

      {/* Footer with key stats (compact in boardroom) */}
      <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono ${isBoardroom ? 'text-zinc-500' : 'text-zinc-400'}`}>
        <div className="flex items-center space-x-4">
          <span className="flex items-center space-x-1">
            <span className="text-cyan-400">ALE Mean:</span>
            <span className="font-bold text-white">{formatAmount(cur.mean, scenario.currency, scenario.unitScale)}/yr</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="text-amber-400">P95 VaR:</span>
            <span className="font-bold text-amber-300">{formatAmount(cur.p95, scenario.currency, scenario.unitScale)}</span>
          </span>
          <span className="flex items-center space-x-1">
            <span className="text-emerald-400">LEF:</span>
            <span className="font-bold text-emerald-300">{result.currentLefStats.mean.toFixed(2)}/yr</span>
          </span>
        </div>
        <div className="flex items-center space-x-2">
          <span className="text-zinc-500">{result.trialsCount.toLocaleString()} trials</span>
          <span className="text-zinc-600">•</span>
          <span className="text-zinc-500">{result.durationMs}ms</span>
        </div>
      </div>
    </div>
  );
};

export default ResultsPanel;
