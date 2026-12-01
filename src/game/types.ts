import * as THREE from 'three';
import type { World } from '../world/collision';
import type { Hoop } from '../world/hoop';
import type { Skater } from './skater';
import type { Ball } from './ball';

export interface Intent {
  moveX: number; moveZ: number; // desired world direction (x,z), magnitude 0..1
  jump: boolean; jumpPressed: boolean;
  shoot: boolean; shootPressed: boolean; shootReleased: boolean;
  passPressed: boolean;
  stealPressed: boolean;
  boost: boolean;
  trickPressed: boolean;
  passTarget: Skater | null;
}

export const emptyIntent = (): Intent => ({
  moveX: 0, moveZ: 0, jump: false, jumpPressed: false, shoot: false, shootPressed: false, shootReleased: false,
  passPressed: false, stealPressed: false, boost: false, trickPressed: false, passTarget: null,
});

export interface GameCtx {
  /** simulation seconds per real second (game speed / slow motion) */
  readonly timeScale?: number;
  world: World;
  ball: Ball;
  skaters: Skater[];
  time: number;
  attackHoop(team: number): Hoop;
  defendHoop(team: number): Hoop;
  releaseShot(s: Skater, quality: number, perfect: boolean): void;
  pass(s: Skater, target: Skater | null): void;
  trySteal(s: Skater): void;
  dunkSlam(s: Skater): void;
  fumble(s: Skater, dir?: THREE.Vector3): void;
  callForBall(s: Skater): void;
  styleEvent(s: Skater, text: string, points: number): void;
  comboBanked(s: Skater, points: number, names: string[]): void;
  sfx(name: string, pos?: THREE.Vector3, vol?: number): void;
  sparks(pos: THREE.Vector3, dir: THREE.Vector3, n: number): void;
  canAct(): boolean;
  /** mid-dunk: returns true if a defender stuffs it */
  contestDunk(s: Skater, blockersOnly?: boolean): boolean;
}
