/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Shared Three.js Stage Utility
 * Centralizes WebGLRenderer initialization, capped devicePixelRatio, software-GL detection,
 * RoomEnvironment PMREM lighting, resize handling, WebGL context-loss protection, and GPU cleanup.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface ThreeStageOptions {
  exposure?: number;
  maxPixelRatio?: number;
  antialias?: boolean;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface ThreeStageHandle {
  renderer: THREE.WebGLRenderer;
  envTarget: THREE.WebGLRenderTarget;
  isSoftwareGl: boolean;
  dispose: () => void;
}

export function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rawRenderer = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software|warp|mesa offscreen/i.test(rawRenderer);
  } catch {
    return false;
  }
}

export function createThreeStage(
  container: HTMLElement,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  options: ThreeStageOptions = {}
): ThreeStageHandle {
  const {
    exposure = 1.25,
    maxPixelRatio = 1.75,
    antialias = true,
    onContextLost,
    onContextRestored
  } = options;

  const renderer = new THREE.WebGLRenderer({
    antialias,
    alpha: true,
    powerPreference: 'high-performance'
  });

  const isSoftwareGl = detectSoftwareWebGL(renderer);
  const pixelRatioCap = isSoftwareGl ? 1 : maxPixelRatio;
  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  container.appendChild(renderer.domElement);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const handleResize = () => {
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };

  const handleContextLost = (event: Event) => {
    event.preventDefault();
    onContextLost?.();
  };

  const handleContextRestored = () => {
    onContextRestored?.();
  };

  window.addEventListener('resize', handleResize);
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

  const dispose = () => {
    window.removeEventListener('resize', handleResize);
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
    envTarget.dispose();
    renderer.dispose();
    if (container.contains(renderer.domElement)) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    renderer,
    envTarget,
    isSoftwareGl,
    dispose
  };
}
