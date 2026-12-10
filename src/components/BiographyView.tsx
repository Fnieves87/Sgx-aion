/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Biography View (Dossier de Fabian Nieves Dávila)
 * Fits cleanly in a single viewport without scrolling across desktop, tablet, and mobile.
 */

import React, { useState } from 'react';
import { soundEngine } from '../services/sound-effects';
import { useRingProgression } from '../services/ring-progression';
import { storageManager } from '../services/storage-manager';
import {
  ArrowLeft,
  Sparkles,
  Cpu,
  MapPin,
  GraduationCap,
  ShieldAlert,
  Radio
} from 'lucide-react';

interface BiographyViewProps {
  onBack: () => void;
  backLabel?: string;
  onBackToObservatory?: () => void;
}

export const BiographyView: React.FC<BiographyViewProps> = ({
  onBack,
  backLabel = '← Volver al Espacio',
  onBackToObservatory
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const { totalRings, isMilestoneUnlocked } = useRingProgression();
  const isAdmin = storageManager.isOwnerAuthenticated();
  const isBioUnlocked = isAdmin || isMilestoneUnlocked(10);

  const handleReturn = () => {
    soundEngine.playClickSound();
    if (onBack) {
      onBack();
    } else if (onBackToObservatory) {
      onBackToObservatory();
    }
  };

  if (!isBioUnlocked) {
    const progressPct = Math.min(100, Math.round((totalRings / 10) * 100));
    return (
      <div className="relative w-full h-full overflow-hidden bg-[#04060d] text-slate-100 flex flex-col items-center justify-center p-4 pt-14 select-none">
        {/* Glitch Scanline & Chromatic Noise Backdrop */}
        <div
          className="absolute inset-0 pointer-events-none opacity-35"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,255,255,0.08) 0px, rgba(0,255,255,0.08) 1px, transparent 1px, transparent 4px)'
          }}
        />
        <div className="absolute -top-20 -left-20 w-80 h-80 bg-red-600/20 rounded-full blur-3xl pointer-events-none animate-pulse" />
        <div className="absolute -bottom-20 -right-20 w-80 h-80 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none animate-pulse" />

        {/* Top Return Button */}
        <div className="absolute top-12 md:top-3 left-2.5 sm:left-4 z-20">
          <button
            type="button"
            onClick={handleReturn}
            className="sgx-hud-btn inline-flex items-center gap-1.5 rounded-lg bg-[#05080F]/90 hover:bg-[#0e1b2f] border border-cyan-500/50 text-cyan-300 font-mono-telemetry transition-transform active:scale-95"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>{backLabel}</span>
          </button>
        </div>

        {/* Glitch Dossier Lock Card */}
        <div
          style={{
            clipPath:
              'polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 16px 100%, 0 calc(100% - 16px))'
          }}
          className="relative z-10 max-w-lg w-full p-5 sm:p-7 bg-[#080d18]/92 border-2 border-red-500/60 shadow-[0_0_50px_rgba(239,68,68,0.22)] space-y-4 text-center"
        >
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-red-950/80 border border-red-500/60 text-red-300 text-[11px] font-mono-telemetry animate-pulse">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>SEÑAL BIOGRÁFICA ENCRIPTADA</span>
          </div>

          <div className="relative py-1">
            <h1
              className="text-2xl sm:text-3xl font-heading font-black text-cyan-400/75 tracking-widest uppercase select-none translate-x-[2px] -translate-y-[1px]"
              aria-hidden="true"
            >
              BIO // AION FRAGMENTADA
            </h1>
            <h1 className="absolute inset-0 py-1 text-2xl sm:text-3xl font-heading font-black text-red-500/75 tracking-widest uppercase select-none -translate-x-[2px] translate-y-[1px] mix-blend-screen">
              BIO // AION FRAGMENTADA
            </h1>
            <h1 className="absolute inset-0 py-1 text-2xl sm:text-3xl font-heading font-black text-white tracking-widest uppercase">
              BIO // AION FRAGMENTADA
            </h1>
          </div>

          <div className="p-3 rounded-xl bg-black/55 border border-slate-800 font-mono-telemetry text-[11px] sm:text-xs text-slate-300 space-y-1.5">
            <div className="flex items-center justify-center gap-2 text-amber-300">
              <Radio className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>DESINCRONIZACIÓN ESTELAR DETECTADA</span>
            </div>
            <p className="text-slate-400 leading-snug">
              Requiere al menos <strong className="text-[#00F5A0]">10 Anillos Cósmicos</strong> para reconstruir el archivo biográfico.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono-telemetry">
              <span className="text-slate-400">ESTABILIZACIÓN:</span>
              <span className="text-[#00FFFF] font-bold">{Math.min(totalRings, 10)} / 10 ANILLOS</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-900 border border-slate-700 overflow-hidden p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-red-500 via-[#FDCC0D] to-[#00F5A0] transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleReturn}
            className="w-full py-2.5 px-5 rounded-xl bg-gradient-to-r from-cyan-500/20 to-[#32527B]/40 hover:from-cyan-500/35 hover:to-[#32527B]/60 border border-cyan-400/70 text-cyan-200 font-heading font-bold text-xs sm:text-sm transition-all active:scale-95"
          >
            {backLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#05080f] text-slate-100 pt-12 md:pt-14 px-3 sm:px-6 pb-3 sm:pb-4 flex flex-col justify-between selection:bg-[#FDCC0D] selection:text-black">
      {/* Ambient Background */}
      <div className="absolute inset-0 holodeck-grid pointer-events-none opacity-20" />
      <div className="absolute top-0 right-0 w-80 h-80 bg-[#32527B]/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-80 h-80 bg-[#00FFFF]/10 rounded-full blur-3xl pointer-events-none" />

      {/* Compact Top Bar */}
      <div className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between gap-2 border-b border-[#32527B]/35 pb-2 shrink-0">
        <button
          type="button"
          onClick={handleReturn}
          className="sgx-hud-btn inline-flex items-center gap-1.5 rounded-lg bg-[#0d1624] hover:bg-[#14233a] border border-[#FDCC0D]/70 text-[#FDCC0D] font-mono-telemetry font-bold transition-transform active:scale-95 shadow-md"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{backLabel}</span>
          <span className="sm:hidden">Espacio</span>
        </button>

        <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono-telemetry text-slate-400 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00F5A0] shadow-[0_0_8px_#00f5a0]" />
          <span className="hidden sm:inline">DOSSIER SGX · FABIAN NIEVES DÁVILA</span>
          <span className="sm:hidden">AION · SGX</span>
          <span className="text-slate-600">|</span>
          <span className="text-[#00FFFF]">ACTIVO</span>
        </div>
      </div>

      {/* Single-Page Full-Fit Dossier Body */}
      <div className="relative z-10 max-w-5xl w-full mx-auto flex-1 min-h-0 flex flex-col justify-center gap-2 sm:gap-3.5 py-1.5">
        {/* Compact Hero Glassmorphism Bio Panel */}
        <div
          style={{
            clipPath:
              'polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 16px 100%, 0 calc(100% - 16px))'
          }}
          className="p-3.5 sm:p-5 md:p-6 bg-gradient-to-br from-[#0c1626]/90 via-[#08101d]/85 to-[#05080f]/95 backdrop-blur-xl border border-[#00FFFF]/40 shadow-[0_0_32px_rgba(0,255,255,0.08)] relative overflow-hidden"
        >
          <div className="flex flex-row items-start gap-3.5 sm:gap-6">
            {/* Compact Portrait Frame */}
            <div className="relative shrink-0">
              <div
                style={{
                  width: 'clamp(70px, 13vh, 132px)',
                  height: 'clamp(70px, 13vh, 132px)',
                  clipPath:
                    'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 12px 100%, 0 calc(100% - 12px))',
                  boxShadow: '0 0 20px rgba(0, 255, 255, 0.3), 0 0 10px rgba(253, 204, 13, 0.2)'
                }}
                className="p-[2px] bg-gradient-to-br from-[#00FFFF] via-[#32527B] to-[#FDCC0D]"
              >
                <div
                  style={{
                    clipPath:
                      'polygon(0 0, calc(100% - 11px) 0, 100% 11px, 100% 100%, 11px 100%, 0 calc(100% - 11px))'
                  }}
                  className="w-full h-full bg-radial from-[#13254a]/90 via-[#070d1c] to-[#05080f] overflow-hidden flex items-center justify-center"
                >
                  {!imgFailed ? (
                    <img
                      src={`${import.meta.env.BASE_URL}assets/aistudio/Aion_Idle_f81aa111.png`}
                      alt="Retrato de Fabian Nieves Dávila (Aion)"
                      crossOrigin="anonymous"
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <span className="font-heading text-sm font-black text-[#00FFFF]">AION</span>
                  )}
                </div>
              </div>
              <div className="hidden sm:block absolute -bottom-2 right-2 px-2 py-px rounded bg-[#05080f]/95 border border-[#FDCC0D]/80 text-[#FDCC0D] font-bold text-[9px] font-mono-telemetry tracking-wider">
                AION · SGX
              </div>
            </div>

            {/* Concise Bio Heading & Paragraphs */}
            <div className="flex-1 min-w-0 space-y-1.5 sm:space-y-2.5 text-left">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#FDCC0D]/10 border border-[#FDCC0D]/40 text-[#FDCC0D] text-[10px] sm:text-[11px] font-mono-telemetry">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="truncate">Diseñador Interactivo & Mundos 3D</span>
              </div>

              <h1
                className="font-heading font-black text-white tracking-wide leading-tight"
                style={{ fontSize: 'clamp(1.05rem, 2.3vw, 1.85rem)' }}
              >
                Fabian Nieves Dávila <span className="text-[#00FFFF]">(Aion)</span>
              </h1>

              <div
                className="space-y-1.5 text-slate-200 leading-snug sm:leading-relaxed max-w-3xl"
                style={{ fontSize: 'clamp(11px, 1.35vw, 13.5px)' }}
              >
                <p>
                  Creador de mundos digitales desde Río Grande, Puerto Rico y egresado de Atlantic University. Combino arte, narrativa y desarrollo 3D para transformar ideas en videojuegos y experiencias interactivas vivas.
                </p>
                <p>
                  Creo en el valor de compartir historias: mi trabajo construye puentes donde la tecnología deja de ser fría y da luz propia a cada relato.
                </p>
              </div>

              {/* Compact Meta Badges */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5 text-[10px] sm:text-[11px] font-mono-telemetry">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0d1a2d] text-[#00FFFF] border border-[#00FFFF]/35 whitespace-nowrap">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>Río Grande, PR</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0d1a2d] text-[#FDCC0D] border border-[#FDCC0D]/35 whitespace-nowrap">
                  <GraduationCap className="w-3 h-3 shrink-0" />
                  <span>Atlantic University</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0d1a2d] text-[#00F5A0] border border-[#00F5A0]/35 whitespace-nowrap">
                  <span>WebGL / Three.js</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Compact Technical Arsenal Grid (Fits cleanly without scrolling) */}
        <div className="p-3 sm:p-4 rounded-xl bg-[#09111e]/90 border border-[#32527B]/40 space-y-2 sm:space-y-2.5">
          <div className="flex items-center gap-2 text-emerald-400">
            <Cpu className="w-4 h-4 shrink-0" />
            <h2 className="text-xs sm:text-sm font-heading font-bold text-white tracking-wide uppercase">
              Arsenal Técnico
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
            <div className="p-2 sm:p-2.5 rounded-lg bg-[#0f1b2e]/90 border border-slate-800 space-y-0.5">
              <div className="text-[10px] sm:text-[11px] font-mono-telemetry text-[#00FFFF] font-bold">
                3D & MOTORES
              </div>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-300 leading-snug">
                Three.js · WebGL · GLSL · PBR · Blender · UE5 · Unity
              </p>
            </div>

            <div className="p-2 sm:p-2.5 rounded-lg bg-[#0f1b2e]/90 border border-slate-800 space-y-0.5">
              <div className="text-[10px] sm:text-[11px] font-mono-telemetry text-[#FDCC0D] font-bold">
                DESARROLLO WEB
              </div>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-300 leading-snug">
                React · TypeScript · Tailwind · Web Audio API · Vite
              </p>
            </div>

            <div className="p-2 sm:p-2.5 rounded-lg bg-[#0f1b2e]/90 border border-slate-800 space-y-0.5">
              <div className="text-[10px] sm:text-[11px] font-mono-telemetry text-emerald-400 font-bold">
                SPATIALGINEERING
              </div>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-300 leading-snug">
                Grimorio SGX · 60 FPS · GLTF/GLB · Entornos 360°
              </p>
            </div>

            <div className="p-2 sm:p-2.5 rounded-lg bg-[#0f1b2e]/90 border border-slate-800 space-y-0.5">
              <div className="text-[10px] sm:text-[11px] font-mono-telemetry text-purple-400 font-bold">
                DISEÑO & AUDIO
              </div>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-300 leading-snug">
                Música Cósmica · SFX · UI/UX Futurista · Narrativa
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom spacer for balanced vertical framing */}
      <div className="h-0 sm:h-1 shrink-0" />
    </div>
  );
};
