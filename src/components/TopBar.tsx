import {
  FastForward,
  Gauge,
  Moon,
  Pause,
  Play,
  Sun,
  Volume2,
  VolumeX,
  Wallet,
  Building2,
  SlidersHorizontal,
} from 'lucide-react';
import type { CityState, SimSpeed } from '../city/types';

interface TopBarProps {
  state: CityState;
  simSpeed: SimSpeed;
  onSetSpeed: (speed: SimSpeed) => void;
  onToggleNight: () => void;
  onToggleMute: () => void;
  onToggleBudget: () => void;
  onToggleCityPanel: () => void;
  onToggleEngPanel: () => void;
  onOpenPause: () => void;
  budgetOpen: boolean;
  cityPanelOpen: boolean;
  engPanelOpen: boolean;
}

export function TopBar({
  state,
  simSpeed,
  onSetSpeed,
  onToggleNight,
  onToggleMute,
  onToggleBudget,
  onToggleCityPanel,
  onToggleEngPanel,
  onOpenPause,
  budgetOpen,
  cityPanelOpen,
  engPanelOpen,
}: TopBarProps) {
  const { metrics, progression, treasury } = state;
  const net = metrics.economy.netBalance;
  const demandBar = (val: number, color: string, label: string, reason: string) => {
    const pct = Math.max(8, Math.min(100, Math.round((val + 100) / 2)));
    return (
      <div className="flex flex-col items-center gap-0.5" title={`${label}: ${val} — ${reason}`}>
        <div className="w-2.5 h-5 rounded-xs overflow-hidden flex items-end" style={{ background: 'rgba(244,241,234,0.14)' }}>
          <div style={{ width: '100%', height: `${pct}%`, background: color }} />
        </div>
        <span className="text-[9px] font-semibold leading-none" style={{ color: 'rgba(244,241,234,0.78)' }}>
          {label}
        </span>
      </div>
    );
  };

  return (
    <div
      className="fixed top-3 left-1/2 -translate-x-1/2 z-20 flex items-center justify-between gap-1.5 sm:gap-2 md:gap-3 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl pointer-events-auto max-w-[97vw] overflow-x-auto dock-scroll"
      style={{
        backgroundColor: 'var(--hud-bg)',
        border: '1px solid var(--hud-border)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
      }}
    >
      {/* City Name & Stage */}
      <button
        type="button"
        onClick={onToggleCityPanel}
        aria-label="Open city overview and expansion"
        className="flex items-center gap-2 pr-2 md:pr-3 border-r cursor-pointer shrink-0 whitespace-nowrap"
        style={{ borderColor: 'rgba(244,241,234,0.14)' }}
      >
        <Building2 className="w-4 h-4 shrink-0" style={{ color: '#e09f3e' }} />
        <div className="text-left leading-tight">
          <div className="text-xs md:text-sm font-semibold font-display" style={{ color: '#f4f1ea' }}>
            {state.cityName}
          </div>
          <div className="text-[10px] hidden sm:block" style={{ color: 'var(--hud-muted)' }}>
            {progression.stageName} · Day {state.simulationDay}
          </div>
        </div>
      </button>

      {/* Treasury & Net Balance */}
      <button
        type="button"
        onClick={onToggleBudget}
        aria-label="Open budget and tax controls"
        className="flex items-center gap-2 px-2 py-1 rounded-lg cursor-pointer shrink-0 whitespace-nowrap transition-colors hover:bg-white/10"
        style={{ background: budgetOpen ? 'rgba(224,159,62,0.18)' : 'transparent' }}
      >
        <Wallet className="w-3.5 h-3.5 shrink-0" style={{ color: treasury < 0 ? '#e06c65' : '#e09f3e' }} />
        <div className="text-left leading-tight">
          <div
            className="font-mono-num text-xs md:text-sm font-semibold"
            style={{ color: treasury < 0 ? '#f08780' : '#f4f1ea' }}
            data-testid="treasury-value"
          >
            ${treasury.toLocaleString()}
          </div>
          <div
            className="font-mono-num text-[10px]"
            style={{ color: net >= 0 ? '#79c994' : '#f08780' }}
          >
            {net >= 0 ? '+' : ''}
            ${net}/day
          </div>
        </div>
      </button>

      {/* Population & Happiness */}
      <div
        className="flex items-center gap-3 pl-2 pr-2 md:pr-3 border-l border-r shrink-0 whitespace-nowrap"
        style={{ borderColor: 'rgba(244,241,234,0.14)' }}
      >
        <div className="text-left leading-tight">
          <div className="font-mono-num text-xs md:text-sm font-semibold" data-testid="population-value">
            {metrics.population}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>
            Pop
          </div>
        </div>
        <div className="text-left leading-tight hidden sm:block">
          <div className="font-mono-num text-xs md:text-sm font-semibold">
            {metrics.happiness}%
          </div>
          <div className="text-[10px]" style={{ color: 'var(--hud-muted)' }}>
            Happy
          </div>
        </div>
      </div>

      {/* R/C/I Demand Mini Bars */}
      <div className="flex items-end gap-1.5 px-1 shrink-0" aria-label="Zone demand">
        {demandBar(metrics.demand.residential, '#4ea86d', 'R', metrics.demand.reasons.residential)}
        {demandBar(metrics.demand.commercial, '#4b86b4', 'C', metrics.demand.reasons.commercial)}
        {demandBar(metrics.demand.industrial, '#d49a3a', 'I', metrics.demand.reasons.industrial)}
      </div>

      {/* Simulation Speed */}
      <div
        className="flex items-center gap-0.5 pl-2 border-l shrink-0"
        style={{ borderColor: 'rgba(244,241,234,0.14)' }}
      >
        <button
          type="button"
          aria-label="Pause simulation"
          onClick={(e) => {
            onSetSpeed(0);
            e.currentTarget.blur();
          }}
          className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
          style={{
            background: simSpeed === 0 ? '#e09f3e' : 'transparent',
            color: simSpeed === 0 ? '#141c26' : '#f4f1ea',
          }}
        >
          <Pause className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="Normal simulation speed"
          onClick={(e) => {
            onSetSpeed(1);
            e.currentTarget.blur();
          }}
          className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer"
          style={{
            background: simSpeed === 1 ? '#e09f3e' : 'transparent',
            color: simSpeed === 1 ? '#141c26' : '#f4f1ea',
          }}
        >
          <Play className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="Fast simulation speed"
          onClick={(e) => {
            onSetSpeed(simSpeed === 3 ? 2 : 3);
            e.currentTarget.blur();
          }}
          className="h-7 px-1.5 rounded-md flex items-center justify-center gap-0.5 cursor-pointer text-[10px] font-mono-num font-semibold"
          style={{
            background: simSpeed >= 2 ? '#e09f3e' : 'transparent',
            color: simSpeed >= 2 ? '#141c26' : '#f4f1ea',
          }}
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>{simSpeed >= 2 ? `${simSpeed}x` : ''}</span>
        </button>
      </div>

      {/* Utility Icon Buttons */}
      <div className="flex items-center gap-0.5 sm:gap-1 pl-1 border-l shrink-0" style={{ borderColor: 'rgba(244,241,234,0.14)' }}>
        <button
          type="button"
          aria-label="Open civil engineering lab"
          title="Engineering Lab"
          onClick={(e) => {
            onToggleEngPanel();
            e.currentTarget.blur();
          }}
          className="h-7 sm:h-8 px-1.5 sm:px-2 rounded-md flex items-center gap-1 cursor-pointer hover:bg-white/10 text-[11px] font-semibold whitespace-nowrap"
          style={{
            color: engPanelOpen ? '#141c26' : '#e09f3e',
            background: engPanelOpen ? '#e09f3e' : 'rgba(224,159,62,0.12)',
            border: '1px solid rgba(224,159,62,0.45)',
          }}
        >
          <Gauge className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden md:inline">Eng</span>
        </button>
        <button
          type="button"
          aria-label={state.settings.nightMode ? 'Switch to daylight' : 'Switch to night mode'}
          onClick={(e) => {
            onToggleNight();
            e.currentTarget.blur();
          }}
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center cursor-pointer hover:bg-white/10"
          style={{ color: '#f4f1ea' }}
        >
          {state.settings.nightMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
        <button
          type="button"
          aria-label={state.settings.muted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            onToggleMute();
            e.currentTarget.blur();
          }}
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center cursor-pointer hover:bg-white/10"
          style={{ color: '#f4f1ea' }}
        >
          {state.settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          aria-label="Open city expansion and save menu"
          onClick={(e) => {
            onToggleCityPanel();
            e.currentTarget.blur();
          }}
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center cursor-pointer hover:bg-white/10"
          style={{
            color: cityPanelOpen ? '#e09f3e' : '#f4f1ea',
            background: cityPanelOpen ? 'rgba(224,159,62,0.15)' : 'transparent',
          }}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Pause menu"
          onClick={(e) => {
            onOpenPause();
            e.currentTarget.blur();
          }}
          className="h-8 px-2.5 rounded-md text-xs font-medium cursor-pointer hover:bg-white/10 whitespace-nowrap"
          style={{ color: '#f4f1ea', border: '1px solid rgba(244,241,234,0.16)' }}
        >
          Menu
        </button>
      </div>
    </div>
  );
}
