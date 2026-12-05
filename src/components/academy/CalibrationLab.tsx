import React, { useMemo, useState } from 'react';
import {
  Activity,
  GraduationCap,
  Percent,
  SlidersHorizontal,
  TrendingUp
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { LessonSection } from './LessonSection';
import { QuizCard } from './QuizCard';
import type { AcademyProgressApi } from '../../hooks/useAcademyProgress';
import type { MicroLessonKey } from '../../types/training';
import type { FairScenario, SimulationResult, ThreePointEstimate } from '../../types/fair';
import {
  calculatePercentiles,
  formatAmount,
  sampleEstimate,
  SeededRandom
} from '../../utils/distributions';
import { MICRO_LESSONS } from '../../data/academyContent';

interface CalibrationLabProps {
  progress: AcademyProgressApi;
  scenario: FairScenario;
  result: SimulationResult | null;
  onOpenFactor: (key: MicroLessonKey) => void;
}

type PresetId = 'cf' | 'poa' | 'loss';

interface LabPreset {
  id: PresetId;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  unit: 'perYear' | 'fraction' | 'currencyK';
  decimals: number;
  initial: ThreePointEstimate;
  lessonKey: MicroLessonKey;
}

const PRESETS: LabPreset[] = [
  {
    id: 'cf',
    label: 'Contact frequency',
    hint: 'Events per year',
    min: 0,
    max: 80,
    step: 1,
    unit: 'perYear',
    decimals: 1,
    initial: { low: 4, mode: 12, high: 30, confidence: 4, distributionType: 'pert' },
    lessonKey: 'CF'
  },
  {
    id: 'poa',
    label: 'Probability of action',
    hint: '0 to 1 probability',
    min: 0,
    max: 1,
    step: 0.01,
    unit: 'fraction',
    decimals: 2,
    initial: { low: 0.1, mode: 0.35, high: 0.7, confidence: 4, distributionType: 'pert' },
    lessonKey: 'PoA'
  },
  {
    id: 'loss',
    label: 'Loss per event',
    hint: 'USD thousands',
    min: 0,
    max: 2500,
    step: 10,
    unit: 'currencyK',
    decimals: 0,
    initial: { low: 50, mode: 200, high: 900, confidence: 4, distributionType: 'pert' },
    lessonKey: 'PLM'
  }
];

const formatLabValue = (value: number, unit: LabPreset['unit'], decimals: number): string => {
  if (unit === 'fraction') return value.toFixed(decimals);
  if (unit === 'currencyK') return `${Math.round(value).toLocaleString()}k`;
  return value.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
};

const formatCompact = (value: number, unit: LabPreset['unit']): string => {
  if (unit === 'fraction') return value.toFixed(2);
  if (unit === 'currencyK') {
    if (value >= 1000) return `${(value / 1000).toFixed(1)}M`;
    return `${Math.round(value)}k`;
  }
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return Math.round(value).toString();
};

interface ChartPoint {
  x: number;
  pdf: number;
  cdf: number;
}

const buildCurve = (estimate: ThreePointEstimate): { points: ChartPoint[]; stats: ReturnType<typeof calculatePercentiles> } => {
  const random = new SeededRandom(20261128);
  const draws = 6000;
  const values = new Float64Array(draws);
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < draws; i += 1) {
    const value = Math.max(0, sampleEstimate(estimate, () => random.next()));
    values[i] = value;
    if (value < min) min = value;
    if (value > max) max = value;
  }

  const stats = calculatePercentiles(values);
  const bins = 26;
  const width = Math.max(0.000001, (max - min) / bins);
  const counts = new Array(bins).fill(0);

  for (let i = 0; i < draws; i += 1) {
    let index = Math.floor((values[i] - min) / width);
    if (index >= bins) index = bins - 1;
    if (index < 0) index = 0;
    counts[index] += 1;
  }

  const points: ChartPoint[] = [];
  let running = 0;
  for (let i = 0; i < bins; i += 1) {
    running += counts[i];
    points.push({
      x: min + (i + 0.5) * width,
      pdf: Number(((counts[i] / draws) / width).toFixed(6)),
      cdf: Number(((running / draws) * 100).toFixed(2))
    });
  }

  return { points, stats };
};

