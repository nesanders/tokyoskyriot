import type * as THREE from 'three';

interface Item { groupOrder: number; renderOrder: number; z: number; id: number; object: THREE.Object3D }
/**
 * Draw order for solid things: nearest first. three.js sorts by material before distance, so the
 * stands and buildings behind the court were often shaded in full and then painted over by what
 * stands in front of them. (Its material sort saves state changes; on a GPU-bound phone the
 * overdraw costs more.)
 */
export function nearestFirst(a: Item, b: Item) {
  return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id;
}
