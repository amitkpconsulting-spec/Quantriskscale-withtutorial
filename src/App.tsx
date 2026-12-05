import React, { useState, useEffect } from 'react';
import { SidebarNav, WorkspaceId } from './components/SidebarNav';
import { UnifiedTopBar } from './components/UnifiedTopBar';
import { RiskStudio } from './components/RiskStudio';
import { PortfolioRosiComparator } from './components/PortfolioRosiComparator';
import { GovernanceVault } from './components/GovernanceVault';
import { QuickTuneDrawer } from './components/QuickTuneDrawer';
import { AiCopilotDrawer } from './components/AiCopilotDrawer';
import { PdfExportModal } from './components/PdfExportModal';
import { NewSimulationModal } from './components/NewSimulationModal';
import { ScenarioImportModal } from './components/ScenarioImportModal';
import { GlossaryModal } from './components/GlossaryModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { AcademyHub } from './components/academy/AcademyHub';
import { useTheme } from './context/ThemeContext';

import { DEFAULT_SCENARIOS, DEFAULT_ASSETS, DEFAULT_THREATS } from './data/defaultScenarios';
import {
  FairScenario,
  SimulationResult,
  LocalAiEndpointConfig,
  AssetRegisterItem,
  ThreatRegisterItem
} from './types/fair';
import {
  getSqliteDb,
  saveScenarioToSqlite,
  loadScenariosFromSqlite,
  logSimulationRun,
  saveScenarioSnapshot,
  seedRegistersIfEmpty,
  buildRunParamSummary
} from './services/sqliteService';
import { runSimulationAsync } from './services/simulationRunner';
import { DEFAULT_AI_CONFIG } from './services/aiEndpointService';