export const CalibrationLab: React.FC<CalibrationLabProps> = ({
  progress,
  scenario,
  result,
  onOpenFactor
}) => {
  const [presetId, setPresetId] = useState<PresetId>('cf');
  const preset = PRESETS.find(item => item.id === presetId) || PRESETS[0];
  const [estimate, setEstimate] = useState<ThreePointEstimate>(() => ({ ...PRESETS[0].initial }));

  const { points, stats } = useMemo(
    () => buildCurve(estimate),
    [estimate.low, estimate.mode, estimate.high, estimate.confidence, estimate.distributionType]
  );

  const choosePreset = (next: LabPreset) => {
    setPresetId(next.id);
    setEstimate({ ...next.initial });
  };

  const updateField = (field: 'low' | 'mode' | 'high', raw: number) => {
    setEstimate(prev => {
      const value = Math.max(preset.min, Math.min(preset.max, Number.isFinite(raw) ? raw : preset.min));
      let low = prev.low;
      let mode = prev.mode;
      let high = prev.high;
      if (field === 'low') low = Math.min(value, mode);
      if (field === 'mode') mode = Math.max(low, Math.min(value, high));
      if (field === 'high') high = Math.max(value, mode);
      return { ...prev, low, mode, high };
    });
  };

  const setDistribution = (distributionType: ThreePointEstimate['distributionType']) => {
    setEstimate(prev => ({ ...prev, distributionType }));
  };

  const micro = MICRO_LESSONS[preset.lessonKey];
  const tailRatio = stats.p50 > 0 ? stats.p95 / stats.p50 : 0;
  const resultStats = result?.currentStats;

  return (
    <div className="space-y-4">
      <LessonSection
        id="cal-three-point"
        index={1}
        title="Why three points beat one number"
        summary="Low, most likely and high carry the uncertainty. Gamma controls how tightly the curve peaks."
        progress={progress}
      >
        <div className="grid gap-2 sm:grid-cols-3">
          {[
            {
              label: 'Low',
              note: 'A plausible best case. Not zero unless zero is genuinely possible.'
            },
            {
              label: 'Most likely',
              note: 'The mode. Beta-PERT does not require it to sit at the midpoint.'
            },
            {
              label: 'High',
              note: 'A deliberately pessimistic tail. This is where decision risk lives.'
            }
          ].map(item => (
            <div key={item.label} className="rounded-xl border border-zinc-800 bg-[#050505] p-3">
              <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-cyan-400">
                {item.label}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400 font-sans">{item.note}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#050505] p-3.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-amber-400" />
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-300">
              The confidence shape (gamma)
            </div>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400 font-sans">
            A Beta-PERT curve is not fixed by its three anchors alone. Gamma (γ) controls how sharply it
            peaks: 2 is a wide, uncertain curve, 4 is the Open FAIR default, and 7 expects a tight,
            well-evidenced estimate. It does not move the anchors; it changes how probability mass is
            distributed between them.
          </p>
        </div>

        <QuizCard
          prompt="What does the confidence parameter change in a Beta-PERT estimate?"
          options={[
            { label: 'The location of the mean' },
            { label: 'How tightly the curve peaks between the anchors', correct: true },
            { label: 'The currency unit of the estimate' },
            { label: 'The probability of a secondary loss event' }
          ]}
          explanation="The anchors set the range and the mode. Gamma changes the shape — how concentrated the probability mass is around the mode."
          onSolved={() => progress.complete('cal-three-point')}
        />
      </LessonSection>

      <LessonSection
        id="cal-pert-lab"
        index={2}
        title="Beta-PERT lab"
        summary="Move the anchors and watch the probability density and cumulative curve respond."
        progress={progress}
      >
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => choosePreset(item)}
              className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider transition-colors ${
                presetId === item.id
                  ? 'border-cyan-700 bg-cyan-950/50 text-cyan-300'
                  : 'border-zinc-800 bg-[#050505] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onOpenFactor(preset.lessonKey)}
            className="ml-auto flex items-center gap-1.5 rounded-lg border border-cyan-800/70 bg-cyan-950/30 px-2.5 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300 hover:bg-cyan-950/60"
          >
            <GraduationCap className="h-3.5 w-3.5" /> {micro.short} lesson
          </button>
        </div>

        <div className="grid gap-3 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#050505] p-3.5">
            {(['low', 'mode', 'high'] as const).map(field => (
              <div key={field}>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor={`cal-${field}`}
                    className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400"
                  >
                    {field === 'mode' ? 'Most likely' : field}
                  </label>
                  <span className="font-mono text-[10px] text-cyan-300">
                    {formatLabValue(estimate[field], preset.unit, preset.decimals)}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    id={`cal-${field}`}
                    type="range"
                    min={preset.min}
                    max={preset.max}
                    step={preset.step}
                    value={estimate[field]}
                    onChange={event => updateField(field, Number(event.target.value))}
                    className="h-1.5 w-full accent-cyan-500"
                  />
                  <input
                    type="number"
                    min={preset.min}
                    max={preset.max}
                    step={preset.step}
                    value={estimate[field]}
                    onChange={event => updateField(field, Number(event.target.value))}
                    className="w-20 rounded border border-zinc-700 bg-[#09090b] px-1.5 py-1 text-right font-mono text-[10px] text-white focus:border-cyan-500 focus:outline-none"
                  />
                </div>
              </div>
            ))}

            <div className="flex items-center justify-between gap-2 border-t border-zinc-800 pt-2">
              <label className="flex items-center gap-2 text-[9px] font-mono uppercase text-zinc-400">
                Distribution
                <select
                  value={estimate.distributionType || 'pert'}
                  onChange={event =>
                    setDistribution(event.target.value as ThreePointEstimate['distributionType'])
                  }
                  className="rounded border border-zinc-700 bg-[#09090b] px-2 py-1 text-[10px] font-mono text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value="pert">Beta-PERT</option>
                  <option value="lognormal">Log-normal</option>
                  <option value="normal">Normal</option>
                </select>
              </label>
              <span className="text-[9px] font-mono text-zinc-600">{preset.hint}</span>
            </div>

            <div>
              <div className="text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                Confidence γ
              </div>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {[
                  { gamma: 2, label: 'Low · 2' },
                  { gamma: 4, label: 'Std · 4' },
                  { gamma: 7, label: 'High · 7' }
                ].map(option => (
                  <button
                    key={option.gamma}
                    type="button"
                    onClick={() => setEstimate(prev => ({ ...prev, confidence: option.gamma }))}
                    className={`rounded border py-1 text-[9px] font-mono font-bold uppercase transition-colors ${
                      estimate.confidence === option.gamma
                        ? 'border-cyan-700 bg-cyan-950/50 text-cyan-300'
                        : 'border-zinc-800 bg-[#09090b] text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                  <Activity className="h-3.5 w-3.5 text-cyan-400" /> Probability density
                </div>
                <span className="text-[9px] font-mono text-zinc-500">6,000 draws</span>
              </div>
              <div className="mt-1 h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={points} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="pertPdf" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#27272a" strokeDasharray="2 4" vertical={false} />
                    <XAxis
                      dataKey="x"
                      type="number"
                      domain={['dataMin', 'dataMax']}
                      tickFormatter={value => formatCompact(Number(value), preset.unit)}
                      stroke="#52525b"
                      tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
                    />
                    <YAxis hide />
                    <Tooltip
                      content={({ active, payload }: any) => {
                        if (!active || !payload?.length) return null;
                        const point = payload[0].payload as ChartPoint;
                        return (
                          <div className="rounded-lg border border-zinc-700 bg-[#09090b] px-2.5 py-1.5 font-mono text-[10px] shadow-xl">
                            <div className="text-zinc-400">
                              Value ≈ {formatLabValue(point.x, preset.unit, preset.decimals)}
                            </div>
                            <div className="text-cyan-300">CDF {point.cdf.toFixed(1)}%</div>
                          </div>
                        );
                      }}
                    />
                    <ReferenceLine x={estimate.mode} stroke="#f59e0b" strokeDasharray="3 3" />
                    <Area
                      type="monotone"
                      dataKey="pdf"
                      stroke="#22d3ee"
                      strokeWidth={1.8}
                      fill="url(#pertPdf)"
                      dot={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                  <TrendingUp className="h-3.5 w-3.5 text-amber-400" /> Cumulative distribution
                </div>
                <span className="text-[9px] font-mono text-zinc-500">P90 / P95 markers</span>
              </div>
              <div className="mt-1 h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={points} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#27272a" strokeDasharray="2 4" vertical={false} />
                    <XAxis
                      dataKey="x"
                      type="number"
                      domain={['dataMin', 'dataMax']}
                      tickFormatter={value => formatCompact(Number(value), preset.unit)}
                      stroke="#52525b"
                      tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tickFormatter={value => `${value}%`}
                      stroke="#52525b"
                      tick={{ fill: '#a1a1aa', fontSize: 9, fontFamily: 'monospace' }}
                      width={30}
                    />
                    <Tooltip
                      content={({ active, payload }: any) => {
                        if (!active || !payload?.length) return null;
                        const point = payload[0].payload as ChartPoint;
                        return (
                          <div className="rounded-lg border border-zinc-700 bg-[#09090b] px-2.5 py-1.5 font-mono text-[10px] shadow-xl">
                            <div className="text-zinc-400">
                              ≤ {formatLabValue(point.x, preset.unit, preset.decimals)}
                            </div>
                            <div className="text-amber-300">{point.cdf.toFixed(1)}% cumulative</div>
                          </div>
                        );
                      }}
                    />
                    <ReferenceLine x={stats.p90} stroke="#f59e0b" strokeDasharray="3 3" />
                    <ReferenceLine x={stats.p95} stroke="#fb7185" strokeDasharray="3 3" />
                    <Line
                      type="monotone"
                      dataKey="cdf"
                      stroke="#fbbf24"
                      strokeWidth={1.8}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Mean', value: stats.mean },
            { label: 'P50', value: stats.p50 },
            { label: 'P90', value: stats.p90 },
            { label: 'P95', value: stats.p95 }
          ].map(item => (
            <div key={item.label} className="rounded-lg border border-zinc-800 bg-[#050505] px-2.5 py-2">
              <div className="text-[8.5px] font-mono uppercase tracking-wider text-zinc-500">{item.label}</div>
              <div className="mt-0.5 font-mono text-[11px] font-bold text-cyan-300">
                {formatLabValue(item.value, preset.unit, preset.decimals)}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-cyan-900/60 bg-cyan-950/15 px-3 py-2.5">
          <p className="text-[10.5px] leading-relaxed text-cyan-100/85 font-sans">
            The 95th percentile is{' '}
            <span className="font-mono font-bold text-cyan-300">{tailRatio.toFixed(1)}x</span> the median
            in this curve. That ratio is the shape of the risk, not a formatting detail: it decides how
            much capital the tail demands.
          </p>
        </div>
      </LessonSection>

      <LessonSection
        id="cal-tail"
        index={3}
        title="Reading the tail"
        summary="P50, P90 and P95 say different things. The mean says almost nothing about a bad year."
        progress={progress}
      >
        <div className="grid gap-3 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-2">
            {[
              {
                label: 'Mean ALE',
                text: 'The long-run average. Useful for budgeting across many years, not for a single bad year.'
              },
              {
                label: 'P50 (median)',
                text: 'Half of simulated years lose less than this, half lose more. It is not the mean in a skewed model.'
              },
              {
                label: 'P90 / P95',
                text: 'The 1-in-10 and 1-in-20 year losses. These drive capital, insurance limits and tolerance decisions.'
              },
              {
                label: 'P99',
                text: 'The 1-in-100 year event. Rare in any one year, material in a decade, and usually what the board remembers.'
              }
            ].map(item => (
              <div key={item.label} className="rounded-lg border border-zinc-800 bg-[#050505] px-3 py-2">
                <div className="font-mono text-[10px] font-bold text-amber-300">{item.label}</div>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-zinc-400 font-sans">{item.text}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-zinc-800 bg-[#09090b] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-zinc-500">
                Active scenario
              </div>
              <span className="text-[9px] font-mono text-zinc-500">
                {resultStats ? `${result?.trialsCount.toLocaleString()} trials` : 'no result yet'}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-semibold text-zinc-200 font-sans">{scenario.name}</div>

            {resultStats ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  { label: 'Mean', value: resultStats.mean },
                  { label: 'P95', value: resultStats.p95 },
                  { label: 'P99', value: resultStats.p99 },
                  { label: 'Max', value: resultStats.max }
                ].map(item => (
                  <div key={item.label} className="rounded-lg border border-zinc-800 bg-[#050505] px-2 py-1.5">
                    <div className="text-[8.5px] font-mono uppercase text-zinc-500">{item.label}</div>
                    <div className="font-mono text-[10.5px] font-bold text-cyan-300">
                      {formatAmount(item.value, scenario.currency, scenario.unitScale)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 rounded-lg border border-zinc-800 bg-[#050505] px-3 py-2.5 text-[10.5px] leading-relaxed text-zinc-500 font-sans">
                No committed simulation result is loaded. Open Risk Studio and run the model to populate
                live percentiles here.
              </p>
            )}

            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-900/60 bg-amber-950/15 px-2.5 py-2">
              <Percent className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <p className="text-[10px] leading-relaxed text-amber-100/80 font-sans">
                A control that lowers the mean by 20 percent but barely moves P95 is not buying tail
                protection. Read both.
              </p>
            </div>
          </div>
        </div>

        <QuizCard
          prompt="What does a P95 loss of $4 million mean?"
          options={[
            { label: 'The average annual loss is $4 million' },
            { label: 'There is a 5% chance annual loss exceeds $4 million', correct: true },
            { label: 'Losses cannot exceed $4 million' },
            { label: '95% of events cost $4 million' }
          ]}
          explanation="P95 is an exceedance threshold: in 5 out of 100 simulated years, the annual loss is higher. It is a tail marker, not a cap or an average."
          onSolved={() => progress.complete('cal-tail')}
        />
      </LessonSection>
    </div>
  );
};