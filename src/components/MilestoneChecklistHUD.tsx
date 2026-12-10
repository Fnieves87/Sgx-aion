/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Milestone Checklist HUD (Compact Top-Bar Dropdown Widget)
 * Replaces the old 60/60 ring counter in the top HUD zone with a compact HITOS bar & checklist.
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  ListChecks,
  Lock,
  Target
} from 'lucide-react';
import {
  MilestoneThreshold,
  buildMilestoneChecklistSummary
} from '../services/ring-progression';
import { soundEngine } from '../services/sound-effects';

const MILESTONE_SHORT_LABELS: Partial<Record<MilestoneThreshold, string>> = {
  10: 'Archivo Biográfico',
  15: '1er Juego · Spark',
  20: '1er Modelo · Showcase',
  25: 'Viaje Rápido + V. Amarillo',
  30: '2do Juego · Spark',
  40: '4 Modelos · Showcase',
  50: 'Todos Juegos y Modelos'
};

interface MilestoneChecklistHUDProps {
  currentScene: string;
  totalRings: number;
  bossCrownUnlocked: boolean;
  isMilestoneUnlocked: (threshold: MilestoneThreshold) => boolean;
  isOpen?: boolean;
  onToggleOpen?: (nextOpen: boolean) => void;
  alignRight?: boolean;
}

