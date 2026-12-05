import React, { useEffect, useMemo, useRef } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { FairScenario, SimulationResult, ThreePointEstimate, BranchCalculationSummary } from '../types/fair';
import {
  BranchKey,
  deriveGraphValues,
  getLeafEstimate,
  runSanityChecks,
  buildPertSparkline,
  LEAF_VARIABLE_META,
  LeafVariableKey
} from '../utils/fairStudio';
import { formatAmount } from '../utils/distributions';

type FairNodeData = {
  label: string;
  caption: string;
  sub: string;
  tone: 'leaf' | 'derived' | 'output';
  selected: boolean;
  formula?: string;
  estimate?: ThreePointEstimate;
  sparkline?: number[];
  isFraction?: boolean;
};

type FairNode = Node<FairNodeData, 'fair'>;

const ACCENT = {
  leaf: { border: '#3f3f46', bg: '#0b0b0e', text: '#e4e4e7', sub: '#71717a', dot: '#22d3ee' },
  derived: { border: '#155e75', bg: '#071318', text: '#a5f3fc', sub: '#5e9aa8', dot: '#0891b2' },
  output: { border: '#b45309', bg: '#140f05', text: '#fcd34d', sub: '#a16207', dot: '#f59e0b' }
};

const Sparkline: React.FC<{ values: number[]; color: string }> = ({ values, color }) => {
  if (!values || values.length < 2) return null;
  const w = 152;
  const h = 26;
  const step = w / (values.length - 1);
  const points = values
    .map((v, i) => `${(i * step).toFixed(1)},${(h - 3 - v * (h - 6)).toFixed(1)}`)
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="mt-1 overflow-visible">
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.4} strokeLinejoin="round" />
      <polyline
        points={`0,${h} ${points} ${w},${h}`}
        fill={color}
        fillOpacity={0.12}
        stroke="none"
      />
    </svg>
  );
};

const FairNodeView: React.FC<NodeProps<FairNode>> = ({ data }) => {
  const accent = ACCENT[data.tone];
  return (
    <div
      className="rounded-xl border shadow-lg transition-all"
      style={{
        width: 176,
        background: accent.bg,
        borderColor: data.selected ? '#22d3ee' : accent.border,
        boxShadow: data.selected ? '0 0 0 1px #22d3ee, 0 8px 24px -12px #22d3ee' : '0 8px 20px -16px #000'
      }}
    >
      <Handle type="target" position={Position.Top} style={{ opacity: 0, pointerEvents: 'none' }} />
      <div className="px-3 py-2">
        <div className="flex items-center justify-between">
          <span
            className="text-[9px] font-mono font-bold uppercase tracking-widest"
            style={{ color: accent.dot }}
          >
            {data.tone === 'output' ? 'Outcome' : data.tone === 'derived' ? 'Derived' : 'Estimate'}
          </span>
          <span className="text-[9px] font-mono" style={{ color: accent.sub }}>
            {data.formula || ''}
          </span>
        </div>
        <div className="text-[12px] font-bold leading-tight mt-0.5" style={{ color: accent.text }}>
          {data.label}
        </div>
        <div className="text-[10.5px] font-mono mt-0.5 truncate" style={{ color: accent.sub }}>
          {data.caption}
        </div>
        {data.sparkline && <Sparkline values={data.sparkline} color={accent.dot} />}
        {!data.sparkline && data.sub && (
          <div className="text-[9.5px] font-mono mt-1" style={{ color: accent.sub }}>
            {data.sub}
          </div>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0, pointerEvents: 'none' }} />
    </div>
  );
};

const nodeTypes = { fair: FairNodeView };

const fmtCount = (v: number) =>
  Math.abs(v) >= 1000
    ? Math.round(v).toLocaleString()
    : Number.isInteger(v)
    ? String(v)
    : v.toFixed(2);

const fmt = (v: number, currency: string, scale: number) => formatAmount(v, currency, scale);

/** Leaf captions follow the variable's unit, not the scenario currency. */
const fmtLeaf = (
  estimate: ThreePointEstimate,
  key: LeafVariableKey,
  currency: string,
  scale: number
) => {
  const meta = LEAF_VARIABLE_META[key];
  const values = [estimate.low, estimate.mode, estimate.high];
  switch (meta.unit) {
    case 'fraction':
      return values.map(v => `${(v * 100).toFixed(0)}%`).join(' · ');
    case 'percent':
      return key === 'SLEF'
        ? values.map(v => `${Math.round(v)}%`).join(' · ')
        : values.map(v => fmtCount(v)).join(' · ');
    case 'perYear':
      return `${values.map(v => fmtCount(v)).join(' · ')} /yr`;
    case 'hours':
      return `${values.map(v => fmtCount(v)).join(' · ')} h`;
    case 'records':
      return `${values.map(v => fmtCount(v)).join(' · ')}k rec`;
    default:
      return values.map(v => fmt(v, currency, scale)).join(' · ');
  }
};

