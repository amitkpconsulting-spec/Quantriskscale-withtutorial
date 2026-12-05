import React, { useState, useMemo } from 'react';
import {
  Zap,
  Shield,
  DollarSign,
  Sparkles,
  Target,
  ChevronRight,
  TriangleAlert,
  RefreshCw,
  Layers,
  Scale,
  SlidersHorizontal,
  Activity,
  Lightbulb
} from 'lucide-react';
import { FairScenario, ThreePointEstimate, FairModelBranch, LefDecomposition } from '../types/fair';
import { formatAmount } from '../utils/distributions';

interface CalibrationPanelProps {
  scenario: FairScenario;
  onSaveScenario: (updated: FairScenario) => void;
  onRunSimulation: () => void;
  onOpenAiCopilot: () => void;
  result?: {
    currentBranchCalculations?: {
      tefMean: number;
      vulnMeanPct: number;
      plmMean: number;
      slmMean: number;
    };
  } | null;
}

type ConfidenceLevel = 'low' | 'standard' | 'high';

const CONFIDENCE_PRESETS: Record<ConfidenceLevel, { gamma: number; label: string; description: string; color: string }> = {
  low: { gamma: 2, label: 'Low', description: 'Wide spread, high uncertainty', color: 'text-rose-400' },
  standard: { gamma: 4, label: 'Standard', description: 'Balanced PERT default (γ=4)', color: 'text-cyan-400' },
  high: { gamma: 8, label: 'High', description: 'Tight clustering around mode', color: 'text-emerald-400' }
};

interface SanityCheckWarning {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  action?: () => void;
  actionLabel?: string;
}

const calculatePertMean = (estimate: ThreePointEstimate): number => {
  return (estimate.low + 4 * estimate.mode + estimate.high) / 6;
};

const calculatePertStdDev = (estimate: ThreePointEstimate): number => {
  return (estimate.high - estimate.low) / 6;
};

