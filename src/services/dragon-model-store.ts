/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Dragon GLB Model Store & Transactional Loader
 * - Uses Cloudflare R2 primary dragon model ("Aion Flyer.glb") across all scenes and reloads
 * - Provides CORS-safe GLTFLoader + Google CDN DRACOLoader + deep .dispose() GPU cleanup
 * - Uses THREE.Cache to avoid redundant network fetches across scene switches
 */

import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { CLOUDFLARE_DRAGON_MODEL } from '../config/cloudflare-assets';
import { storageManager } from './storage-manager';

THREE.Cache.enabled = true;

export const DRACO_DECODER_URL = 'https://www.gstatic.com/draco/versioned/decoders/1.5.6/';
export const DRAGON_MODEL_PERSIST_KEY = 'sgx_admin_custom_dragon_v1';
const DRAGON_PERSIST_BLOB_ID = 'sgx_admin_custom_dragon_glb_v1';

export interface DragonStatusNotice {
  id: number;
  kind: 'info' | 'success' | 'error';
  message: string;
}

export interface DragonStoreSnapshot {
  blobUrl: string | null;
  fileName: string | null;
  isLoading: boolean;
  notice: DragonStatusNotice | null;
}

/**
 * Deeply disposes all unique BufferGeometries, Materials, and Material Textures
 * inside a Three.js Object3D hierarchy (Grimorio Cap. II & XIV).
 */
export function deepDisposeObject(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of matList) {
        if (!mat) continue;
        materials.add(mat);
        const rec = mat as unknown as Record<string, unknown>;
        for (const key of Object.keys(rec)) {
          const val = rec[key];
          if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
            textures.add(val as THREE.Texture);
          }
        }
      }
    }
  });

  textures.forEach((tex) => tex.dispose());
  materials.forEach((mat) => mat.dispose());
  geometries.forEach((geo) => geo.dispose());
}

/**
 * Creates a CORS-safe GLTFLoader configured with Google CDN DRACOLoader.
 */
export function createConfiguredGlbLoader(): {
  gltfLoader: GLTFLoader;
  dracoLoader: DRACOLoader;
} {
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_DECODER_URL);
  dracoLoader.setCrossOrigin('anonymous');

  const gltfLoader = new GLTFLoader();
  gltfLoader.setCrossOrigin('anonymous');
  gltfLoader.setDRACOLoader(dracoLoader);

  return { gltfLoader, dracoLoader };
}

class SGXDragonModelStore {
  private currentBlobUrl: string | null = CLOUDFLARE_DRAGON_MODEL.url;
  private currentFileName: string | null = CLOUDFLARE_DRAGON_MODEL.fileName;
  private isLoading: boolean = false;
  private notice: DragonStatusNotice | null = null;

  private modelListeners: Set<(blobUrl: string | null) => void> = new Set();
  private snapshotListeners: Set<(snap: DragonStoreSnapshot) => void> = new Set();

  constructor() {
    this.clearLegacyOverrides();
  }

  private clearLegacyOverrides(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(DRAGON_MODEL_PERSIST_KEY);
    } catch {
      // Safe no-op
    }
    void storageManager.deleteGlbBlob(DRAGON_PERSIST_BLOB_ID);
  }

  public getSnapshot(): DragonStoreSnapshot {
    return {
      blobUrl: this.currentBlobUrl,
      fileName: this.currentFileName,
      isLoading: this.isLoading,
      notice: this.notice
    };
  }

  public getCurrentBlobUrl(): string | null {
    return this.currentBlobUrl || CLOUDFLARE_DRAGON_MODEL.url;
  }

  public getCurrentFileName(): string {
    return this.currentFileName || CLOUDFLARE_DRAGON_MODEL.fileName;
  }

  public subscribeModel(listener: (blobUrl: string | null) => void): () => void {
    this.modelListeners.add(listener);
    return () => {
      this.modelListeners.delete(listener);
    };
  }

  public subscribeSnapshot(listener: (snap: DragonStoreSnapshot) => void): () => void {
    this.snapshotListeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    this.snapshotListeners.forEach((cb) => cb(snap));
  }

  public revokeStaleUrl(oldUrl: string | null): void {
    if (!oldUrl || oldUrl === this.currentBlobUrl || !oldUrl.startsWith('blob:')) return;
    try {
      URL.revokeObjectURL(oldUrl);
    } catch {
      // Safe no-op
    }
  }

  public restoreDefault(): void {
    this.clearLegacyOverrides();
    this.currentBlobUrl = CLOUDFLARE_DRAGON_MODEL.url;
    this.currentFileName = CLOUDFLARE_DRAGON_MODEL.fileName;
    this.isLoading = false;
    this.modelListeners.forEach((cb) => cb(this.currentBlobUrl));
    this.emitSnapshot();
  }
}

export const dragonModelStore = new SGXDragonModelStore();

export function useDragonModelStore(): DragonStoreSnapshot {
  const [snapshot, setSnapshot] = useState<DragonStoreSnapshot>(() =>
    dragonModelStore.getSnapshot()
  );

  useEffect(() => {
    return dragonModelStore.subscribeSnapshot(setSnapshot);
  }, []);

  return snapshot;
}