interface FairNodeGraphProps {
  scenario: FairScenario;
  result: SimulationResult | null;
  branchKey: BranchKey;
  selectedKey: string | null;
  onSelectKey: (key: string) => void;
  expanded?: boolean;
}

export const FairNodeGraph: React.FC<FairNodeGraphProps> = ({
  scenario,
  result,
  branchKey,
  selectedKey,
  onSelectKey,
  expanded = false
}) => {
  const flowRef = useRef<ReactFlowInstance<FairNode, Edge> | null>(null);

  // Refit after the docked <-> full-screen container swap settles.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      flowRef.current?.fitView({ padding: 0.16, minZoom: 0.2, maxZoom: 1, duration: 180 });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [expanded]);

  const graph = useMemo(() => {
    const branch = scenario[branchKey];
    const derived = deriveGraphValues(branch);
    const summary: BranchCalculationSummary | undefined =
      branchKey === 'current' ? result?.currentBranchCalculations : result?.proposedBranchCalculations;
    const cur = scenario.currency;
    const scale = scenario.unitScale;
    const isDirectLef = branch.lef.useDirectLef;
    const isDirectTef = branch.lef.useDirectTef;
    const isDirectVuln = branch.lef.useDirectVuln;

    const errors = runSanityChecks(scenario, branchKey).filter(f => f.severity === 'error').length;

    const mkLeaf = (
      id: LeafVariableKey,
      x: number,
      y: number,
      caption?: string,
      labelOverride?: string
    ): FairNode | null => {
      const estimate = getLeafEstimate(branch, id);
      if (!estimate) return null;
      const meta = LEAF_VARIABLE_META[id];
      const isFraction = meta.unit === 'fraction';
      const spark = meta.unit === 'currency' ? buildPertSparkline(estimate) : undefined;
      const captionText = caption || fmtLeaf(estimate, id, cur, scale);
      return {
        id,
        type: 'fair',
        position: { x, y },
        data: {
          label: labelOverride || meta.label,
          caption: captionText,
          sub: `γ ${estimate.confidence ?? 4} · click to calibrate`,
          tone: 'leaf',
          selected: selectedKey === id,
          estimate,
          sparkline: spark,
          isFraction
        },
        draggable: false
      };
    };

    const mkDerived = (
      id: string,
      x: number,
      y: number,
      label: string,
      caption: string,
      sub: string,
      formula: string,
      tone: 'derived' | 'output' = 'derived'
    ): FairNode => ({
      id,
      type: 'fair',
      position: { x, y },
      data: {
        label,
        caption,
        sub,
        tone,
        selected: selectedKey === id,
        formula
      },
      draggable: false
    });

    const nodes: FairNode[] = [];
    const edges: Edge[] = [];
    const edgeStyle = { stroke: '#3f3f46', strokeWidth: 1.2 };
    const edge = (source: string, target: string, label?: string): Edge => ({
      id: `${source}->${target}`,
      source,
      target,
      type: 'smoothstep',
      style: edgeStyle,
      label,
      labelStyle: { fill: '#71717a', fontSize: 9, fontFamily: 'monospace' },
      labelBgStyle: { fill: '#09090b' },
      animated: false
    });

    if (isDirectLef) {
      const directNode = mkLeaf('DirectLEF', 312, 0, undefined, 'Loss Event Frequency (Direct)');
      if (directNode) nodes.push(directNode);
      edges.push(edge('DirectLEF', 'LEF_derived'));
    } else {
      if (!isDirectTef) {
        const cf = mkLeaf('CF', 0, 0);
        const poa = mkLeaf('PoA', 200, 0);
        if (cf) nodes.push(cf);
        if (poa) nodes.push(poa);
        edges.push(edge('CF', 'TEF', '×'));
        edges.push(edge('PoA', 'TEF', '×'));
      } else {
        const tef = mkLeaf('DirectTEF', 100, 0, undefined, 'Threat Event Frequency (Direct)');
        if (tef) nodes.push(tef);
      }
      if (!isDirectVuln) {
        const tc = mkLeaf('TC', 400, 0);
        const rs = mkLeaf('RS', 600, 0);
        if (tc) nodes.push(tc);
        if (rs) nodes.push(rs);
        edges.push(edge('TC', 'Vuln', '>'));
        edges.push(edge('RS', 'Vuln', '>'));
      } else {
        const vuln = mkLeaf('DirectVuln', 500, 0, undefined, 'Vulnerability (Direct)');
        if (vuln) nodes.push(vuln);
      }

      const tefNode = mkDerived(
        'TEF',
        100,
        110,
        'Threat Event Frequency',
        derived.tef ? `${derived.tef.mode.toFixed(2)}/yr` : '—',
        isDirectTef ? 'direct estimate' : 'CF × PoA',
        'TEF'
      );
      const vulnNode = mkDerived(
        'Vuln',
        500,
        110,
        'Vulnerability',
        `${(derived.vulnProbability * 100).toFixed(1)}%`,
        isDirectVuln ? 'direct estimate' : 'P(TC > RS)',
        'VULN'
      );
      nodes.push(tefNode, vulnNode);
      edges.push(edge('TEF', 'LEF'));
      edges.push(edge('Vuln', 'LEF', '×'));
    }

    const lefCaption =
      summary && summary.lefMean > 0
        ? `${summary.lefMean.toFixed(2)} events/yr`
        : `${derived.lefMode.toFixed(2)} events/yr`;
    nodes.push(
      mkDerived(
        'LEF',
        300,
        220,
        'Loss Event Frequency',
        lefCaption,
        isDirectLef ? 'direct LEF' : 'TEF × Vulnerability',
        'LEF'
      )
    );

    const plmNode = mkDerived(
      'PLM',
      40,
      330,
      'Primary Loss Magnitude',
      `${fmt(derived.plm.mode, cur, scale)}`,
      '6 enabled forms',
      'PLM'
    );
    const slefNode = mkLeaf('SLEF', 300, 330, undefined, 'Secondary Loss Event Freq');
    const slmNode = mkDerived(
      'SLM',
      560,
      330,
      'Secondary Loss Magnitude',
      `${fmt(derived.slm.mode, cur, scale)}`,
      'stakeholder cascade',
      'SLM'
    );
    nodes.push(plmNode, slmNode);
    if (slefNode) nodes.push(slefNode);

    edges.push(edge('LEF', 'PLM', '× PLM'));
    edges.push(edge('PLM', 'LM', '+'));
    edges.push(edge('SLM', 'LM', '× SLEF'));
    if (slefNode) edges.push(edge('SLEF', 'LM', 'trigger'));

    const lmCaption = summary
      ? `${fmt(summary.plmMean + summary.slmMean * (summary.slefMeanPct / 100), cur, scale)}`
      : `${fmt(derived.lm.mode, cur, scale)}`;
    nodes.push(
      mkDerived('LM', 300, 440, 'Loss Magnitude', lmCaption, 'PLM + (SLEF × SLM)', 'LM')
    );

    const aleCaption = summary ? `${fmt(summary.totalAleMean, cur, scale)}/yr` : `${fmt(derived.aleMode, cur, scale)}/yr`;
    nodes.push(
      mkDerived(
        'ALE',
        300,
        550,
        'Annualized Loss Exposure',
        aleCaption,
        errors > 0 ? `${errors} sanity violation(s)` : 'FAIR outcome',
        'ALE',
        'output'
      )
    );
    edges.push(edge('LEF', 'ALE', '× LM'));
    edges.push(edge('LM', 'ALE', '× LEF'));

    return { nodes, edges };
  }, [scenario, result, branchKey, selectedKey]);

  return (
    <div className={`w-full h-full relative ${expanded ? 'min-h-0' : 'min-h-[520px]'}`}>
      <ReactFlow
        nodes={graph.nodes}
        edges={graph.edges}
        nodeTypes={nodeTypes}
        onInit={instance => {
          flowRef.current = instance;
        }}
        onNodeClick={(_, node) => onSelectKey(node.id)}
        fitView
        fitViewOptions={{ padding: 0.16, minZoom: 0.2, maxZoom: 1 }}
        minZoom={0.2}
        maxZoom={1.4}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
        className="bg-transparent"
      >
        <Background color="#27272a" gap={20} size={1} />
        <Controls
          showInteractive={false}
          className="!bg-[#09090b] !border !border-zinc-800 !rounded-lg overflow-hidden [&_button]:!bg-[#09090b] [&_button]:!border-zinc-800 [&_button]:!text-zinc-300 [&_button:hover]:!bg-zinc-800 [&_button_svg]:!fill-zinc-300"
        />
      </ReactFlow>

      <div className="absolute right-3 bottom-3 flex items-center gap-3 text-[9px] font-mono uppercase tracking-wider text-zinc-500 pointer-events-none">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-sm bg-cyan-500" /> Estimate
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-sm bg-cyan-800" /> Derived
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-sm bg-amber-500" /> Outcome
        </span>
      </div>
    </div>
  );
};
