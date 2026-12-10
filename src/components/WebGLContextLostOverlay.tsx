/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Non-blocking WebGL context loss fallback notice.
 */

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface WebGLContextLostOverlayProps {
  visible: boolean;
}

export const WebGLContextLostOverlay: React.FC<WebGLContextLostOverlayProps> = ({ visible }) => {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05080f]/95 p-4">
      <div
        style={{
          clipPath:
            'polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 16px 100%, 0 calc(100% - 16px))'
        }}
        className="max-w-md w-full bg-[#0a121e] border border-amber-400/70 p-6 text-center space-y-4 shadow-2xl"
      >
        <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/50 text-[#FDCC0D] flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-heading font-bold text-white uppercase tracking-wider">
            Contexto Gráfico 3D Pausado
          </h2>
          <p className="text-xs font-mono-telemetry text-slate-300 leading-relaxed">
            El dispositivo liberó temporalmente la memoria WebGL. Tu progreso de anillos sigue guardado.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#FDCC0D] text-black font-heading font-bold text-xs hover:brightness-110 active:scale-95"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Recargar Escena 3D</span>
        </button>
      </div>
    </div>
  );
};
