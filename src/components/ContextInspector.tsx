import { Trash2, ArrowUpCircle, X, LockOpen } from 'lucide-react';
import { FACILITY_CATALOG, ROAD_CATALOG, ZONE_CATALOG } from '../city/catalog';
import type { CityState, RoadType, SelectionRef } from '../city/types';

interface ContextInspectorProps {
  state: CityState;
  selection: SelectionRef;
  onClose: () => void;
  onUpgradeRoad: (edgeId: string, newType: RoadType) => void;
  onDeleteRoad: (edgeId: string) => void;
  onDeleteZone: (cx: number, cz: number) => void;
  onDeleteFacility: (id: string) => void;
  onUnlockTile: (tileId: string) => void;
}

export function ContextInspector({
  state,
  selection,
  onClose,
  onUpgradeRoad,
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
    const congPct = Math.round(edge.congestion * 100);
    content = (
      <>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold font-display">
              {edge.isBridge ? `${spec.label} Bridge` : spec.label}
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--hud-muted)' }}>
              {Math.round(edge.length)}m · {edge.connectedToHighway ? 'Connected to highway' : 'Disconnected'}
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

        <div className="grid grid-cols-2 gap-2 text-xs mb-3">
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Traffic</div>
            <div className="font-mono-num font-semibold">{edge.trafficVolume} / {edge.capacity}</div>
          </div>
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Congestion</div>
            <div
              className="font-mono-num font-semibold"
              style={{ color: congPct >= 85 ? '#f08780' : congPct >= 50 ? '#e8b949' : '#79c994' }}
            >
              {congPct}%
            </div>
          </div>
        </div>

        <div className="text-[11px] font-mono-num mb-3" style={{ color: 'var(--hud-muted)' }}>
          Upkeep: ${edge.upkeep}/day · Speed limit {edge.speedLimit} km/h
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
