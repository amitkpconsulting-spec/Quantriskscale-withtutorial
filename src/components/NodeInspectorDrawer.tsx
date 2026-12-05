import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Sparkles, RotateCcw, X, Wand2, Sigma } from 'lucide-react';
import { FairScenario, ThreePointEstimate } from '../types/fair';
import {
  BranchKey,
  LEAF_VARIABLE_META,
  LeafVariableKey,
  deriveGraphValues,
  getLeafEstimate,
  isLeafActive,
  normalizeEstimate,
  suggestDebiasedAnchors,
  updateLeafEstimate
} from '../utils/fairStudio';
import { formatAmount } from '../utils/distributions';
import { LearnThisTrigger } from './academy/LearnThisTrigger';
import type { MicroLessonKey } from '../types/training';

interface NodeInspectorDrawerProps {
  scenario: FairScenario;
  branchKey: BranchKey;
  selectedKey: string | null;
  onClose: () => void;
  onCommit: (updated: FairScenario) => void;
  onOpenGlossary?: (term?: string) => void;
}

const DERIVED_FORMULAS: Record<string, { title: string; formula: string; explain: string }> = {
  TEF: {
    title: 'Threat Event Frequency',
    formula: 'TEF = CF × PoA',
    explain: 'Contact Frequency multiplied by the Probability that the threat community acts on a contact.'
  },
  Vuln: {
    title: 'Vulnerability',
    formula: 'Vuln = P(TC > RS)',
    explain: 'Per-trial Bernoulli draw: if the sampled Threat Capability exceeds Resistance Strength, the event becomes a loss.'
  },
  LEF: {
    title: 'Loss Event Frequency',
    formula: 'LEF = TEF × Vulnerability',
    explain: 'How many loss events per year actually occur after controls resist the threat.'
  },
  PLM: {
    title: 'Primary Loss Magnitude',
    formula: 'PLM = Σ enabled primary loss forms',
    explain: 'Direct financial impact per event borne by the primary organization.'
  },
  SLM: {
    title: 'Secondary Loss Magnitude',
    formula: 'SLM = Σ enabled secondary loss forms',
    explain: 'Downstream stakeholder-driven impact per secondary event.'
  },
  LM: {
    title: 'Loss Magnitude',
    formula: 'LM = PLM + (SLEF × SLM)',
    explain: 'Expected financial impact per primary event including the probability of stakeholder cascade.'
  },
  ALE: {
    title: 'Annualized Loss Exposure',
    formula: 'ALE = LEF × LM',
    explain: 'The FAIR outcome: expected annual loss before risk tolerance is applied.'
  }
};

