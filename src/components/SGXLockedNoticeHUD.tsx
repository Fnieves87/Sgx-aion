/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Tactical Locked-Content Notification (Glass HUD)
 * Appears briefly when entering SGX.Spark or SGX.Showcase in App Mode (!isAdmin)
 * before reaching the full 50-ring zone unlock threshold.
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { soundEngine } from '../services/sound-effects';

interface SGXLockedNoticeHUDProps {
  isAdmin: boolean;
  totalRings: number;
  requiredFullRings?: number;
  onRetryRoute: () => void;
}

export const SGXLockedNoticeHUD: React.FC<SGXLockedNoticeHUDProps> = ({
  isAdmin,
  totalRings,
  requiredFullRings = 50,
  onRetryRoute
}) => {
  const [visible, setVisible] = useState<boolean>(false);

  useEffect(() => {
    if (!isAdmin && totalRings < requiredFullRings) {
      setVisible(true);
      const timer = window.setTimeout(() => {
        setVisible(false);
      }, 5000);
      return () => window.clearTimeout(timer);
    } else {
      setVisible(false);
    }
  }, [isAdmin, totalRings, requiredFullRings]);

  if (!visible || isAdmin || totalRings >= requiredFullRings) return null;

  return (
    <div
      className="fixed top-22 md:top-14 right-3 sm:right-4 z-40"
      style={{
        pointerEvents: 'none',
        width: 'clamp(220px, 28vw, 300px)',
        maxWidth: 'calc(100vw - 1.5rem)'
      }}
    >
      <div
        style={{
          pointerEvents: 'none',
          clipPath: 'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 12px 100%, 0 calc(100% - 12px))'
        }}
        className="bg-[#05080f]/95 border border-[#FDCC0D]/65 shadow-[0_0_20px_rgba(253,204,13,0.18)] p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[#FDCC0D] min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span
              className="text-[10px] font-bold tracking-wider uppercase truncate whitespace-nowrap"
              style={{ fontFamily: "'Orbitron', sans-serif" }}
            >
              PROGRESO
            </span>
          </div>
          <span className="text-[10px] font-mono-telemetry text-[#00FFFF] font-bold whitespace-nowrap tabular-nums">
            {totalRings}/{requiredFullRings} ANILLOS
          </span>
        </div>

        <p className="text-[11px] text-slate-200 leading-snug font-sans">
          Recolecta anillos globales en las rutas espaciales y el Vórtice Amarillo para desbloquear todo el sector ({requiredFullRings} anillos).
        </p>

        <div className="flex items-center justify-end pt-0.5">
          <button
            type="button"
            style={{ pointerEvents: 'auto' }}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playDragonRoar();
              setVisible(false);
              onRetryRoute();
            }}
            className="sgx-hud-btn pointer-events-auto inline-flex items-center gap-1.5 rounded-lg bg-[#FDCC0D]/20 hover:bg-[#FDCC0D]/30 border border-[#FDCC0D]/70 text-[#FDCC0D] font-mono-telemetry font-bold transition-transform active:scale-95"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>Volar Ruta</span>
          </button>
        </div>
      </div>
    </div>
  );
};
