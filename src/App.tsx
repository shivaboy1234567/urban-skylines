import { useCallback, useEffect, useRef, useState } from 'react';
import { cityAudio } from './city/audio';
import { CityEngine, type HoverFeedback } from './city/CityEngine';
import { createBaselineSnapshot } from './city/engineering';
import { createBlankCity, createStarterCity } from './city/presets';
import {
  applyAddDistrict,
  applyBuildRoad,
  applyDeleteFacility,
  applyDeleteRoad,
  applyEraseZone,
  applyPaintZone,
  applyPlaceFacility,
  applySetDemandMultiplier,
  applySetIntersectionControl,
  applySetRoadOneWay,
  applySetRoadSpeedLimit,
  applySetTaxRates,
  applyUnlockTile,
  applyUpgradeRoad,
  loadCityFromStorage,
  recomputeSimulation,
  saveCityToStorage,
} from './city/simulation';
import type {
  ActionResult,
  BaselineSnapshot,
  CityState,
  DemandScenario,
  District,
  FacilityKind,
  GameMode,
  IntersectionControl,
  OneWayMode,
  OverlayId,
  RoadType,
  SelectionRef,
  SimSpeed,
  TaxRates,
  ToolId,
  Vec2,
  ZoneType,
} from './city/types';
import { BudgetPanel } from './components/BudgetPanel';
import { BuildDock, type DockCategory } from './components/BuildDock';
import { CityPanel } from './components/CityPanel';
import { ContextInspector } from './components/ContextInspector';
import { EngineeringPanel } from './components/EngineeringPanel';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TopBar } from './components/TopBar';

