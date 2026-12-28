import { useState } from 'react';
import { Lock, LockOpen, Save, RotateCcw, X } from 'lucide-react';
import { MILESTONES } from '../city/catalog';
import type { CityState, District } from '../city/types';

interface CityPanelProps {
  state: CityState;
  saveStatus: string | null;
  onRenameCity: (name: string) => void;
  onUnlockTile: (tileId: string) => void;
  onAddDistrict: (name: string, kind: District['kind'], tileId: string) => void;
  onSave: () => void;
  onLoadStarter: () => void;
  onNewBlank: () => void;
  onClose: () => void;
}

export function CityPanel({
  state,
  saveStatus,
  onRenameCity,
  onUnlockTile,
  onAddDistrict,
  onSave,
  onLoadStarter,
  onNewBlank,
  onClose,
}: CityPanelProps) {
  const [nameDraft, setNameDraft] = useState(state.cityName);
  const [distName, setDistName] = useState('');
  const [distKind, setDistKind] = useState<District['kind']>('Residential');

  const discount = state.progression.stage >= 3 ? 0.85 : 1;

  return (
    <div
      className="fixed top-16 left-1/2 -translate-x-1/2 md:left-auto md:right-4 md:translate-x-0 z-30 w-[min(370px,92vw)] max-h-[74vh] overflow-y-auto rounded-2xl p-5 pointer-events-auto"
      style={{
        backgroundColor: 'var(--hud-bg-solid)',
        border: '1px solid var(--hud-border)',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
      }}
    >
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-bold font-display">City & Expansion</h2>
        <button
          type="button"
          aria-label="Close city panel"
          onClick={onClose}
          className="w-7 h-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* City Name */}
      <form
        className="flex gap-2 mb-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (nameDraft.trim()) onRenameCity(nameDraft.trim().slice(0, 28));
        }}
      >
        <input
          type="text"
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          aria-label="City name"
          className="flex-1 px-3 py-1.5 rounded-lg text-xs"
          style={{
            background: 'rgba(244,241,234,0.08)',
            border: '1px solid var(--hud-border)',
            color: '#f4f1ea',
          }}
        />
        <button
          type="submit"
          className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: '#e09f3e', color: '#141c26' }}
        >
          Rename
        </button>
      </form>

      {/* Milestones */}
      <div className="mb-4 pb-3 border-b" style={{ borderColor: 'rgba(244,241,234,0.1)' }}>
        <div className="text-xs font-semibold mb-2">Milestones</div>
        <div className="space-y-1.5">
          {MILESTONES.slice(0, 4).map((m) => {
            const reached = state.progression.stage >= m.stage;
            return (
              <div
                key={m.stage}
                className="flex items-center justify-between text-[11px] rounded-md px-2 py-1"
                style={{
                  background: reached ? 'rgba(78,168,109,0.14)' : 'rgba(244,241,234,0.04)',
                  color: reached ? '#a4dbb5' : 'var(--hud-muted)',
                }}
              >
                <span>Stage {m.stage}: {m.name}</span>
                <span className="font-mono-num">{m.popRequired} pop</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Map Tiles (3x3 grid) */}
      <div className="mb-4 pb-3 border-b" style={{ borderColor: 'rgba(244,241,234,0.1)' }}>
        <div className="flex items-center justify-between text-xs font-semibold mb-2">
          <span>Map Tiles</span>
          <span className="font-mono-num text-[10px]" style={{ color: 'var(--hud-muted)' }}>
            {state.tiles.filter((t) => t.unlocked).length} / {state.tiles.length} owned
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {state.tiles.map((tile) => {
            const price = Math.round(tile.price * discount);
            return (
              <button
                key={tile.id}
                type="button"
                disabled={tile.unlocked || state.treasury < price}
                onClick={() => onUnlockTile(tile.id)}
                className="p-2 rounded-lg text-left text-[10px] cursor-pointer disabled:cursor-default"
                style={{
                  background: tile.unlocked ? 'rgba(78,168,109,0.16)' : 'rgba(244,241,234,0.06)',
                  border: `1px solid ${tile.unlocked ? 'rgba(78,168,109,0.4)' : 'rgba(244,241,234,0.12)'}`,
                  opacity: !tile.unlocked && state.treasury < price ? 0.5 : 1,
                }}
              >
                <div className="flex items-center justify-between mb-0.5">
                  <span className="font-semibold truncate pr-1">{tile.name.split(' ')[0]}</span>
                  {tile.unlocked ? <LockOpen className="w-3 h-3 shrink-0" style={{ color: '#79c994' }} /> : <Lock className="w-3 h-3 shrink-0" />}
                </div>
                <div className="font-mono-num" style={{ color: 'var(--hud-muted)' }}>
                  {tile.unlocked ? 'Owned' : `$${price.toLocaleString()}`}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Districts */}
      <div className="mb-4 pb-3 border-b" style={{ borderColor: 'rgba(244,241,234,0.1)' }}>
        <div className="text-xs font-semibold mb-2">Districts</div>
        <div className="space-y-1 mb-2">
          {state.districts.map((d) => (
            <div key={d.id} className="flex justify-between text-[11px] px-2 py-1 rounded bg-white/5">
              <span>{d.name}</span>
              <span style={{ color: 'var(--hud-muted)' }}>{d.kind}</span>
            </div>
          ))}
        </div>
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!distName.trim()) return;
            onAddDistrict(distName.trim(), distKind, 'tile_1_1');
            setDistName('');
          }}
        >
          <input
            type="text"
            placeholder="New district"
            value={distName}
            onChange={(e) => setDistName(e.target.value)}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs"
            style={{ background: 'rgba(244,241,234,0.08)', border: '1px solid var(--hud-border)', color: '#f4f1ea' }}
          />
          <select
            value={distKind}
            onChange={(e) => setDistKind(e.target.value as District['kind'])}
            aria-label="District type"
            className="px-2 py-1.5 rounded-lg text-[11px]"
            style={{ background: '#1c2633', border: '1px solid var(--hud-border)', color: '#f4f1ea' }}
          >
            <option value="Residential">Res</option>
            <option value="Commercial">Com</option>
            <option value="Industrial">Ind</option>
            <option value="Downtown">Downtown</option>
            <option value="Park">Park</option>
          </select>
          <button
            type="submit"
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: '#e09f3e', color: '#141c26' }}
          >
            Add
          </button>
        </form>
      </div>

      {/* Save & Reset */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px]">
          <span style={{ color: 'var(--hud-muted)' }}>Local Save</span>
          <span style={{ color: '#a4dbb5' }}>
            {saveStatus || (state.lastSavedAt ? 'Saved' : 'Not saved yet')}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onSave}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: '#e09f3e', color: '#141c26' }}
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            onClick={onLoadStarter}
            className="flex items-center justify-center gap-1 px-3 py-2 rounded-lg text-xs cursor-pointer hover:bg-white/10"
            style={{ border: '1px solid var(--hud-border)', color: '#f4f1ea' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Starter
          </button>
          <button
            type="button"
            onClick={onNewBlank}
            className="px-3 py-2 rounded-lg text-xs cursor-pointer hover:bg-white/10"
            style={{ border: '1px solid var(--hud-border)', color: '#f4f1ea' }}
          >
            Blank
          </button>
        </div>
      </div>
    </div>
  );
}
