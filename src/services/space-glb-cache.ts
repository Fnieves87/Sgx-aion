/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Shared GLB Template Cache & THREE.InstancedMesh Starfield Builder
 * - Downloads Star.glb and Asteroid.glb at most once via CORS-safe GLTFLoader + DRACOLoader
 * - Normalizes mesh hierarchy into origin-centered unit-scale BufferGeometries
 * - Builds 60 FPS InstancedMesh fields with zero per-frame allocations & safe .dispose()
 */

import * as THREE from 'three';
import { CLOUDFLARE_STAR_MODEL } from '../config/cloudflare-assets';
import { createConfiguredGlbLoader, deepDisposeObject } from './dragon-model-store';

export interface NormalizedGlbPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

const templateCache = new Map<string, Promise<NormalizedGlbPart[] | null>>();

const _normRootMat = new THREE.Matrix4();
const _normPartMat = new THREE.Matrix4();
const _normBox = new THREE.Box3();
const _normCenter = new THREE.Vector3();
const _normSize = new THREE.Vector3();

function cloneCleanMaterial(sourceMat: THREE.Material | undefined): THREE.Material {
  if (!sourceMat) {
    return new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.15
    });
  }
  const cloned = sourceMat.clone();
  cloned.needsUpdate = true;
  return cloned;
}

/**
 * Loads and caches normalized geometry/material parts for a Cloudflare GLB model.
 * The returned template parts remain cached in memory; callers clone geometries/materials
 * per scene so each scene can safely call .dispose() on unmount.
 */
export function loadSpaceGlbParts(url: string): Promise<NormalizedGlbPart[] | null> {
  const existing = templateCache.get(url);
  if (existing) return existing;

  const promise = new Promise<NormalizedGlbPart[] | null>((resolve) => {
    const { gltfLoader, dracoLoader } = createConfiguredGlbLoader();

    try {
      gltfLoader.load(
        url,
        (gltf) => {
          try {
            if (!gltf?.scene) {
              dracoLoader.dispose();
              resolve(null);
              return;
            }

            const root = gltf.scene;
            root.updateMatrixWorld(true);
            _normBox.setFromObject(root);

            if (_normBox.isEmpty()) {
              deepDisposeObject(root);
              dracoLoader.dispose();
              resolve(null);
              return;
            }

            _normBox.getCenter(_normCenter);
            _normBox.getSize(_normSize);
            const maxDim = Math.max(_normSize.x, _normSize.y, _normSize.z, 0.0001);
            const invScale = 1 / maxDim;

            // Matrix that centers root at origin and scales max dimension to 1.0
            _normRootMat.makeScale(invScale, invScale, invScale);
            _normRootMat.multiply(
              new THREE.Matrix4().makeTranslation(-_normCenter.x, -_normCenter.y, -_normCenter.z)
            );

            const parts: NormalizedGlbPart[] = [];
            root.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                if (!mesh.geometry) return;

                const bakedGeo = mesh.geometry.clone();
                _normPartMat.multiplyMatrices(_normRootMat, mesh.matrixWorld);
                bakedGeo.applyMatrix4(_normPartMat);
                bakedGeo.computeBoundingBox();
                bakedGeo.computeBoundingSphere();

                const rawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
                const partMat = cloneCleanMaterial(rawMat);
                parts.push({
                  geometry: bakedGeo,
                  material: partMat
                });
              }
            });

            deepDisposeObject(root);
            dracoLoader.dispose();
            resolve(parts.length > 0 ? parts : null);
          } catch {
            dracoLoader.dispose();
            resolve(null);
          }
        },
        undefined,
        () => {
          dracoLoader.dispose();
          resolve(null);
        }
      );
    } catch {
      dracoLoader.dispose();
      resolve(null);
    }
  });

  templateCache.set(url, promise);
  return promise;
}

export interface StarfieldInstancedOptions {
  scene: THREE.Scene;
  positions: Float32Array;
  colors?: Float32Array;
  scales?: Float32Array;
  baseScale?: number;
  tintHex?: number;
  opacity?: number;
  fog?: boolean;
}

export interface StarfieldInstancedHandle {
  group: THREE.Group;
  setOpacity: (opacity: number) => void;
  setScaleMultiplier: (multiplier: number) => void;
  dispose: () => void;
}

const _starMat4 = new THREE.Matrix4();
const _starPos = new THREE.Vector3();
const _starQuat = new THREE.Quaternion();
const _starEuler = new THREE.Euler();
const _starScale = new THREE.Vector3();
const _starColor = new THREE.Color();

