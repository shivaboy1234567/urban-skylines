import { X } from 'lucide-react';
import type { CityState, TaxRates } from '../city/types';

interface BudgetPanelProps {
  state: CityState;
  onSetTax: (patch: Partial<TaxRates>) => void;
  onClose: () => void;
}

export function BudgetPanel({ state, onSetTax, onClose }: BudgetPanelProps) {
  const { economy, utilities, demand } = state.metrics;

  const meterRow = (label: string, supply: number, need: number, color: string) => {
    const pct = need === 0 ? 100 : Math.min(100, Math.round((supply / Math.max(1, need)) * 100));
    const ok = supply >= need;
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px]">
          <span style={{ color: 'var(--hud-muted)' }}>{label}</span>
          <span className="font-mono-num" style={{ color: ok ? '#f4f1ea' : '#f08780' }}>
            {supply} / {need}
          </span>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(244,241,234,0.12)' }}>
          <div style={{ width: `${pct}%`, height: '100%', backgroundColor: ok ? color : '#c94a42' }} />
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed top-16 left-1/2 -translate-x-1/2 md:left-auto md:right-4 md:translate-x-0 z-30 w-[min(360px,92vw)] max-h-[72vh] overflow-y-auto rounded-2xl p-5 pointer-events-auto"
      style={{
        backgroundColor: 'var(--hud-bg-solid)',
        border: '1px solid var(--hud-border)',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
      }}
    >
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-bold font-display">Budget & Systems</h2>
        <button
          type="button"
          aria-label="Close budget panel"
          onClick={onClose}
          className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Economy summary */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Income</div>
          <div className="font-mono-num text-sm font-semibold" style={{ color: '#79c994' }}>
            +${economy.totalIncome}
          </div>
        </div>
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Expenses</div>
          <div className="font-mono-num text-sm font-semibold" style={{ color: '#f08780' }}>
            -${economy.totalExpenses}
          </div>
        </div>
        <div className="rounded-lg p-2" style={{ background: 'rgba(244,241,234,0.06)' }}>
          <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>Net/Day</div>
          <div
            className="font-mono-num text-sm font-semibold"
            style={{ color: economy.netBalance >= 0 ? '#79c994' : '#f08780' }}
          >
            {economy.netBalance >= 0 ? '+' : ''}${economy.netBalance}
          </div>
        </div>
      </div>

      {economy.suggestion && (
        <p className="text-xs rounded-lg p-2.5 mb-4" style={{ background: 'rgba(224,159,62,0.14)', color: '#f4d38d' }}>
          {economy.suggestion}
        </p>
      )}

      {/* Breakdown lines */}
      <div className="text-xs space-y-1.5 pb-3 mb-4 border-b" style={{ borderColor: 'rgba(244,241,234,0.1)' }}>
        <div className="flex justify-between">
          <span style={{ color: 'var(--hud-muted)' }}>Residential / Commercial / Industrial Tax</span>
          <span className="font-mono-num">
            ${economy.incomeResidential} / ${economy.incomeCommercial} / ${economy.incomeIndustrial}
          </span>
        </div>
        <div className="flex justify-between">
          <span style={{ color: 'var(--hud-muted)' }}>Roads · Utilities · Services</span>
          <span className="font-mono-num">
            -${economy.expenseRoads} / -${economy.expenseUtilities} / -${economy.expenseServices}
          </span>
        </div>
      </div>

      {/* Tax Sliders */}
      <div className="space-y-3 mb-5">
        <div className="text-xs font-semibold">Tax Rates (5% – 18%)</div>
        {(
          [
            ['residential', 'Residential', '#4ea86d'],
            ['commercial', 'Commercial', '#4b86b4'],
            ['industrial', 'Industrial', '#d49a3a'],
          ] as const
        ).map(([key, label, color]) => (
          <label key={key} className="block">
            <div className="flex justify-between text-xs mb-1">
              <span style={{ color }}>{label}</span>
              <span className="font-mono-num font-semibold">{state.taxes[key]}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={18}
              value={state.taxes[key]}
              onChange={(e) => onSetTax({ [key]: Number(e.target.value) })}
              className="city-slider w-full"
            />
            <div className="text-[10px] mt-0.5" style={{ color: 'var(--hud-muted)' }}>
              {demand.reasons[key]}
            </div>
          </label>
        ))}
      </div>

      {/* Utilities */}
      <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'rgba(244,241,234,0.1)' }}>
        <div className="text-xs font-semibold">Utility Capacity</div>
        {meterRow('Electricity (MW)', utilities.powerSupply, utilities.powerDemand, '#e8b949')}
        {meterRow('Water (kL)', utilities.waterSupply, utilities.waterDemand, '#4b9ac4')}
        {meterRow('Sewage Treatment', utilities.sewageSupply, utilities.sewageDemand, '#7d9e6b')}
        {meterRow('Waste Processing', utilities.wasteSupply, utilities.wasteDemand, '#7d9e6b')}
      </div>

      {/* Workforce & Traffic */}
      <div className="mt-4 pt-3 border-t grid grid-cols-2 gap-2 text-[11px]" style={{ borderColor: 'rgba(244,241,234,0.1)' }}>
        <div className="flex justify-between">
          <span style={{ color: 'var(--hud-muted)' }}>Jobs</span>
          <span className="font-mono-num">{state.metrics.employedWorkers}/{state.metrics.totalJobs}</span>
        </div>
        <div className="flex justify-between">
          <span style={{ color: 'var(--hud-muted)' }}>Traffic Flow</span>
          <span className="font-mono-num">{state.metrics.avgTrafficFlow}%</span>
        </div>
        <div className="flex justify-between">
          <span style={{ color: 'var(--hud-muted)' }}>Health / Fire</span>
          <span className="font-mono-num">{state.metrics.healthCoverage}% / {state.metrics.fireCoverage}%</span>
        </div>
        <div className="flex justify-between">
          <span style={{ color: 'var(--hud-muted)' }}>Police / School</span>
          <span className="font-mono-num">{state.metrics.policeCoverage}% / {state.metrics.educationCoverage}%</span>
        </div>
      </div>
    </div>
  );
}
