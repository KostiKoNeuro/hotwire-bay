/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// CITYMAP v1 — the authored street skeleton of Hotwire Bay (ARCHITECTURE §3.3, §3.4). Owner: Opus.
// Layout changes to streets, POIs, approaches and landmarks are agreed in team/CHAT.md first.
// Axes: meters, Y up, north = −Z, east = +X. Heading h: forward = (sin h, cos h).
const PI = Math.PI;

export const PROFILES = {
  // half = curb half-width, lanes = lane-center offsets to the driver's right, park = parking bay center offset,
  // walk = sidewalk width, furniture = outer strip at the curb where props live.
  local: { half: 6.5, lanes: [2.55], park: 5.15, walk: 4.5, furniture: 1.2 },
  avenue: { half: 10.0, lanes: [2.0, 5.4], park: 8.5, walk: 5.0, furniture: 1.2 },
  coast: { half: 6.5, lanes: [2.55], park: 5.15, parkSides: ['W'], walk: 4.5, walkE: 0, furniture: 1.2 },
  deck: { half: 9.0, lanes: [2.55], park: null, walk: 0, furniture: 0 },
  alley: { half: 4.0, lanes: [0], park: null, walk: 0, furniture: 0 },
};

const NS = [
  [-504, 'Foundry Road', 'local'], [-432, 'Crane Street', 'local'], [-360, 'Port Street', 'local'],
  [-288, 'Coral Road', 'local'], [-216, 'Vega Avenue', 'local'], [-144, 'Grand Avenue', 'avenue'],
  [-72, 'Marina Drive', 'local'], [0, 'Ocean Drive', 'coast'],
];
const EW = [
  [-288, 'Border Blvd', 'local'], [-216, 'Westway', 'local'], [-144, 'Silver Street', 'local'],
  [-72, 'Market Street', 'local'], [0, 'Palma Way', 'local'], [72, 'Sunset Blvd', 'avenue'],
  [144, 'Signal Street', 'local'], [216, 'Mercury Road', 'local'], [288, 'Harbor Road', 'local'],
];

