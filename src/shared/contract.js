/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
// THE CONTRACT (shared). Event names, timing, enums, bit masks. See team/ARCHITECTURE.md §4.
export const CONTRACT_VERSION = 1;

/** Car entry/exit timeline (ARCHITECTURE §4.5). Beats are seconds from t0. */
export const TIMING = {
  enter: { dur: 0.75, beats: { reach: 0.13, open: 0.29, seat: 0.53, close: 0.75 } },
  jack: { dur: 1.25, beats: { reach: 0.13, open: 0.29, victimOut: 0.75, seat: 0.95, close: 1.25 } },
  jacked: { dur: 0.75, beats: { start: 0.29, out: 0.75 } },
  exit: { dur: 0.60, beats: { open: 0.20, seat: 0.30, out: 0.45, close: 0.60 } },
  bail: { dur: 0.50, beats: { open: 0.10, seat: 0.25, out: 0.25, close: 0.50 } },
  doorClose: 0.25,       // door closes over this time after cancel / exit
  bailSpeed: 15 / 3.6,   // m/s: exiting faster than this is a bail
};

export const EVENTS = [
  'enter:start', 'enter:cancel', 'enter:end', 'exit', 'jack:throw',
  'vehicle:crash', 'vehicle:part', 'vehicle:glass', 'vehicle:fire', 'vehicle:land', 'vehicle:splash',
  'explosion', 'ped:hit', 'ped:die', 'shot', 'prop:break', 'glass:break', 'board:break',
  'wanted:change', 'wanted:evaded', 'busted', 'wasted', 'respawn', 'stunt',
  'mission:start', 'mission:step', 'mission:pass', 'mission:fail', 'checkpoint',
  'cutscene:start', 'cutscene:end', 'dialog', 'phone', 'pickup', 'cash',
  'heli:spawn', 'heli:leave', 'siren', 'horn', 'nitro', 'alarm', 'radio', 'world:change', 'toast', 'reset',
  // round 2
  'vehicle:respray', 'vehicle:flat', 'weapon:reload', 'weapon:empty', 'weapon:switch', 'shop:buy', 'witness:call', 'roadblock',
  // round 4
  'dialog:stop', 'broadcast', 'credits',
];

/** vehicle.missing bitmask */
export const PARTS = { bumperF: 1, bumperR: 2, hood: 4, trunk: 8, doorFL: 16, doorFR: 32, doorRL: 64, doorRR: 128,
  wheelFL: 256, wheelFR: 512, wheelRL: 1024, wheelRR: 2048 };
/** vehicle.glass bitmask (set bit = broken) */
export const PANES = { windshield: 1, rear: 2, sideFL: 4, sideFR: 8, sideRL: 16, sideRR: 32 };
/** vehicle.onGround bitmask */
export const WHEELS = { FL: 1, FR: 2, RL: 4, RR: 8 };

export const MODES = ['boot', 'title', 'intro', 'play', 'cutscene', 'dead', 'busted', 'end'];
export const PED_ANIMS = ['idle', 'walk', 'run', 'sprint', 'jump', 'fall', 'ragdoll', 'getup', 'dead', 'panic', 'cower',
  'handsUp', 'punch', 'aim', 'shoot', 'reload', 'throw', 'sit', 'swim', 'talk', 'phone', 'wave'];
export const ROLES = ['parked', 'traffic', 'police', 'mission', 'wreck', 'player'];

/** Police cars wanted per star level (index = stars) */
export const POLICE_BY_STARS = [0, 2, 3, 4, 6, 7];

/** Player weapons (round 2). Slots match keys 1-5. Ammo: player.weapons[id] = reserve (grenade: count), player.clip = loaded. */
export const WEAPON_ORDER = ['fists', 'pistol', 'smg', 'shotgun', 'grenade', 'rpg']; // round 6: rpg = slot 6