export default function App() {
  const { isReportLight, isBoardroom, setTheme } = useTheme();
  const [scenarios, setScenarios] = useState<FairScenario[]>(DEFAULT_SCENARIOS);
  const [activeScenarioId, setActiveScenarioId] = useState<string>(DEFAULT_SCENARIOS[0].id);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('risk-studio');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  const [simulationResults, setSimulationResults] = useState<Record<string, SimulationResult>>({});
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [aiConfig, setAiConfig] = useState<LocalAiEndpointConfig>(DEFAULT_AI_CONFIG);
  const [assets, setAssets] = useState<AssetRegisterItem[]>(DEFAULT_ASSETS);
  const [threats, setThreats] = useState<ThreatRegisterItem[]>(DEFAULT_THREATS);

  // Drawers & Modals State
  const [showCommandPalette, setShowCommandPalette] = useState<boolean>(false);
  const [showQuickTuneDrawer, setShowQuickTuneDrawer] = useState<boolean>(false);
  const [showAiCopilotDrawer, setShowAiCopilotDrawer] = useState<boolean>(false);
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [showNewSimulationModal, setShowNewSimulationModal] = useState<boolean>(false);
  const [showScenarioImportModal, setShowScenarioImportModal] = useState<boolean>(false);
  const [showGlossaryModal, setShowGlossaryModal] = useState<boolean>(false);
  const [glossarySearchQuery, setGlossarySearchQuery] = useState<string>('');

  const activeScenario = scenarios.find(s => s.id === activeScenarioId) || scenarios[0];
  const activeResult = simulationResults[activeScenarioId] || null;

  // Global Keyboard Shortcuts (Cmd+K, Ctrl+K, Cmd+B, Ctrl+B, `[`)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (activeWorkspace === 'academy') return; // Academy owns ⌘K for Quick Jump
        e.preventDefault();
        setShowCommandPalette(prev => !prev);
      } else if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') || (!isInput && e.key === '[')) {
        e.preventDefault();
        setIsSidebarCollapsed(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeWorkspace]);

  // Initialize SQLite and run the baseline simulation on first mount
  useEffect(() => {
    async function initApp() {
      try {
        await getSqliteDb();
        await seedRegistersIfEmpty(DEFAULT_ASSETS, DEFAULT_THREATS);

        const loaded = await loadScenariosFromSqlite();
        const loadedIds = new Set(loaded.map(s => s.id));
        const finalScenarios = [...loaded];

        for (const defaultSc of DEFAULT_SCENARIOS) {
          if (!loadedIds.has(defaultSc.id)) {
            await saveScenarioToSqlite(defaultSc);
            finalScenarios.push(defaultSc);
          }
        }

        if (finalScenarios.length > 0) {
          setScenarios(finalScenarios);
          const initialId =
            finalScenarios.find(s => s.id === 'scenario-bank-wire-fraud-ransomware')?.id || finalScenarios[0].id;
          setActiveScenarioId(initialId);
          const initialSc = finalScenarios.find(s => s.id === initialId) || finalScenarios[0];
          executeSimulationForScenario(initialSc);
        } else {
          for (const sc of DEFAULT_SCENARIOS) {
            await saveScenarioToSqlite(sc);
          }
          setScenarios(DEFAULT_SCENARIOS);
          setActiveScenarioId(DEFAULT_SCENARIOS[0].id);
          executeSimulationForScenario(DEFAULT_SCENARIOS[0]);
        }
      } catch (err) {
        console.error('App init error, using defaults in-memory:', err);
        setScenarios(DEFAULT_SCENARIOS);
        setActiveScenarioId(DEFAULT_SCENARIOS[0].id);
        executeSimulationForScenario(DEFAULT_SCENARIOS[0]);
      }
    }
    initApp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Full Monte Carlo run, off-main-thread via the Web Worker runner.
  const executeSimulationForScenario = async (sc = activeScenario, trialsOverride?: number) => {
    setIsSimulating(true);
    try {
      const trials = trialsOverride || sc.simulationsCount || 10000;
      const res = await runSimulationAsync(sc, trials);
      setSimulationResults(prev => ({ ...prev, [sc.id]: res }));

      logSimulationRun(
        sc.id,
        res.trialsCount,
        res.currentStats.mean,
        res.currentStats.p90,
        res.currentStats.p95,
        res.proposedStats?.mean,
        res.proposedStats?.p90,
        res.proposedStats?.p95,
        res.riskReductionPct,
        res.currentRiskRating,
        buildRunParamSummary(sc, res.currentRiskRating)
      ).catch(e => console.warn('SQLite history log warning:', e));

      saveScenarioSnapshot(
        sc,
        `Simulation Run (${trials.toLocaleString()} trials) • ALE: ${res.currentRiskRating}`
      ).catch(e => console.warn('SQLite snapshot save warning:', e));
    } finally {
      setIsSimulating(false);
    }
  };

  const handleSelectScenario = (id: string) => {
    setActiveScenarioId(id);
    const target = scenarios.find(s => s.id === id);
    if (target && !simulationResults[id]) {
      executeSimulationForScenario(target);
    }
  };

  const handleSaveScenario = async (updated: FairScenario) => {
    setScenarios(prev => prev.map(s => (s.id === updated.id ? updated : s)));
    await saveScenarioToSqlite(updated);
    executeSimulationForScenario(updated);
  };

  const handleCreateNewScenario = async (newScenario: FairScenario) => {
    setScenarios(prev => [newScenario, ...prev]);
    setActiveScenarioId(newScenario.id);
    await saveScenarioToSqlite(newScenario);
    executeSimulationForScenario(newScenario);
    setActiveWorkspace('risk-studio');
  };

  const handleImportScenarios = async (imported: FairScenario[]) => {
    if (imported.length === 0) return;
    setShowScenarioImportModal(false);

    const importedIds = new Set(imported.map(s => s.id));
    setScenarios(prev => [...imported, ...prev.filter(s => !importedIds.has(s.id))]);

    for (const scenario of imported) {
      try {
        await saveScenarioToSqlite(scenario);
      } catch (err) {
        console.warn(`SQLite save warning for imported scenario ${scenario.id}:`, err);
      }
    }

    const first = imported[0];
    setActiveScenarioId(first.id);
    setActiveWorkspace('risk-studio');
    executeSimulationForScenario(first);
  };

  // Promote a control plan from the Academy lab into a real, simulated scenario.
  const handlePromoteScenario = async (promoted: FairScenario) => {
    const stamped: FairScenario = { ...promoted, updatedAt: new Date().toISOString() };
    setScenarios(prev =>
      prev.some(s => s.id === stamped.id)
        ? prev.map(s => (s.id === stamped.id ? stamped : s))
        : [stamped, ...prev]
    );
    setActiveScenarioId(stamped.id);
    setActiveWorkspace('risk-studio');
    await saveScenarioToSqlite(stamped);
    executeSimulationForScenario(stamped);
  };

  const handleDatabaseReloaded = async () => {
    const loaded = await loadScenariosFromSqlite();
    if (loaded.length > 0) {
      setScenarios(loaded);
      const stillActive = loaded.find(s => s.id === activeScenarioId) || loaded[0];
      setActiveScenarioId(stillActive.id);
      executeSimulationForScenario(stillActive);
    }
  };

  const toggleBoardroom = () => setTheme(isBoardroom ? 'deep-space' : 'boardroom');

  // Academy is a learning surface, not a board presentation: leave Boardroom when entering.
  const handleSelectWorkspace = (workspace: WorkspaceId) => {
    if (workspace === 'academy' && isBoardroom) setTheme('deep-space');
    setActiveWorkspace(workspace);
  };

  return (
    <div
      className={`h-screen h-[100dvh] w-screen overflow-hidden flex font-sans transition-colors duration-150 ${
        isBoardroom
          ? 'bg-[#0c0a07] text-[#f5efe6] selection:bg-amber-500 selection:text-black'
          : isReportLight
          ? 'bg-slate-50 text-slate-900 selection:bg-cyan-500 selection:text-white'
          : 'bg-[#050505] text-[#FAFAFA] selection:bg-cyan-500 selection:text-black'
      }`}
    >
      <SidebarNav
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={handleSelectWorkspace}
        onGoHome={() => {
          setActiveWorkspace('risk-studio');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        activeScenario={activeScenario}
        activeResult={activeResult}
        onOpenQuickTune={() => setShowQuickTuneDrawer(true)}
        onOpenAiCopilot={() => setShowAiCopilotDrawer(true)}
        onOpenGlossary={() => {
          setGlossarySearchQuery('');
          setShowGlossaryModal(true);
        }}
        onOpenPdfModal={() => setShowPdfModal(true)}
        isBoardroom={isBoardroom}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <UnifiedTopBar
          scenarios={scenarios}
          activeScenarioId={activeScenarioId}
          onSelectScenario={handleSelectScenario}
          onRunSimulation={() => executeSimulationForScenario(activeScenario)}
          isSimulating={isSimulating}
          activeResult={activeResult}
          onOpenQuickTune={() => setShowQuickTuneDrawer(true)}
          onOpenAiCopilot={() => setShowAiCopilotDrawer(true)}
          onOpenPdfModal={() => setShowPdfModal(true)}
          onOpenNewSimulationModal={() => setShowNewSimulationModal(true)}
          onOpenImportScenarios={() => setShowScenarioImportModal(true)}
          onOpenGlossaryModal={() => {
            setGlossarySearchQuery('');
            setShowGlossaryModal(true);
          }}
          onOpenSqlite={() => setActiveWorkspace('governance-vault')}
          onOpenCommandPalette={() => setShowCommandPalette(true)}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed(prev => !prev)}
          activeWorkspace={activeWorkspace}
          isBoardroom={isBoardroom}
          onToggleBoardroom={toggleBoardroom}
        />

        <main
          className={`flex-1 min-h-0 overflow-hidden transition-colors ${
            isBoardroom ? 'bg-[#0c0a07]' : isReportLight ? 'bg-slate-100/60' : 'bg-[#050505]'
          }`}
        >
          {activeWorkspace === 'risk-studio' && (
            <RiskStudio
              scenario={activeScenario}
              result={activeResult}
              isSimulating={isSimulating}
              isBoardroom={isBoardroom}
              onRunSimulation={() => executeSimulationForScenario(activeScenario)}
              onUpdateScenario={handleSaveScenario}
              onOpenAiAssistant={() => setShowAiCopilotDrawer(true)}
              onOpenNewSimulationModal={() => setShowNewSimulationModal(true)}
              onOpenQuickTune={() => setShowQuickTuneDrawer(true)}
              onOpenPdfModal={() => setShowPdfModal(true)}
              onOpenGlossary={(term?: string) => {
                setGlossarySearchQuery(term || '');
                setShowGlossaryModal(true);
              }}
              onToggleBoardroom={toggleBoardroom}
            />
          )}

          {activeWorkspace === 'portfolio-roseti' && (
            <div className="h-full overflow-y-auto custom-scrollbar">
              <PortfolioRosiComparator
                scenarios={scenarios}
                results={simulationResults}
                activeScenario={activeScenario}
                isBoardroom={isBoardroom}
                onSelectScenario={handleSelectScenario}
                onUpdateScenario={handleSaveScenario}
                onRunSimulation={() => executeSimulationForScenario(activeScenario)}
                onOpenPdfModal={() => setShowPdfModal(true)}
              />
            </div>
          )}

          {activeWorkspace === 'governance-vault' && (
            <div className="h-full overflow-y-auto custom-scrollbar">
              <GovernanceVault
                scenarios={scenarios}
                results={simulationResults}
                assets={assets}
                threats={threats}
                activeScenario={activeScenario}
                onAddAsset={a => setAssets(prev => [...prev, a])}
                onAddThreat={t => setThreats(prev => [...prev, t])}
                onDatabaseReloaded={handleDatabaseReloaded}
                onOpenPdfModal={() => setShowPdfModal(true)}
              />
            </div>
          )}

          {activeWorkspace === 'academy' && (
            <AcademyHub
              scenarios={scenarios}
              results={simulationResults}
              activeScenario={activeScenario}
              activeResult={activeResult}
              onOpenScenario={id => {
                handleSelectScenario(id);
                setActiveWorkspace('risk-studio');
              }}
              onPromoteScenario={handlePromoteScenario}
              onOpenGlossary={term => {
                setGlossarySearchQuery(term || '');
                setShowGlossaryModal(true);
              }}
            />
          )}
        </main>

        {!isBoardroom && (
          <footer className="border-t border-zinc-800/80 bg-[#070709] px-6 py-2.5 text-[10px] text-zinc-400 flex flex-wrap items-center justify-between gap-2 font-mono uppercase tracking-wider select-none">
            <div className="flex flex-wrap items-center space-x-2.5">
              <span className="font-bold text-zinc-300">QuantRiskScale · Open FAIR Engine</span>
              <span className="text-zinc-600">•</span>
              <a
                href="https://www.technoscope.co.in"
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-400 hover:text-cyan-300 transition-colors lowercase font-semibold"
              >
                technoscope.co.in
              </a>
              <span className="text-zinc-600">•</span>
              <span className="text-zinc-400 bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 rounded text-[9px] font-bold">
                MIT License
              </span>
            </div>
            <div className="flex items-center space-x-3">
              <span className="hidden sm:inline">O-FAIR / ISO 27005 / NIST CSF</span>
              <span className="hidden sm:inline text-zinc-600">•</span>
              <span className="text-cyan-400 font-bold">{activeScenario.simulationsCount.toLocaleString()} trials</span>
              <span className="text-zinc-600">•</span>
              <span className="text-zinc-500">Air-gapped · local only</span>
            </div>
          </footer>
        )}
      </div>

      <QuickTuneDrawer
        isOpen={showQuickTuneDrawer}
        onClose={() => setShowQuickTuneDrawer(false)}
        scenario={activeScenario}
        onSaveAndRun={updated => {
          handleSaveScenario(updated);
          setShowQuickTuneDrawer(false);
        }}
        onOpenFullBuilder={() => {
          setShowQuickTuneDrawer(false);
          setActiveWorkspace('risk-studio');
        }}
        onOpenAiCopilot={() => {
          setShowQuickTuneDrawer(false);
          setShowAiCopilotDrawer(true);
        }}
        isSimulating={isSimulating}
      />

      <AiCopilotDrawer
        isOpen={showAiCopilotDrawer}
        onClose={() => setShowAiCopilotDrawer(false)}
        scenario={activeScenario}
        simResult={activeResult}
        aiConfig={aiConfig}
        onUpdateAiConfig={setAiConfig}
        onNavigateToBuilder={() => {
          setShowAiCopilotDrawer(false);
          setActiveWorkspace('risk-studio');
        }}
        onApplyScenario={handleCreateNewScenario}
      />

      <PdfExportModal
        isOpen={showPdfModal}
        onClose={() => setShowPdfModal(false)}
        scenario={activeScenario}
        result={activeResult}
      />

      <NewSimulationModal
        isOpen={showNewSimulationModal}
        onClose={() => setShowNewSimulationModal(false)}
        onCreated={handleCreateNewScenario}
        assets={assets}
        threats={threats}
        currentActiveScenario={activeScenario}
      />

      <ScenarioImportModal
        isOpen={showScenarioImportModal}
        onClose={() => setShowScenarioImportModal(false)}
        onImport={handleImportScenarios}
        existingScenarioIds={scenarios.map(s => s.id)}
      />

      <GlossaryModal
        isOpen={showGlossaryModal}
        onClose={() => setShowGlossaryModal(false)}
        initialSearch={glossarySearchQuery}
      />

      <CommandPaletteModal
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        scenarios={scenarios}
        activeScenarioId={activeScenarioId}
        onSelectScenario={handleSelectScenario}
        onSelectWorkspace={handleSelectWorkspace}
        onRunSimulation={() => executeSimulationForScenario(activeScenario)}
        onOpenQuickTune={() => setShowQuickTuneDrawer(true)}
        onOpenAiAdvisory={() => setShowAiCopilotDrawer(true)}
        onOpenPdfModal={() => setShowPdfModal(true)}
        onOpenGlossaryModal={() => {
          setGlossarySearchQuery('');
          setShowGlossaryModal(true);
        }}
        onOpenNewSimulationModal={() => setShowNewSimulationModal(true)}
        onOpenImportScenarios={() => setShowScenarioImportModal(true)}
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={() => setIsSidebarCollapsed(prev => !prev)}
      />
    </div>
  );
}
