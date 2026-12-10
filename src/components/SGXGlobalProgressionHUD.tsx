/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Global Progression HUD
 * - Compact top-zone HITOS dropdown (replaces old 60/60 counter)
 * - Fast Travel menu unlocked at 25 rings (or Admin) matching vortex colors
 * - Stacked non-blocking toast notifications for ring collection, milestones, and Crown unlock
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ProgressionNotification,
  ringProgression,
  useRingProgression
} from '../services/ring-progression';
import { storageManager } from '../services/storage-manager';
import { useDragonModelStore } from '../services/dragon-model-store';
import { soundEngine } from '../services/sound-effects';
import { MilestoneChecklistHUD } from './MilestoneChecklistHUD';
import {
  AlertTriangle,
  Crown,
  Flame,
  Music,
  Navigation,
  RotateCcw,
  Sparkles,
  Trophy,
  VolumeX,
  X,
  Zap
} from 'lucide-react';

export type FastTravelDestination =
  | 'OBSERVATORY'
  | 'DEEP_SPACE'
  | 'GALAXY_NEXUS'
  | 'SHOWCASE_GALLERY'
  | 'BIOGRAPHY'
  | 'YELLOW_MINIGAME'
  | 'RED_BOSS';

interface SGXGlobalProgressionHUDProps {
  currentScene: string;
  onFastTravel: (dest: FastTravelDestination) => void;
  onResetProgress?: () => void;
  onOpenRemixLab?: () => void;
}