export const NodeInspectorDrawer: React.FC<NodeInspectorDrawerProps> = ({
  scenario,
  branchKey,
  selectedKey,
  onClose,
  onCommit,
  onOpenGlossary
}) => {
  const branch = scenario[branchKey];

  const [componentKey, setComponentKey] = useState<LeafVariableKey | null>(null);

  useEffect(() => {
    setComponentKey(null);
  }, [selectedKey]);

  const parentKey = selectedKey === 'PLM' || selectedKey === 'SLM' ? selectedKey : null;
  const isLeaf = selectedKey ? !!LEAF_VARIABLE_META[selectedKey as LeafVariableKey] : false;
  const leafKey: LeafVariableKey | null = isLeaf
    ? (selectedKey as LeafVariableKey)
    : componentKey;
  const meta = leafKey ? LEAF_VARIABLE_META[leafKey] : null;
  const activeEstimate = useMemo(
    () => (leafKey ? getLeafEstimate(branch, leafKey) : null),
    [branch, leafKey]
  );

  const [draft, setDraft] = useState<ThreePointEstimate | null>(activeEstimate);
  const [suggestion, setSuggestion] = useState<{ estimate: ThreePointEstimate; rationale: string } | null>(null);

  useEffect(() => {
    setDraft(activeEstimate ? { ...activeEstimate } : null);
    setSuggestion(null);
  }, [leafKey, branchKey, scenario.updatedAt]);

  const lossFormKeys: LeafVariableKey[] =
    parentKey === 'PLM'
      ? ['PLM_Prod', 'PLM_Resp', 'PLM_Repl', 'PLM_Fine', 'PLM_Comp', 'PLM_Repu']
      : parentKey === 'SLM'
      ? ['SLM_Prod', 'SLM_Resp', 'SLM_Repl', 'SLM_Fine', 'SLM_Comp', 'SLM_Repu']
      : [];

  if (!selectedKey) return null;

  if (!leafKey || !meta || !draft) {
    const derived = DERIVED_FORMULAS[selectedKey];
    const values = deriveGraphValues(branch);
    const currency = scenario.currency;
    const scale = scenario.unitScale;
    const scaled = (v: number) => formatAmount(v, currency, scale);
    const detail =
      selectedKey === 'LEF'
        ? `${values.lefMode.toFixed(2)} events/yr`
        : selectedKey === 'Vuln'
        ? `${(values.vulnProbability * 100).toFixed(1)}% per contact`
        : selectedKey === 'TEF'
        ? `${values.tef.mode.toFixed(2)} contacts/yr`
        : selectedKey === 'PLM'
        ? `${scaled(values.plm.mode)} per event`
        : selectedKey === 'SLM'
        ? `${scaled(values.slm.mode)} per secondary event`
        : selectedKey === 'LM'
        ? `${scaled(values.lm.mode)} per event`
        : selectedKey === 'ALE'
        ? `${scaled(values.aleMode)} / yr`
        : '—';

    return (
      <div className="border-t border-zinc-800 bg-[#0b0b0e] p-4 space-y-3 animate-in slide-in-from-bottom-2 duration-150">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-400">
              <Sigma className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-500">Derived node</div>
              <h4 className="text-sm font-bold text-white font-sans">
                {derived?.title || selectedKey}
              </h4>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <LearnThisTrigger
              lessonKey={selectedKey as MicroLessonKey}
              onOpenGlossary={onOpenGlossary}
              label=""
            />
            <button onClick={onClose} className="p-1 rounded text-zinc-500 hover:text-white hover:bg-zinc-800">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-[#09090b] p-3 font-mono text-xs">
          <div className="text-cyan-300 font-bold">{derived?.formula || 'Computed by the engine'}</div>
          <p className="text-zinc-400 mt-1.5 leading-relaxed font-sans text-[11px]">
            {derived?.explain || 'This node is computed from its inputs and cannot be edited directly.'}
          </p>
          <div className="mt-2 pt-2 border-t border-zinc-800 flex items-center justify-between">
            <span className="text-[10px] text-zinc-500 uppercase">Current</span>
            <span className="text-amber-300 font-bold">{detail}</span>
          </div>
        </div>
        {lossFormKeys.length > 0 && (
          <div>
            <div className="text-[9px] font-mono uppercase tracking-wider text-zinc-500 mb-1.5">
              Calibrate a loss form
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {lossFormKeys.map(key => {
                const estimate = getLeafEstimate(branch, key);
                return (
                  <button
                    key={key}
                    onClick={() => setComponentKey(key)}
                    className="rounded-lg border border-zinc-700 bg-[#050505] hover:border-cyan-600 px-2 py-1.5 text-left transition-colors"
                  >
                    <span className="block text-[10px] font-bold text-zinc-200">
                      {LEAF_VARIABLE_META[key].short}
                    </span>
                    <span className="text-[9px] font-mono text-zinc-500">
                      {estimate ? scaled(estimate.mode) : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <p className="text-[10px] font-mono text-zinc-500">
          Click an upstream estimate node to calibrate the inputs driving this value.
        </p>
      </div>
    );
  }

  const isFraction = meta.unit === 'fraction';
  const isPercent = meta.unit === 'percent';
  const step = isFraction ? 0.01 : 1;
  const unitLabel = isFraction ? '0–1' : isPercent ? '0–100' : meta.unit === 'currency' ? 'scenario units' : meta.unit === 'hours' ? 'hours' : 'count';

  const setField = (field: keyof ThreePointEstimate, value: number) => {
    setDraft(prev => (prev ? { ...prev, [field]: value } : prev));
  };

  const apply = () => {
    const updated = updateLeafEstimate(scenario, branchKey, leafKey, normalizeEstimate(draft, leafKey));
    onCommit(updated);
    setSuggestion(null);
  };

  const suggest = () => {
    const s = suggestDebiasedAnchors(scenario, leafKey, branchKey);
    setSuggestion(s);
    setDraft(s.estimate);
  };

  const numberValue = (v: number) => (isFraction ? Number(v.toFixed(4)) : Number(v.toFixed(2)));

  return (
    <div className="border-t border-zinc-800 bg-[#0b0b0e] p-4 space-y-3 animate-in slide-in-from-bottom-2 duration-150">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-400">
            <Wand2 className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-500">
              Calibrate · {branchKey === 'current' ? 'Inherent' : 'Residual'}
              {componentKey && parentKey ? ` · ${parentKey} form` : ''}
            </div>
            <h4 className="text-sm font-bold text-white font-sans">{meta.label}</h4>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {componentKey && parentKey && (
            <button
              onClick={() => setComponentKey(null)}
              title={`Back to ${parentKey}`}
              className="px-2 py-1 rounded text-[9px] font-mono uppercase text-zinc-400 hover:text-white hover:bg-zinc-800"
            >
              ← {parentKey}
            </button>
          )}
          <LearnThisTrigger lessonKey={leafKey} onOpenGlossary={onOpenGlossary} label="" />
          <button onClick={onClose} className="p-1 rounded text-zinc-500 hover:text-white hover:bg-zinc-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!isLeafActive(branch, leafKey) && (
        <div className="text-[10px] font-mono text-amber-400 bg-amber-950/40 border border-amber-800/60 rounded px-2 py-1.5">
          This node is currently bypassed by the model mode. Values are retained but not simulated.
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        {(['low', 'mode', 'high'] as const).map(field => (
          <label key={field} className="block">
            <span className="text-[9px] font-mono uppercase text-zinc-500 font-bold">
              {field === 'mode' ? 'Most likely' : field}
            </span>
            <input
              type="number"
              step={step}
              value={numberValue(draft[field])}
              onChange={e => setField(field, parseFloat(e.target.value) || 0)}
              className={`mt-1 w-full bg-[#050505] border rounded-lg px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500 ${
                field === 'mode' ? 'border-cyan-800/70' : 'border-zinc-700'
              }`}
            />
          </label>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-[10px] font-mono text-zinc-400">
          <span className="uppercase">Distribution</span>
          <select
            value={draft.distributionType || 'pert'}
            onChange={e => setDraft({ ...draft, distributionType: e.target.value as ThreePointEstimate['distributionType'] })}
            className="bg-[#050505] border border-zinc-700 rounded px-2 py-1 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
          >
            <option value="pert">Beta-PERT</option>
            <option value="lognormal">Log-normal</option>
            <option value="normal">Normal</option>
          </select>
        </label>
        <span className="text-[9px] font-mono text-zinc-600 uppercase">{unitLabel}</span>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-mono uppercase text-zinc-500 font-bold">SME confidence (γ)</span>
          <span className="text-[9px] font-mono text-cyan-400">γ {draft.confidence}</span>
        </div>
        <div className="grid grid-cols-3 gap-1 mt-1">
          {[
            { g: 2, label: 'Low' },
            { g: 4, label: 'Standard' },
            { g: 7, label: 'High' }
          ].map(opt => (
            <button
              key={opt.g}
              onClick={() => setDraft({ ...draft, confidence: opt.g })}
              className={`py-1 rounded text-[10px] font-mono font-bold border transition-colors ${
                draft.confidence === opt.g
                  ? 'bg-cyan-950 text-cyan-300 border-cyan-700'
                  : 'bg-[#050505] text-zinc-400 border-zinc-700 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <p className="text-[10.5px] text-zinc-400 leading-relaxed font-sans">{meta.description}</p>

      {suggestion && (
        <div className="rounded-lg border border-cyan-800/60 bg-cyan-950/30 p-2.5 text-[10.5px] font-sans text-cyan-100/90 leading-relaxed">
          <div className="flex items-center gap-1 text-cyan-300 font-bold text-[10px] font-mono uppercase mb-1">
            <Sparkles className="w-3 h-3" />
            Heuristic debias suggestion
          </div>
          {suggestion.rationale}
          <div className="mt-1.5 font-mono text-[10px] text-cyan-300">
            {numberValue(suggestion.estimate.low)} · {numberValue(suggestion.estimate.mode)} · {numberValue(suggestion.estimate.high)}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={apply}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black text-[11px] font-black font-mono uppercase tracking-wider transition-colors"
        >
          Apply &amp; re-simulate
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={suggest}
          className="flex items-center gap-1 px-2.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-cyan-300 text-[10px] font-mono font-bold uppercase"
          title="Suggest debiased Low/High anchors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          AI Suggest
        </button>
        <button
          onClick={() => setDraft(activeEstimate ? { ...activeEstimate } : draft)}
          className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400"
          title="Reset to saved values"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
