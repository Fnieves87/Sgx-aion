/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Pre-allocated Zero-GC Particle Burst Pool for Ring Collection
 * Reuses a fixed pool of THREE.Points + BufferGeometry slots so collecting rings
 * never allocates geometries/materials or causes frame drops inside the render loop.
 */

import * as THREE from 'three';

interface BurstSlot {
  active: boolean;
  progress: number;
  origin: THREE.Vector3;
  directions: Float32Array;
  points: THREE.Points;
  material: THREE.PointsMaterial;
  geometry: THREE.BufferGeometry;
}

export class RingBurstPool {
  private slots: BurstSlot[] = [];
  private cursor = 0;
  private readonly particleCount: number;
  private readonly spreadRadius: number;

  constructor(
    parent: THREE.Object3D,
    poolSize = 4,
    particleCount = 20,
    spreadRadius = 6.5,
    pointSize = 0.85
  ) {
    this.particleCount = particleCount;
    this.spreadRadius = spreadRadius;

    for (let s = 0; s < poolSize; s++) {
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(particleCount * 3);
      const directions = new Float32Array(particleCount * 3);

      for (let i = 0; i < particleCount; i++) {
        const theta = (i / particleCount) * Math.PI * 2;
        const phi = ((i % 5) - 2) * 0.35;
        const dx = Math.cos(theta) * Math.cos(phi);
        const dy = Math.sin(phi) + (Math.random() - 0.5) * 0.3;
        const dz = Math.sin(theta) * Math.cos(phi);
        const len = Math.hypot(dx, dy, dz) || 1;
        directions[i * 3] = dx / len;
        directions[i * 3 + 1] = dy / len;
        directions[i * 3 + 2] = dz / len;
      }

      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

      const material = new THREE.PointsMaterial({
        color: 0xfdcc0d,
        size: pointSize,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const points = new THREE.Points(geometry, material);
      points.visible = false;
      points.frustumCulled = false;
      parent.add(points);

      this.slots.push({
        active: false,
        progress: 0,
        origin: new THREE.Vector3(),
        directions,
        points,
        material,
        geometry
      });
    }
  }

  public trigger(origin: THREE.Vector3, colorHex = 0xfdcc0d) {
    if (this.slots.length === 0) return;
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.slots.length;

    slot.active = true;
    slot.progress = 0;
    slot.origin.copy(origin);
    slot.material.color.setHex(colorHex);
    slot.material.opacity = 1;
    slot.points.visible = true;

    const posAttr = slot.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < this.particleCount; i++) {
      arr[i * 3] = origin.x;
      arr[i * 3 + 1] = origin.y;
      arr[i * 3 + 2] = origin.z;
    }
    posAttr.needsUpdate = true;
  }

  public update(delta: number) {
    for (let s = 0; s < this.slots.length; s++) {
      const slot = this.slots[s];
      if (!slot.active) continue;

      slot.progress += delta * 2.8;
      if (slot.progress >= 1) {
        slot.active = false;
        slot.points.visible = false;
        slot.material.opacity = 0;
        continue;
      }

      const ease = 1 - Math.pow(1 - slot.progress, 2);
      const dist = ease * this.spreadRadius;
      slot.material.opacity = 1 - slot.progress;

      const posAttr = slot.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const dirs = slot.directions;
      const ox = slot.origin.x;
      const oy = slot.origin.y;
      const oz = slot.origin.z;

      for (let i = 0; i < this.particleCount; i++) {
        const idx = i * 3;
        arr[idx] = ox + dirs[idx] * dist;
        arr[idx + 1] = oy + dirs[idx + 1] * dist;
        arr[idx + 2] = oz + dirs[idx + 2] * dist;
      }
      posAttr.needsUpdate = true;
    }
  }

  public dispose() {
    for (let s = 0; s < this.slots.length; s++) {
      const slot = this.slots[s];
      slot.points.parent?.remove(slot.points);
      slot.geometry.dispose();
      slot.material.dispose();
    }
    this.slots = [];
  }
}
