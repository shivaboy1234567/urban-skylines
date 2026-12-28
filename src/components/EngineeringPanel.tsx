import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Gauge,
  LocateFixed,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { compareAgainstBaseline, LOS_COLORS } from '../city/engineering';
import type { BaselineSnapshot, CityState, DemandScenario, LosGrade, SelectionRef } from '../city/types';

interface EngineeringPanelProps {
  state: CityState;
  baseline: BaselineSnapshot | null;
  onCaptureBaseline: () => void;
  onRevertBaseline: () => void;
  onSetDemandMultiplier: (mult: DemandScenario) => void;
  onFocusItem: (sel: SelectionRef, x: number, z: number) => void;
  onClose: () => void;
}

const SCENARIOS: { value: DemandScenario; label: string; sub: string }[] = [
  { value: 1.0, label: '1.0×', sub: 'Normal' },
  { value: 1.3, label: '1.3×', sub: 'Rush Hr' },
  { value: 1.6, label: '1.6×', sub: '2035 Pk' },
];

const LOS_ORDER: Record<LosGrade, number> = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5 };

function fmtDelta(val: number, unit: string, lowerIsBetter = true): { text: string; color: string } {
  if (Math.abs(val) < 0.05) return { text: `0${unit}`, color: 'var(--hud-muted)' };
  const sign = val > 0 ? '+' : '';
  const good = lowerIsBetter ? val < 0 : val > 0;
  return {
    text: `${sign}${val}${unit}`,
    color: good ? '#79c994' : '#f08780',
  };
}

