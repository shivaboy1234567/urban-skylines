import type { CityState } from '../city/types';

interface PauseModalProps {
  state: CityState;
  onResume: () => void;
  onSave: () => void;
  onNewBlank: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  state,
  onResume,
  onSave,
  onNewBlank,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 15, 22, 0.68)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="w-full max-w-sm rounded-2xl p-6"
        style={{
          backgroundColor: 'var(--hud-bg-solid)',
          border: '1px solid var(--hud-border)',
          boxShadow: '0 18px 48px rgba(0, 0, 0, 0.45)',
        }}
      >
        <h2 id="pause-title" className="text-xl font-bold font-display mb-1" style={{ color: '#f4f1ea' }}>
          Paused
        </h2>
        <p className="text-xs mb-5" style={{ color: 'var(--hud-muted)' }}>
          {state.cityName} · {state.progression.stageName} · Day {state.simulationDay}
        </p>

        <div className="grid grid-cols-3 gap-2 mb-6">
          <div className="rounded-lg p-2.5 text-center" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="font-mono-num text-sm font-semibold">{state.metrics.population}</div>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Residents</div>
          </div>
          <div className="rounded-lg p-2.5 text-center" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="font-mono-num text-sm font-semibold">${state.treasury.toLocaleString()}</div>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Treasury</div>
          </div>
          <div className="rounded-lg p-2.5 text-center" style={{ background: 'rgba(244,241,234,0.06)' }}>
            <div className="font-mono-num text-sm font-semibold">{state.metrics.happiness}%</div>
            <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Happiness</div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-lg text-sm font-semibold cursor-pointer"
            style={{ backgroundColor: '#e09f3e', color: '#141c26' }}
          >
            Resume City
          </button>
          <button
            type="button"
            onClick={onSave}
            className="w-full py-2.5 rounded-lg text-sm font-medium cursor-pointer hover:bg-white/10"
            style={{ border: '1px solid var(--hud-border)', color: '#f4f1ea' }}
          >
            Save Progress
          </button>
          <button
            type="button"
            onClick={onNewBlank}
            className="w-full py-2.5 rounded-lg text-sm font-medium cursor-pointer hover:bg-white/10"
            style={{ border: '1px solid var(--hud-border)', color: '#f4f1ea' }}
          >
            Start New Blank Valley
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2 text-xs font-medium cursor-pointer hover:text-white"
            style={{ color: 'var(--hud-muted)' }}
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
