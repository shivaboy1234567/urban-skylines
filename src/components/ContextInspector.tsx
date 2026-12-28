import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpCircle,
  LockOpen,
  Trash2,
  X,
} from 'lucide-react';
import { FACILITY_CATALOG, ROAD_CATALOG, ZONE_CATALOG } from '../city/catalog';
import { LOS_COLORS } from '../city/engineering';
import type {
  CityState,
  IntersectionControl,
  OneWayMode,
  RoadType,
  SelectionRef,
} from '../city/types';

interface ContextInspectorProps {
  state: CityState;
  selection: SelectionRef;
  onClose: () => void;
  onUpgradeRoad: (edgeId: string, newType: RoadType) => void;
  onSetRoadOneWay: (edgeId: string, oneWay: OneWayMode) => void;
  onSetRoadSpeedLimit: (edgeId: string, speedLimit: number) => void;
  onSetIntersectionControl: (nodeId: string, control: IntersectionControl) => void;
  onDeleteRoad: (edgeId: string) => void;
  onDeleteZone: (cx: number, cz: number) => void;
  onDeleteFacility: (id: string) => void;
  onUnlockTile: (tileId: string) => void;
}

const SPEED_OPTIONS = [30, 50, 70, 90];

export function ContextInspector({
  state,
  selection,
  onClose,
  onUpgradeRoad,
  onSetRoadOneWay,
  onSetRoadSpeedLimit,
  onSetIntersectionControl,
  onDeleteRoad,
  onDeleteZone,
  onDeleteFacility,
  onUnlockTile,
}: ContextInspectorProps) {
  if (!selection) return null;

  let content = null;

  if (selection.kind === 'edge') {
    const edge = state.edges.find((e) => e.id === selection.id);
    if (!edge) return null;
    const spec = ROAD_CATALOG[edge.type];
    const eng = edge.eng;
    const los = eng?.los ?? 'A';
    const losColor = LOS_COLORS[los];
    const congPct = Math.round(edge.congestion * 100);
    const oneWayMode: OneWayMode = edge.oneWay ?? 'both';
    const floodColor =
      eng?.floodRisk === 'high' ? '#f08780' : eng?.floodRisk === 'moderate' ? '#e8b949' : '#79c994';

    content = (
      <>
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="inline-flex items-center justify-center w-5 h-5 rounded text-[11px] font-bold font-mono-num shrink-0"
                style={{ backgroundColor: losColor, color: '#0f172a' }}
                title={`HCM Level of Service ${los}`}
              >
                {los}
              </span>
              <h3 className="text-sm font-bold font-display truncate">
                {edge.isBridge ? `${spec.label} Bridge` : spec.label}
              </h3>
            </div>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--hud-muted)' }}>
              {Math.round(edge.length)}m · {edge.connectedToHighway ? 'Highway linked' : 'Disconnected'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center cursor-pointer hover:bg-white/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Flow & BPR Speed */}
        <div className="grid grid-cols-2 gap-1.5 text-xs mb-2">
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Flow / Cap (pcu/h)</div>
            <div className="font-mono-num font-semibold">
              {edge.trafficVolume} / {edge.capacity}
            </div>
          </div>
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>V/C · BPR Speed</div>
            <div
              className="font-mono-num font-semibold"
              style={{ color: congPct >= 85 ? '#f08780' : congPct >= 55 ? '#e8b949' : '#79c994' }}
            >
              {congPct}% · {eng ? Math.round(eng.congestedSpeedKmh) : edge.speedLimit} km/h
            </div>
          </div>
        </div>

        {/* Civil Engineering Specs */}
        {eng && (
          <div
            className="grid grid-cols-3 gap-1 text-[10px] mb-2.5 p-1.5 rounded-lg"
            style={{ background: 'rgba(244,241,234,0.04)', border: '1px solid rgba(244,241,234,0.08)' }}
          >
            <div>
              <div style={{ color: 'var(--hud-muted)' }}>Time</div>
              <div className="font-mono-num font-semibold">{eng.travelTimeSec}s</div>
            </div>
            <div>
              <div style={{ color: 'var(--hud-muted)' }}>Grade</div>
              <div
                className="font-mono-num font-semibold"
                style={{ color: eng.gradeWarning ? '#f59e0b' : '#f4f1ea' }}
              >
                {eng.gradePct}%{eng.gradeWarning ? '!' : ''}
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--hud-muted)' }}>SSD</div>
              <div className="font-mono-num font-semibold">{Math.round(eng.ssdMeters)}m</div>
            </div>
            <div>
              <div style={{ color: 'var(--hud-muted)' }}>Noise</div>
              <div
                className="font-mono-num font-semibold"
                style={{ color: eng.noiseDba >= 65 ? '#f08780' : eng.noiseDba >= 58 ? '#e8b949' : '#f4f1ea' }}
              >
                {eng.noiseDba} dBA
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--hud-muted)' }}>Runoff</div>
              <div className="font-mono-num font-semibold" style={{ color: floodColor }}>
                {eng.runoffLs} L/s
              </div>
            </div>
            <div>
              <div style={{ color: 'var(--hud-muted)' }}>Life / Trk</div>
              <div className="font-mono-num font-semibold">
                {Math.round(eng.pavementLifeYrs)}y · {eng.truckPct}%
              </div>
            </div>
          </div>
        )}

        {eng?.gradeWarning && (
          <div
            className="flex items-center gap-1.5 text-[10px] rounded-md px-2 py-1 mb-2"
            style={{ background: 'rgba(245,158,11,0.16)', color: '#fcd34d' }}
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>Exceeds AASHTO max grade ({eng.maxAllowedGradePct}%)</span>
          </div>
        )}

        {/* Directionality (One-Way Toggle) */}
        <div className="mb-2">
          <div className="flex items-center gap-1 text-[10px] mb-1" style={{ color: 'var(--hud-muted)' }}>
            <ArrowLeftRight className="w-3 h-3" />
            <span>Flow Direction</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'both', label: 'Two-Way' },
                { id: 'forward', label: 'A → B' },
                { id: 'reverse', label: 'B → A' },
              ] as { id: OneWayMode; label: string }[]
            ).map((opt) => {
              const active = oneWayMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetRoadOneWay(edge.id, opt.id)}
                  className="py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? '#e09f3e' : 'rgba(244,241,234,0.07)',
                    color: active ? '#141c26' : '#f4f1ea',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Posted Speed Limit */}
        <div className="mb-2.5">
          <div className="text-[10px] mb-1" style={{ color: 'var(--hud-muted)' }}>
            Posted Speed Limit (km/h) · Upkeep ${edge.upkeep}/d
          </div>
          <div className="grid grid-cols-4 gap-1">
            {SPEED_OPTIONS.map((spd) => {
              const active = Math.round(edge.speedLimit) === spd;
              return (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSetRoadSpeedLimit(edge.id, spd)}
                  className="py-1 rounded-md text-[10px] font-mono-num font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? '#e09f3e' : 'rgba(244,241,234,0.07)',
                    color: active ? '#141c26' : '#f4f1ea',
                  }}
                >
                  {spd}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {edge.type === 'local' && (
            <button
              type="button"
              onClick={() => onUpgradeRoad(edge.id, 'avenue')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
              style={{ backgroundColor: '#e09f3e', color: '#141c26' }}
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Upgrade Avenue
            </button>
          )}
          {edge.type === 'avenue' && state.progression.stage >= 1 && (
            <button
              type="button"
              onClick={() => onUpgradeRoad(edge.id, 'highway')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
              style={{ backgroundColor: '#e09f3e', color: '#141c26' }}
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Upgrade Highway
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeleteRoad(edge.id)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-red-900/40"
            style={{ border: '1px solid rgba(201,74,66,0.55)', color: '#f08780' }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remove
          </button>
        </div>
      </>
    );
  } else if (selection.kind === 'node') {
    const node = state.nodes.find((n) => n.id === selection.id);
    if (!node) return null;
    const eng = node.eng;
    const legCount = eng?.legCount ?? state.edges.filter((e) => e.from === node.id || e.to === node.id).length;
    const junctionType =
      legCount >= 5 ? `${legCount}-Leg Multi` : legCount === 4 ? '4-Way Junction' : legCount === 3 ? 'T-Junction' : `${legCount}-Leg Node`;
    const los = eng?.los ?? 'A';
    const losColor = LOS_COLORS[los];
    const currentCtrl: IntersectionControl = eng?.control ?? 'stop';

    const controlChoices: { id: IntersectionControl; label: string; cost: number; desc: string }[] = [
      { id: 'stop', label: 'All-Way Stop', cost: 120, desc: 'Low volume' },
      { id: 'signal', label: 'Signal', cost: 800, desc: 'Webster timing' },
      { id: 'roundabout', label: 'Roundabout', cost: 1400, desc: '-75% conflicts' },
    ];

    content = (
      <>
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div>
            <div className="flex items-center gap-1.5">
              <span
                className="inline-flex items-center justify-center w-5 h-5 rounded text-[11px] font-bold font-mono-num shrink-0"
                style={{ backgroundColor: losColor, color: '#0f172a' }}
              >
                {los}
              </span>
              <h3 className="text-sm font-bold font-display">{junctionType}</h3>
            </div>
            <p className="text-[11px] mt-0.5 capitalize" style={{ color: 'var(--hud-muted)' }}>
              Control: {currentCtrl === 'none' ? 'Uncontrolled' : currentCtrl}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center cursor-pointer hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-xs mb-2">
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Webster Delay</div>
            <div className="font-mono-num font-semibold">{eng?.delaySec ?? 0} s/veh</div>
          </div>
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Entering Vol</div>
            <div className="font-mono-num font-semibold">{eng?.enteringVolume ?? 0} pcu/h</div>
          </div>
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Conflict Points</div>
            <div
              className="font-mono-num font-semibold"
              style={{ color: (eng?.conflictPoints ?? 0) >= 24 ? '#f08780' : (eng?.conflictPoints ?? 0) <= 9 ? '#79c994' : '#e8b949' }}
            >
              {eng?.conflictPoints ?? 0}
            </div>
          </div>
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Min Angle</div>
            <div
              className="font-mono-num font-semibold"
              style={{ color: eng?.skewWarning ? '#f08780' : '#f4f1ea' }}
            >
              {eng?.minAngleDeg ?? 90}°{eng?.skewWarning ? ' Skew' : ''}
            </div>
          </div>
        </div>

        {eng?.skewWarning && (
          <div
            className="flex items-center gap-1.5 text-[10px] rounded-md px-2 py-1 mb-2"
            style={{ background: 'rgba(239,68,68,0.18)', color: '#fca5a5' }}
          >
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>Acute skew angle (&lt;55°) increases crash risk</span>
          </div>
        )}

        <div className="text-[10px] mb-1.5" style={{ color: 'var(--hud-muted)' }}>
          Intersection Control Retrofit
        </div>
        <div className="flex flex-col gap-1.5">
          {controlChoices.map((opt) => {
            const active = currentCtrl === opt.id;
            const cantAfford = !active && state.treasury < opt.cost;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={active || cantAfford}
                onClick={() => onSetIntersectionControl(node.id, opt.id)}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer disabled:cursor-default transition-colors"
                style={{
                  backgroundColor: active ? 'rgba(224,159,62,0.22)' : 'rgba(244,241,234,0.06)',
                  border: `1px solid ${active ? '#e09f3e' : 'rgba(244,241,234,0.12)'}`,
                  opacity: cantAfford ? 0.5 : 1,
                }}
              >
                <div className="text-left">
                  <div className="font-semibold" style={{ color: active ? '#fcd34d' : '#f4f1ea' }}>
                    {opt.label}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>
                    {opt.desc}
                  </div>
                </div>
                <span className="font-mono-num text-[11px] font-semibold" style={{ color: active ? '#79c994' : '#e09f3e' }}>
                  {active ? 'Active' : `$${opt.cost.toLocaleString()}`}
                </span>
              </button>
            );
          })}
        </div>
      </>
    );
  } else if (selection.kind === 'lot') {
    const lot = state.lots.find((l) => l.id === selection.id);
    if (!lot) return null;
    const bld = lot.buildingId ? state.buildings.find((b) => b.id === lot.buildingId) : null;
    const zSpec = ZONE_CATALOG[lot.zone];
    content = (
      <>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold font-display">
              {bld ? `${zSpec.label} Building · Lv ${bld.level}` : `${zSpec.label} Lot (Empty)`}
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--hud-muted)' }}>
              Land value {lot.landValue} · Pollution {lot.pollution}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center cursor-pointer hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] mb-2.5">
          <span style={{ color: lot.roadConnected ? '#79c994' : '#f08780' }}>
            {lot.roadConnected ? 'Road OK' : 'No Road'}
          </span>
          <span aria-hidden="true">·</span>
          <span style={{ color: lot.hasPower ? '#79c994' : '#f08780' }}>
            {lot.hasPower ? 'Power OK' : 'No Power'}
          </span>
          <span aria-hidden="true">·</span>
          <span style={{ color: lot.hasWater ? '#79c994' : '#f08780' }}>
            {lot.hasWater ? 'Water OK' : 'No Water'}
          </span>
        </div>

        {bld && (
          <div className="grid grid-cols-2 gap-2 text-xs mb-3">
            <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
              <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>
                {bld.zone === 'residential' ? 'Residents' : 'Jobs'}
              </div>
              <div className="font-mono-num font-semibold">
                {bld.zone === 'residential' ? bld.residents : bld.jobs}
              </div>
            </div>
            <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
              <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Tax Base</div>
              <div className="font-mono-num font-semibold">${bld.taxValue}/day</div>
            </div>
          </div>
        )}

        {lot.missingReason && (
          <p className="text-xs rounded-lg p-2 mb-3" style={{ background: 'rgba(224,159,62,0.14)', color: '#f4d38d' }}>
            {lot.missingReason}
          </p>
        )}

        <button
          type="button"
          onClick={() => onDeleteZone(lot.cx, lot.cz)}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-red-900/40"
          style={{ border: '1px solid rgba(201,74,66,0.55)', color: '#f08780' }}
        >
          <Trash2 className="w-3.5 h-3.5" />
          {bld ? 'Demolish' : 'Clear Zone'}
        </button>
      </>
    );
  } else if (selection.kind === 'facility') {
    const f = state.facilities.find((item) => item.id === selection.id);
    if (!f) return null;
    const spec = FACILITY_CATALOG[f.kind];
    content = (
      <>
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <h3 className="text-sm font-bold font-display">{spec.label}</h3>
            <p className="text-[11px]" style={{ color: 'var(--hud-muted)' }}>{spec.role}</p>
          </div>
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center cursor-pointer hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="text-xs font-mono-num mb-3" style={{ color: 'var(--hud-muted)' }}>
          Upkeep: ${spec.upkeep}/day · Radius {spec.radius}m · Efficiency {Math.round(f.efficiency * 100)}%
        </div>
        {!f.roadConnected && spec.requiresRoad && (
          <p className="text-xs rounded-lg p-2 mb-3" style={{ background: 'rgba(201,74,66,0.2)', color: '#f08780' }}>
            Reduced efficiency: connect to highway road network.
          </p>
        )}
        <button
          type="button"
          onClick={() => onDeleteFacility(f.id)}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-red-900/40"
          style={{ border: '1px solid rgba(201,74,66,0.55)', color: '#f08780' }}
        >
          <Trash2 className="w-3.5 h-3.5" />
          Remove (+${Math.round(spec.cost * 0.4)})
        </button>
      </>
    );
  } else if (selection.kind === 'tile') {
    const tile = state.tiles.find((t) => t.id === selection.id);
    if (!tile || tile.unlocked) return null;
    const discount = state.progression.stage >= 3 ? 0.85 : 1;
    const price = Math.round(tile.price * discount);
    content = (
      <>
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <h3 className="text-sm font-bold font-display">{tile.name}</h3>
            <p className="text-[11px]" style={{ color: 'var(--hud-muted)' }}>
              Expansion tile{tile.landmark ? ` · ${tile.landmark}` : ''}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close inspector"
            onClick={onClose}
            className="w-6 h-6 rounded flex items-center justify-center cursor-pointer hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => onUnlockTile(tile.id)}
          disabled={state.treasury < price}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{ backgroundColor: '#e09f3e', color: '#141c26' }}
        >
          <LockOpen className="w-3.5 h-3.5" />
          Unlock Tile (${price.toLocaleString()})
        </button>
      </>
    );
  }

  return (
    <div
      className="fixed bottom-28 left-4 z-20 w-[264px] rounded-xl p-3.5 pointer-events-auto"
      style={{
        backgroundColor: 'var(--hud-bg)',
        border: '1px solid var(--hud-border)',
        boxShadow: '0 10px 26px rgba(0, 0, 0, 0.34)',
      }}
    >
      {content}
    </div>
  );
}
