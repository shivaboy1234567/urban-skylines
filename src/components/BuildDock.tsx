import {
  ChevronDown,
  ChevronUp,
  Eye,
  Grid2x2,
  Hammer,
  Layers,
  MousePointer2,
  Redo2,
  Route,
  ShieldPlus,
  Undo2,
  Zap,
} from 'lucide-react';
import {
  FACILITY_CATALOG,
  ROAD_CATALOG,
  SERVICE_KINDS,
  UTILITY_KINDS,
  ZONE_CATALOG,
} from '../city/catalog';
import type { CityState, OverlayId, RoadType, ToolId, ZoneType } from '../city/types';

export type DockCategory = 'inspect' | 'roads' | 'zoning' | 'utilities' | 'services' | 'overlays';

interface BuildDockProps {
  state: CityState;
  tool: ToolId;
  overlay: OverlayId;
  category: DockCategory;
  collapsed: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectCategory: (cat: DockCategory) => void;
  onSelectTool: (tool: ToolId) => void;
  onSelectOverlay: (overlay: OverlayId) => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleCollapse: () => void;
}

const OVERLAY_OPTIONS: { id: OverlayId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'traffic', label: 'LOS / Traffic' },
  { id: 'safety', label: 'Safety' },
  { id: 'noise', label: 'Noise' },
  { id: 'drainage', label: 'Drainage' },
  { id: 'power', label: 'Power' },
  { id: 'water', label: 'Water' },
  { id: 'land_value', label: 'Land Value' },
  { id: 'services', label: 'Services' },
  { id: 'graph', label: 'Road Graph' },
];

