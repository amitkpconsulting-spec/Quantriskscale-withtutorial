import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Database,
  FileJson,
  FileUp,
  Loader2,
  ShieldCheck,
  UploadCloud,
  X
} from 'lucide-react';
import { FairScenario } from '../types/fair';
import {
  loadBundledDpdpPack,
  parseScenarioPayload,
  ScenarioImportError,
  ScenarioImportResult
} from '../services/scenarioImportService';
import { formatAmount } from '../utils/distributions';

interface ScenarioImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (scenarios: FairScenario[]) => void;
  existingScenarioIds?: string[];
}

const FORMAT_LABELS: Record<ScenarioImportResult['meta']['sourceFormat'], string> = {
  'native-pack': 'Native pack',
  'native-array': 'Native array',
  'native-scenario': 'Native scenario',
  'compact-pack': 'Compact DPDP pack',
  'compact-scenario': 'Compact DPDP scenario'
};

export const ScenarioImportModal: React.FC<ScenarioImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
  existingScenarioIds = []
}) => {
  const [mode, setMode] = useState<'upload' | 'paste'>('upload');
  const [pasteValue, setPasteValue] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [result, setResult] = useState<ScenarioImportResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<{ message: string; issues: string[] } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoadingPack, setIsLoadingPack] = useState(false);
  const [showWarnings, setShowWarnings] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const existingSet = useMemo(() => new Set(existingScenarioIds), [existingScenarioIds]);

  useEffect(() => {
    if (isOpen) {
      setMode('upload');
      setPasteValue('');
      setFileName(null);
      setResult(null);
      setSelectedIds(new Set());
      setError(null);
      setIsDragging(false);
      setIsLoadingPack(false);
      setShowWarnings(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleParsed = (text: string, label: string) => {
    try {
      const parsed = parseScenarioPayload(text);
      setResult(parsed);
      setSelectedIds(new Set(parsed.scenarios.map(s => s.id)));
      setError(null);
      setFileName(label);
      setShowWarnings(parsed.warnings.length > 0);
    } catch (err) {
      setResult(null);
      setSelectedIds(new Set());
      if (err instanceof ScenarioImportError) {
        setError({ message: err.message, issues: err.issues });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'The payload could not be parsed.',
          issues: []
        });
      }
    }
  };

  const readFile = async (file: File) => {
    try {
      const text = await file.text();
      handleParsed(text, file.name);
    } catch (err) {
      setError({
        message: 'The file could not be read.',
        issues: [err instanceof Error ? err.message : String(err)]
      });
    }
  };

  const handleFileInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) readFile(file);
    event.target.value = '';
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) readFile(file);
  };

  const handleLoadBundledPack = async () => {
    setIsLoadingPack(true);
    setError(null);
    try {
      const parsed = await loadBundledDpdpPack();
      setResult(parsed);
      setSelectedIds(new Set(parsed.scenarios.map(s => s.id)));
      setFileName('Bundled · DPDP Act 2023 pack');
      setMode('upload');
      setShowWarnings(parsed.warnings.length > 0);
    } catch (err) {
      if (err instanceof ScenarioImportError) {
        setError({ message: err.message, issues: err.issues });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'The bundled pack could not be loaded.',
          issues: []
        });
      }
    } finally {
      setIsLoadingPack(false);
    }
  };

  const toggleScenario = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedScenarios = result
    ? result.scenarios.filter(scenario => selectedIds.has(scenario.id))
    : [];
  const allSelected = !!result && selectedScenarios.length === result.scenarios.length;

  const handleImport = () => {
    if (selectedScenarios.length === 0) return;
    onImport(selectedScenarios);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/85 backdrop-blur-md overflow-hidden animate-fadeIn"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="bg-[#09090b] border border-zinc-700/80 rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scenario-import-title"
      >
        <div className="p-4 sm:p-5 border-b border-zinc-800 bg-[#050505] flex items-start justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-950/60 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shadow-inner shrink-0">
              <FileUp className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="scenario-import-title"
                className="text-base sm:text-lg font-black uppercase tracking-tight text-white font-display"
              >
                Import Open FAIR Scenario JSON
              </h2>
              <p className="text-xs text-zinc-400 font-mono">
                Native QUANTRISKSCALE payloads, compact DPDP packs, or a bundled statutory pack
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 transition-colors shrink-0"
            aria-label="Close import dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-4 bg-[#070709]">
          {/* Source picker */}
          <div className="rounded-xl border border-zinc-800 bg-[#0b0b0d] overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-zinc-800 bg-[#050505]">
              <div className="flex items-center space-x-1 font-mono text-[10px] uppercase tracking-wider">
                <button
                  onClick={() => setMode('upload')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    mode === 'upload'
                      ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-800'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Browse / drop file
                </button>
                <button
                  onClick={() => setMode('paste')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    mode === 'paste'
                      ? 'bg-cyan-950/70 text-cyan-300 border border-cyan-800'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Paste JSON
                </button>
              </div>
              <button
                onClick={handleLoadBundledPack}
                disabled={isLoadingPack}
                className="flex items-center space-x-1.5 px-2.5 py-1 rounded-md bg-amber-950/40 hover:bg-amber-900/50 text-amber-300 border border-amber-800/70 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
              >
                {isLoadingPack ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Database className="w-3 h-3" />
                )}
                <span>DPDP 2023 pack</span>
              </button>
            </div>

            <div className="p-3">
              {mode === 'upload' ? (
                <div
                  onDragOver={event => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`rounded-lg border-2 border-dashed px-4 py-6 text-center cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-cyan-500 bg-cyan-950/20'
                      : 'border-zinc-700 hover:border-cyan-700 bg-[#050505]'
                  }`}
                >
                  <UploadCloud className="w-7 h-7 mx-auto text-cyan-500" />
                  <p className="mt-2 text-xs text-zinc-200 font-semibold">
                    {fileName ? fileName : 'Drop a scenario .json here, or click to browse'}
                  </p>
                  <p className="mt-1 text-[10px] text-zinc-500 font-mono">
                    Single scenario · array · {'{ scenarios: [...] }'} · DPDP compact payload
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileInput}
                    className="hidden"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea
                    value={pasteValue}
                    onChange={event => setPasteValue(event.target.value)}
                    placeholder='Paste an Open FAIR payload, e.g. {"scenarios": [ { "id": "...", "current": { ... } } ]}'
                    spellCheck={false}
                    className="w-full h-36 resize-y rounded-lg bg-[#050505] border border-zinc-800 focus:border-cyan-700 focus:outline-none px-3 py-2 text-[11px] text-zinc-200 font-mono placeholder-zinc-600 custom-scrollbar"
                  />
                  <button
                    onClick={() => handleParsed(pasteValue, 'Pasted JSON')}
                    disabled={!pasteValue.trim()}
                    className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 text-xs font-mono font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Parse payload</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-800/70 bg-rose-950/20 p-3">
              <div className="flex items-start space-x-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-rose-200">{error.message}</p>
                  {error.issues.length > 0 && (
                    <ul className="mt-1.5 space-y-1 text-[10px] font-mono text-rose-300/90 break-words">
                      {error.issues.map((issue, index) => (
                        <li key={index}>· {issue}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {result && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                <span className="px-2 py-0.5 rounded bg-cyan-950/60 text-cyan-300 border border-cyan-800/80 font-bold uppercase tracking-wider">
                  {FORMAT_LABELS[result.meta.sourceFormat]}
                </span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 text-zinc-300 border border-zinc-800">
                  {result.meta.schemaVersion}
                </span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 text-zinc-300 border border-zinc-800">
                  {result.meta.scenarioCount} scenario{result.meta.scenarioCount === 1 ? '' : 's'}
                </span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 text-emerald-300 border border-zinc-800">
                  {result.meta.currency}
                </span>
                <span className="px-2 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-800">
                  Scale {result.meta.unitScale}
                </span>
              </div>

              <div className="flex items-center space-x-2 text-[10px] font-mono text-zinc-500">
                <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                <span className="truncate">{result.meta.regulatoryAnchor}</span>
              </div>

              {result.warnings.length > 0 && (
                <div className="rounded-lg border border-amber-800/60 bg-amber-950/15 overflow-hidden">
                  <button
                    onClick={() => setShowWarnings(prev => !prev)}
                    className="w-full flex items-center justify-between px-3 py-2 text-[10px] font-mono uppercase tracking-wider text-amber-300 hover:bg-amber-950/25 transition-colors"
                  >
                    <span className="flex items-center space-x-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{result.warnings.length} normalization warning{result.warnings.length === 1 ? '' : 's'}</span>
                    </span>
                    {showWarnings ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {showWarnings && (
                    <ul className="px-3 pb-2.5 space-y-1 text-[10px] font-mono text-amber-200/90 max-h-32 overflow-y-auto custom-scrollbar">
                      {result.warnings.map((warning, index) => (
                        <li key={index}>· {warning}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-zinc-800 overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 bg-[#050505] border-b border-zinc-800">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    {selectedIds.size} of {result.scenarios.length} selected
                  </span>
                  <button
                    onClick={() =>
                      setSelectedIds(
                        allSelected ? new Set() : new Set(result.scenarios.map(s => s.id))
                      )
                    }
                    className="text-[10px] font-mono uppercase tracking-wider text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    {allSelected ? 'Clear all' : 'Select all'}
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto custom-scrollbar divide-y divide-zinc-800/70">
                  {result.scenarios.map(scenario => {
                    const checked = selectedIds.has(scenario.id);
                    const replaces = existingSet.has(scenario.id);
                    const ceiling = scenario.regulatory?.ceiling_inr;
                    return (
                      <label
                        key={scenario.id}
                        className={`flex items-start gap-2.5 px-3 py-2.5 cursor-pointer transition-colors ${
                          checked ? 'bg-cyan-950/10' : 'hover:bg-zinc-900/40'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleScenario(scenario.id)}
                          className="mt-0.5 accent-cyan-500"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-white truncate">
                              {scenario.name}
                            </span>
                            {replaces && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-800 text-[9px] font-mono font-bold uppercase">
                                replaces existing
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-mono text-zinc-500">
                            <span className="text-zinc-400">{scenario.category}</span>
                            <span>·</span>
                            <span>{scenario.id}</span>
                            {ceiling ? (
                              <>
                                <span>·</span>
                                <span className="text-amber-400/90">ceiling {formatAmount(ceiling, '₹')}</span>
                              </>
                            ) : null}
                            {scenario.hasProposed && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-400/90">
                                  controls {formatAmount(scenario.proposedControlCost || 0, scenario.currency, scenario.unitScale)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        {checked && <Check className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {!result && !error && (
            <div className="flex items-start space-x-2 rounded-lg border border-zinc-800 bg-[#0b0b0d] px-3 py-2.5 text-[10px] text-zinc-500 font-mono leading-relaxed">
              <FileJson className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
              <span>
                Imports are validated, normalized to the native schema, saved to SQLite, and opened as
                a runnable scenario. Duplicate scenario ids are replaced. Use the bundled DPDP 2023 pack
                for seven ₹-anchored Schedule scenarios.
              </span>
            </div>
          )}
        </div>

        <div className="p-3 sm:p-4 border-t border-zinc-800 bg-[#050505] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          <div className="text-[10px] font-mono text-zinc-500">
            {result ? (
              <span className="text-zinc-400">
                {selectedIds.size} ready · {result.meta.framework}
              </span>
            ) : (
              <span>Awaiting a valid Open FAIR payload</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800 text-xs font-mono font-bold uppercase tracking-wider transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleImport}
              disabled={selectedScenarios.length === 0}
              className="flex-1 sm:flex-none flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 disabled:bg-zinc-800 disabled:text-zinc-600 text-black text-xs font-mono font-bold uppercase tracking-wider transition-colors"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>
                Import {selectedScenarios.length > 0 ? selectedScenarios.length : ''} scenario
                {selectedScenarios.length === 1 ? '' : 's'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