export const MilestoneChecklistHUD: React.FC<MilestoneChecklistHUDProps> = ({
  currentScene,
  totalRings,
  bossCrownUnlocked,
  isMilestoneUnlocked,
  isOpen: controlledOpen,
  onToggleOpen,
  alignRight = false
}) => {
  const [internalOpen, setInternalOpen] = useState<boolean>(false);
  const isExpanded = controlledOpen !== undefined ? controlledOpen : internalOpen;

  useEffect(() => {
    if (controlledOpen === undefined) {
      setInternalOpen(false);
    }
  }, [currentScene, controlledOpen]);

  const summary = buildMilestoneChecklistSummary(totalRings, isMilestoneUnlocked);
  const { items } = summary;
  const visibleItems = items.filter((item) => item.threshold !== 60);
  const completedCount = visibleItems.filter((item) => item.unlocked).length;
  const totalMilestones = visibleItems.length;
  const nextVisibleItem = visibleItems.find((item) => !item.unlocked) ?? null;
  const nextMilestone = nextVisibleItem?.threshold ?? null;
  const ringsNeededForNext = nextVisibleItem?.remaining ?? 0;
  const milestonePercent =
    totalMilestones > 0 ? Math.round((completedCount / totalMilestones) * 100) : 100;

  const toggleExpanded = (e: React.MouseEvent) => {
    e.stopPropagation();
    soundEngine.playClickSound();
    const next = !isExpanded;
    if (onToggleOpen) {
      onToggleOpen(next);
    } else {
      setInternalOpen(next);
    }
  };

  return (
    <div
      className="relative"
      style={{ pointerEvents: 'none' }}
    >
      <button
        type="button"
        onClick={toggleExpanded}
        aria-expanded={isExpanded}
        aria-label="Abrir lista de hitos"
        style={{
          pointerEvents: 'auto',
          clipPath:
            'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 8px 100%, 0 calc(100% - 8px))'
        }}
        className="sgx-hud-btn flex items-center gap-1.5 bg-[#05080F]/92 hover:bg-[#0b1526] border border-[#FDCC0D]/55 hover:border-[#00FFFF]/75 text-left shadow-[0_0_14px_rgba(253,204,13,0.16)] transition-transform active:scale-95"
      >
        <ListChecks className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
        <span
          className="font-bold tracking-wider uppercase text-white tabular-nums whitespace-nowrap"
          style={{ fontFamily: "'Orbitron', sans-serif", fontSize: 'clamp(10px, 1.1vw, 11px)' }}
        >
          HITOS {completedCount}/{totalMilestones}
        </span>
        {nextMilestone && (
          <span className="hidden sm:inline text-[10px] font-mono-telemetry text-[#00FFFF] tabular-nums whitespace-nowrap">
            · -{ringsNeededForNext}→{nextMilestone}
          </span>
        )}
        {bossCrownUnlocked && (
          <Crown className="w-3 h-3 text-[#FDCC0D] shrink-0" />
        )}
        {isExpanded ? (
          <ChevronUp className="w-3 h-3 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
        )}
      </button>

      {isExpanded && (
        <aside
          aria-label="Lista de hitos"
          style={{
            pointerEvents: 'auto',
            width: 'clamp(206px, 24vw, 236px)',
            maxWidth: 'calc(100vw - 1.5rem)',
            clipPath:
              'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
          }}
          className={`absolute top-full mt-1.5 z-50 bg-[#05080F]/95 border border-[#00FFFF]/45 shadow-[0_10px_28px_rgba(0,0,0,0.65)] p-2 space-y-1.5 ${
            alignRight ? 'right-0' : 'left-1/2 -translate-x-1/2'
          }`}
        >
          {/* Compact Header */}
          <div className="flex items-center justify-between gap-1.5 border-b border-slate-800/80 pb-1">
            <div className="flex items-center gap-1 min-w-0">
              <ListChecks className="w-3 h-3 text-[#FDCC0D] shrink-0" />
              <span
                className="text-[10px] font-bold tracking-wider uppercase text-white truncate whitespace-nowrap"
                style={{ fontFamily: "'Orbitron', sans-serif" }}
              >
                HITOS
              </span>
            </div>

            <span className="text-[10px] font-mono-telemetry font-bold text-[#00FFFF] tabular-nums whitespace-nowrap">
              {completedCount}/{totalMilestones} ({milestonePercent}%)
            </span>
          </div>

          {/* Progress Bar & Next Milestone */}
          <div className="rounded bg-[#081222]/85 border border-[#00FFFF]/25 px-2 py-1 space-y-1">
            <div className="w-full h-1 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#FDCC0D] via-[#00FFFF] to-[#00F5A0] transition-[width] duration-300"
                style={{ width: `${milestonePercent}%` }}
              />
            </div>

            {nextMilestone ? (
              <div className="text-[9.5px] font-mono-telemetry leading-tight whitespace-nowrap truncate">
                <span className="text-[#FDCC0D] font-bold">
                  {ringsNeededForNext === 1 ? 'Falta 1' : `Faltan ${ringsNeededForNext}`}
                </span>{' '}
                <span className="text-slate-300">→</span>{' '}
                <span className="text-[#00FFFF] font-semibold">
                  {MILESTONE_SHORT_LABELS[nextMilestone]}
                </span>
              </div>
            ) : (
              <div className="text-[9.5px] font-mono-telemetry leading-tight flex items-center gap-1 text-[#00F5A0] font-semibold whitespace-nowrap">
                <Crown className="w-3 h-3 text-[#FDCC0D] shrink-0" />
                <span>
                  {bossCrownUnlocked
                    ? 'Hitos + Corona Cósmica'
                    : 'Todos los hitos listos'}
                </span>
              </div>
            )}
          </div>

          {/* Compact Checklist Rows (No 60/60 or final boss) */}
          <ul className="space-y-0.5 max-h-[min(11.5rem,calc(100vh-11rem))] overflow-y-auto pr-0.5">
            {visibleItems.map(({ threshold, unlocked, isNext, remaining }) => (
              <li
                key={threshold}
                className={`flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded border text-[9.5px] font-mono-telemetry transition-colors ${
                  unlocked
                    ? 'bg-[#061812]/55 border-[#00F5A0]/25 text-emerald-200/85'
                    : isNext
                    ? 'bg-[#091c33]/90 border-[#00FFFF]/55 text-white'
                    : 'bg-[#070c16]/65 border-slate-800/70 text-slate-400'
                }`}
              >
                <div className="flex items-center gap-1 min-w-0">
                  {unlocked ? (
                    <CheckCircle2 className="w-2.5 h-2.5 text-[#00F5A0] shrink-0" />
                  ) : isNext ? (
                    <Target className="w-2.5 h-2.5 text-[#00FFFF] shrink-0" />
                  ) : (
                    <Lock className="w-2.5 h-2.5 text-slate-500 shrink-0" />
                  )}
                  <span
                    className={`truncate whitespace-nowrap ${
                      unlocked ? 'line-through decoration-[#00F5A0]/40' : ''
                    }`}
                    title={MILESTONE_SHORT_LABELS[threshold]}
                  >
                    {MILESTONE_SHORT_LABELS[threshold]}
                  </span>
                </div>

                <span
                  className={`shrink-0 tabular-nums font-bold px-1 py-px rounded text-[8.5px] whitespace-nowrap ${
                    unlocked
                      ? 'text-[#00F5A0]'
                      : isNext
                      ? 'bg-[#00FFFF]/15 text-[#FDCC0D]'
                      : 'text-slate-400'
                  }`}
                >
                  {unlocked
                    ? `${threshold}✓`
                    : isNext
                    ? `${totalRings}/${threshold}`
                    : `-${remaining}`}
                </span>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
};