const MAX_UNDO = 25;

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CityEngine | null>(null);

  // Check for saved city once on boot
  const savedBootRef = useRef<CityState | null | undefined>(undefined);
  if (savedBootRef.current === undefined) {
    savedBootRef.current = loadCityFromStorage();
  }
  const hasSavedBoot = Boolean(savedBootRef.current);

  const [mode, setMode] = useState<GameMode>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const [city, setCity] = useState<CityState>(() => savedBootRef.current || createStarterCity());
  const [tool, setTool] = useState<ToolId>('inspect');
  const [category, setCategory] = useState<DockCategory>('inspect');
  const [overlay, setOverlay] = useState<OverlayId>('none');
  const [selection, setSelection] = useState<SelectionRef>(null);
  const [simSpeed, setSimSpeed] = useState<SimSpeed>(1);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [cityPanelOpen, setCityPanelOpen] = useState(false);
  const [engPanelOpen, setEngPanelOpen] = useState(false);
  const [baseline, setBaseline] = useState<BaselineSnapshot | null>(null);
  const [hoverFeedback, setHoverFeedback] = useState<HoverFeedback | null>(null);
  const [isDraftingRoad, setIsDraftingRoad] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'warn' | 'err' } | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<CityState[]>([]);
  const [redoStack, setRedoStack] = useState<CityState[]>([]);

  // Mutable refs so the isolated Three.js engine never tears down on UI state changes
  const cityRef = useRef(city);
  const modeRef = useRef(mode);
  const dirtyRef = useRef(false);
  const toastTimerRef = useRef<number>(0);

  cityRef.current = city;
  modeRef.current = mode;

  const showToast = useCallback((text: string, tone: 'info' | 'warn' | 'err' = 'info') => {
    setToast({ text, tone });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const commitAction = useCallback(
    (res: ActionResult, sound: 'road' | 'zone' | 'facility' | 'demolish' = 'zone') => {
      if (!res.ok) {
        cityAudio.error();
        showToast(res.message, 'err');
        return;
      }
      const prevStage = cityRef.current.progression.stage;
      setUndoStack((prev) => [...prev.slice(-MAX_UNDO + 1), cityRef.current]);
      setRedoStack([]);
      setCity(res.state);
      dirtyRef.current = true;

      if (res.state.progression.stage > prevStage) {
        cityAudio.milestone();
        showToast(`Milestone reached: ${res.state.progression.stageName}!`, 'info');
      } else {
        if (sound === 'road') cityAudio.buildRoad();
        else if (sound === 'facility') cityAudio.placeFacility();
        else if (sound === 'demolish') cityAudio.demolish();
        else cityAudio.paintZone();
        showToast(res.warning ? `${res.message} · ${res.warning}` : res.message, res.warning ? 'warn' : 'info');
      }
    },
    [showToast],
  );

  // Sync body dataset state for accessibility & automated checks
  useEffect(() => {
    document.body.dataset.state = mode;
    engineRef.current?.setMode(mode);
  }, [mode]);

  // Mount Three.js CityEngine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new CityEngine(container, cityRef.current, {
      onBuildRoad: (start: Vec2, end: Vec2, type: RoadType) => {
        commitAction(applyBuildRoad(cityRef.current, start, end, type), 'road');
      },
      onPaintZone: (cx: number, cz: number, zone: ZoneType) => {
        const res = applyPaintZone(cityRef.current, cx, cz, zone);
        if (res.ok) commitAction(res, 'zone');
      },
      onEraseZone: (cx: number, cz: number) => {
        const res = applyEraseZone(cityRef.current, cx, cz);
        if (res.ok) commitAction(res, 'demolish');
      },
      onPlaceFacility: (cx: number, cz: number, kind: FacilityKind) => {
        commitAction(applyPlaceFacility(cityRef.current, cx, cz, kind), 'facility');
      },
      onSelect: (sel: SelectionRef) => {
        cityAudio.click();
        setSelection(sel);
      },
      onBulldozeAt: (sel: SelectionRef) => {
        if (!sel) return;
        if (sel.kind === 'edge') commitAction(applyDeleteRoad(cityRef.current, sel.id), 'demolish');
        else if (sel.kind === 'facility') commitAction(applyDeleteFacility(cityRef.current, sel.id), 'demolish');
        else if (sel.kind === 'lot') {
          const lot = cityRef.current.lots.find((l) => l.id === sel.id);
          if (lot) commitAction(applyEraseZone(cityRef.current, lot.cx, lot.cz), 'demolish');
        }
      },
      onHoverFeedback: (fb) => setHoverFeedback(fb),
      onDraftChange: (drafting) => setIsDraftingRoad(drafting),
    });

    engineRef.current = engine;
    engine.setMode(modeRef.current);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitAction]);

  // Mirror state updates into the Three.js scene
  useEffect(() => {
    engineRef.current?.syncState(city);
    cityAudio.muted = city.settings.muted;
  }, [city]);

  useEffect(() => {
    engineRef.current?.setTool(tool);
  }, [tool]);

  useEffect(() => {
    engineRef.current?.setOverlay(overlay);
  }, [overlay]);

  useEffect(() => {
    engineRef.current?.setSelection(selection);
  }, [selection]);

  useEffect(() => {
    engineRef.current?.setSimSpeed(simSpeed);
  }, [simSpeed]);

  // Periodic simulation tick (decoupled from 60fps render loop)
  useEffect(() => {
    if (mode !== 'playing' || simSpeed === 0) return;
    const ms = simSpeed === 3 ? 1100 : simSpeed === 2 ? 2000 : 3400;
    const timer = window.setInterval(() => {
      setCity((prev) => {
        const prevStage = prev.progression.stage;
        const next = recomputeSimulation(prev, true);
        dirtyRef.current = true;
        if (next.progression.stage > prevStage) {
          cityAudio.milestone();
          showToast(`Milestone reached: ${next.progression.stageName}!`, 'info');
        }
        return next;
      });
    }, ms);
    return () => window.clearInterval(timer);
  }, [mode, simSpeed, showToast]);

  // Gentle throttled autosave when city is dirty
  useEffect(() => {
    if (mode !== 'playing' || !city.settings.autosave) return;
    const id = window.setInterval(() => {
      if (!dirtyRef.current) return;
      const res = saveCityToStorage(cityRef.current);
      if (res.ok) {
        dirtyRef.current = false;
        setSaveStatus('Autosaved');
      } else {
        setSaveStatus(res.error || 'Save failed');
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [mode, city.settings.autosave]);

  const handleSave = useCallback(() => {
    const res = saveCityToStorage(cityRef.current);
    if (res.ok && res.savedAt) {
      dirtyRef.current = false;
      setCity((prev) => ({ ...prev, lastSavedAt: res.savedAt }));
      setSaveStatus('Saved locally');
      showToast('City saved locally', 'info');
    } else {
      setSaveStatus(res.error || 'Save failed');
      showToast(res.error || 'Could not save city', 'err');
    }
  }, [showToast]);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, cityRef.current]);
      setCity(last);
      dirtyRef.current = true;
      showToast('Undid last action', 'info');
      return prev.slice(0, -1);
    });
  }, [showToast]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((u) => [...u, cityRef.current]);
      setCity(next);
      dirtyRef.current = true;
      showToast('Redid action', 'info');
      return prev.slice(0, -1);
    });
  }, [showToast]);

  const startPlaying = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    cityAudio.click();
    setMode('playing');
  }, []);

  const startNewBlank = useCallback(() => {
    const fresh = createBlankCity('New Valley');
    setCity(fresh);
    setUndoStack([]);
    setRedoStack([]);
    setSelection(null);
    setBaseline(null);
    setTool('road_local');
    setCategory('roads');
    dirtyRef.current = true;
    engineRef.current?.resetCamera();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setMode('playing');
    showToast('New valley ready — draw a road from the highway!', 'info');
  }, [showToast]);

  const loadStarterPreset = useCallback(() => {
    const starter = createStarterCity();
    setCity(starter);
    setUndoStack([]);
    setRedoStack([]);
    setSelection(null);
    setBaseline(null);
    engineRef.current?.resetCamera();
    showToast('Loaded Harbourview starter city', 'info');
  }, [showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (modeRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startPlaying();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyY' || (e.shiftKey && e.code === 'KeyZ'))) {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.code === 'KeyH' && modeRef.current === 'playing') {
        setDockCollapsed((v) => !v);
        return;
      }
      if (e.code === 'Space' && modeRef.current === 'playing') {
        e.preventDefault();
        setSimSpeed((s) => (s === 0 ? 1 : 0));
        return;
      }
      if (e.code === 'KeyP') {
        setMode((m) => (m === 'playing' ? 'paused' : 'playing'));
        return;
      }
      if (e.code === 'Escape') {
        if (budgetOpen || cityPanelOpen || engPanelOpen) {
          setBudgetOpen(false);
          setCityPanelOpen(false);
          setEngPanelOpen(false);
        } else if (selection) {
          setSelection(null);
        } else if (tool !== 'inspect' && !isDraftingRoad) {
          setTool('inspect');
          setCategory('inspect');
        } else {
          setMode((m) => (m === 'playing' ? 'paused' : 'playing'));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startPlaying, handleUndo, handleRedo, budgetOpen, cityPanelOpen, engPanelOpen, selection, tool, isDraftingRoad]);

  const handleSelectCategory = (cat: DockCategory) => {
    cityAudio.click();
    setCategory(cat);
    if (cat === 'inspect') setTool('inspect');
    else if (cat === 'roads' && !tool.startsWith('road_')) setTool('road_local');
    else if (cat === 'zoning' && !tool.startsWith('zone_')) setTool('zone_residential');
    else if (cat === 'utilities' && !tool.startsWith('place_')) setTool('place_wind_turbine');
    else if (cat === 'services' && !tool.startsWith('place_')) setTool('place_park');
  };

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Isolated stable WebGL mount container */}
      <div
        ref={mountRef}
        data-testid="city-canvas-mount"
        className="fixed inset-0 w-full h-full"
        style={{ cursor: tool === 'inspect' ? 'grab' : 'crosshair' }}
      />

      {/* Title Screen */}
      {mode === 'title' && (
        <TitleOverlay
          hasSave={hasSavedBoot}
          savedCityName={savedBootRef.current?.cityName}
          onStart={startPlaying}
          onNewBlank={startNewBlank}
        />
      )}

      {/* Active Gameplay HUD */}
      {mode !== 'title' && (
        <>
          <TopBar
            state={city}
            simSpeed={simSpeed}
            onSetSpeed={setSimSpeed}
            onToggleNight={() =>
              setCity((prev) => ({
                ...prev,
                settings: { ...prev.settings, nightMode: !prev.settings.nightMode },
              }))
            }
            onToggleMute={() =>
              setCity((prev) => ({
                ...prev,
                settings: { ...prev.settings, muted: !prev.settings.muted },
              }))
            }
            onToggleBudget={() => {
              setBudgetOpen((v) => !v);
              setCityPanelOpen(false);
              setEngPanelOpen(false);
            }}
            onToggleCityPanel={() => {
              setCityPanelOpen((v) => !v);
              setBudgetOpen(false);
              setEngPanelOpen(false);
            }}
            onToggleEngPanel={() => {
              setEngPanelOpen((v) => !v);
              setBudgetOpen(false);
              setCityPanelOpen(false);
            }}
            onOpenPause={() => setMode('paused')}
            budgetOpen={budgetOpen}
            cityPanelOpen={cityPanelOpen}
            engPanelOpen={engPanelOpen}
          />

          <BuildDock
            state={city}
            tool={tool}
            overlay={overlay}
            category={category}
            collapsed={dockCollapsed}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onSelectCategory={handleSelectCategory}
            onSelectTool={(t) => {
              cityAudio.click();
              setTool(t);
              if (t !== 'inspect') setSelection(null);
            }}
            onSelectOverlay={(ov) => {
              cityAudio.click();
              setOverlay(ov);
            }}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onToggleCollapse={() => setDockCollapsed((v) => !v)}
          />

          <ContextInspector
            state={city}
            selection={selection}
            onClose={() => setSelection(null)}
            onUpgradeRoad={(id, rt) => commitAction(applyUpgradeRoad(cityRef.current, id, rt), 'road')}
            onSetRoadOneWay={(id, mode: OneWayMode) =>
              commitAction(applySetRoadOneWay(cityRef.current, id, mode), 'road')
            }
            onSetRoadSpeedLimit={(id, spd: number) =>
              commitAction(applySetRoadSpeedLimit(cityRef.current, id, spd), 'road')
            }
            onSetIntersectionControl={(nodeId, ctrl: IntersectionControl) =>
              commitAction(applySetIntersectionControl(cityRef.current, nodeId, ctrl), 'road')
            }
            onDeleteRoad={(id) => {
              commitAction(applyDeleteRoad(cityRef.current, id), 'demolish');
              setSelection(null);
            }}
            onDeleteZone={(cx, cz) => {
              commitAction(applyEraseZone(cityRef.current, cx, cz), 'demolish');
              setSelection(null);
            }}
            onDeleteFacility={(id) => {
              commitAction(applyDeleteFacility(cityRef.current, id), 'demolish');
              setSelection(null);
            }}
            onUnlockTile={(id) => {
              commitAction(applyUnlockTile(cityRef.current, id), 'facility');
              setSelection(null);
            }}
          />

          {engPanelOpen && (
            <EngineeringPanel
              state={city}
              baseline={baseline}
              onCaptureBaseline={() => {
                cityAudio.click();
                setBaseline(createBaselineSnapshot(cityRef.current));
                showToast('Baseline snapshot captured for impact study', 'info');
              }}
              onRevertBaseline={() => {
                if (!baseline) return;
                cityAudio.click();
                setUndoStack((prev) => [...prev.slice(-MAX_UNDO + 1), cityRef.current]);
                setCity(recomputeSimulation(JSON.parse(JSON.stringify(baseline.stateCopy)) as CityState, false));
                dirtyRef.current = true;
                setSelection(null);
                showToast('Reverted city to baseline snapshot', 'info');
              }}
              onSetDemandMultiplier={(mult: DemandScenario) => {
                cityAudio.click();
                setCity((prev) => applySetDemandMultiplier(prev, mult));
                showToast(`Stress test scenario: ${mult.toFixed(1)}× demand`, 'info');
              }}
              onFocusItem={(sel, x, z) => {
                cityAudio.click();
                setSelection(sel);
                engineRef.current?.focusWorld(x, z, 36);
              }}
              onClose={() => setEngPanelOpen(false)}
            />
          )}

          {budgetOpen && (
            <BudgetPanel
              state={city}
              onSetTax={(patch: Partial<TaxRates>) => {
                setCity((prev) => applySetTaxRates(prev, patch));
                dirtyRef.current = true;
              }}
              onClose={() => setBudgetOpen(false)}
            />
          )}

          {cityPanelOpen && (
            <CityPanel
              state={city}
              saveStatus={saveStatus}
              onRenameCity={(name) => {
                setCity((prev) => ({ ...prev, cityName: name }));
                dirtyRef.current = true;
                showToast(`Renamed city to ${name}`, 'info');
              }}
              onUnlockTile={(id) => commitAction(applyUnlockTile(cityRef.current, id), 'facility')}
              onAddDistrict={(name: string, kind: District['kind'], tileId: string) =>
                commitAction(applyAddDistrict(cityRef.current, name, kind, tileId), 'zone')
              }
              onSave={handleSave}
              onLoadStarter={loadStarterPreset}
              onNewBlank={startNewBlank}
              onClose={() => setCityPanelOpen(false)}
            />
          )}

          {/* Live Cursor Cost / Validation Badge */}
          {mode === 'playing' && hoverFeedback && hoverFeedback.active && (
            <div
              className="fixed z-30 pointer-events-none px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap"
              style={{
                left: Math.min(window.innerWidth - 220, hoverFeedback.screenX + 16),
                top: Math.max(60, hoverFeedback.screenY - 34),
                backgroundColor: 'rgba(18, 25, 34, 0.92)',
                border: `1px solid ${hoverFeedback.valid ? 'rgba(78,168,109,0.75)' : 'rgba(201,74,66,0.85)'}`,
                color: hoverFeedback.valid ? '#f4f1ea' : '#f4a19b',
              }}
            >
              <span>{hoverFeedback.label}</span>
              {hoverFeedback.cost !== undefined && hoverFeedback.cost > 0 && (
                <span className="font-mono-num ml-1.5" style={{ color: '#e09f3e' }}>
                  ${hoverFeedback.cost.toLocaleString()}
                </span>
              )}
              {!hoverFeedback.valid && hoverFeedback.reason && (
                <span className="ml-1.5 opacity-90">· {hoverFeedback.reason}</span>
              )}
            </div>
          )}

          {/* Subtle Action Toast */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap"
              style={{
                backgroundColor: 'rgba(18, 25, 34, 0.94)',
                border: `1px solid ${
                  toast.tone === 'err'
                    ? 'rgba(201,74,66,0.8)'
                    : toast.tone === 'warn'
                      ? 'rgba(224,159,62,0.8)'
                      : 'rgba(78,168,109,0.65)'
                }`,
                color: '#f4f1ea',
              }}
            >
              {toast.text}
            </div>
          )}
        </>
      )}

      {/* Pause Modal */}
      {mode === 'paused' && (
        <PauseModal
          state={city}
          onResume={() => setMode('playing')}
          onSave={handleSave}
          onNewBlank={startNewBlank}
          onReturnTitle={() => {
            setBudgetOpen(false);
            setCityPanelOpen(false);
            setSelection(null);
            setMode('title');
          }}
        />
      )}
    </div>
  );
}
