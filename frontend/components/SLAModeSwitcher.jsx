import React, { useState } from 'react';

/**
 * SLAModeSwitcher - Modular plug-and-play React component for EcoRoute
 * Integrates directly into existing control bars without breaking existing state.
 *
 * @param {Object} props
 * @param {string} props.mode - Current mode: 'eco' | 'express' (defaults to 'eco')
 * @param {Function} props.onModeChange - Callback invoked when mode changes: (newMode, maxDelayMins) => void
 * @param {boolean} [props.showSlaCap] - Optional: whether to display max delay SLA cap input
 */
export default function SLAModeSwitcher({ mode = 'eco', onModeChange, showSlaCap = false }) {
  const [currentMode, setCurrentMode] = useState(mode);
  const [maxDelayMins, setMaxDelayMins] = useState(2);

  const handleModeSwitch = (newMode) => {
    setCurrentMode(newMode);
    if (onModeChange) {
      onModeChange(newMode, newMode === 'express' && showSlaCap ? maxDelayMins : null);
    }
  };

  const handleDelayChange = (e) => {
    const val = parseFloat(e.target.value) || 0;
    setMaxDelayMins(val);
    if (currentMode === 'express' && onModeChange) {
      onModeChange('express', val);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Non-intrusive mode switcher pill inside control bar */}
      <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-300 dark:border-slate-700 shadow-sm">
        <button
          type="button"
          onClick={() => handleModeSwitch('eco')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
            currentMode === 'eco'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-transparent'
          }`}
        >
          <span>🌱</span> Eco-Saver
        </button>

        <button
          type="button"
          onClick={() => handleModeSwitch('express')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
            currentMode === 'express'
              ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-400/40'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-transparent'
          }`}
        >
          <span>🚨</span> Express / Urgent
        </button>
      </div>

      {/* Optional Smart SLA Buffer Input when in Express mode */}
      {showSlaCap && currentMode === 'express' && (
        <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-2.5 py-1.5 rounded-lg">
          <span>⏱ Max SLA Delay:</span>
          <input
            type="number"
            min="0"
            max="15"
            step="0.5"
            value={maxDelayMins}
            onChange={handleDelayChange}
            className="w-14 px-1.5 py-0.5 text-xs bg-white dark:bg-slate-900 border border-amber-300 rounded font-mono font-bold text-center"
          />
          <span>mins vs fastest</span>
        </div>
      )}

      {/* Compact Status Banner (Only visible when Express SLA is active) */}
      {currentMode === 'express' && (
        <div className="flex items-center justify-between gap-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 px-3.5 py-2 rounded-xl text-xs shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-base animate-pulse">⚡</span>
            <span>
              <strong>Express SLA Mode Active:</strong> Prioritizing fastest arrival over fuel savings (CO₂ still logged).
            </span>
          </div>
          <span className="shrink-0 bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-bold px-2 py-0.5 rounded text-[10px] uppercase tracking-wide">
            Fastest ETA
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Helper utility to return Leaflet polyline styles based on SLA mode
 * Usage in Leaflet: <Polyline positions={coords} pathOptions={getRoutePolylineOptions(mode)} />
 */
export function getRoutePolylineOptions(mode = 'eco') {
  if (mode === 'express') {
    return {
      color: '#ea580c', // Urgent amber/orange accent
      weight: 5.5,
      dashArray: '8, 6', // Distinct urgent dashed style
      opacity: 0.95,
      lineCap: 'round',
      lineJoin: 'round'
    };
  }
  return {
    color: '#059669', // Eco green
    weight: 5,
    opacity: 0.95,
    lineCap: 'round',
    lineJoin: 'round'
  };
}
