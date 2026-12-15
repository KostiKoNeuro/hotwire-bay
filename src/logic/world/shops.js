// Shops (round 2): Bullseye guns (ammu POI, on foot) and the Color Club respray (respray POI, in a car).
// Content goes to state.ui.shop (Astra draws it); keys 1-6 buy, walking / driving away closes it. Opus.
import { WEAPONS, giveWeapon } from '../combat/weapons.js';
import { VEHICLES } from '../../shared/models.js';
import { speedOf } from '../vehicles/physics.js';

const GUNS = [
  { id: 'pistol', label: 'Pistol + 48 rounds' },
  { id: 'smg', label: 'SMG + 120 rounds' },
  { id: 'shotgun', label: 'Shotgun + 24 shells' },
  { id: 'grenade', label: 'Grenades ×5' },
  { id: 'armor', label: 'Body armor', price: 200 },
  { id: 'rpg', label: 'RPG + 4 rockets' },   // round 6
];
const RESPRAY_PRICE = 100, PLATE_PRICE = 2000; // round 4: armor plating for the car you drive (bullets, rams, blasts)
const PALETTE = [0xd02a1a, 0x1a1a1a, 0x2a6ad0, 0xff7a00, 0xe8e8e8, 0x10c0a0, 0x8a2aff, 0x3a5a3a, 0xffc400, 0x5a1a1a, 0x4ab0d0, 0xe05a7a];

export function createShops(G) {
  const s = G.state;
  const ammu = G.city.pois.ammu, spray = G.city.pois.respray;
  let flash = null, sprayedId = 0;
  const price = (it) => it.price ?? WEAPONS[it.id].price;

  function buyGun(i) {
    const it = GUNS[i], pl = s.player, cost = price(it);
    if (pl.money < cost) { G.toast('Not enough cash for ' + it.label + '.', 'warn', 2); return; }
    if (it.id === 'armor') { if (pl.armor >= 100) { G.toast('Armor is full.', 'info', 1.5); return; } pl.armor = 100; }
    else giveWeapon(G, pl, it.id, WEAPONS[it.id].pack, true);
    G.addCash(-cost, 'shop'); flash = { i, until: s.time + 0.8 };
    G.emit('shop:buy', { shop: 'ammu', item: it.id, price: cost });
  }

  function respray(v) {
    const pl = s.player, W = s.wanted;
    // ground units watching the garage spoil it; the helicopter cannot see through the roller door
    if (W.level > 0 && G.police.copSees(v.x, v.z, 45)) { G.toast('The cops saw you pull in. Lose them first.', 'warn', 2.5); return; }
    if (pl.money < RESPRAY_PRICE) { G.toast('A respray costs $' + RESPRAY_PRICE + '.', 'warn', 2); return; }
    const M = VEHICLES[v.model];
    const pool = (M.colors && M.colors.length > 1 ? M.colors : PALETTE).filter((c) => c !== v.color);
    v.color = pool[Math.floor(G.rand() * pool.length)] ?? PALETTE[0];
    v.health = 100; v.dmg.front = v.dmg.rear = v.dmg.left = v.dmg.right = 0; v.glass = 0; v.missing = 0; v.flat = 0;
    v.onFire = false; v._.fireT = 0; v.paintSeed = Math.floor(G.rand() * 1e6);
    G.addCash(-RESPRAY_PRICE, 'respray'); sprayedId = v.id; flash = { i: 0, until: s.time + 0.8 };
    G.emit('vehicle:respray', { veh: v.id });
    if (W.level > 0) { G.police.setLevel(0, 'respray'); G.banner('NEW PAINT, NO STARS', '#9fe', 2.4); }
    else G.banner('RESPRAYED', '#9fe', 1.8);
  }

  function update() {
    const pl = s.player; G.shopOpen = null; s.ui.shop = null;
    if (s.mode !== 'play' || pl.health <= 0 || pl.transition) return;
    if (!pl.inCar) {
      if (Math.hypot(pl.x - ammu.x, pl.z - ammu.z) > 3.4) return;
      G.shopOpen = 'ammu';
      for (let i = 0; i < GUNS.length; i++) if (G.consume('weapon' + (i + 1))) buyGun(i);
      s.ui.shop = { title: 'BULLSEYE GUNS', hint: 'Press 1-6 to buy · walk out to leave',
        items: GUNS.map((it, i) => ({ action: 'weapon' + (i + 1), key: String(i + 1), label: it.label, priceText: '$' + price(it),
          selected: !!(flash && flash.i === i && s.time < flash.until), disabled: pl.money < price(it) })) };
      return;
    }
    const v = G.vehById.get(pl.inCar);
    if (!v || pl.seat !== 0) return;
    const d = Math.hypot(v.x - spray.x, v.z - spray.z);
    if (d > 12) { if (sprayedId === v.id) sprayedId = 0; }
    if (d > 7.5 || speedOf(v) > 2.5) return;
    G.shopOpen = 'respray';
    if (sprayedId !== v.id && G.consume('weapon1')) respray(v);
    if (!v.plated && G.consume('weapon2')) {
      if (pl.money < PLATE_PRICE) G.toast('Armor plating costs $' + PLATE_PRICE + '.', 'warn', 2);
      else { v.plated = true; v._.armor = Math.max(v._.armor || v._.H.armor || 1, (v._.H.armor || 1) * 2.2); v.health = 100; G.addCash(-PLATE_PRICE, 'shop'); flash = { i: 1, until: s.time + 0.8 }; G.emit('shop:buy', { shop: 'respray', item: 'plating', price: PLATE_PRICE }); G.banner('ARMOR PLATED', '#9fe', 1.8); }
    }
    const done = sprayedId === v.id;
    s.ui.shop = { title: 'COLOR CLUB', hint: done ? 'Fresh paint. 2: plating · drive out to leave.' : 'Press 1 to respray, 2 for plating · drive out to leave',
      items: [{ action: 'weapon1', key: '1', label: s.wanted.level > 0 ? 'Respray + repair + lose the stars' : 'Respray + repair', priceText: '$' + RESPRAY_PRICE,
        selected: !!(flash && flash.i === 0 && s.time < flash.until), disabled: done || pl.money < RESPRAY_PRICE },
      { action: 'weapon2', key: '2', label: v.plated ? 'Armor plating (fitted)' : 'Armor plating: takes 2× the damage', priceText: '$' + PLATE_PRICE,
        selected: !!(flash && flash.i === 1 && s.time < flash.until), disabled: !!v.plated || pl.money < PLATE_PRICE }] };
  }

  /** the HUD prompt when close to a shop (ui.js asks). */
  function prompt() {
    const pl = s.player;
    if (!pl.inCar) { const d = Math.hypot(pl.x - ammu.x, pl.z - ammu.z); if (d < 22 && d > 3.4) return { action: 'forward', key: '', text: 'Bullseye guns', entityId: 0, anchor: [ammu.x, 2.4, ammu.z] }; }
    else { const v = G.vehById.get(pl.inCar); if (v) { const d = Math.hypot(v.x - spray.x, v.z - spray.z); if (d < 35 && d > 7.5) return { action: 'forward', key: '', text: 'Color Club respray · $' + RESPRAY_PRICE, entityId: 0, anchor: [spray.x, 2.6, spray.z] }; } }
    return null;
  }
  const blips = [{ id: 'b_ammu', kind: 'shop', x: ammu.x, z: ammu.z, h: ammu.h }, { id: 'b_respray', kind: 'respray', x: spray.x, z: spray.z, h: spray.h }];
  return { update, prompt, blips, GUNS };
}
