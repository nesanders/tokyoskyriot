// Central tuning values. Everything gameplay-feel related lives here so it can be tweaked in one place.

export const GAME_TITLE = 'TOKYO SKY RIOT';
export const GAME_SUBTITLE = 'STREET HOOPS ON WHEELS';

export const PHYS = {
  gravity: 18,
  ballGravity: 13.5,
  skaterRadius: 0.42,
  maxSpeed: 12.5,
  boostSpeed: 19,
  accel: 16,
  boostAccel: 30,
  coastDecel: 2.2,
  brakeDecel: 22,
  turnRate: 7.6, // rad/s at low speed
  turnRateFast: 4.8, // rad/s at max speed (turning circle ~2.6 m at top speed)
  airControl: 5,
  jumpSpeed: 8.6,
  shotJumpSpeed: 6.2,
  stepHeight: 0.5,
  groundSnap: 0.18,
  maxSubstep: 0.1, // metres of horizontal travel per physics substep
  grindMinSpeed: 7,
  grindAccelSlope: 14,
  grindFriction: 0.4,
  railCatchRadius: 0.55,
  railMagnet: 1.4,
  boostDrain: 0.38, // per second
  boostRegen: 0.03, // passive per second
};

export const BALL = {
  radius: 0.16,
  restitution: 0.72,
  rimRestitution: 0.55,
  boardRestitution: 0.6,
  pickupRadius: 1.0,
  catchRadius: 1.25,
  stealRange: 2.2,
  passSpeed: 19,
};

export const HOOP = {
  rimHeight: 3.05,
  rimRadius: 0.27,
  rimTube: 0.025,
  boardWidth: 1.8,
  boardHeight: 1.05,
  boardOffset: 0.42, // rim centre -> board face
  dunkRangeGround: 3.3,
  dunkRangeAir: 4.9,
  threePointRadius: 7.2,
};

export const MATCH = {
  length: 180, // seconds
  shotClock: 20,
  scoredPause: 1.6,
  inboundProtect: 1.4,
};

/** Style bank: tricks pulled while carrying the ball pay bonus points on the bucket. */
export const BANK = {
  /** tricks needed for +1, +2, +3 */
  steps: [2, 4, 6],
  /** basketball plays, and plain hops, are not tricks */
  skip: new Set(['SCORE', 'FROM DOWNTOWN', 'STEAL!', 'INTERCEPT!', 'DEFLECTED!', 'REJECTED!', 'STUFFED!', 'BODY CHECK!', 'BOOST RING', 'AIR']),
};
export function bankBonus(n: number) { return BANK.steps.filter((k) => n >= k).length; }

export const STYLE = {
  comboWindow: 1.1, // seconds on the ground before a combo banks
  grindPerSec: 120,
  airPerSec: 90,
  spinPer180: 150,
  boostPerPoint: 1 / 1800,
  funkPerPoint: 1 / 3200,
};

export const COLORS = {
  ink: 0x14082b,
  teamA: { main: 0xffd400, accent: 0xff2e88, dark: 0x2a1a6e, name: 'RHYTHM RAIDERS', short: 'RAIDERS', css: '#ffd400' },
  teamB: { main: 0x1ee3ff, accent: 0xff4d2e, dark: 0x16304f, name: 'CHROME KOI', short: 'KOI', css: '#1ee3ff' },
};