export function EngineeringPanel({
  state,
  baseline,
  onCaptureBaseline,
  onRevertBaseline,
  onSetDemandMultiplier,
  onFocusItem,
  onClose,
}: EngineeringPanelProps) {
  const eng = state.metrics.engineering;
  const activeScenario: DemandScenario = state.settings.demandMultiplier ?? 1.0;
  const netLos = eng?.networkLos ?? 'A';
  const impact = baseline ? compareAgainstBaseline(baseline, state) : null;

  // Build top 4 worst bottlenecks (edges + multi-leg intersections)
  const nodeMap = new Map(state.nodes.map((n) => [n.id, n]));
  type BottleneckEntry = {
    key: string;
    label: string;
    detail: string;
    los: LosGrade;
    score: number;
    sel: SelectionRef;
    x: number;
    z: number;
  };
  const bottlenecks: BottleneckEntry[] = [];

  for (const e of state.edges) {
    if (!e.eng || e.trafficVolume <= 0) continue;
    const a = nodeMap.get(e.from);
    const b = nodeMap.get(e.to);
    if (!a || !b) continue;
    bottlenecks.push({
      key: `e_${e.id}`,
      label: e.isBridge ? 'River Bridge' : `${e.type[0].toUpperCase()}${e.type.slice(1)} Link`,
      detail: `v/c ${Math.round(e.congestion * 100)}% · ${Math.round(e.eng.congestedSpeedKmh)} km/h`,
      los: e.eng.los,
      score: LOS_ORDER[e.eng.los] * 10 + e.congestion * 5,
      sel: { kind: 'edge', id: e.id },
      x: (a.x + b.x) * 0.5,
      z: (a.z + b.z) * 0.5,
    });
  }

  for (const n of state.nodes) {
    if (!n.eng || n.eng.legCount < 3 || n.eng.enteringVolume <= 0) continue;
    bottlenecks.push({
      key: `n_${n.id}`,
      label: `${n.eng.legCount}-Leg ${n.eng.control}`,
      detail: `${n.eng.delaySec}s delay · ${n.eng.conflictPoints} pts`,
      los: n.eng.los,
      score: LOS_ORDER[n.eng.los] * 10 + n.eng.delaySec * 0.08,
      sel: { kind: 'node', id: n.id },
      x: n.x,
      z: n.z,
    });
  }

  bottlenecks.sort((a, b) => b.score - a.score);
  const topBottlenecks = bottlenecks.slice(0, 4);

  return (
    <div
      className="fixed top-[68px] right-3 z-20 w-[296px] max-w-[92vw] max-h-[calc(100vh-196px)] overflow-y-auto dock-scroll rounded-xl p-3 pointer-events-auto"
      style={{
        backgroundColor: 'var(--hud-bg)',
        border: '1px solid var(--hud-border)',
        boxShadow: '0 12px 30px rgba(0, 0, 0, 0.38)',
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 shrink-0" style={{ color: '#e09f3e' }} />
          <div>
            <h2 className="text-sm font-bold font-display leading-tight">Engineering Lab</h2>
            <p className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>
              Wardrop MSA ({eng?.equilibriumIterations ?? 6} iters) · BPR · Webster
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close engineering lab"
          onClick={onClose}
          className="w-6 h-6 rounded flex items-center justify-center cursor-pointer hover:bg-white/10"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Network KPIs */}
      <div className="grid grid-cols-3 gap-1.5 mb-3">
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[9px] uppercase tracking-wide" style={{ color: 'var(--hud-muted)' }}>
            Net LOS
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className="inline-flex items-center justify-center w-5 h-5 rounded text-[11px] font-bold font-mono-num"
              style={{ backgroundColor: LOS_COLORS[netLos], color: '#0f172a' }}
            >
              {netLos}
            </span>
            <span className="font-mono-num text-[11px] font-semibold">
              {eng?.avgDelaySec ?? 0}s
            </span>
          </div>
        </div>
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[9px] uppercase tracking-wide" style={{ color: 'var(--hud-muted)' }}>
            VHT / VKT
          </div>
          <div className="font-mono-num text-xs font-semibold mt-0.5">
            {eng?.totalVht ?? 0} / {eng?.totalVkt ?? 0}
          </div>
        </div>
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[9px] uppercase tracking-wide" style={{ color: 'var(--hud-muted)' }}>
            CO₂ kg/d
          </div>
          <div className="font-mono-num text-xs font-semibold mt-0.5">
            {(eng?.co2KgPerDay ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[9px] uppercase tracking-wide" style={{ color: 'var(--hud-muted)' }}>
            Avg Noise
          </div>
          <div className="font-mono-num text-xs font-semibold mt-0.5">
            {eng?.avgNoiseDba ?? 38} dBA
          </div>
        </div>
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[9px] uppercase tracking-wide" style={{ color: 'var(--hud-muted)' }}>
            Runoff
          </div>
          <div className="font-mono-num text-xs font-semibold mt-0.5">
            {eng?.peakRunoffLs ?? 0} L/s
          </div>
        </div>
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[9px] uppercase tracking-wide" style={{ color: 'var(--hud-muted)' }}>
            Conflicts
          </div>
          <div className="font-mono-num text-xs font-semibold mt-0.5">
            {eng?.conflictPointsTotal ?? 0}
          </div>
        </div>
      </div>

      {/* Bottleneck / Skew summary line */}
      <div className="flex items-center justify-between text-[10px] mb-3 px-0.5" style={{ color: 'var(--hud-muted)' }}>
        <span>
          Bottlenecks (LOS E/F):{' '}
          <strong style={{ color: (eng?.bottlenecksCount ?? 0) > 0 ? '#f08780' : '#79c994' }}>
            {eng?.bottlenecksCount ?? 0}
          </strong>
        </span>
        <span>
          Skew (&lt;55°):{' '}
          <strong style={{ color: (eng?.skewIntersections ?? 0) > 0 ? '#f59e0b' : '#79c994' }}>
            {eng?.skewIntersections ?? 0}
          </strong>
        </span>
      </div>

      {/* Demand Stress Test */}
      <div className="mb-3 pt-2.5 border-t" style={{ borderColor: 'rgba(244,241,234,0.12)' }}>
        <div className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--hud-muted)' }}>
          Peak Demand Stress Test
        </div>
        <div className="grid grid-cols-3 gap-1">
          {SCENARIOS.map((sc) => {
            const active = activeScenario === sc.value;
            return (
              <button
                key={sc.value}
                type="button"
                onClick={() => onSetDemandMultiplier(sc.value)}
                className="flex flex-col items-center py-1.5 rounded-lg cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? '#e09f3e' : 'rgba(244,241,234,0.06)',
                  color: active ? '#141c26' : '#f4f1ea',
                  border: `1px solid ${active ? '#e09f3e' : 'rgba(244,241,234,0.1)'}`,
                }}
              >
                <span className="font-mono-num text-xs font-bold leading-tight">{sc.label}</span>
                <span className="text-[9px] opacity-85">{sc.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Before / After Road Impact Study */}
      <div className="mb-3 pt-2.5 border-t" style={{ borderColor: 'rgba(244,241,234,0.12)' }}>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--hud-muted)' }}>
            Before / After Study
          </span>
          {baseline && (
            <span className="text-[9px] font-mono-num" style={{ color: 'var(--hud-muted)' }}>
              {baseline.capturedAtLabel}
            </span>
          )}
        </div>

        <div className="flex gap-1.5 mb-2">
          <button
            type="button"
            onClick={onCaptureBaseline}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: '#e09f3e', color: '#141c26' }}
          >
            <Camera className="w-3.5 h-3.5" />
            {baseline ? 'Recapture' : 'Capture Baseline'}
          </button>
          {baseline && (
            <button
              type="button"
              onClick={onRevertBaseline}
              aria-label="Revert to baseline snapshot"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:bg-white/10"
              style={{ border: '1px solid rgba(244,241,234,0.18)', color: '#f4f1ea' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revert
            </button>
          )}
        </div>

        {!baseline && (
          <p className="text-[11px] leading-snug" style={{ color: 'var(--hud-muted)' }}>
            Snapshot the network before drawing a road, toggling one-way streets, or placing a roundabout to measure real delay and safety deltas.
          </p>
        )}

        {baseline && impact && (
          <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.05)', border: '1px solid rgba(244,241,234,0.1)' }}>
            {/* Verdict badge */}
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold">
                {impact.verdict === 'improved' && <TrendingDown className="w-3.5 h-3.5" style={{ color: '#79c994' }} />}
                {impact.verdict === 'degraded' && <TrendingUp className="w-3.5 h-3.5" style={{ color: '#f08780' }} />}
                {impact.verdict === 'neutral' && <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--hud-muted)' }} />}
                <span
                  style={{
                    color:
                      impact.verdict === 'improved'
                        ? '#79c994'
                        : impact.verdict === 'degraded'
                          ? '#f08780'
                          : '#f4f1ea',
                  }}
                >
                  {impact.braessWarning ? "Braess's Paradox" : impact.verdict === 'improved' ? 'Improved' : impact.verdict === 'degraded' ? 'Degraded' : 'Neutral'}
                </span>
              </div>
              <span className="font-mono-num text-[10px]">
                LOS {baseline.networkLos} →{' '}
                <strong style={{ color: LOS_COLORS[netLos] }}>{netLos}</strong>
              </span>
            </div>

            {impact.braessWarning && (
              <div
                className="flex items-start gap-1.5 text-[10px] rounded p-1.5 mb-1.5"
                style={{ background: 'rgba(239,68,68,0.18)', color: '#fca5a5' }}
              >
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                <span>{impact.summary}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] font-mono-num">
              {[
                { label: 'Δ Delay', ...fmtDelta(impact.deltaDelaySec, 's') },
                { label: 'Δ VHT', ...fmtDelta(impact.deltaVht, 'h') },
                { label: 'Δ VKT', ...fmtDelta(impact.deltaVkt, 'km', true) },
                { label: 'Δ CO₂', ...fmtDelta(impact.deltaCo2Kg, 'kg') },
                { label: 'Δ Conflicts', ...fmtDelta(impact.deltaConflicts, '') },
                { label: 'Δ Bottl.', ...fmtDelta(impact.deltaBottlenecks, '') },
              ].map((d) => (
                <div key={d.label} className="flex items-center justify-between">
                  <span style={{ color: 'var(--hud-muted)' }}>{d.label}</span>
                  <span style={{ color: d.color }}>{d.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Top Bottlenecks */}
      <div className="pt-2.5 border-t" style={{ borderColor: 'rgba(244,241,234,0.12)' }}>
        <div className="text-[10px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--hud-muted)' }}>
          Critical Corridors & Junctions
        </div>
        {topBottlenecks.length === 0 ? (
          <p className="text-[11px]" style={{ color: 'var(--hud-muted)' }}>
            No active traffic assigned yet.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {topBottlenecks.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => onFocusItem(item.sel, item.x, item.z)}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left cursor-pointer hover:bg-white/10 transition-colors"
                style={{ background: 'rgba(244,241,234,0.04)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-bold font-mono-num shrink-0"
                    style={{ backgroundColor: LOS_COLORS[item.los], color: '#0f172a' }}
                  >
                    {item.los}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold truncate capitalize">{item.label}</div>
                    <div className="text-[9px] font-mono-num truncate" style={{ color: 'var(--hud-muted)' }}>
                      {item.detail}
                    </div>
                  </div>
                </div>
                <LocateFixed className="w-3.5 h-3.5 shrink-0 opacity-65" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