export const SGXGlobalProgressionHUD: React.FC<SGXGlobalProgressionHUDProps> = ({
  currentScene,
  onFastTravel,
  onResetProgress,
  onOpenRemixLab
}) => {
  const {
    totalRings,
    bossCrownUnlocked,
    isMilestoneUnlocked,
    resetAllProgress
  } = useRingProgression();
  const [notifications, setNotifications] = useState<ProgressionNotification[]>([]);
  const [isMilestonesOpen, setIsMilestonesOpen] = useState(false);
  const [isFastTravelOpen, setIsFastTravelOpen] = useState(false);
  const [isConfirmingReset, setIsConfirmingReset] = useState(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(() => storageManager.isOwnerAuthenticated());
  const [isMusicMuted, setIsMusicMuted] = useState<boolean>(() => soundEngine.getIsMusicMuted());

  const dragonStore = useDragonModelStore();
  const resetConfirmTimerRef = useRef<number | null>(null);

  const canFastTravel = isAdmin || isMilestoneUnlocked(25);
  const canEnterYellow = isAdmin || isMilestoneUnlocked(25);
  const canEnterRedBoss = isAdmin || isMilestoneUnlocked(60);

  useEffect(() => {
    setIsAdmin(storageManager.isOwnerAuthenticated());
    return storageManager.subscribeAuth((auth) => {
      setIsAdmin(auth);
    });
  }, [currentScene]);

  useEffect(() => {
    setIsMusicMuted(soundEngine.getIsMusicMuted());
    return soundEngine.subscribeMusicMuted((muted) => {
      setIsMusicMuted(muted);
    });
  }, []);

  useEffect(() => {
    setIsMilestonesOpen(false);
    setIsFastTravelOpen(false);
    setIsConfirmingReset(false);
    if (resetConfirmTimerRef.current !== null) {
      window.clearTimeout(resetConfirmTimerRef.current);
      resetConfirmTimerRef.current = null;
    }
  }, [currentScene]);

  useEffect(() => {
    return () => {
      if (resetConfirmTimerRef.current !== null) {
        window.clearTimeout(resetConfirmTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const unsub = ringProgression.subscribeNotifications((notif) => {
      setNotifications((prev) => [...prev.slice(-3), notif]);
      const duration =
        notif.kind === 'achievement_60' || notif.kind === 'crown'
          ? 7000
          : notif.kind === 'milestone'
          ? 5200
          : 2800;
      window.setTimeout(() => {
        setNotifications((prev) => prev.filter((item) => item.id !== notif.id));
      }, duration);
    });
    return unsub;
  }, []);

  const handleResetButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isConfirmingReset) {
      soundEngine.playClickSound();
      setIsConfirmingReset(true);
      if (resetConfirmTimerRef.current !== null) {
        window.clearTimeout(resetConfirmTimerRef.current);
      }
      resetConfirmTimerRef.current = window.setTimeout(() => {
        setIsConfirmingReset(false);
        resetConfirmTimerRef.current = null;
      }, 4000);
      return;
    }

    if (resetConfirmTimerRef.current !== null) {
      window.clearTimeout(resetConfirmTimerRef.current);
      resetConfirmTimerRef.current = null;
    }
    setIsConfirmingReset(false);
    setIsMilestonesOpen(false);
    setIsFastTravelOpen(false);
    setNotifications([]);
    soundEngine.playPillarSwitchSound();
    resetAllProgress();
    onResetProgress?.();
  };

  const handleToggleMusicMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    soundEngine.playClickSound();
    soundEngine.toggleMusicMuted();
  };

  const isBossScene = currentScene === 'RED_BOSS';
  const isObservatoryScene = currentScene === 'OBSERVATORY';

  const travelOptions: {
    id: FastTravelDestination;
    label: string;
    tag: string;
    accent: string;
    dotHex: string;
    unlocked: boolean;
  }[] = [
    {
      id: 'OBSERVATORY',
      label: 'Observatorio Astral',
      tag: 'INICIO',
      accent: 'bg-[#0a1629] hover:bg-[#13294b] text-sky-300 border-sky-500/40',
      dotHex: '#38bdf8',
      unlocked: true
    },
    {
      id: 'DEEP_SPACE',
      label: 'Espacio Profundo',
      tag: 'HUB',
      accent: 'bg-[#0a1629] hover:bg-[#13294b] text-indigo-300 border-indigo-500/40',
      dotHex: '#818cf8',
      unlocked: true
    },
    {
      id: 'GALAXY_NEXUS',
      label: 'SGX.Spark',
      tag: 'JUEGOS',
      accent: 'bg-[#8800FF]/18 hover:bg-[#8800FF]/30 text-[#e9d5ff] border-[#8800FF]/85',
      dotHex: '#8800FF',
      unlocked: true
    },
    {
      id: 'SHOWCASE_GALLERY',
      label: 'SGX.Showcase',
      tag: 'MODELOS',
      accent: 'bg-[#0C3FA5]/25 hover:bg-[#0C3FA5]/40 text-[#bfdbfe] border-[#0C3FA5]/90',
      dotHex: '#0C3FA5',
      unlocked: true
    },
    {
      id: 'BIOGRAPHY',
      label: 'Archivo Biográfico',
      tag: isAdmin || isMilestoneUnlocked(10) ? 'DOSSIER' : '10 ANILLOS',
      accent: 'bg-[#2600FF]/20 hover:bg-[#2600FF]/34 text-[#c7d2fe] border-[#2600FF]/85',
      dotHex: '#2600FF',
      unlocked: true
    },
    {
      id: 'YELLOW_MINIGAME',
      label: 'Vórtice Amarillo',
      tag: '25 ANILLOS',
      accent: 'bg-[#FDCC0D]/12 hover:bg-[#FDCC0D]/22 text-[#FDCC0D] border-[#FDCC0D]/75',
      dotHex: '#FDCC0D',
      unlocked: canEnterYellow
    },
    {
      id: 'RED_BOSS',
      label: bossCrownUnlocked ? 'Vórtice Rojo' : '???',
      tag: canEnterRedBoss ? 'ABIERTO' : 'SELLADO',
      accent: 'bg-[#dc2626]/16 hover:bg-[#dc2626]/28 text-red-400 border-[#dc2626]/85',
      dotHex: '#dc2626',
      unlocked: canEnterRedBoss
    }
  ];

  return (
    <>
      {/* Compact Top HUD Zone: Music Mute + HITOS Dropdown + Optional Fast Travel + Safe Reset (non-blocking wrapper) */}
      <div
        className={`sgx-global-hud-bar fixed z-40 flex items-center gap-1 sm:gap-1.5 max-w-[calc(100vw-0.75rem)] ${
          isBossScene
            ? 'top-2.5 right-2.5 sm:top-3 sm:right-4 justify-end'
            : 'top-2.5 sm:top-3 left-1/2 -translate-x-1/2 justify-center'
        }`}
        style={{ pointerEvents: 'none' }}
      >
        <button
          type="button"
          onClick={handleToggleMusicMute}
          aria-pressed={isMusicMuted}
          aria-label={isMusicMuted ? 'Activar música de fondo' : 'Silenciar música de fondo'}
          title={
            isMusicMuted
              ? 'Activar música de fondo (SFX activos)'
              : 'Silenciar música de fondo (mantiene SFX)'
          }
          style={{
            pointerEvents: 'auto',
            clipPath:
              'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 8px 100%, 0 calc(100% - 8px))'
          }}
          className={`sgx-hud-btn flex items-center gap-1 font-mono-telemetry font-semibold transition-transform active:scale-95 ${
            isMusicMuted
              ? 'bg-[#190910]/92 hover:bg-[#260d18] border border-rose-400/75 text-rose-200 shadow-[0_0_12px_rgba(251,113,133,0.2)]'
              : 'bg-[#05080F]/92 hover:bg-[#0b1526] border border-[#00FFFF]/55 hover:border-[#FDCC0D]/80 text-[#00FFFF] shadow-[0_0_12px_rgba(0,255,255,0.16)]'
          }`}
        >
          {isMusicMuted ? (
            <VolumeX className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          ) : (
            <Music className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
          )}
          <span className="whitespace-nowrap">{isMusicMuted ? 'Sin música' : 'Música'}</span>
        </button>

        {!isObservatoryScene && (
          <MilestoneChecklistHUD
            currentScene={currentScene}
            totalRings={totalRings}
            bossCrownUnlocked={bossCrownUnlocked}
            isMilestoneUnlocked={isMilestoneUnlocked}
            isOpen={isMilestonesOpen}
            alignRight={isBossScene}
            onToggleOpen={(nextOpen) => {
              setIsMilestonesOpen(nextOpen);
              if (nextOpen) setIsFastTravelOpen(false);
            }}
          />
        )}

        {canFastTravel && !isBossScene && (
          <button
            type="button"
            aria-expanded={isFastTravelOpen}
            aria-label="Abrir menú de Viaje Rápido"
            style={{ pointerEvents: 'auto' }}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playClickSound();
              setIsFastTravelOpen((prev) => {
                const next = !prev;
                if (next) setIsMilestonesOpen(false);
                return next;
              });
            }}
            className="sgx-hud-btn flex items-center gap-1 rounded-lg bg-[#081326]/92 hover:bg-[#102444] border border-[#00FFFF]/60 text-[#00FFFF] font-mono-telemetry font-bold shadow-[0_0_12px_rgba(0,255,255,0.18)] transition-transform active:scale-95"
            title="Viaje Rápido entre Zonas"
          >
            <Zap className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
            <span className="hidden sm:inline sgx-landscape-hide-label">Viaje Rápido</span>
          </button>
        )}

        {isObservatoryScene && (
          <button
            type="button"
            style={{ pointerEvents: 'auto' }}
            onClick={handleResetButtonClick}
            className={`sgx-hud-btn flex items-center gap-1 rounded-lg border font-mono-telemetry transition-transform active:scale-95 ${
              isConfirmingReset
                ? 'bg-red-950/95 border-red-400 text-red-200 font-bold shadow-[0_0_14px_rgba(248,113,113,0.4)]'
                : 'bg-[#05080f]/92 hover:bg-[#0d1526] border-slate-700/80 text-slate-300 hover:text-white'
            }`}
            title="Reiniciar progreso guardado (2 clics para confirmar)"
          >
            <RotateCcw className={`w-3 h-3 shrink-0 ${isConfirmingReset ? 'text-red-300' : 'text-slate-400'}`} />
            <span>
              {isConfirmingReset ? (
                '¿Confirmar?'
              ) : (
                <>
                  <span className="hidden sm:inline">Resetear</span>
                  <span className="sm:hidden">Reset</span>
                </>
              )}
            </span>
          </button>
        )}
      </div>

      {/* Fast Travel Tactical Drawer */}
      {isFastTravelOpen && canFastTravel && !isBossScene && (
        <div
          className="fixed top-12 sm:top-13 left-1/2 -translate-x-1/2 z-50"
          style={{
            pointerEvents: 'auto',
            width: 'clamp(236px, 28vw, 292px)',
            maxWidth: 'calc(100vw - 1.5rem)'
          }}
        >
          <div
            style={{
              clipPath:
                'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 12px 100%, 0 calc(100% - 12px))'
            }}
            className="bg-[#05080f]/96 border border-[#00FFFF]/60 shadow-[0_0_28px_rgba(0,255,255,0.2)] p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
              <div className="flex items-center gap-1.5 text-[#00FFFF]">
                <Navigation className="w-3.5 h-3.5 shrink-0" />
                <span
                  className="text-[10.5px] font-bold tracking-wider uppercase whitespace-nowrap"
                  style={{ fontFamily: "'Orbitron', sans-serif" }}
                >
                  VIAJE RÁPIDO
                </span>
              </div>
              <button
                type="button"
                aria-label="Cerrar panel de viaje rápido"
                onClick={() => setIsFastTravelOpen(false)}
                className="text-slate-400 hover:text-white p-1 min-h-[30px] min-w-[30px] flex items-center justify-center rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1 max-h-64 overflow-y-auto pr-0.5">
              {travelOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!opt.unlocked}
                  onClick={() => {
                    if (!opt.unlocked) return;
                    soundEngine.playWarpJump();
                    setIsFastTravelOpen(false);
                    onFastTravel(opt.id);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-mono-telemetry transition-transform ${
                    opt.unlocked
                      ? `${opt.accent} active:scale-[0.99]`
                      : 'bg-slate-900/60 border-slate-800 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={
                        opt.unlocked
                          ? { backgroundColor: opt.dotHex, boxShadow: `0 0 8px ${opt.dotHex}` }
                          : { backgroundColor: '#475569' }
                      }
                    />
                    <span className="font-semibold truncate whitespace-nowrap">{opt.label}</span>
                  </span>
                  <span className="text-[8.5px] px-1.5 py-0.5 rounded bg-black/40 border border-current/30 shrink-0 ml-1.5 whitespace-nowrap">
                    {opt.tag}
                  </span>
                </button>
              ))}
            </div>

            {onOpenRemixLab && (
              <div className="pt-1.5 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClickSound();
                    setIsFastTravelOpen(false);
                    onOpenRemixLab();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[#32527B]/60 bg-[#07101f] hover:bg-[#0e1e36] text-slate-300 hover:text-white text-[10.5px] font-mono-telemetry transition-colors"
                >
                  <span className="flex items-center gap-1.5 font-semibold whitespace-nowrap">
                    <Sparkles className="w-3 h-3 text-[#FDCC0D] shrink-0" />
                    Laboratorio SGX
                  </span>
                  <span className="text-[8.5px] text-[#00FFFF] whitespace-nowrap">REMIX</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Brief Non-Blocking Notification Stack + Dragon GLB Admin Status Notice (transform/opacity only) */}
      {(notifications.length > 0 || dragonStore.notice) && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-1.5 w-[calc(100vw-2rem)] max-w-sm ${
            isBossScene ? 'top-20' : 'top-14'
          }`}
          style={{ pointerEvents: 'none' }}
        >
          {dragonStore.notice && (
            <div
              key={`dragon-notice-${dragonStore.notice.id}`}
              style={{
                pointerEvents: 'none',
                willChange: 'transform, opacity',
                clipPath:
                  'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
              }}
              className={`w-full px-3 py-1.5 border shadow-2xl transition-transform transition-opacity duration-200 flex items-center gap-2 ${
                dragonStore.notice.kind === 'error'
                  ? 'bg-[#1a070b]/95 border-red-500/80 text-red-200 shadow-[0_0_22px_rgba(239,68,68,0.35)]'
                  : dragonStore.notice.kind === 'success'
                  ? 'bg-[#061812]/95 border-[#00F5A0]/80 text-[#00F5A0] shadow-[0_0_22px_rgba(0,245,160,0.3)]'
                  : 'bg-[#071527]/95 border-[#FDCC0D]/75 text-[#FDCC0D] shadow-[0_0_20px_rgba(253,204,13,0.25)]'
              }`}
            >
              {dragonStore.notice.kind === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="text-[11px] font-mono-telemetry leading-snug">
                {dragonStore.notice.message}
              </span>
            </div>
          )}

          {notifications.map((n) => {
            const is60 = n.kind === 'achievement_60';
            const isCrown = n.kind === 'crown';
            const isMilestone = n.kind === 'milestone';

            return (
              <div
                key={n.id}
                style={{
                  pointerEvents: 'none',
                  willChange: 'transform, opacity',
                  clipPath:
                    'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
                }}
                className={`w-full px-3 py-2 border shadow-2xl transition-transform transition-opacity duration-200 ${
                  is60
                    ? 'bg-gradient-to-r from-red-950/95 via-[#18070d]/95 to-amber-950/95 border-red-500 shadow-[0_0_26px_rgba(239,68,68,0.5)]'
                    : isCrown
                    ? 'bg-gradient-to-r from-amber-950/95 via-[#141005]/95 to-yellow-950/95 border-[#FDCC0D] shadow-[0_0_24px_rgba(253,204,13,0.45)]'
                    : isMilestone
                    ? 'bg-[#071527]/95 border-[#00FFFF]/80 shadow-[0_0_20px_rgba(0,255,255,0.3)]'
                    : 'bg-[#05080f]/88 border-[#FDCC0D]/60 shadow-[0_0_14px_rgba(253,204,13,0.2)]'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {is60 ? (
                    <Flame className="w-3.5 h-3.5 text-red-400 shrink-0 animate-pulse" />
                  ) : isCrown ? (
                    <Crown className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
                  ) : isMilestone ? (
                    <Trophy className="w-3.5 h-3.5 text-[#00FFFF] shrink-0" />
                  ) : (
                    <Sparkles className="w-3 h-3 text-[#FDCC0D] shrink-0" />
                  )}
                  <span
                    className={`text-[10px] font-bold tracking-wider uppercase whitespace-nowrap ${
                      is60
                        ? 'text-red-300'
                        : isCrown
                        ? 'text-[#FDCC0D]'
                        : isMilestone
                        ? 'text-[#00FFFF]'
                        : 'text-[#FDCC0D]'
                    }`}
                    style={{ fontFamily: "'Orbitron', sans-serif" }}
                  >
                    {n.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-200 mt-0.5 leading-snug font-sans">
                  {n.message}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};
