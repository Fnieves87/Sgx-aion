/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Biography View (Dossier de Fabian Nieves Dávila)
 * Fits cleanly on desktop/tablet while enabling smooth vertical touch scrolling
 * and generous top HUD clearance in mobile landscape mode.
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { soundEngine } from '../services/sound-effects';
import { useRingProgression } from '../services/ring-progression';
import { storageManager } from '../services/storage-manager';
import { createThreeStage } from '../services/three-stage';
import { createStarfieldFromGlb } from '../services/space-glb-cache';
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
  const bgCanvasRef = useRef<HTMLDivElement>(null);
  const { totalRings, isMilestoneUnlocked } = useRingProgression();
  const isAdmin = storageManager.isOwnerAuthenticated();
  const isBioUnlocked = isAdmin || isMilestoneUnlocked(10);

  // Subtle 3D Star.glb InstancedMesh cosmos backdrop behind Bio dossier
  useEffect(() => {
    const container = bgCanvasRef.current;
    if (!container) return;

    let animationFrameId = 0;
    let disposeStage: (() => void) | null = null;
    let starfieldDispose: (() => void) | null = null;
    const timer = new THREE.Timer();

    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        58,
        container.clientWidth / Math.max(container.clientHeight, 1),
        0.1,
        1000
      );
      camera.position.set(0, 0, 12);

      const stage = createThreeStage(container, scene, camera, { exposure: 1.2 });
      disposeStage = stage.dispose;

      const ambLight = new THREE.AmbientLight(0x1e293b, 1.3);
      scene.add(ambLight);
      const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.6);
      keyLight.position.set(15, 25, 20);
      scene.add(keyLight);

      const starCount = 220;
      const starPositions = new Float32Array(starCount * 3);
      const starColors = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const r = 45 + Math.random() * 140;
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        starPositions[i * 3] = r * Math.sin(ph) * Math.cos(th);
        starPositions[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
        starPositions[i * 3 + 2] = r * Math.cos(ph);

        if (i % 4 === 0) {
          starColors[i * 3] = 0.99;
          starColors[i * 3 + 1] = 0.8;
          starColors[i * 3 + 2] = 0.08;
        } else {
          starColors[i * 3] = 0.25;
          starColors[i * 3 + 1] = 0.92;
          starColors[i * 3 + 2] = 1.0;
        }
      }

      const starField = createStarfieldFromGlb({
        scene,
        positions: starPositions,
        colors: starColors,
        baseScale: 0.95,
        opacity: 0.85,
        fog: false
      });
      starfieldDispose = starField.dispose;

      timer.connect(document);
      const animate = (timestamp?: number) => {
        animationFrameId = requestAnimationFrame(animate);
        timer.update(timestamp);
        const delta = Math.min(Math.max(timer.getDelta(), 0), 0.1);
        starField.group.rotation.y += 0.014 * delta;
        starField.group.rotation.x += 0.005 * delta;
        stage.renderer.render(scene, camera);
      };
      animate();
    } catch {
      // Non-fatal fallback if WebGL context cannot be created
    }

    return () => {
      cancelAnimationFrame(animationFrameId);
      timer.dispose();
      starfieldDispose?.();
      disposeStage?.();
    };
  }, []);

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
      <div className="sgx-bio-root relative w-full h-full bg-[#04060d] text-slate-100 flex flex-col items-center p-4 pt-14 md:pt-16 pb-6 select-none">
        {/* 3D Star.glb Cosmic Backdrop */}
        <div ref={bgCanvasRef} className="fixed inset-0 z-0 pointer-events-none opacity-75" />

        {/* Glitch Scanline Backdrop */}
        <div
          className="fixed inset-0 pointer-events-none opacity-30 z-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,255,255,0.08) 0px, rgba(0,255,255,0.08) 1px, transparent 1px, transparent 4px)'
          }}
        />

        {/* In-flow Top Return Button (shares top strip cleanly in mobile landscape) */}
        <div className="sgx-bio-topbar relative z-10 max-w-lg w-full flex items-center justify-start pb-2 shrink-0">
          <button
            type="button"
            onClick={handleReturn}
            className="sgx-hud-btn inline-flex items-center gap-1.5 rounded-lg bg-[#05080F]/90 hover:bg-[#0e1b2f] border border-cyan-500/50 text-cyan-300 font-mono-telemetry transition-transform active:scale-95"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline sgx-landscape-hide-label">{backLabel}</span>
            <span className="sm:hidden sgx-landscape-only">Espacio</span>
          </button>
        </div>

        {/* Glitch Dossier Lock Card */}
        <div
          style={{
            clipPath:
              'polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 16px 100%, 0 calc(100% - 16px))'
          }}
          className="sgx-bio-lock-card relative z-10 max-w-lg w-full my-auto p-5 sm:p-7 bg-[#080d18]/92 border-2 border-red-500/60 shadow-[0_0_50px_rgba(239,68,68,0.22)] flex flex-col gap-3 sm:gap-4 text-center shrink-0"
        >
          <div className="inline-flex self-center items-center gap-2 px-2.5 py-1 rounded bg-red-950/80 border border-red-500/60 text-red-300 text-[11px] font-mono-telemetry">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>SEÑAL BIOGRÁFICA ENCRIPTADA</span>
          </div>

          <div className="relative py-0.5">
            <h1
              className="sgx-bio-lock-title text-2xl sm:text-3xl font-heading font-black text-cyan-400/75 tracking-widest uppercase select-none translate-x-[2px] -translate-y-[1px]"
              aria-hidden="true"
            >
              BIO // AION FRAGMENTADA
            </h1>
            <h1 className="sgx-bio-lock-title absolute inset-0 py-0.5 text-2xl sm:text-3xl font-heading font-black text-red-500/75 tracking-widest uppercase select-none -translate-x-[2px] translate-y-[1px] mix-blend-screen">
              BIO // AION FRAGMENTADA
            </h1>
            <h1 className="sgx-bio-lock-title absolute inset-0 py-0.5 text-2xl sm:text-3xl font-heading font-black text-white tracking-widest uppercase">
              BIO // AION FRAGMENTADA
            </h1>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-black/55 border border-slate-800 font-mono-telemetry text-[11px] sm:text-xs text-slate-300 space-y-1">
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
            className="w-full py-2 sm:py-2.5 px-5 rounded-xl bg-gradient-to-r from-cyan-500/20 to-[#32527B]/40 hover:from-cyan-500/35 hover:to-[#32527B]/60 border border-cyan-400/70 text-cyan-200 font-heading font-bold text-xs sm:text-sm transition-all active:scale-95"
          >
            {backLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="sgx-bio-root relative w-full h-full bg-[#05080f] text-slate-100 pt-14 md:pt-16 px-3 sm:px-6 pb-4 sm:pb-5 flex flex-col selection:bg-[#FDCC0D] selection:text-black">
      {/* 3D Star.glb Cosmic Backdrop */}
      <div ref={bgCanvasRef} className="fixed inset-0 z-0 pointer-events-none opacity-80" />

      {/* Subtle Ambient Holodeck Grid */}
      <div className="fixed inset-0 holodeck-grid pointer-events-none opacity-20 z-0" />

      {/* Compact Top Bar (shares top row corners in mobile landscape without occluding center HUD) */}
      <div className="sgx-bio-topbar relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between gap-2 border-b border-[#32527B]/35 pb-2 shrink-0">
        <button
          type="button"
          onClick={handleReturn}
          className="sgx-hud-btn inline-flex items-center gap-1.5 rounded-lg bg-[#0d1624] hover:bg-[#14233a] border border-[#FDCC0D]/70 text-[#FDCC0D] font-mono-telemetry font-bold transition-transform active:scale-95 shadow-md"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline sgx-landscape-hide-label">{backLabel}</span>
          <span className="sm:hidden sgx-landscape-only">Espacio</span>
        </button>

        <div className="sgx-bio-status-pill flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono-telemetry text-slate-400 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00F5A0] shadow-[0_0_8px_#00f5a0]" />
          <span className="hidden sm:inline sgx-landscape-hide-label">DOSSIER SGX · FABIAN NIEVES DÁVILA</span>
          <span className="sm:hidden sgx-landscape-only">AION · SGX</span>
          <span className="text-slate-600">|</span>
          <span className="text-[#00FFFF]">ACTIVO</span>
        </div>
      </div>

      {/* Dossier Body: stacked on desktop/portrait, coupled 2-column grid in mobile landscape (zero scroll) */}
      <div className="sgx-bio-grid relative z-10 max-w-5xl w-full mx-auto my-auto flex flex-col gap-2 sm:gap-3.5 py-2 shrink-0">
        {/* Compact Hero Glassmorphism Bio Panel */}
        <div
          style={{
            clipPath:
              'polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 16px 100%, 0 calc(100% - 16px))'
          }}
          className="sgx-bio-hero-card p-3.5 sm:p-5 md:p-6 bg-gradient-to-br from-[#0c1626]/92 via-[#08101d]/88 to-[#05080f]/95 border border-[#00FFFF]/40 shadow-[0_0_32px_rgba(0,255,255,0.08)] relative overflow-hidden"
        >
          <div className="sgx-bio-hero-inner grid grid-cols-[auto_1fr] items-start gap-x-3.5 sm:gap-x-6 gap-y-2 sm:gap-y-2.5">
            {/* Compact Portrait Frame */}
            <div className="sgx-bio-portrait-wrap relative shrink-0 sm:row-span-3">
              <div
                style={{
                  width: 'clamp(68px, 13vh, 132px)',
                  height: 'clamp(68px, 13vh, 132px)',
                  clipPath:
                    'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 12px 100%, 0 calc(100% - 12px))',
                  boxShadow: '0 0 20px rgba(0, 255, 255, 0.3), 0 0 10px rgba(253, 204, 13, 0.2)'
                }}
                className="sgx-bio-portrait p-[2px] bg-gradient-to-br from-[#00FFFF] via-[#32527B] to-[#FDCC0D]"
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
              <div className="sgx-bio-portrait-badge hidden sm:block absolute -bottom-2 right-2 px-2 py-px rounded bg-[#05080f]/95 border border-[#FDCC0D]/80 text-[#FDCC0D] font-bold text-[9px] font-mono-telemetry tracking-wider">
                AION · SGX
              </div>
            </div>

            {/* Role Badge & Name */}
            <div className="sgx-bio-headline min-w-0 flex flex-col items-start gap-1.5 sm:gap-2 text-left self-center sm:self-start">
              <div className="sgx-bio-role-badge inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#FDCC0D]/10 border border-[#FDCC0D]/40 text-[#FDCC0D] text-[10px] sm:text-[11px] font-mono-telemetry max-w-full">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="truncate">Diseñador Interactivo & Mundos 3D</span>
              </div>

              <h1
                className="sgx-bio-title font-heading font-black text-white tracking-wide leading-tight"
                style={{ fontSize: 'clamp(1.05rem, 2.3vw, 1.85rem)' }}
              >
                Fabian Nieves Dávila <span className="text-[#00FFFF]">(Aion)</span>
              </h1>
            </div>

            {/* Concise Bio Paragraphs */}
            <div
              className="sgx-bio-copy col-span-2 sm:col-span-1 sm:col-start-2 flex flex-col gap-1.5 text-slate-200 leading-snug sm:leading-relaxed max-w-3xl text-left"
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
            <div className="sgx-bio-meta col-span-2 sm:col-span-1 sm:col-start-2 flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5 text-[10px] sm:text-[11px] font-mono-telemetry">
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

        {/* Compact Technical Arsenal Grid */}
        <div className="sgx-bio-arsenal-card p-3 sm:p-4 rounded-xl bg-[#09111e]/92 border border-[#32527B]/40 flex flex-col gap-2 sm:gap-2.5">
          <div className="flex items-center gap-2 text-emerald-400">
            <Cpu className="w-4 h-4 shrink-0" />
            <h2 className="sgx-bio-arsenal-title text-xs sm:text-sm font-heading font-bold text-white tracking-wide uppercase">
              Arsenal Técnico
            </h2>
          </div>

          <div className="sgx-bio-arsenal-grid grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
            <div className="sgx-bio-arsenal-item p-2 sm:p-2.5 rounded-lg bg-[#0f1b2e]/90 border border-slate-800 space-y-0.5">
              <div className="text-[10px] sm:text-[11px] font-mono-telemetry text-[#00FFFF] font-bold">
                3D & MOTORES
              </div>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-300 leading-snug">
                Three.js · WebGL · GLSL · PBR · Blender · UE5 · Unity
              </p>
            </div>

            <div className="sgx-bio-arsenal-item p-2 sm:p-2.5 rounded-lg bg-[#0f1b2e]/90 border border-slate-800 space-y-0.5">
              <div className="text-[10px] sm:text-[11px] font-mono-telemetry text-[#FDCC0D] font-bold">
                DESARROLLO WEB
              </div>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-300 leading-snug">
                React · TypeScript · Tailwind · Web Audio API · Vite
              </p>
            </div>

            <div className="sgx-bio-arsenal-item p-2 sm:p-2.5 rounded-lg bg-[#0f1b2e]/90 border border-slate-800 space-y-0.5">
              <div className="text-[10px] sm:text-[11px] font-mono-telemetry text-emerald-400 font-bold">
                SPATIALGINEERING
              </div>
              <p className="text-[10.5px] sm:text-[11.5px] text-slate-300 leading-snug">
                Grimorio SGX · 60 FPS · GLTF/GLB · Entornos 360°
              </p>
            </div>

            <div className="sgx-bio-arsenal-item p-2 sm:p-2.5 rounded-lg bg-[#0f1b2e]/90 border border-slate-800 space-y-0.5">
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

      {/* Bottom spacer for balanced vertical framing on tall screens */}
      <div className="h-1 shrink-0 sgx-landscape-hide-label" />
    </div>
  );
};
