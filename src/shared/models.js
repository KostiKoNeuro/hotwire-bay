// Vehicle + ped model registry (ARCHITECTURE §4.11).
// Physics fields (Opus): L, W, H, wheelbase, wheelR, mass(kg), handling. Visual fields (Astra): seats, doors, paint...
// Model space: +Z forward, +X = LEFT side (driver side), origin on the ground under the body center.

/** Handling table (Opus). max m/s, acc m/s², steer rad, armor = damage divisor, grip lateral decay. */
export const HANDLING = {
  compact: { max: 36, acc: 10, steer: 0.62, armor: 1.0, grip: 6.5 },
  sedan: { max: 42, acc: 12, steer: 0.58, armor: 1.0, grip: 6.5 },
  muscle: { max: 52, acc: 17, steer: 0.55, armor: 1.1, grip: 5.6 },
  sports: { max: 58, acc: 19, steer: 0.56, armor: 1.0, grip: 7.0 },
  van: { max: 30, acc: 8, steer: 0.60, armor: 1.4, grip: 6.0 },
  suv: { max: 46, acc: 15, steer: 0.55, armor: 1.5, grip: 6.2 },
  police: { max: 54, acc: 18, steer: 0.60, armor: 1.3, grip: 7.0 },
  aurum: { max: 64, acc: 22, steer: 0.56, armor: 1.1, grip: 7.2 },
  limo: { max: 40, acc: 13, steer: 0.50, armor: 1.0, grip: 6.0 },
  swat: { max: 40, acc: 13, steer: 0.55, armor: 2.4, grip: 6.4 },
};

// Seat and door sockets share the cabin construction used by the renderer.
function cabin(W, H, L, handling) {
  const low = H < 1.3,
    tall = H > 1.7,
    long = L > 6;
  const hipY = low ? 0.36 : tall ? H * 0.36 : 0.51;
  const z = long ? 1.38 : handling === 'van' ? 0.91 : tall ? 0.43 : low ? -0.08 : 0.18;
  const len = low ? 1.48 : handling === 'muscle' ? 1.46 : 1.18;
  const hinge = z + len * 0.64,
    belt = low ? 0.72 : tall ? H * 0.55 : H * 0.654;
  return {
    belt,
    seats: [1, -1, 1, -1].map((s, id) => ({ id, hip: [s * W * 0.216, hipY, id < 2 ? z : long ? -1.42 : z - 0.92] })),
    doors: [1, -1].map((s) => ({
      side: s === 1 ? 'L' : 'R',
      hinge: [s * (W / 2 - 0.034), belt, hinge],
      len,
      entry: [s * (W / 2 + 0.58), hinge - len + 0.14],
    })),
  };
}
const V = (name, L, W, H, wheelbase, wheelR, handling, mass, extra = {}) => ({
  name, L, W, H, wheelbase, wheelR, handling, mass,
  axleF: wheelbase / 2, axleR: -wheelbase / 2, track: W - 0.25,
  ...cabin(W, H, L, handling),
  ...extra,
});

export const VEHICLES = {
  compact: V('Metro', 3.9, 1.8, 1.45, 2.45, 0.32, 'compact', 1000, { colors: [0x4ab0d0, 0xe8e8e8, 0xd04040, 0x80c050, 0xf0c040, 0xff8ac0] }),
  sedan: V('Ferro', 4.7, 1.9, 1.45, 2.80, 0.36, 'sedan', 1300, { colors: [0x2a3a5a, 0x8a8a90, 0x5a1a1a, 0xe8e8e8, 0x1a1a1a, 0x3a5a3a] }),
  taxi: V('Yellow Cab', 4.7, 1.9, 1.45, 2.80, 0.36, 'sedan', 1300, { colors: [0xffc400] }),
  muscle: V('Baron V8', 4.9, 2.0, 1.35, 2.90, 0.40, 'muscle', 1450, { colors: [0xd02a1a, 0x1a1a1a, 0x2a6ad0, 0xff7a00] }),
  sports: V('Comet GT', 4.5, 2.0, 1.15, 2.65, 0.36, 'sports', 1200, { colors: [0xffc400, 0x10c0a0, 0xff3a3a, 0xffffff, 0x8a2aff] }),
  convertible: V('Riviera', 4.5, 2.0, 1.10, 2.65, 0.36, 'sports', 1200, { colors: [0xf4efe2, 0xe05a7a, 0x4ab0d0] }),
  van: V('Roadie', 5.3, 2.1, 2.30, 3.20, 0.38, 'van', 2100, { colors: [0xe8e8e8, 0x8a6a4a, 0x2a5a8a] }),
  suv: V('Bison', 5.0, 2.1, 1.90, 2.95, 0.42, 'suv', 1900, { colors: [0x111111, 0x3a3a3a, 0x5a5a4a] }),
  police: V('Interceptor', 4.9, 2.0, 1.45, 2.90, 0.38, 'police', 1550, { colors: [0x111418] }),
  aurum: V('Aurum V12', 4.6, 2.05, 1.10, 2.70, 0.38, 'aurum', 1300, { colors: [0xd9b45a] }),
  limo: V('Regent Limo', 7.6, 2.15, 1.50, 4.90, 0.38, 'limo', 3200, { colors: [0x0a0a0c] }),
  // SWAT van (round 2): van body and cabin sockets, armored handling
  swat: { ...V('SWAT Van', 5.3, 2.1, 2.30, 3.20, 0.38, 'van', 2600, { colors: [0x1a2841] }), handling: 'swat' },
};
export const TRAFFIC_MODELS = ['compact', 'compact', 'sedan', 'sedan', 'sedan', 'taxi', 'van', 'suv', 'muscle', 'sports', 'convertible'];
export const PARKED_MODELS = ['compact', 'sedan', 'sedan', 'taxi', 'van', 'suv', 'muscle', 'sports', 'convertible', 'compact'];

export const PEDS = {
  hero: { name: 'Vega', health: 100 },
  civ: { name: 'Civilian', health: 60 },
  cop: { name: 'Officer', health: 100 },
  swat: { name: 'SWAT', health: 150 },
  lotus: { name: 'Lotus', health: 100 },
  vance: { name: 'Councilman Vance', health: 100 },
  hale: { name: 'Detective Hale', health: 100 },
  lux: { name: 'Lux', health: 100 },
  driver: { name: 'Limo driver', health: 100 },
};
export const PED_RADIUS = 0.35;