export function BuildDock({
  state,
  tool,
  overlay,
  category,
  collapsed,
  canUndo,
  canRedo,
  onSelectCategory,
  onSelectTool,
  onSelectOverlay,
  onUndo,
  onRedo,
  onToggleCollapse,
}: BuildDockProps) {
  const showSubStrip = !collapsed && category !== 'inspect';

  const catButton = (id: DockCategory, label: string, Icon: typeof Route) => {
    const active = category === id;
    return (
      <button
        type="button"
        onClick={() => onSelectCategory(id)}
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        style={{
          backgroundColor: active ? '#e09f3e' : 'transparent',
          color: active ? '#141c26' : '#f4f1ea',
        }}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span>{label}</span>
      </button>
    );
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[96vw] pointer-events-none">
      {/* Collapse / Expand tab */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Show build controls' : 'Hide build controls'}
        className="pointer-events-auto flex items-center gap-1 px-3 py-1 rounded-t-lg text-[11px] font-medium cursor-pointer transition-colors hover:brightness-110"
        style={{
          backgroundColor: 'var(--hud-bg)',
          color: 'var(--hud-muted)',
          border: '1px solid var(--hud-border)',
          borderBottom: collapsed ? '1px solid var(--hud-border)' : 'none',
        }}
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
      </button>

      {!collapsed && (
        <>
          {/* Contextual single-row sub-strip right above dock */}
          {showSubStrip && (
            <div
              className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-2 rounded-xl overflow-x-auto max-w-[94vw] dock-scroll"
              style={{
                backgroundColor: 'var(--hud-bg)',
                border: '1px solid var(--hud-border)',
                boxShadow: '0 6px 18px rgba(0, 0, 0, 0.25)',
              }}
            >
              {category === 'roads' &&
                (['local', 'avenue', 'highway'] as RoadType[]).map((rt) => {
                  const spec = ROAD_CATALOG[rt];
                  const locked = state.progression.stage < spec.unlockStage;
                  const active = tool === `road_${rt}`;
                  return (
                    <button
                      key={rt}
                      type="button"
                      disabled={locked}
                      onClick={() => onSelectTool(`road_${rt}`)}
                      title={spec.role}
                      className="flex flex-col items-start px-3 py-1.5 rounded-lg text-left shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: active ? 'rgba(224,159,62,0.22)' : 'rgba(244,241,234,0.06)',
                        border: `1px solid ${active ? '#e09f3e' : 'rgba(244,241,234,0.1)'}`,
                        color: '#f4f1ea',
                      }}
                    >
                      <span className="text-xs font-semibold">{spec.label}</span>
                      <span className="font-mono-num text-[10px]" style={{ color: 'var(--hud-muted)' }}>
                        {locked ? `Stage ${spec.unlockStage}` : `$${spec.costPerMeter}/m · cap ${spec.capacity}`}
                      </span>
                    </button>
                  );
                })}

              {category === 'zoning' && (
                <>
                  {(['residential', 'commercial', 'industrial'] as ZoneType[]).map((zt) => {
                    const spec = ZONE_CATALOG[zt];
                    const active = tool === `zone_${zt}`;
                    return (
                      <button
                        key={zt}
                        type="button"
                        onClick={() => onSelectTool(`zone_${zt}`)}
                        title={spec.role}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-left shrink-0 whitespace-nowrap cursor-pointer"
                        style={{
                          backgroundColor: active ? 'rgba(224,159,62,0.22)' : 'rgba(244,241,234,0.06)',
                          border: `1px solid ${active ? '#e09f3e' : 'rgba(244,241,234,0.1)'}`,
                          color: '#f4f1ea',
                        }}
                      >
                        <span
                          className="w-5 h-5 rounded-sm flex items-center justify-center text-[11px] font-bold"
                          style={{ backgroundColor: spec.color, color: '#fff' }}
                        >
                          {spec.shortCode}
                        </span>
                        <span className="flex flex-col leading-tight">
                          <span className="text-xs font-semibold">{spec.label}</span>
                          <span className="font-mono-num text-[10px]" style={{ color: 'var(--hud-muted)' }}>
                            ${spec.costPerCell}/cell
                          </span>
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => onSelectTool('zone_erase')}
                    className="flex flex-col items-start px-3 py-1.5 rounded-lg text-left shrink-0 whitespace-nowrap cursor-pointer"
                    style={{
                      backgroundColor: tool === 'zone_erase' ? 'rgba(201,74,66,0.28)' : 'rgba(244,241,234,0.06)',
                      border: `1px solid ${tool === 'zone_erase' ? '#c94a42' : 'rgba(244,241,234,0.1)'}`,
                      color: '#f4f1ea',
                    }}
                  >
                    <span className="text-xs font-semibold">Erase Zone</span>
                    <span className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Clear lot</span>
                  </button>
                </>
              )}

              {category === 'utilities' &&
                UTILITY_KINDS.map((kind) => {
                  const spec = FACILITY_CATALOG[kind];
                  const locked = state.progression.stage < spec.unlockStage;
                  const active = tool === `place_${kind}`;
                  return (
                    <button
                      key={kind}
                      type="button"
                      disabled={locked}
                      onClick={() => onSelectTool(`place_${kind}`)}
                      title={spec.role}
                      className="flex flex-col items-start px-3 py-1.5 rounded-lg text-left shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: active ? 'rgba(224,159,62,0.22)' : 'rgba(244,241,234,0.06)',
                        border: `1px solid ${active ? '#e09f3e' : 'rgba(244,241,234,0.1)'}`,
                        color: '#f4f1ea',
                      }}
                    >
                      <span className="text-xs font-semibold">{spec.label}</span>
                      <span className="font-mono-num text-[10px]" style={{ color: 'var(--hud-muted)' }}>
                        {locked ? `Stage ${spec.unlockStage}` : `$${spec.cost.toLocaleString()} · -$${spec.upkeep}/d`}
                      </span>
                    </button>
                  );
                })}

              {category === 'services' &&
                SERVICE_KINDS.map((kind) => {
                  const spec = FACILITY_CATALOG[kind];
                  const active = tool === `place_${kind}`;
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => onSelectTool(`place_${kind}`)}
                      title={spec.role}
                      className="flex flex-col items-start px-3 py-1.5 rounded-lg text-left shrink-0 whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active ? 'rgba(224,159,62,0.22)' : 'rgba(244,241,234,0.06)',
                        border: `1px solid ${active ? '#e09f3e' : 'rgba(244,241,234,0.1)'}`,
                        color: '#f4f1ea',
                      }}
                    >
                      <span className="text-xs font-semibold">{spec.label}</span>
                      <span className="font-mono-num text-[10px]" style={{ color: 'var(--hud-muted)' }}>
                        ${spec.cost.toLocaleString()} · -$${spec.upkeep}/d
                      </span>
                    </button>
                  );
                })}

              {category === 'overlays' &&
                OVERLAY_OPTIONS.map((opt) => {
                  const active = overlay === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectOverlay(opt.id)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active ? '#e09f3e' : 'rgba(244,241,234,0.06)',
                        color: active ? '#141c26' : '#f4f1ea',
                        border: `1px solid ${active ? '#e09f3e' : 'rgba(244,241,234,0.1)'}`,
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
            </div>
          )}

          {/* Main unified bottom dock */}
          <div
            className="pointer-events-auto flex items-center gap-1 px-2 py-1.5 rounded-xl overflow-x-auto max-w-[96vw] dock-scroll"
            style={{
              backgroundColor: 'var(--hud-bg)',
              border: '1px solid var(--hud-border)',
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.34)',
            }}
          >
            {catButton('inspect', 'Inspect', MousePointer2)}
            {catButton('roads', 'Roads', Route)}
            {catButton('zoning', 'Zoning', Grid2x2)}
            {catButton('utilities', 'Utilities', Zap)}
            {catButton('services', 'Services', ShieldPlus)}
            {catButton('overlays', overlay === 'none' ? 'Overlays' : `View: ${OVERLAY_OPTIONS.find((o) => o.id === overlay)?.label}`, Layers)}

            <div className="w-px h-6 mx-1 shrink-0" style={{ background: 'rgba(244,241,234,0.16)' }} />

            <button
              type="button"
              onClick={() => onSelectTool('bulldoze')}
              aria-label="Bulldoze tool"
              className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: tool === 'bulldoze' ? '#c94a42' : 'transparent',
                color: '#f4f1ea',
              }}
            >
              <Hammer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Demolish</span>
            </button>

            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              aria-label="Undo last action"
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:bg-white/10"
              style={{ color: '#f4f1ea' }}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={onRedo}
              aria-label="Redo last action"
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:bg-white/10"
              style={{ color: '#f4f1ea' }}
            >
              <Redo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Reset overlay view"
              onClick={() => onSelectOverlay('none')}
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer hover:bg-white/10"
              style={{
                color: overlay !== 'none' ? '#e09f3e' : 'rgba(244,241,234,0.65)',
              }}
              title="Clear overlay"
            >
              <Eye className="w-4 h-4" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
