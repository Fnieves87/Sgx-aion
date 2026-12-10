/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * TouchFlightControls
 * Controles táctiles para móvil y tablet (pointer: coarse / <= 1024px):
 * - D-Pad compacto y semitransparente abajo a la izquierda (Arriba=W, Izquierda=A, Derecha=D, Abajo=S)
 * - Soporte multi-touch (PointerEvent) para no bloquear mirar o disparar con la otra mano
 * - Botones táctiles de acción abajo a la derecha sin bloquear raycasts ni seleccionar texto
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  RotateCw,
  Zap
} from 'lucide-react';

export interface VirtualFlightInput {
  w: boolean;
  s: boolean;
  a: boolean;
  d: boolean;
  up: boolean;
  down: boolean;
  boost: boolean;
  joyX: number;
  joyY: number;
}

export function createEmptyVirtualFlightInput(): VirtualFlightInput {
  return {
    w: false,
    s: false,
    a: false,
    d: false,
    up: false,
    down: false,
    boost: false,
    joyX: 0,
    joyY: 0
  };
}

export type TouchFlightMode = 'corridor' | 'space' | 'planet' | 'nexus' | 'boss';

type DPadDirection = 'w' | 's' | 'a' | 'd';

interface TouchFlightControlsProps {
  inputRef: React.MutableRefObject<VirtualFlightInput>;
  mode: TouchFlightMode;
  onBoostChange?: (active: boolean) => void;
  onBarrelRoll?: () => void;
  onFire?: () => void;
  bottomOffsetClass?: string;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const isCoarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const isTouchViewport =
    (navigator.maxTouchPoints > 0 || 'ontouchstart' in window) && window.innerWidth <= 1024;
  return isCoarsePointer || isTouchViewport;
}

