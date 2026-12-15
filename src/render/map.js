import { $, PI, TAU, canvas, cos, sin, max, round } from './core.js';
import { route } from './fx.js';
import { tr } from '../shared/i18n.js';

const sea = '#153e58',
  land = '#493f59',
  road = '#ddd0c8',
  ink = '#17112d',
  gold = '#ffcf47',
  mint = '#57ffe1';
function rect(c, [x, z, X, Z], color) {
  c.fillStyle = color;
  c.fillRect(x, z, X - x, Z - z);
}
function path(c, list, width, color) {
  c.beginPath();
  for (const [x, z] of list) c.lineTo(x, z);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function backing(city) {
  const { x0, x1, z0, z1 } = city.bounds;
  const size = 2048,
    scale = size / max(x1 - x0, z1 - z0);
  const c = canvas(size, size),
    co = city.coast;
  c.scale(scale, scale);
  c.translate(-x0, -z0);
  rect(c, [x0, z0, x1, z1], sea);
  // Depth contours trace both sides of the harbor and the island.
  const [i, j, I, J] = city.causeway.island;
  for (const [width, tint] of [
    [77, '#184860'],
    [41, '#195169'],
    [16, '#1c6174'],
    [4, '#3c858b'],
  ]) {
    c.fillStyle = tint;
    c.beginPath();
    c.roundRect(
      x0 - 120,
      z0 - 120,
      co.seaX - x0 + 120 + width,
      co.harborZ - z0 + 120 + width,
      width + 7,
    );
    c.roundRect(i - width, j - width, I - i + 2 * width, J - j + 2 * width, width);
    c.fill();
  }
  for (let u = x0; u < x1; u += 72) rect(c, [u, z0, u + 1, z1], '#c5f3fa12');
  for (let v = z0; v < z1; v += 72) rect(c, [x0, v, x1, v + 1], '#c5f3fa12');
  for (let z = z0; z < z1; z += 11)
    for (let x = x0; x < x1; x += 17)
      if ((x > co.seaX || z > co.harborZ) && sin(z * 4 + x * 8) > 0.41)
        rect(c, [x, z, x + 6, z + 0.81], '#abe1ed22');
  rect(c, [x0, z0, co.seaX, co.harborZ], land);
  rect(c, [co.beach[0], z0, co.seaX, co.harborZ], '#dda67d');
  rect(c, [co.promenade[0], z0, co.beach[0], co.harborZ], '#b77668');
  rect(c, [...city.causeway.island], '#695177');
  rect(c, city.oldPier.rect, '#be885f');
  for (const b of city.blocks)
    rect(
      c,
      b.rect,
      b.use === 'park' ? '#31725f' : b.use === 'construction' ? '#664657' : '#53435e',
    );
  const landmarks = new Set(city.lots.filter((lot) => lot.landmark).map((lot) => lot.key));
  for (const b of city.colliders) {
    if (b.src === 'map') rect(c, [b.x0, b.z0, b.x1, b.z1], '#243347');
    if (b.tag === 'tree') {
      c.fillStyle = '#296456';
      c.beginPath();
      c.arc((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 3.1, 0, TAU);
      c.fill();
    }
    if (b.tag !== 'building') continue;
    const poi = landmarks.has(b.src) || b.src === 'radio' || b.id === 'ferry_terminal';
    rect(c, [b.x0, b.z0, b.x1, b.z1], poi ? '#b25775' : '#322943');
    rect(c, [b.x0, b.z0, b.x1, b.z0 + 1.3], poi ? '#ff9b8f' : '#63506e');
  }
  c.lineCap = 'square';
  for (const stroke of [true, false])
    for (const st of city.streets)
      path(
        c,
        [st.a, st.b],
        st.half * 1.68 + (stroke ? 3 : 0),
        stroke ? '#392a45' : st.profile === 'avenue' ? '#fff1d4' : road,
      );
  return { img: c.canvas, x: x0, z: z0, side: size / scale };
}
function text(c, t, x, y, font, col) {
  c.font = font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 5;
  c.strokeStyle = ink;
  c.strokeText(t, x, y);
  c.fillStyle = col;
  c.fillText(t, x, y);
}
function icon(c, x, y, r, kind, time) {
  c.save();
  c.translate(x, y);
  c.lineWidth = 3.3;
  c.strokeStyle = ink;
  c.beginPath();
  if (kind === 'race') {
    const size = r * 0.52;
    c.rotate(-0.14);
    c.fillStyle = '#fff9e8';
    c.fillRect(-r, -r, 4 * size, 3 * size);
    c.fillStyle = ink;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        if ((i + j) % 2) c.fillRect(-r + i * size, -r + j * size, size + 0.45, size + 0.45);
    c.strokeRect(-r, -r, 4 * size, 3 * size);
    c.moveTo(-r, -r - 2);
    c.lineTo(-r, r + 3);
    c.lineWidth = 5;
    c.stroke();
    c.restore();
    return;
  } else if (kind === 'jump') {
    c.fillStyle = '#ff497c';
    c.moveTo(-r, r * 0.83);
    c.lineTo(0, -r);
    c.lineTo(r, r * 0.83);
  } else if (kind === 'police' || kind === 'heli') {
    c.fillStyle = (time * 3) % 1 < 0.5 ? '#ff4474' : '#3b9aff';
    c.arc(0, 0, r, 0, TAU);
  } else if (kind === 'shop' || kind === 'respray') {
    c.fillStyle = kind === 'respray' ? mint : '#ff435e';
    c.arc(0, 0, r + 2, 0, TAU);
  } else if (kind === 'safehouse') {
    c.fillStyle = mint;
    c.moveTo(-r, r);
    c.lineTo(-r, -2);
    c.lineTo(0, -r);
    c.lineTo(r, -2);
    c.lineTo(r, r);
  } else {
    c.fillStyle = kind === 'enemy' ? '#ff304a' : kind === 'next' ? '#c49651' : gold;
    c.moveTo(-r, 0);
    c.lineTo(0, -r);
    c.lineTo(r, 0);
    c.lineTo(0, r);
  }
  c.closePath();
  c.fill();
  c.stroke();
  if (kind === 'shop' || kind === 'respray') {
    c.strokeStyle = ink;
    c.lineWidth = 3;
    if (kind === 'shop') {
      for (const a of [3, 9]) {
        c.beginPath();
        c.arc(0, 0, a, 0, TAU);
        c.stroke();
      }
    } else {
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(0, -10);
      c.lineTo(6, 0);
      c.arc(0, 2, 6, 0, PI);
      c.fill();
    }
  }
  if (kind === 'heli') text(c, 'H', 0, 0, '700 16px Cond', '#fff');
  c.restore();
}
export function maps(city) {
  const jumps = city.ramps
    .filter((r) => r.kind === 'stunt' || r.kind === 'pier')
    .map(({ x, z }) => ({ x, z, kind: 'jump' }));
  const base = backing(city),
    b = city.bounds,
    ctx = $('radar').getContext('2d'),
    big = $('map').getContext('2d');
  return (s, yaw, full) => {
    const p = s.player,
      c = full ? big : ctx,
      R = c.canvas.width / 2;
    const ang = full ? 0 : yaw - PI,
      x = full ? (b.x0 + b.x1) / 2 : p.x,
      z = full ? (b.z0 + b.z1) / 2 : p.z;
    const k = full ? (R * 2 - 40) / base.side : p.inCar ? 1.57 : 2.54;
    const race = s.markers.find((m) => m.race === 'checkpoint');
    const next = race && s.markers.find((m) => m.kind === 'checkpoint_next');
    c.clearRect(0, 0, 2 * R, 2 * R);
    c.save();
    c.translate(R, R);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    if (!full) {
      c.beginPath();
      c.arc(0, 0, R - 12, 0, TAU);
      c.lineWidth = 21;
      c.strokeStyle = ink;
      c.stroke();
      c.lineWidth = 5;
      c.strokeStyle = '#f9edd9';
      c.stroke();
      c.clip();
    }
    rect(c, [-R, -R, R, R], sea);
    c.save();
    c.rotate(ang);
    c.scale(k, k);
    c.translate(-x, -z);
    c.drawImage(base.img, base.x, base.z, base.side, base.side);
    if (next)
      path(
        c,
        [
          [race.x, race.z],
          [next.x, next.z],
        ],
        5 / k,
        '#ecaf3c',
      );
    if (s.world.causeway === 'jump') {
      const cw = city.causeway;
      rect(c, [cw.gap[0], cw.z - cw.half - 1, cw.gap[1], cw.z + cw.half + 1], sea);
    }
    if (s.gps.target) {
      const line = route(s);
      path(c, line, 17 / k, ink);
      path(c, line, 10 / k, gold);
    }
    c.restore();
    if (full) {
      for (const d of city.districts) {
        if (d.id === 'heights2') continue;
        const [a, b, A, B] = d.rect;
        const u = ((a + A) / 2 - x) * k,
          v = ((b + B) / 2 - z) * k;
        const lines = ['solana', 'dragon', 'radio', 'gardens'].includes(d.id)
          ? d.name.split(' ')
          : [d.name];
        for (let i = 0; i < lines.length; i++)
          text(
            c,
            lines[i].toUpperCase(),
            u,
            v + (i - (lines.length - 1) * 0.5) * 27,
            'italic 800 27px Cond',
            '#fff3db',
          );
      }
      c.strokeStyle = '#ffead9';
      c.strokeRect(-R + 6, -R + 6, 2 * R - 12, 2 * R - 12);
    }
    const first = full || !s.mission.active ? -jumps.length : 0;
    for (let i = first; i < s.blips.length; i++) {
      const v = i < 0 ? jumps[i + jumps.length] : s.blips[i];
      const kind = v.kind;
      let dx = (v.x - x) * k,
        dz = (v.z - z) * k;
      const d = Math.hypot(dx, dz);
      if (!full && d > R - 32) {
        if (
          v.kind === 'safehouse' ||
          kind === 'race' ||
          kind === 'jump' ||
          v.id === 'bo_' + next?.id ||
          v.kind === 'shop' ||
          v.kind === 'respray' ||
          (v.kind === 'police' && d > R * 1.35)
        )
          continue;
        dx *= (R - 31) / d;
        dz *= (R - 31) / d;
      }
      const u = dx * cos(ang) - dz * sin(ang),
        w = dx * sin(ang) + dz * cos(ang);
      const enemy =
        !!v.entityId && s.markers.some((m) => m.kind === 'enemy' && m.entityId === v.entityId);
      const preview = next && v.id === 'bo_' + next.id;
      const objective = !preview && (kind === 'target' || kind === 'objective');
      if (objective) {
        c.strokeStyle = enemy ? '#ff334c' : gold;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(u, w, 23 + 3 * sin(s.time * 5), 0, TAU);
        c.stroke();
      }
      const store = v.kind === 'shop' || v.kind === 'respray';
      icon(
        c,
        u,
        w,
        preview
          ? 10
          : objective
            ? 16
            : kind === 'police'
              ? 10
              : full && (store || kind === 'race')
                ? 17
                : 13,
        enemy ? 'enemy' : preview ? 'next' : kind,
        s.time,
      );
    }
    c.save();
    c.translate((p.x - x) * k, (p.z - z) * k);
    c.rotate(ang + PI - p.h);
    c.beginPath();
    c.moveTo(0, -22);
    c.lineTo(15, 17);
    c.lineTo(0, 10);
    c.lineTo(-15, 17);
    c.closePath();
    c.lineWidth = 5;
    c.strokeStyle = ink;
    c.stroke();
    c.fillStyle = '#fff';
    c.fill();
    c.restore();
    if (full) {
      // Compass, in-game clock and a scale bar in the open water.
      const cx = R - 88,
        cy = 86 - R;
      c.fillStyle = ink;
      c.beginPath();
      c.arc(cx, cy, 47, 0, TAU);
      c.fill();
      c.strokeStyle = '#adebec';
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = mint;
      c.beginPath();
      c.moveTo(cx, cy - 35);
      c.lineTo(cx + 16, cy + 1);
      c.lineTo(cx, cy - 7);
      c.lineTo(cx - 16, cy + 1);
      c.fill();
      text(c, 'N', cx, cy + 17, '700 28px Cond', '#fff');
      const hour = s.clock.hour,
        num = (n) => String(Math.floor(n)).padStart(2, '0');
      text(c, num(hour) + ':' + num(60 * (hour % 1)), cx, cy + 77, 'italic 800 32px Cond', '#fff');
      const w = s.weather;
      const conditions =
        w.rain > 0.64
          ? 'STORM'
          : w.rain > 0.04
            ? 'RAIN'
            : w.wet > 0.1
              ? 'WET'
              : w.fog > 0.035
                ? 'MIST'
                : 'CLEAR';
      text(c, tr(conditions, s.settings.lang), cx, cy + 112, '700 24px Cond', mint);
      text(c, tr('DAY ' + s.clock.day, s.settings.lang), cx, cy + 141, '700 22px Cond', '#ffe09b');
      const right = R - 51,
        y = R - 56;
      path(
        c,
        [
          [right - 100 * k, y - 6],
          [right - 100 * k, y],
          [right, y],
          [right, y - 6],
        ],
        4,
        '#d8ebe7',
      );
      text(c, tr('100 m', s.settings.lang), right - 50 * k, y - 23, '700 24px Cond', '#fff');
    } else text(c, 'N', sin(ang) * (R - 40), -cos(ang) * (R - 40), '700 28px Cond', '#fff');
    c.restore();
  };
}
