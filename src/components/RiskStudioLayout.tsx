import React, { useState } from 'react';
import {
  Layers,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  BarChart3,
  Scale,
  Activity,
  Target,
  Zap,
  Layout
} from 'lucide-react';
import { FairScenario, SimulationResult } from '../types/fair';
import { CalibrationPanel } from './CalibrationPanel';
import ResultsPanel from './ResultsPanel';
import { useTheme } from '../context/ThemeContext';

type ChartTab = 'histogram' | 'lec' | 'forms' | 'sensitivity' | 'heatmap' | 'scatter';

interface RiskStudioLayoutProps {
  scenario: FairScenario;
  result: SimulationResult | null;
  onRunSimulation: () => void;
  isSimulating: boolean;
  onOpenAiAssistant: () => void;
  onNavigateToBuilder: () => void;
  onOpenPdfModal: () => void;
  onOpenQuickTune: () => void;
  onOpenGlossaryModal?: (term?: string) => void;
  isBoardroom?: boolean;
}

export const RiskStudioLayout: React.FC<RiskStudioLayoutProps> = ({
  scenario,
  result,
  onRunSimulation,
  isSimulating,
  onOpenAiAssistant,
  onNavigateToBuilder,
  onOpenPdfModal,
  onOpenQuickTune,
  onOpenGlossaryModal,
  isBoardroom = false
}) => {
  const { isReportLight } = useTheme();
  const [leftPaneWidth, setLeftPaneWidth] = useState(35);
  const [isDragging, setIsDragging] = useState(false);
  const [activeChartTab, setActiveChartTab] = useState<ChartTab>('histogram');

  // Use existing dashboard as fallback when no result
  if (!result && !isBoardroom) {
    return (
      <div className="p-8 max-w-5xl mx-auto flex flex-col items-center justify-center min-h-[500px] text-center">
        <div className="w-16 h-16 rounded-2xl bg-cyan-950/60 border border-cyan-500/30 flex items-center justify-center mb-4 text-cyan-400">
          <Activity className="w-8 h-8 animate-pulse" />
        </div>
        <h2 className="text-xl font-bold text-slate-100 mb-2">No Simulation Results Generated</h2>
        <p className="text-sm text-slate-400 max-w-md mb-6">
          Run a quantitative Monte Carlo simulation for <strong>"{scenario.name}"</strong> to compute ALE, VaR, and loss distributions.
        </p>
        <button
          onClick={onRunSimulation}
          disabled={isSimulating}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold text-sm shadow-lg shadow-cyan-950/50 flex items-center space-x-2 transition-all"
        >
          <Zap className="w-4 h-4" />
          <span>Execute {scenario.simulationsCount.toLocaleString()} Trial Monte Carlo</span>
        </button>
      </div>
    );
  }

  if (!result && isBoardroom) {
    return (
      <div className="flex items-center justify-center min-h-full px-8">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 rounded-2xl bg-amber-950/60 border border-amber-600/30 flex items-center justify-center mb-4 text-amber-400 mx-auto">
            <BarChart3 className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-amber-100 mb-2">No Results Yet</h2>
          <p className="text-sm text-[#b8a890] mb-6">Run a simulation to see executive KPIs including ALE, VaR percentiles, and ROSI.</p>
          <button
            onClick={onRunSimulation}
            disabled={isSimulating}
            className="px-6 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-semibold text-sm shadow-lg flex items-center space-x-2 transition-all"
          >
            <Zap className="w-4 h-4" />
            <span>Run Simulation</span>
          </button>
        </div>
      </div>
    );
  }

  // Split-pane layout with draggable divider
  return (
    <div className={`h-full flex flex-col ${isBoardroom ? 'bg-[#0c0a07]' : ''}`}>
      {/* Workspace header */}
      <div className={`px-4 lg:px-6 py-3 border-b flex items-center justify-between shrink-0 ${
        isBoardroom
          ? 'bg-[#15120e] border-[rgba(80,60,30,0.5)]'
          : isReportLight
          ? 'bg-white border-slate-200'
          : 'bg-[#070708] border-zinc-800/60'
      }`}>
        <div className="flex items-center space-x-3">
          <Layers className={`w-4 h-4 ${isBoardroom ? 'text-amber-500' : 'text-cyan-400'}`} />
          <div>
            <h2 className={`font-bold text-xs uppercase tracking-wider font-display ${
              isBoardroom ? 'text-amber-100' : isReportLight ? 'text-slate-900' : 'text-white'
            }`}>
              Risk Studio
            </h2>
            <p className={`text-[10px] font-mono ${isBoardroom ? 'text-[#8a7a65]' : isReportLight ? 'text-slate-500' : 'text-zinc-500'}`}>
              FAIR Node Graph &middot; Live Calibration &middot; Monte Carlo Results
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={onOpenQuickTune}
            className={`hidden sm:flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors border ${
              isBoardroom
                ? 'bg-amber-950/40 text-amber-300 border-amber-800 hover:bg-amber-900/60'
                : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
            }`}
          >
            <span>Tune Model</span>
          </button>
          <button
            onClick={onNavigateToBuilder}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors border ${
              isBoardroom
                ? 'bg-amber-800/30 text-amber-200 border-amber-700 hover:bg-amber-800/50'
                : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
            }`}
          >
            <span>Full Lab</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Split pane area */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Pane — Calibration (35%) */}
        <div
          className="overflow-y-auto custom-scrollbar"
          style={{ width: `${leftPaneWidth}%`, minWidth: 280, maxWidth: 600 }}
        >
          <CalibrationPanel
            scenario={scenario}
            onSaveScenario={() => {}}
            onRunSimulation={onRunSimulation}
            onOpenAiCopilot={onOpenAiAssistant}
            result={result}
          />
        </div>

        {/* Draggable Divider */}
        {!isBoardroom && (
          <div
            className={`w-1.5 cursor-col-resize flex-shrink-0 transition-colors hover:bg-cyan-500/40 active:bg-cyan-500 ${
              isReportLight ? 'bg-slate-200' : 'bg-zinc-800'
            }`}
            onMouseDown={(e) => setIsDragging(true)}
            onTouchStart={(e) => setIsDragging(true)}
          />
        )}

        {/* Right Pane — Results (65%) */}
        <div className="flex-1 overflow-y-auto custom-scrollbar min-w-0">
          <ResultsPanel
            scenario={scenario}
            result={result}
            onRunSimulation={onRunSimulation}
            isSimulating={isSimulating}
            activeChartTab={activeChartTab}
            onTabChange={(tab) => setActiveChartTab(tab as ChartTab)}
            isBoardroom={isBoardroom}
          />
        </div>
      </div>

      {/* Resize handler */}
      {isDragging && (
        <div
          className="fixed inset-0 z-50 cursor-col-resize"
          onMouseMove={(e) => {
            const container = e.currentTarget.parentElement?.parentElement;
            if (!container) return;
            const rect = container.getBoundingClientRect();
            const pct = ((e.clientX - rect.left) / rect.width) * 100;
            setLeftPaneWidth(Math.min(Math.max(pct, 25), 55));
          }}
          onMouseUp={() => setIsDragging(false)}
          onMouseLeave={() => setIsDragging(false)}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            const container = e.currentTarget.parentElement?.parentElement;
            if (!container) return;
            const rect = container.getBoundingClientRect();
            const pct = ((touch.clientX - rect.left) / rect.width) * 100;
            setLeftPaneWidth(Math.min(Math.max(pct, 25), 55));
          }}
          onTouchEnd={() => setIsDragging(false)}
        />
      )}
    </div>
  );
};