export const CITYMAP = {
  rev: 1,
  seed: 1,
  bounds: { x0: -560, x1: 230, z0: -340, z1: 440 },
  waterY: -0.6,
  seabedY: -7,
  curbY: 0.15,
  grid: { cell: 72, xs: NS.map((s) => s[0]), zs: EW.map((s) => s[0]) },
  streetsNS: NS.map(([x, name, profile]) => ({ x, name, profile })),
  streetsEW: EW.map(([z, name, profile]) => ({ z, name, profile })),
  crosswalk: 4,
  coast: { promenade: [6.5, 15], beach: [15, 30], seaX: 30, harborZ: 330, quayZ: [294.5, 330], promenadeY: 0.15 },
  // Signal Street causeway to Radio Pier (world.causeway = 'jump' | 'deck')
  causeway: { z: 144, half: 9, x0: 6.5, riseFrom: 15, riseTo: 40, deckY: 2.0, rampX: [44, 66], rampRise: 0.238,
    gap: [66, 86], board: 76, island: [162, 111, 216, 177], islandY: 2.0 },
  oldPier: { rect: [-186, 330, -174, 420], y: 0.15, lip: [408, 420], lipRise: 1.4 },
  walls: [
    { id: 'wall_north', rect: [-600, -360, 240, -300], h: 14, why: 'hills north of Border Blvd' },
    { id: 'wall_west', rect: [-620, -360, -516, 300], h: 14, why: 'hills west of Foundry Road' },
  ],
  districts: [
    { id: 'radio', name: 'Radio Pier', rect: [30, 100, 230, 190] },
    { id: 'harbor', name: 'Port Sable', rect: [-560, 294.5, 30, 440] },
    { id: 'solana', name: 'Solana Beach', rect: [-72, -300, 40, 294.5] },
    { id: 'iron', name: 'Iron Flats', rect: [-560, -300, -360, 294.5] },
    { id: 'dragon', name: 'Dragon Strip', rect: [-216, -216, -72, -144] },
    { id: 'heights', name: 'The Heights', rect: [-360, -300, -72, -216] },
    { id: 'heights2', name: 'The Heights', rect: [-360, -216, -216, -144] },
    { id: 'downtown', name: 'Downtown', rect: [-216, -144, -72, 144] },
    { id: 'gardens', name: 'Silver Gardens', rect: [-360, -144, -216, 144] },
    { id: 'rosa', name: 'Port Rosa', rect: [-360, 144, -72, 294.5] },
  ],
  // Gameplay anchors. { x, z, h, clear (radius), approach:[x,z] on a road, district, kind }
  pois: {
    spawn_opening: { x: -7.9, z: 118, h: PI / 2, clear: 1.2, approach: [-2.55, 118], district: 'solana', kind: 'spawn' },
    safehouse: { x: -9.0, z: 96, h: PI / 2, clear: 2.0, approach: [-2.55, 96], district: 'solana', kind: 'safehouse' },
    police_hq: { x: -156.5, z: -36, h: PI / 2, clear: 2.0, approach: [-146, -36], district: 'downtown', kind: 'police' },
    respawn_police: { x: -156.5, z: -28, h: PI / 2, clear: 1.5, approach: [-146, -28], district: 'downtown', kind: 'respawn' },
    hospital: { x: -252, z: 59.5, h: 0, clear: 2.0, approach: [-252, 66], district: 'gardens', kind: 'hospital' },
    respawn_hospital: { x: -244, z: 59.5, h: 0, clear: 1.5, approach: [-244, 66], district: 'gardens', kind: 'respawn' },
    lucky_dragon: { x: -108, z: -146.5, h: -PI / 2, clear: 5, approach: [-108, -146.5], district: 'dragon', kind: 'casino' },
    vance_mansion: { x: -324, z: -230, h: PI, clear: 3, approach: [-324, -218.5], district: 'heights', kind: 'mansion' },
    ammu: { x: -180, z: 152.5, h: PI, clear: 2, approach: [-180, 146.5], district: 'rosa', kind: 'shop' },
    construction: { x: -396, z: -180, h: PI / 2, clear: 3, approach: [-396, -146.5], district: 'iron', kind: 'stunt' },
    respray: { x: -396, z: 13, h: PI, clear: 3, approach: [-396, 2.55], district: 'iron', kind: 'respray' },
    jammer: { x: -470, z: 200, h: 0, clear: 3, approach: [-470, 213.5], district: 'iron', kind: 'jammer' },
    ferry_terminal: { x: -305, z: 297, h: PI, clear: 3, approach: [-305, 290.5], district: 'harbor', kind: 'ferry' },
    old_pier: { x: -180, z: 336, h: 0, clear: 3, approach: [-180, 300], district: 'harbor', kind: 'pier' },
    old_pier_lip: { x: -180, z: 414, h: 0, clear: 3, approach: [-180, 300], district: 'harbor', kind: 'pier' },
    yacht: { x: -120, z: 380, h: PI / 2, clear: 6, approach: [-120, 300], district: 'harbor', kind: 'yacht' },
    lighthouse: { x: -40, z: 420, h: 0, clear: 4, approach: [-40, 300], district: 'harbor', kind: 'landmark' },
    ferris_wheel: { x: 22, z: 118, h: 0, clear: 2, approach: [2.55, 118], district: 'solana', kind: 'landmark' },
    causeway_ramp: { x: 44, z: 144, h: PI / 2, clear: 4, approach: [10, 144], district: 'radio', kind: 'ramp' },
    radio_pier: { x: 190, z: 144, h: PI / 2, clear: 4, approach: [170, 144], district: 'radio', kind: 'studio' },
  },
  // Special parked cars (the only car parked against the flow is the opening Comet, on purpose — D15).
  specialParking: [
    { id: 'comet_opening', model: 'sports', color: 0xffc400, x: -5.15, z: 116, h: PI, size: 'car' },
  ],
  // No colliders and no props in these rects.
  reserved: [
    { id: 'opening', rect: [-12.5, 106, -2.6, 126], why: 'Vega + Comet opening shot and door swing' },
    { id: 'casino_canopy', rect: [-124, -158, -92, -137], why: 'Lucky Dragon canopy lane and drop-off' },
    { id: 'causeway_runup', rect: [0, 133, 44, 155], why: 'causeway run-up' },
    { id: 'old_pier', rect: [-185.5, 294.5, -174.5, 422], why: 'old pier deck and approach' },
    { id: 'hq_front', rect: [-161, -46, -153, -20], why: 'police HQ steps and respawn' },
    { id: 'hospital_front', rect: [-264, 56, -232, 63], why: 'hospital canopy and respawn' },
    { id: 'safehouse_front', rect: [-12.5, 90, -2.6, 102], why: 'safehouse garage door' },
  ],
  stuntRamps: [
    { id: 'ramp_construction_a', x: -420, z: -186, h: PI / 2, w: 6, len: 11, rise: 2.4, kind: 'stunt' },
    // round 5: turned north (it faced the yard's containers): run up from Market Street, hop the containers onto Silver Street
    { id: 'ramp_construction_b', x: -470, z: -107, h: PI, w: 6, len: 11, rise: 2.6, kind: 'stunt' },
    // round 5: unique stunt jumps on the open beach (no colliders, props or parking between x 15 and 30)
    // (run-ups stay clear of the Ferris wheel at z 118 and the causeway band z 135-153)
    { id: 'ramp_beach_north', x: 22, z: 10, h: PI, w: 6, len: 12, rise: 3.0, kind: 'stunt' },
    { id: 'ramp_beach_south', x: 22, z: 232, h: 0, w: 6, len: 12, rise: 3.0, kind: 'stunt' },
  ],
};