export const CalibrationPanel: React.FC<CalibrationPanelProps> = ({
  scenario,
  onSaveScenario,
  onRunSimulation,
  onOpenAiCopilot,
  result
}) => {
  const [activeBranch, setActiveBranch] = useState<'current' | 'proposed'>('current');
  const [expandedNodes, setExpandedNodes] = useState<string[]>(['lef', 'tef', 'vuln', 'lm']);
  const [confidenceLevels, setConfidenceLevels] = useState<Record<string, ConfidenceLevel>>({});
  const [showSanityChecks, setShowSanityChecks] = useState(true);
  const [aiSuggestions, setAiSuggestions] = useState<Record<string, string>>({});
  const [isGeneratingAi, setIsGeneratingAi] = useState<Record<string, boolean>>({});

  const branch = activeBranch === 'current' ? scenario.current : scenario.proposed;
  const lef = branch.lef;
  const primaryLoss = branch.primaryLoss;
  const secondaryLoss = branch.secondaryLoss;
  const currency = scenario.currency;
  const unitScale = scenario.unitScale;

  // Generate sanity check warnings
  const sanityWarnings = useMemo((): SanityCheckWarning[] => {
    const warnings: SanityCheckWarning[] = [];
    const plmMode = calculatePertMean(primaryLoss.productivity) + calculatePertMean(primaryLoss.response) +
                    calculatePertMean(primaryLoss.replacement) + calculatePertMean(primaryLoss.finesAndJudgements) +
                    calculatePertMean(primaryLoss.competitiveAdvantage) + calculatePertMean(primaryLoss.reputation);
    const slmMode = calculatePertMean(secondaryLoss.productivity) + calculatePertMean(secondaryLoss.response) +
                    calculatePertMean(secondaryLoss.replacement) + calculatePertMean(secondaryLoss.finesAndJudgements) +
                    calculatePertMean(secondaryLoss.competitiveAdvantage) + calculatePertMean(secondaryLoss.reputation);

    // Secondary exceeds primary
    if (slmMode > plmMode * 1.5) {
      warnings.push({
        id: 'slm-exceeds-plm',
        severity: 'critical',
        title: 'Secondary Loss Exceeds Primary by >150%',
        message: `SLM (${formatAmount(slmMode, currency, unitScale)}) is ${((slmMode/plmMode)*100).toFixed(0)}% of PLM. Review stakeholder reaction estimates.`,
        actionLabel: 'Review Secondary Forms'
      });
    } else if (slmMode > plmMode) {
      warnings.push({
        id: 'slm-exceeds-plm-warn',
        severity: 'warning',
        title: 'Secondary Loss Exceeds Primary',
        message: `SLM (${formatAmount(slmMode, currency, unitScale)}) exceeds PLM (${formatAmount(plmMode, currency, unitScale)}). Common in data breach scenarios.`,
        actionLabel: 'Validate Stakeholder Chain'
      });
    }

    // Extreme skewness in key parameters
    const checkSkewness = (name: string, est: ThreePointEstimate, threshold = 4) => {
      const mean = calculatePertMean(est);
      const stdDev = calculatePertStdDev(est);
      const cv = mean > 0 ? stdDev / mean : 0;
      if (cv > threshold) {
        warnings.push({
          id: `skew-${name}`,
          severity: 'warning',
          title: `High Dispersion: ${name}`,
          message: `Coefficient of variation ${cv.toFixed(2)}x (threshold ${threshold}x). Consider tightening bounds or switching to LogNormal.`,
          actionLabel: 'Adjust Bounds'
        });
      }
    };

    checkSkewness('Contact Frequency', lef.contactFrequency, 3);
    checkSkewness('Threat Capability', lef.threatCapability, 2);
    checkSkewness('Resistance Strength', lef.resistanceStrength, 2);
    checkSkewness('Primary Productivity', primaryLoss.productivity, 3);
    checkSkewness('Secondary Fines', secondaryLoss.finesAndJudgements, 3);

    // Vulnerability bounds check
    if (lef.threatCapability.mode > 85 && lef.resistanceStrength.mode < 30) {
      warnings.push({
        id: 'vuln-extreme',
        severity: 'critical',
        title: 'Extreme Vulnerability Configuration',
        message: `Threat Capability (${lef.threatCapability.mode}/100) vs Resistance (${lef.resistanceStrength.mode}/100) implies near-certain compromise.`,
        actionLabel: 'Review Controls'
      });
    }

    // TEF bounds
    if (lef.contactFrequency.mode > 1000) {
      warnings.push({
        id: 'tef-high',
        severity: 'info',
        title: 'Very High Contact Frequency',
        message: `${lef.contactFrequency.mode}/yr contact events. Verify threat community activity level matches catalog.`,
        actionLabel: 'Check Threat Catalog'
      });
    }

    return warnings;
  }, [branch, currency, unitScale]);

  // Helper to update nested ThreePointEstimate
  const updateEstimate = (path: string, updater: (est: ThreePointEstimate) => ThreePointEstimate) => {
    const nextScenario = JSON.parse(JSON.stringify(scenario));
    const target = activeBranch === 'current' ? nextScenario.current : nextScenario.proposed;

    const paths = path.split('.');
    let obj: any = target;
    for (let i = 0; i < paths.length - 1; i++) {
      obj = obj[paths[i]];
    }
    obj[paths[paths.length - 1]] = updater(obj[paths[paths.length - 1]]);
    nextScenario.updatedAt = new Date().toISOString();
    onSaveScenario(nextScenario);
  };

  // Set confidence preset for a parameter
  const setConfidencePreset = (path: string, level: ConfidenceLevel) => {
    const gamma = CONFIDENCE_PRESETS[level].gamma;
    setConfidenceLevels(prev => ({ ...prev, [path]: level }));
    updateEstimate(path, est => ({ ...est, confidence: gamma }));
  };

  // Get current confidence level for a parameter
  const getConfidenceLevel = (est: ThreePointEstimate): ConfidenceLevel => {
    const gamma = est.confidence || 4;
    if (gamma <= 2.5) return 'low';
    if (gamma >= 6) return 'high';
    return 'standard';
  };

  // AI Suggestion handler
  const handleAiSuggest = async (path: string, label: string, currentEst: ThreePointEstimate) => {
    setIsGeneratingAi(prev => ({ ...prev, [path]: true }));

    // Placeholder for local AI endpoint call
    // In production: call aiEndpointService.suggestParameter(...)
    await new Promise(r => setTimeout(r, 1500));

    // Heuristic fallback suggestions based on parameter type
    let suggestion = '';
    if (path.includes('threatCapability')) {
      suggestion = `Based on ${scenario.threatCommunity}, typical capability range: 45-75. Consider ${currentEst.mode < 50 ? 'raising' : 'validating'} current ${currentEst.mode}.`;
    } else if (path.includes('resistanceStrength')) {
      suggestion = `For ${scenario.asset} with ${scenario.threatEffect} threat, industry benchmark: 55-80. Current ${currentEst.mode} may be ${currentEst.mode < 50 ? 'low' : 'reasonable'}.`;
    } else if (path.includes('primaryLoss') || path.includes('secondaryLoss')) {
      suggestion = `Aggregate loss forms suggest ${path.includes('primary') ? 'PLM' : 'SLM'} mode ~${formatAmount(
        path.includes('primary') ?
          (Object.values(primaryLoss) as ThreePointEstimate[]).reduce((s, e) => s + calculatePertMean(e), 0) :
          (Object.values(secondaryLoss) as ThreePointEstimate[]).reduce((s, e) => s + calculatePertMean(e), 0),
        currency, unitScale
      )}. Validate against peer benchmarks.`;
    } else {
      suggestion = `Review ${label} against industry data for ${scenario.threatCommunity} targeting ${scenario.asset}.`;
    }

    setAiSuggestions(prev => ({ ...prev, [path]: suggestion }));
    setIsGeneratingAi(prev => ({ ...prev, [path]: false }));
  };

  // Node Diagram Component
  const FairNodeDiagram: React.FC = () => {
    const nodeStyle = (id: string, color: string) => ({
      position: 'absolute' as const,
      ...({ lef: { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' },
           tef: { top: '15%', left: '10%' },
           vuln: { top: '15%', right: '10%' },
           lm: { top: '85%', left: '50%', transform: 'translateX(-50%)' },
           plm: { top: '75%', left: '15%' },
           slm: { top: '75%', right: '15%' },
           cf: { top: '5%', left: '5%' },
           poa: { top: '5%', right: '5%' },
           tc: { top: '5%', right: '20%' },
           rs: { top: '5%', right: '35%' },
      } as Record<string, React.CSSProperties>)[id] || {}
    });

    const NODES = [
      { id: 'cf', label: 'Contact\nFrequency', value: `${lef.contactFrequency.mode}/yr`, color: '#22c55e', path: 'lef.contactFrequency' },
      { id: 'poa', label: 'Prob. of\nAction', value: `${(lef.probabilityOfAction.mode * 100).toFixed(0)}%`, color: '#22c55e', path: 'lef.probabilityOfAction' },
      { id: 'tef', label: 'TEF', value: result?.currentBranchCalculations ? `${result.currentBranchCalculations.tefMean.toFixed(1)}/yr` : `${calculatePertMean(lef.directTef).toFixed(1)}/yr`, color: '#06b6d4', isCalc: true, path: 'lef.directTef' },
      { id: 'tc', label: 'Threat\nCapability', value: `${lef.threatCapability.mode}/100`, color: '#ef4444', path: 'lef.threatCapability' },
      { id: 'rs', label: 'Resistance\nStrength', value: `${lef.resistanceStrength.mode}/100`, color: '#22c55e', path: 'lef.resistanceStrength', showAi: true },
      { id: 'vuln', label: 'Vulnerability', value: result?.currentBranchCalculations ? `${result.currentBranchCalculations.vulnMeanPct.toFixed(1)}%` : `${(calculatePertMean(lef.directVuln) * 100).toFixed(1)}%`, color: '#06b6d4', isCalc: true, path: 'lef.directVuln' },
      { id: 'lef', label: 'LEF', value: result?.currentBranchCalculations ? `${result.currentBranchCalculations.lefMean.toFixed(2)}/yr` : `${calculatePertMean(lef.directLef).toFixed(2)}/yr`, color: '#a855f7', isCalc: true, path: 'lef.directLef', isMain: true },
      { id: 'plm', label: 'Primary Loss\n(PLM)', value: result?.currentBranchCalculations ? formatAmount(result.currentBranchCalculations.plmMean, currency, unitScale) : formatAmount(
          (Object.values(primaryLoss) as ThreePointEstimate[]).reduce((s, e) => s + calculatePertMean(e), 0), currency, unitScale), color: '#06b6d4', isCalc: true, showAi: true },
      { id: 'slm', label: 'Secondary Loss\n(SLM)', value: result?.currentBranchCalculations ? formatAmount(result.currentBranchCalculations.slmMean, currency, unitScale) : formatAmount(
          (Object.values(secondaryLoss) as ThreePointEstimate[]).reduce((s, e) => s + calculatePertMean(e), 0), currency, unitScale), color: '#f43f5e', isCalc: true },
      { id: 'lm', label: 'Loss Magnitude\n(LM)', value: result?.currentBranchCalculations ? formatAmount(result.currentBranchCalculations.plmMean + result.currentBranchCalculations.slmMean, currency, unitScale) : '—', color: '#a855f7', isCalc: true, isMain: true },
    ];

    // SVG paths for connections
    const connections = [
      { from: 'cf', to: 'tef' },
      { from: 'poa', to: 'tef' },
      { from: 'tef', to: 'lef' },
      { from: 'tc', to: 'vuln' },
      { from: 'rs', to: 'vuln' },
      { from: 'vuln', to: 'lef' },
      { from: 'lef', to: 'lm' },
      { from: 'plm', to: 'lm' },
      { from: 'slm', to: 'lm' },
    ];

    return (
      <div className="relative w-full aspect-[4/3] min-h-[380px] bg-[#050505] border border-zinc-800 rounded-xl p-4 overflow-hidden">
        {/* Connection lines SVG */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 300" preserveAspectRatio="none">
          <defs>
            <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
              <path d="M0,0 L0,6 L8,3 Z" fill="#3f3f46" />
            </marker>
          </defs>
          {connections.map((conn, idx) => {
            const fromNode = NODES.find(n => n.id === conn.from);
            const toNode = NODES.find(n => n.id === conn.to);
            if (!fromNode || !toNode) return null;

            // Calculate approximate positions based on nodeStyle
            const getPos = (id: string) => {
              const style = nodeStyle(id, '');
              const x = style.left ? parseFloat(style.left as string) :
                        style.right ? 400 - parseFloat(style.right as string) : 200;
              const y = style.top ? parseFloat(style.top as string) :
                        style.bottom ? 300 - parseFloat(style.bottom as string) : 150;
              return { x: x * 4, y: y * 3 }; // Scale to viewBox
            };

            const from = getPos(conn.from);
            const to = getPos(conn.to);
            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2;

            return (
              <path key={idx}
                d={`M${from.x},${from.y} Q${midX},${midY} ${to.x},${to.y}`}
                stroke="#3f3f46"
                strokeWidth="1.5"
                fill="none"
                markerEnd="url(#arrowhead)"
                opacity="0.6"
              />
            );
          })}
        </svg>

        {/* Nodes */}
        {NODES.map(node => {
          const style = nodeStyle(node.id, node.color);
          const isExpanded = expandedNodes.includes(node.id);
          const currentConfidence = confidenceLevels[node.path] || getConfidenceLevel(
            node.path.split('.').reduce((o: any, k: string) => o?.[k], branch)
          );

          return (
            <div
              key={node.id}
              className={`absolute transition-all duration-200 cursor-pointer ${
                node.isMain ? 'z-10' : 'z-5'
              }`}
              style={style}
              onClick={() => setExpandedNodes(prev => prev.includes(node.id)
                ? prev.filter(n => n !== node.id)
                : [...prev, node.id]
              )}
            >
              <div className={`relative bg-[#09090b] border-2 rounded-xl p-3 min-w-[120px] text-center shadow-xl transition-all ${
                node.isMain ? 'border-cyan-500/80 shadow-cyan-500/20 scale-105' :
                node.isCalc ? 'border-zinc-600/60' : `border-${node.color.replace('#', '')}/60`
              } ${isExpanded ? 'shadow-lg' : ''}`}>
                {/* AI Suggest Button */}
                {node.showAi && (
                  <div className="absolute -top-2 -right-2 z-20">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAiSuggest(node.path, node.label.replace('\n', ' '),
                          node.path.split('.').reduce((o: any, k: string) => o?.[k], branch)
                        );
                      }}
                      disabled={isGeneratingAi[node.path]}
                      className={`p-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center space-x-1 ${
                        isGeneratingAi[node.path]
                          ? 'bg-amber-950/90 text-amber-400 border-amber-800/50 cursor-wait'
                          : aiSuggestions[node.path]
                            ? 'bg-emerald-950/90 text-emerald-400 border-emerald-800/50'
                            : 'bg-cyan-950/90 text-cyan-400 border-cyan-800/50 hover:bg-cyan-900'
                      } border`}
                      title={aiSuggestions[node.path] || 'Get AI suggestion for this parameter'}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{isGeneratingAi[node.path] ? '...' : aiSuggestions[node.path] ? '✓' : 'AI'}</span>
                    </button>
                  </div>
                )}

                {/* Node Label */}
                <div className="text-[9px] font-black uppercase tracking-wider text-zinc-400 mb-1">
                  {node.label}
                </div>

                {/* Node Value */}
                <div className={`font-mono font-black ${node.isMain ? 'text-xl' : 'text-lg'} ${node.color} ${node.isCalc ? '' : ''}`}>
                  {node.value}
                </div>

                {/* Expanded Detail */}
                {isExpanded && !node.isCalc && (
                  <div className="mt-2 pt-2 border-t border-zinc-800 space-y-2 text-left min-w-[140px] animate-in slide-in-from-top-2 duration-150">
                    <ThreePointInline
                      path={node.path}
                      estimate={node.path.split('.').reduce((o: any, k: string) => o?.[k], branch)}
                      onChange={(updated) => updateEstimate(node.path, () => updated)}
                    />
                    <ConfidenceSelector
                      path={node.path}
                      currentLevel={currentConfidence}
                      onChange={(level) => setConfidencePreset(node.path, level)}
                    />
                    {aiSuggestions[node.path] && (
                      <div className="text-[10px] text-emerald-400/90 bg-emerald-950/30 p-1.5 rounded border border-emerald-800/30 font-mono">
                        💡 {aiSuggestions[node.path]}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Expand indicator */}
              {!node.isMain && !node.isCalc && (
                <div className={`absolute bottom-[-8px] left-1/2 -translate-x-1/2 text-[10px] transition-colors ${
                  isExpanded ? 'text-cyan-400' : 'text-zinc-600 hover:text-zinc-400'
                }`}>
                  {isExpanded ? '▲' : '▼'}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // Inline Three-Point Estimate Editor
  const ThreePointInline: React.FC<{
    path: string;
    estimate: ThreePointEstimate;
    onChange: (est: ThreePointEstimate) => void;
  }> = ({ path, estimate, onChange }) => {
    const isPercent = path.includes('probabilityOfAction') || path.includes('Vuln') || path.includes('vuln');
    const isScore = path.includes('Capability') || path.includes('Strength');

    return (
      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
        <div className="bg-[#050505] p-1.5 rounded border border-zinc-700">
          <div className="text-[9px] text-zinc-500 uppercase">Low</div>
          <input
            type="number"
            step={isScore ? 1 : isPercent ? 0.01 : 1}
            min={isPercent ? 0 : isScore ? 0 : 0}
            max={estimate.mode}
            value={estimate.low}
            onChange={e => onChange({ ...estimate, low: parseFloat(e.target.value) || 0 })}
            className="w-full bg-transparent text-white text-[11px] font-mono outline-none"
          />
        </div>
        <div className="bg-[#050505] p-1.5 rounded border border-cyan-500/50">
          <div className="text-[9px] text-cyan-400 uppercase font-bold">Mode</div>
          <input
            type="number"
            step={isScore ? 1 : isPercent ? 0.01 : 1}
            min={estimate.low}
            max={estimate.high}
            value={estimate.mode}
            onChange={e => onChange({ ...estimate, mode: parseFloat(e.target.value) || 0 })}
            className="w-full bg-transparent text-cyan-300 text-[11px] font-bold font-mono outline-none"
          />
        </div>
        <div className="bg-[#050505] p-1.5 rounded border border-zinc-700">
          <div className="text-[9px] text-zinc-500 uppercase">High</div>
          <input
            type="number"
            step={isScore ? 1 : isPercent ? 0.01 : 1}
            min={estimate.mode}
            max={isPercent ? 1 : isScore ? 100 : 1000000}
            value={estimate.high}
            onChange={e => onChange({ ...estimate, high: parseFloat(e.target.value) || 0 })}
            className="w-full bg-transparent text-white text-[11px] font-mono outline-none"
          />
        </div>
      </div>
    );
  };

  // Confidence Preset Selector
  const ConfidenceSelector: React.FC<{
    path: string;
    currentLevel: ConfidenceLevel;
    onChange: (level: ConfidenceLevel) => void;
  }> = ({ currentLevel, onChange }) => (
    <div className="flex items-center gap-1">
      <span className="text-[9px] text-zinc-500 uppercase tracking-wider">γ:</span>
      {(Object.keys(CONFIDENCE_PRESETS) as ConfidenceLevel[]).map(level => (
        <button
          key={level}
          onClick={() => onChange(level)}
          className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-all ${
            currentLevel === level
              ? `bg-${CONFIDENCE_PRESETS[level].color.replace('text-', '')}/20 text-${CONFIDENCE_PRESETS[level].color.replace('text-', '')} border border-${CONFIDENCE_PRESETS[level].color.replace('text-', '')}/50 shadow-sm`
              : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200 border border-zinc-700'
          }`}
          title={CONFIDENCE_PRESETS[level].description}
        >
          {CONFIDENCE_PRESETS[level].label[0]}
        </button>
      ))}
      <span className="text-[10px] text-zinc-500 font-mono ml-1">
        ({CONFIDENCE_PRESETS[currentLevel].gamma})
      </span>
    </div>
  );

  // Sanity Check Banner
  const SanityCheckBanner: React.FC = () => {
    if (!showSanityChecks || sanityWarnings.length === 0) return null;

    const criticalCount = sanityWarnings.filter(w => w.severity === 'critical').length;
    const warningCount = sanityWarnings.filter(w => w.severity === 'warning').length;

    return (
      <div className="mb-4 animate-in slide-in-from-top-2 duration-200">
        <div className="bg-gradient-to-r from-rose-950/60 via-amber-950/60 to-zinc-950/60 border border-rose-500/30 rounded-xl p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center space-x-2 mb-2">
                <TriangleAlert className="w-5 h-5 text-rose-400 flex-shrink-0" />
                <span className="text-sm font-bold text-white font-display uppercase tracking-wider">
                  Pre-Simulation Sanity Check
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                  {criticalCount} Critical
                </span>
                {warningCount > 0 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                    {warningCount} Warnings
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 font-mono mb-3">
                Review flagged parameters before running Monte Carlo simulation.
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {sanityWarnings.slice(0, 4).map(w => (
                  <div key={w.id} className={`flex items-start gap-2 p-2 rounded-lg bg-[#050505] border ${
                    w.severity === 'critical' ? 'border-rose-500/30' : 'border-amber-500/30'
                  }`}>
                    <div className={`w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0 ${
                      w.severity === 'critical' ? 'bg-rose-400' : 'bg-amber-400'
                    }`} />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-white font-mono">{w.title}</div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">{w.message}</div>
                    </div>
                    {w.actionLabel && (
                      <button
                        onClick={w.action || (() => {})}
                        className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border border-zinc-600 flex-shrink-0"
                      >
                        {w.actionLabel}
                      </button>
                    )}
                  </div>
                ))}
                {sanityWarnings.length > 4 && (
                  <button
                    onClick={() => setShowSanityChecks(false)}
                    className="text-[10px] text-cyan-400 hover:text-cyan-300 font-bold underline decoration-dotted"
                  >
                    +{sanityWarnings.length - 4} more — dismiss to continue
                  </button>
                )}
              </div>
            </div>
            <button
              onClick={() => setShowSanityChecks(false)}
              className="p-1 text-zinc-500 hover:text-zinc-300 flex-shrink-0"
              title="Dismiss"
            >
              <ChevronRight className="w-5 h-5 rotate-90" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Parameter Cards for key factors
  const ParameterCards: React.FC = () => {
    const keyParams = [
      {
        id: 'tc',
        label: 'Threat Capability',
        estimate: lef.threatCapability,
        path: 'lef.threatCapability',
        icon: Zap,
        color: 'text-red-400',
        bgColor: 'bg-red-500/10 border-red-500/20',
        unit: '/100',
        help: 'Adversary skill & resources (0-100 scale)'
      },
      {
        id: 'rs',
        label: 'Resistance Strength',
        estimate: lef.resistanceStrength,
        path: 'lef.resistanceStrength',
        icon: Shield,
        color: 'text-emerald-400',
        bgColor: 'bg-emerald-500/10 border-emerald-500/20',
        unit: '/100',
        help: 'Control effectiveness (0-100 scale)',
        showAi: true
      },
      {
        id: 'cf',
        label: 'Contact Frequency',
        estimate: lef.contactFrequency,
        path: 'lef.contactFrequency',
        icon: Activity,
        color: 'text-cyan-400',
        bgColor: 'bg-cyan-500/10 border-cyan-500/20',
        unit: '/yr',
        help: 'Threat community contact events per year'
      },
      {
        id: 'poa',
        label: 'Probability of Action',
        estimate: lef.probabilityOfAction,
        path: 'lef.probabilityOfAction',
        icon: Target,
        color: 'text-amber-400',
        bgColor: 'bg-amber-500/10 border-amber-500/20',
        unit: '%',
        isPercent: true,
        help: 'Probability threat acts on contact (0-1)'
      },
      {
        id: 'plm-prod',
        label: 'Primary Productivity',
        estimate: primaryLoss.productivity,
        path: 'primaryLoss.productivity',
        icon: DollarSign,
        color: 'text-cyan-400',
        bgColor: 'bg-cyan-500/10 border-cyan-500/20',
        unit: currency,
        help: 'Productivity loss per primary event'
      },
      {
        id: 'slm-fines',
        label: 'Secondary Fines & Legal',
        estimate: secondaryLoss.finesAndJudgements,
        path: 'secondaryLoss.finesAndJudgements',
        icon: Scale,
        color: 'text-rose-400',
        bgColor: 'bg-rose-500/10 border-rose-500/20',
        unit: currency,
        help: 'Regulatory/judgment costs per secondary event',
        showAi: true
      },
    ];

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {keyParams.map(param => {
          const currentConfidence = confidenceLevels[param.path] || getConfidenceLevel(param.estimate);
          const isExpanded = expandedNodes.includes(param.id);

          return (
            <div
              key={param.id}
              className={`bg-[#09090b] border rounded-xl p-4 transition-all relative group ${param.bgColor} ${
                isExpanded ? 'shadow-lg shadow-cyan-500/5' : ''
              }`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center space-x-2">
                  <div className={`p-1.5 rounded-lg ${param.color} bg-opacity-10`}>
                    <param.icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-black text-white font-display uppercase tracking-wider truncate max-w-[160px]">
                      {param.label}
                    </div>
                    <div className="text-[10px] text-zinc-400 font-mono">{param.help}</div>
                  </div>
                </div>
                <div className="flex items-center space-x-1">
                  {param.showAi && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAiSuggest(param.path, param.label, param.estimate);
                      }}
                      disabled={isGeneratingAi[param.path]}
                      className={`p-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all flex items-center space-x-1 ${
                        isGeneratingAi[param.path]
                          ? 'bg-amber-950/90 text-amber-400 border-amber-800/50 cursor-wait'
                          : aiSuggestions[param.path]
                            ? 'bg-emerald-950/90 text-emerald-400 border-emerald-800/50'
                            : 'bg-cyan-950/90 text-cyan-400 border-cyan-800/50 hover:bg-cyan-900'
                      } border`}
                      title={aiSuggestions[param.path] || 'Get AI suggestion'}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{isGeneratingAi[param.path] ? '...' : aiSuggestions[param.path] ? '✓' : 'AI'}</span>
                    </button>
                  )}
                  <button
                    onClick={() => setExpandedNodes(prev => prev.includes(param.id)
                      ? prev.filter(n => n !== param.id)
                      : [...prev, param.id]
                    )}
                    className="p-1 text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    <ChevronRight className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Value Display */}
              <div className="flex items-baseline justify-between mb-3">
                <div className={`font-mono font-black text-xl ${param.color}`}>
                  {param.isPercent
                    ? `${(param.estimate.mode * 100).toFixed(0)}%`
                    : param.unit === currency
                      ? formatAmount(param.estimate.mode, currency, unitScale)
                      : `${param.estimate.mode}${param.unit}`}
                </div>
                <div className="text-[10px] text-zinc-500 font-mono">
                  PERT μ: {param.isPercent
                    ? `${calculatePertMean(param.estimate).toFixed(3)}`
                    : param.unit === currency
                      ? formatAmount(calculatePertMean(param.estimate), currency, unitScale)
                      : calculatePertMean(param.estimate).toFixed(1)}
                </div>
              </div>

              {/* Sparkline Indicator */}
              <div className="h-6 relative mb-3">
                <svg className="w-full h-full" viewBox="0 0 100 20">
                  {/* Beta-PERT PDF approximation */}
                  <defs>
                    <linearGradient id={`grad-${param.id}`} x1="0%" y1="100%" x2="0%" y2="0%">
                      <stop offset="0%" stopColor={param.color.replace('text-', '')} stopOpacity="0.1" />
                      <stop offset="100%" stopColor={param.color.replace('text-', '')} stopOpacity="0.6" />
                    </linearGradient>
                  </defs>
                  <path
                    d={`M0,20 Q25,15 ${param.estimate.low / Math.max(1, param.estimate.high) * 100},10 Q${param.estimate.mode / Math.max(1, param.estimate.high) * 100},5 ${param.estimate.high / Math.max(1, param.estimate.high) * 100},10 Q75,15 100,20 Z`}
                    fill={`url(#grad-${param.id})`}
                    stroke={param.color.replace('text-', '')}
                    strokeWidth="1"
                    opacity="0.8"
                  />
                  {/* Mode indicator */}
                  <line
                    x1={param.estimate.mode / Math.max(1, param.estimate.high) * 100}
                    y1="2"
                    x2={param.estimate.mode / Math.max(1, param.estimate.high) * 100}
                    y2="18"
                    stroke={param.color.replace('text-', '')}
                    strokeWidth="1.5"
                    strokeDasharray="2,2"
                  />
                </svg>
              </div>

              {/* Expanded Detail */}
              {isExpanded && (
                <div className="mt-3 pt-3 border-t border-zinc-800 space-y-3 animate-in slide-in-from-top-2 duration-150">
                  <ThreePointInline
                    path={param.path}
                    estimate={param.estimate}
                    onChange={(updated) => updateEstimate(param.path, () => updated)}
                  />
                  <ConfidenceSelector
                    path={param.path}
                    currentLevel={currentConfidence}
                    onChange={(level) => setConfidencePreset(param.path, level)}
                  />
                  {aiSuggestions[param.path] && (
                    <div className="text-[10px] text-emerald-400/90 bg-emerald-950/30 p-2 rounded border border-emerald-800/30 font-mono">
                      <div className="flex items-center space-x-1 mb-1">
                        <Lightbulb className="w-3 h-3" />
                        <span className="font-bold">AI Suggestion:</span>
                      </div>
                      {aiSuggestions[param.path]}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  // Formula reference strip
  const FormulaStrip: React.FC = () => (
    <div className="bg-[#050505] border border-zinc-800 rounded-lg p-3 font-mono text-[10px]">
      <div className="flex flex-wrap items-center justify-center gap-4 text-zinc-400">
        <span className="flex items-center space-x-1">
          <span className="text-white font-bold">LEF</span>
          <span>=</span>
          <span className="text-emerald-400">TEF</span>
          <span>×</span>
          <span className="text-rose-400">Vuln</span>
        </span>
        <span className="text-zinc-600">|</span>
        <span className="flex items-center space-x-1">
          <span className="text-emerald-400">TEF</span>
          <span>=</span>
          <span className="text-cyan-400">CF</span>
          <span>×</span>
          <span className="text-amber-400">PoA</span>
        </span>
        <span className="text-zinc-600">|</span>
        <span className="flex items-center space-x-1">
          <span className="text-rose-400">Vuln</span>
          <span>=</span>
          <span className="text-red-400">TC</span>
          <span>−</span>
          <span className="text-emerald-400">RS</span>
          <span>(normalized)</span>
        </span>
        <span className="text-zinc-600">|</span>
        <span className="flex items-center space-x-1">
          <span className="text-white font-bold">LM</span>
          <span>=</span>
          <span className="text-cyan-400">PLM</span>
          <span>+</span>
          <span className="text-rose-400">SLM</span>
          <span>×</span>
          <span className="text-amber-400">SLEF%</span>
        </span>
      </div>
    </div>
  );

  // Branch Selector
  const BranchSelector: React.FC = () => (
    <div className="flex items-center space-x-2">
      <span className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider">Branch:</span>
      <div className="flex bg-[#050505] p-1 rounded-lg border border-zinc-800">
        {['current', 'proposed'].map(b => (
          <button
            key={b}
            onClick={() => { setActiveBranch(b as 'current' | 'proposed'); setExpandedNodes(['lef', 'tef', 'vuln', 'lm']); }}
            className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-all ${
              activeBranch === b
                ? 'bg-white text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {b === 'current' ? 'Current State' : 'Proposed Mitigation'}
          </button>
        ))}
      </div>
      {activeBranch === 'proposed' && scenario.hasProposed && (
        <span className="px-2 py-1 text-[10px] font-bold bg-emerald-950/50 text-emerald-400 border border-emerald-800/50 rounded">
          What-If Mode
        </span>
      )}
    </div>
  );

  // Action Bar
  const ActionBar: React.FC = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-800">
      <div className="flex items-center space-x-2">
        <button
          onClick={onOpenAiCopilot}
          className="px-3 py-2 rounded-lg bg-cyan-950/50 hover:bg-cyan-950 text-cyan-300 border border-cyan-800 text-xs font-bold uppercase tracking-wider flex items-center space-x-1.5 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          <span>AI Calibration Assistant</span>
        </button>
        <button
          onClick={() => setAiSuggestions({})}
          className="px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-700 text-xs font-bold uppercase tracking-wider flex items-center space-x-1.5 transition-colors"
          title="Clear all AI suggestions"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Clear AI</span>
        </button>
      </div>
      <div className="flex items-center space-x-2">
        <button
          onClick={onRunSimulation}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold text-sm shadow-lg shadow-cyan-950/50 flex items-center space-x-2 transition-all active:scale-98"
        >
          <Zap className="w-4 h-4" />
          <span>Run Monte Carlo ({scenario.simulationsCount.toLocaleString()} trials)</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-full flex flex-col bg-[#050505] border-r border-zinc-800 overflow-y-auto p-4 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
        <div className="flex items-center space-x-2">
          <div className="p-2 rounded-lg bg-cyan-950/50 border border-cyan-800/50">
            <Layers className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <div className="text-[10px] font-black text-cyan-400 font-mono uppercase tracking-widest">
              Calibration Panel
            </div>
            <h2 className="text-lg font-black text-white font-display uppercase tracking-tight">
              FAIR Parameter Calibration
            </h2>
          </div>
        </div>
        <BranchSelector />
      </div>

      {/* Sanity Check Banner */}
      <SanityCheckBanner />

      {/* Formula Reference */}
      <FormulaStrip />

      {/* Main Node Diagram */}
      <div className="mb-4">
        <FairNodeDiagram />
      </div>

      {/* Key Parameter Cards */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-white font-display uppercase tracking-wider flex items-center space-x-2">
            <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
            <span>Key Parameter Controls</span>
          </h3>
          <span className="text-[10px] text-zinc-400 font-mono">Click chevron to expand</span>
        </div>
        <ParameterCards />
      </div>

      {/* Action Bar */}
      <ActionBar />
    </div>
  );
};