export const TouchFlightControls: React.FC<TouchFlightControlsProps> = ({
  inputRef,
  mode,
  onBoostChange,
  onBarrelRoll,
  onFire
}) => {
  const [isTouchEnv, setIsTouchEnv] = useState<boolean>(detectTouchDevice);
  const [pressedDirs, setPressedDirs] = useState<{ w: boolean; s: boolean; a: boolean; d: boolean }>({
    w: false,
    s: false,
    a: false,
    d: false
  });

  const activePointersRef = useRef<Map<number, DPadDirection>>(new Map());
  const wBtnRef = useRef<HTMLButtonElement>(null);
  const sBtnRef = useRef<HTMLButtonElement>(null);
  const aBtnRef = useRef<HTMLButtonElement>(null);
  const dBtnRef = useRef<HTMLButtonElement>(null);

  const syncDirectionFlags = useCallback(() => {
    let w = false;
    let s = false;
    let a = false;
    let d = false;
    activePointersRef.current.forEach((dir) => {
      if (dir === 'w') w = true;
      else if (dir === 's') s = true;
      else if (dir === 'a') a = true;
      else if (dir === 'd') d = true;
    });

    inputRef.current.w = w;
    inputRef.current.s = s;
    inputRef.current.a = a;
    inputRef.current.d = d;
    inputRef.current.joyX = (d ? 1 : 0) - (a ? 1 : 0);
    inputRef.current.joyY = (w ? 1 : 0) - (s ? 1 : 0);

    setPressedDirs((prev) =>
      prev.w === w && prev.s === s && prev.a === a && prev.d === d
        ? prev
        : { w, s, a, d }
    );
  }, [inputRef]);

  useEffect(() => {
    const refreshTouchEnv = () => setIsTouchEnv(detectTouchDevice());
    const onFirstTouch = () => setIsTouchEnv(true);
    const coarseQuery = window.matchMedia?.('(pointer: coarse)');

    window.addEventListener('touchstart', onFirstTouch, { once: true, passive: true });
    window.addEventListener('resize', refreshTouchEnv, { passive: true });
    coarseQuery?.addEventListener?.('change', refreshTouchEnv);

    const resetInputs = () => {
      activePointersRef.current.clear();
      inputRef.current.w = false;
      inputRef.current.s = false;
      inputRef.current.a = false;
      inputRef.current.d = false;
      inputRef.current.up = false;
      inputRef.current.down = false;
      inputRef.current.boost = false;
      inputRef.current.joyX = 0;
      inputRef.current.joyY = 0;
      setPressedDirs({ w: false, s: false, a: false, d: false });
      onBoostChange?.(false);
    };

    window.addEventListener('blur', resetInputs);
    return () => {
      window.removeEventListener('touchstart', onFirstTouch);
      window.removeEventListener('resize', refreshTouchEnv);
      coarseQuery?.removeEventListener?.('change', refreshTouchEnv);
      window.removeEventListener('blur', resetInputs);
      resetInputs();
    };
  }, [inputRef, onBoostChange]);

  if (!isTouchEnv) return null;

  const resolveDirectionFromPoint = (clientX: number, clientY: number): DPadDirection | null => {
    const candidates: Array<{ dir: DPadDirection; el: HTMLButtonElement | null }> = [
      { dir: 'w', el: wBtnRef.current },
      { dir: 's', el: sBtnRef.current },
      { dir: 'a', el: aBtnRef.current },
      { dir: 'd', el: dBtnRef.current }
    ];

    let nearestDir: DPadDirection | null = null;
    let nearestDistSq = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const { dir, el } = candidates[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return dir;
      }
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const distSq = (clientX - cx) * (clientX - cx) + (clientY - cy) * (clientY - cy);
      if (distSq < nearestDistSq) {
        nearestDistSq = distSq;
        nearestDir = dir;
      }
    }

    return nearestDir;
  };

  const holdFlag = (
    key: 'boost' | 'w' | 'up' | 'down',
    active: boolean,
    notifyBoost = false
  ) => {
    inputRef.current[key] = active;
    if (notifyBoost) {
      onBoostChange?.(active);
    }
  };

  const dpadBtnStyle: React.CSSProperties = {
    width: 'clamp(34px, 8.8vw, 42px)',
    height: 'clamp(34px, 8.8vw, 42px)',
    touchAction: 'none',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none'
  };

  const actionStyle: React.CSSProperties = {
    touchAction: 'none',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none'
  };

  const getDpadButtonClass = (active: boolean) =>
    `flex items-center justify-center rounded-lg border transition-transform ${
      active
        ? 'bg-[#00FFFF]/30 border-[#FDCC0D] text-[#FDCC0D] scale-95 shadow-[0_0_12px_rgba(253,204,13,0.45)]'
        : 'bg-[#081326]/75 border-[#00FFFF]/45 text-[#00FFFF] active:scale-95'
    }`;

  return (
    <div
      className="fixed inset-0 z-30 pointer-events-none select-none"
      style={{
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none'
      }}
      aria-label="Controles táctiles de vuelo"
    >
      {/* Bottom-Left Compact Semi-Transparent D-Pad (Up=W, Left=A, Right=D, Down=S) */}
      <div
        role="group"
        aria-label="D-Pad direccional de movimiento"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {}
          const dir = resolveDirectionFromPoint(e.clientX, e.clientY);
          if (dir) {
            activePointersRef.current.set(e.pointerId, dir);
            syncDirectionFlags();
          }
        }}
        onPointerMove={(e) => {
          if (!activePointersRef.current.has(e.pointerId)) return;
          e.preventDefault();
          e.stopPropagation();
          const dir = resolveDirectionFromPoint(e.clientX, e.clientY);
          if (dir && activePointersRef.current.get(e.pointerId) !== dir) {
            activePointersRef.current.set(e.pointerId, dir);
            syncDirectionFlags();
          }
        }}
        onPointerUp={(e) => {
          if (!activePointersRef.current.has(e.pointerId)) return;
          e.preventDefault();
          e.stopPropagation();
          activePointersRef.current.delete(e.pointerId);
          syncDirectionFlags();
        }}
        onPointerCancel={(e) => {
          if (!activePointersRef.current.has(e.pointerId)) return;
          activePointersRef.current.delete(e.pointerId);
          syncDirectionFlags();
        }}
        style={{
          pointerEvents: 'auto',
          bottom: 'clamp(12px, 2.5vw, 16px)',
          left: 'clamp(12px, 2.5vw, 16px)',
          padding: 'clamp(5px, 1vw, 7px)',
          gap: 'clamp(3px, 0.7vw, 5px)',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
          clipPath:
            'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
        }}
        className="fixed grid grid-cols-3 grid-rows-3 place-items-center bg-[#05080F]/68 backdrop-blur-md border border-[#00FFFF]/45 shadow-[0_0_20px_rgba(0,255,255,0.16)]"
      >
        <div aria-hidden="true" />
        <button
          ref={wBtnRef}
          type="button"
          tabIndex={-1}
          aria-label="Avanzar (W)"
          aria-pressed={pressedDirs.w}
          style={dpadBtnStyle}
          className={getDpadButtonClass(pressedDirs.w)}
        >
          <ArrowUp className="w-4 h-4 pointer-events-none" />
        </button>
        <div aria-hidden="true" />

        <button
          ref={aBtnRef}
          type="button"
          tabIndex={-1}
          aria-label="Girar izquierda (A)"
          aria-pressed={pressedDirs.a}
          style={dpadBtnStyle}
          className={getDpadButtonClass(pressedDirs.a)}
        >
          <ArrowLeft className="w-4 h-4 pointer-events-none" />
        </button>
        <div
          aria-hidden="true"
          className="w-2.5 h-2.5 rounded-full bg-[#00FFFF]/40 border border-[#FDCC0D]/60 pointer-events-none"
        />
        <button
          ref={dBtnRef}
          type="button"
          tabIndex={-1}
          aria-label="Girar derecha (D)"
          aria-pressed={pressedDirs.d}
          style={dpadBtnStyle}
          className={getDpadButtonClass(pressedDirs.d)}
        >
          <ArrowRight className="w-4 h-4 pointer-events-none" />
        </button>

        <div aria-hidden="true" />
        <button
          ref={sBtnRef}
          type="button"
          tabIndex={-1}
          aria-label="Frenar o retroceder (S)"
          aria-pressed={pressedDirs.s}
          style={dpadBtnStyle}
          className={getDpadButtonClass(pressedDirs.s)}
        >
          <ArrowDown className="w-4 h-4 pointer-events-none" />
        </button>
        <div aria-hidden="true" />
      </div>

      {/* Bottom-Right Tactical Action Cluster */}
      <div
        className="fixed flex items-end gap-2 pointer-events-auto"
        style={{
          bottom: 'clamp(12px, 2.5vw, 16px)',
          right: 'clamp(12px, 2.5vw, 16px)',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none'
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {mode === 'corridor' && (
          <>
            <button
              type="button"
              aria-label="Giro acrobático (Barrel Roll)"
              style={actionStyle}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onBarrelRoll?.();
              }}
              className="min-w-[50px] min-h-[48px] px-2.5 rounded-xl bg-[#081326]/82 active:bg-[#13294b] border border-[#00FFFF]/60 text-[#00FFFF] font-mono-telemetry text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 shadow-lg"
            >
              <RotateCw className="w-4 h-4 pointer-events-none" />
              <span>GIRO</span>
            </button>

            <button
              type="button"
              aria-label="Mantener para Hyper-Boost"
              style={actionStyle}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                holdFlag('boost', true, true);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                e.stopPropagation();
                holdFlag('boost', false, true);
              }}
              onPointerCancel={() => holdFlag('boost', false, true)}
              className="min-w-[56px] min-h-[54px] px-3 rounded-xl bg-[#1a1304]/85 active:bg-amber-500/40 border-2 border-[#FDCC0D]/80 text-[#FDCC0D] font-mono-telemetry text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 shadow-[0_0_16px_rgba(253,204,13,0.22)]"
            >
              <Zap className="w-4 h-4 pointer-events-none" />
              <span>TURBO</span>
            </button>
          </>
        )}

        {(mode === 'space' || mode === 'planet') && (
          <button
            type="button"
            aria-label="Acelerar dragón"
            style={actionStyle}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {}
              holdFlag('w', true);
              if (mode === 'planet') holdFlag('boost', true, true);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              e.stopPropagation();
              holdFlag('w', false);
              if (mode === 'planet') holdFlag('boost', false, true);
            }}
            onPointerCancel={() => {
              holdFlag('w', false);
              if (mode === 'planet') holdFlag('boost', false, true);
            }}
            className="min-w-[60px] min-h-[52px] px-3.5 rounded-xl bg-[#1a1304]/85 active:bg-amber-500/40 border-2 border-[#FDCC0D]/80 text-[#FDCC0D] font-mono-telemetry text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 shadow-[0_0_16px_rgba(253,204,13,0.22)]"
          >
            <Zap className="w-4 h-4 pointer-events-none" />
            <span>IMPULSO</span>
          </button>
        )}

        {mode === 'nexus' && (
          <>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                aria-label="Subir altitud del dragón"
                style={actionStyle}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {}
                  holdFlag('up', true);
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  holdFlag('up', false);
                }}
                onPointerCancel={() => holdFlag('up', false)}
                className="min-w-[46px] min-h-[42px] px-2 rounded-lg bg-[#081326]/82 active:bg-cyan-500/30 border border-[#00FFFF]/55 text-[#00FFFF] font-mono-telemetry text-[10px] font-bold flex items-center justify-center gap-1"
              >
                <ArrowUp className="w-3.5 h-3.5 pointer-events-none" />
                <span>SUBIR</span>
              </button>
              <button
                type="button"
                aria-label="Bajar altitud del dragón"
                style={actionStyle}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {}
                  holdFlag('down', true);
                }}
                onPointerUp={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  holdFlag('down', false);
                }}
                onPointerCancel={() => holdFlag('down', false)}
                className="min-w-[46px] min-h-[42px] px-2 rounded-lg bg-[#081326]/82 active:bg-cyan-500/30 border border-[#00FFFF]/55 text-[#00FFFF] font-mono-telemetry text-[10px] font-bold flex items-center justify-center gap-1"
              >
                <ArrowDown className="w-3.5 h-3.5 pointer-events-none" />
                <span>BAJAR</span>
              </button>
            </div>

            <button
              type="button"
              aria-label="Turbo hacia adelante"
              style={actionStyle}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                holdFlag('w', true);
                holdFlag('boost', true, true);
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                e.stopPropagation();
                holdFlag('w', false);
                holdFlag('boost', false, true);
              }}
              onPointerCancel={() => {
                holdFlag('w', false);
                holdFlag('boost', false, true);
              }}
              className="min-w-[56px] min-h-[54px] px-3 rounded-xl bg-[#1a1304]/85 active:bg-amber-500/40 border-2 border-[#FDCC0D]/80 text-[#FDCC0D] font-mono-telemetry text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5"
            >
              <Zap className="w-4 h-4 pointer-events-none" />
              <span>TURBO</span>
            </button>
          </>
        )}

        {mode === 'boss' && (
          <button
            type="button"
            aria-label="Disparar láser dracónico"
            style={actionStyle}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onFire?.();
            }}
            className="min-w-[62px] min-h-[58px] px-3.5 rounded-xl bg-[#26070d]/85 active:bg-red-500/45 border-2 border-red-400 text-white font-mono-telemetry text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 shadow-[0_0_18px_rgba(239,68,68,0.35)]"
          >
            <Crosshair className="w-4 h-4 text-[#FDCC0D] pointer-events-none" />
            <span>DISPARAR</span>
          </button>
        )}
      </div>
    </div>
  );
};