/**
 * Replaces legacy square Points starfields with a single-draw-call THREE.InstancedMesh
 * field driven by Star.glb loaded once from Cloudflare R2.
 */
export function createStarfieldFromGlb(options: StarfieldInstancedOptions): StarfieldInstancedHandle {
  const {
    scene,
    positions,
    colors,
    scales,
    baseScale = 1.4,
    tintHex = 0xffffff,
    opacity = 0.95,
    fog = false
  } = options;

  const group = new THREE.Group();
  scene.add(group);

  const count = Math.floor(positions.length / 3);
  const createdGeometries: THREE.BufferGeometry[] = [];
  const createdMaterials: THREE.Material[] = [];
  const createdMeshes: THREE.InstancedMesh[] = [];
  let disposed = false;
  let currentOpacity = opacity;

  // Pre-compute deterministic random rotations per star so every star has varied silhouette
  const rotSeed = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    rotSeed[i * 3] = Math.random() * Math.PI * 2;
    rotSeed[i * 3 + 1] = Math.random() * Math.PI * 2;
    rotSeed[i * 3 + 2] = Math.random() * Math.PI * 2;
  }

  void loadSpaceGlbParts(CLOUDFLARE_STAR_MODEL.url).then((parts) => {
    if (disposed || !parts || parts.length === 0) return;

    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      const geo = part.geometry.clone();
      const mat = part.material.clone();

      if ('fog' in mat) {
        (mat as THREE.MeshStandardMaterial).fog = fog;
      }
      if (currentOpacity < 1) {
        mat.transparent = true;
        mat.opacity = currentOpacity;
      }

      if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
        mat.color.setHex(colors ? 0xffffff : tintHex);
        mat.roughness = Math.min(mat.roughness ?? 0.35, 0.35);
        mat.metalness = Math.min(mat.metalness ?? 0.2, 0.25);
        mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.85);
        // If uncolored uniformly, apply soft emissive boost; otherwise keep emissive subtle so instanceColor shines
        if (colors) {
          mat.emissive.setHex(0x1e293b);
          mat.emissiveIntensity = 0.28;
        } else {
          mat.emissive.setHex(tintHex);
          mat.emissiveIntensity = 0.45;
        }
        mat.needsUpdate = true;
      } else if (mat instanceof THREE.MeshBasicMaterial) {
        mat.color.setHex(colors ? 0xffffff : tintHex);
        mat.needsUpdate = true;
      }

      const inst = new THREE.InstancedMesh(geo, mat, count);
      inst.frustumCulled = false;

      for (let i = 0; i < count; i++) {
        const px = positions[i * 3];
        const py = positions[i * 3 + 1];
        const pz = positions[i * 3 + 2];
        const s = scales ? scales[i] * baseScale : baseScale * (0.65 + ((i * 37) % 100) / 110);

        _starPos.set(px, py, pz);
        _starEuler.set(rotSeed[i * 3], rotSeed[i * 3 + 1], rotSeed[i * 3 + 2]);
        _starQuat.setFromEuler(_starEuler);
        _starScale.set(s, s, s);
        _starMat4.compose(_starPos, _starQuat, _starScale);
        inst.setMatrixAt(i, _starMat4);

        if (colors) {
          _starColor.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
          inst.setColorAt(i, _starColor);
        }
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) {
        inst.instanceColor.needsUpdate = true;
      }

      createdGeometries.push(geo);
      createdMaterials.push(mat);
      createdMeshes.push(inst);
      group.add(inst);
    }
  });

  const setOpacity = (nextOpacity: number) => {
    currentOpacity = nextOpacity;
    for (let i = 0; i < createdMaterials.length; i++) {
      const m = createdMaterials[i];
      if (!m.transparent) m.transparent = true;
      m.opacity = nextOpacity;
    }
  };

  const setScaleMultiplier = (multiplier: number) => {
    group.scale.setScalar(multiplier);
  };

  const dispose = () => {
    disposed = true;
    for (let i = 0; i < createdMeshes.length; i++) {
      createdMeshes[i].dispose();
      group.remove(createdMeshes[i]);
    }
    for (let i = 0; i < createdGeometries.length; i++) {
      createdGeometries[i].dispose();
    }
    for (let i = 0; i < createdMaterials.length; i++) {
      createdMaterials[i].dispose();
    }
    createdMeshes.length = 0;
    createdGeometries.length = 0;
    createdMaterials.length = 0;
    scene.remove(group);
  };

  return {
    group,
    setOpacity,
    setScaleMultiplier,
    dispose
  };
}
