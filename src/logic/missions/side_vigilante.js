// Vigilante (round 5, side job): in any police car press J. A suspect car flees across town; wreck it or take the
// driver out before the clock runs out. Every level pays more, from level 3 the suspects shoot back. Ends when the
// time runs out or you leave the cruiser (that is the normal end: "VIGILANTE OVER"). Opus.
import { spawnLaneCar, aiChase } from '../actors/traffic.js';
import { speedOf } from '../vehicles/physics.js';
import { setUpper, npcFire } from '../combat/weapons.js';

const MODELS = ['sedan', 'muscle', 'suv', 'sports', 'compact', 'muscle'];
const isCruiser = (v) => !!v && (v.model === 'police' || v.model === 'swat');

function spawnSuspect(G, ctx) {
  const s = G.state, pp = G.playerPos();
  const model = MODELS[(ctx.level - 1) % MODELS.length];
  const v = spawnLaneCar(G, pp, 90, 170, false, { model, tries: 40 });
  if (!v) return null;
  v._.mission = true; v._.missionKey = 'suspect'; v.role = 'mission';
  v._.ai = { mode: 'flee' }; v._.flee = { tx: v.x, tz: v.z, t: 0 };
  if (ctx.level >= 3 && v.seats.length > 1) { const g = G.dir.seat('suspect_g', 'driver', v, 1); g.weapon = ctx.level >= 5 ? 'smg' : 'pistol'; v._.gun = { t: 2 }; }
  ctx.suspect = v.id; ctx.left = 70 + Math.min(40, ctx.level * 6); ctx.t0 = s.time;
  G.emit('vigilante:target', { level: ctx.level, veh: v.id, model });
  return v;
}
function fleeTarget(G, v) {
  // a far crossing away from the player: run across town
  const pp = G.playerPos(); let best = null, bs = -1;
  for (let k = 0; k < 8; k++) { const n = G.nav.nodes[Math.floor(G.rand() * G.nav.nodes.length)]; const sc = Math.hypot(n.x - pp.x, n.z - pp.z) - 0.5 * Math.hypot(n.x - v.x, n.z - v.z); if (sc > bs) { bs = sc; best = n; } }
  return best;
}

export const VIGILANTE = {
  id: 'vigilante', title: 'Vigilante', sub: 'Side job · police car', reward: 0, side: true, passText: 'VIGILANTE',
  steps: [
    {
      id: 'hunt', checkpoint: true, objective: 'Take out the suspect',
      setup(G, ctx) {
        ctx.level = 1; ctx.total = 0; ctx.off = 0; ctx.next = 0;
        G.police.clearAll();
        spawnSuspect(G, ctx);
        G.bigText('VIGILANTE', 'Level 1 · take out the suspect', 'race', 2.2);
        G.help('Suspect on the run (red marker). Siren: H. Wreck the car or take out the driver.', 'vigil', 6);
      },
      update(G, ctx, dt) {
        const s = G.state, pl = s.player;
        const mine = pl.inCar ? G.vehById.get(pl.inCar) : null;
        if (!isCruiser(mine)) { ctx.off += dt; G.setObjective('Get back in a police car'); if (ctx.off > 12) return { fail: 'Vigilante over: level ' + ctx.level + ', $' + ctx.total + ' earned.' }; }
        else ctx.off = 0;
        if (s.wanted.level > 0) G.police.clearAll(); // you are the law tonight
        if (ctx.next > 0) { ctx.next -= dt; if (ctx.next <= 0) { ctx.level++; if (!spawnSuspect(G, ctx)) ctx.next = 1; else G.bigText('LEVEL ' + ctx.level, 'A new suspect is on the run', 'race', 2); } return null; }
        const v = G.vehById.get(ctx.suspect);
        const left = ctx.left - (s.time - ctx.t0);
        s.mission.timer = Math.max(0, left); // seconds left (HUD)
        const drv = v && v.seats[0] ? G.pedById.get(v.seats[0]) : null;
        const down = !v || v.burnt || v.sinking || v.health <= 0 || !drv || drv === pl || drv._.st === 'dead';
        if (down) {
          const pay = 150 + ctx.level * 150; ctx.total += pay; G.addCash(pay, 'vigilante');
          G.bigText('SUSPECT DOWN', 'Level ' + ctx.level + ' · $' + pay, 'passed', 2.4);
          G.emit('vigilante:down', { level: ctx.level, cash: pay }); G.stats.vigiBest = Math.max(G.stats.vigiBest || 0, ctx.level); // round 6
          G.dir.drop('suspect_g'); if (v) { v._.missionKey = null; v._.mission = false; v.role = v.burnt ? 'wreck' : 'parked'; v._.ai = null; }
          ctx.suspect = 0; ctx.next = 3; s.mission.timer = null; return null;
        }
        if (left <= 0) return { fail: 'The suspect got away. Vigilante over: level ' + ctx.level + ', $' + ctx.total + ' earned.' };
        // the suspect drives away from you across town (and shoots back from level 3)
        const f = v._.flee; f.t -= dt;
        if (f.t <= 0 || Math.hypot(v.x - f.tx, v.z - f.tz) < 25) { const n = fleeTarget(G, v); f.tx = n.x; f.tz = n.z; f.t = 12; }
        aiChase(G, v, dt, { x: f.tx, z: f.tz }, 0, 0, { maxSpeed: 26 + Math.min(14, ctx.level * 2), avoid: true });
        const gun = v.seats[1] ? G.pedById.get(v.seats[1]) : null, pp = G.playerPos();
        const d = Math.hypot(pp.x - v.x, pp.z - v.z);
        if (gun && d < 38 && G.col.lineOfSight(v.x, v.z, pp.x, pp.z, 1.2)) {
          gun.aimAt = [+pp.x.toFixed(2), +(pp.y + 1).toFixed(2), +pp.z.toFixed(2)]; if (gun.upper !== 'shoot') setUpper(gun, 'aim');
          v._.gun.t -= dt; if (v._.gun.t <= 0) { v._.gun.t = gun.weapon === 'smg' ? 0.25 : 0.9; setUpper(gun, 'shoot', 0.2, true); npcFire(G, gun, gun.weapon, [v.x, v.y + 1.3, v.z], 0.12, { dmg: 3, carDmg: 2, ignoreVeh: v.id }); }
        } else if (gun && gun.upper) { setUpper(gun, null); gun.aimAt = null; }
        G.markEntity(v, 'enemy', 0xff4040);
        if (d > 25) G.gpsTo(v.x, v.z); else G.gpsClear();
        G.setObjective('Vigilante · level ' + ctx.level + ' · take out the suspect');
        if (d > 320) { ctx.far = (ctx.far || 0) + dt; if (ctx.far > 5) return { fail: 'The suspect got away. Vigilante over: level ' + ctx.level + ', $' + ctx.total + ' earned.' }; } else ctx.far = 0;
        void speedOf;
        return null;
      },
    },
  ],
};

/** free roam: J in a police car starts the job (called from world/life.js). */
export function vigilanteKey(G) {
  const s = G.state, pl = s.player;
  if (s.mission.active || s.mode !== 'play' || G.dir.inCut || pl.seat !== 0) return false;
  const v = pl.inCar ? G.vehById.get(pl.inCar) : null;
  if (!isCruiser(v)) return false;
  if (s.wanted.level > 0) { G.toast('Lose the cops first.', 'warn', 2.5); return false; }
  if (G.runner.current && s.mission.failed) G.runner.abandon();
  return G.runner.start('vigilante', 0, false);
}
export { isCruiser };
