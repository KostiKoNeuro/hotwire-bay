import {
  camera,
  U,
  T,
  V,
  PI,
  mix,
  damp,
  dist,
  min,
  max,
  abs,
  cos,
  sin,
  wrap,
  clamp,
} from './core.js';
import { VEHICLES } from '../shared/models.js';
import { storyCamera } from './storyCamera.js';
import { illuminate } from './lights.js';
const smooth = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
const direction = (a, b) => [sin(a) * cos(b), -sin(b), cos(a) * cos(b)];

// yaw is a simulation heading. Three looks down local -Z.
export function follow(state, city, queries) {
  const opening = city.pois.spawn_opening;
  const story = storyCamera(state, city, queries);
  const foliage = city.colliders.filter((c) => c.tag === 'tree');
  // A trunk already fades in the material pass. If it is the first sweep
  // contact, continue beyond that tree instead of zooming inside the car.
  function chaseSweep(pivot, eye) {
    const delta = eye.map((x, i) => x - pivot[i]),
      length = Math.hypot(...delta);
    if (!length) return 1;
    const point = (f) => pivot.map((x, i) => x + delta[i] * f);
    let start = 0;
    for (let i = 0; i < 3; i++) {
      const fraction = queries.sweepCamera(start ? point(start) : pivot, eye, 0);
      if (fraction >= 1) return 1;
      const t = start + fraction * (1 - start);
      const [x, y, z] = point(t);
      const tree = foliage.find(
        (c) =>
          x >= c.x0 - 0.001 &&
          x <= c.x1 + 0.001 &&
          z >= c.z0 - 0.001 &&
          z <= c.z1 + 0.001 &&
          y >= c.y0 - 0.001 &&
          y <= c.y1 + 0.001,
      );
      if (!tree) {
        // The ray hits the structural box. Allow for shutters, glazing
        // and lights mounted outside that box, including grazing angles.
        const margin = 0.82 / max(1, abs(delta[0]), abs(delta[2]), abs(delta[1]));
        return max(0, t - margin);
      }
      const exit = (p, d, a, b) => (abs(d) < 0.00001 ? Infinity : ((d > 0 ? b : a) - p) / d);
      start =
        t +
        min(exit(x, delta[0], tree.x0, tree.x1), exit(z, delta[2], tree.z0, tree.z1)) +
        0.01 / length;
      if (start >= 1) return 1;
    }
    return max(0, start - 0.43 / length);
  }
  // Moving vehicles aren't in the world sweep. Include the mirrors and
  // light bars when the foot camera backs into traffic.
  function trafficSweep(from, to) {
    const delta = to.map((v, i) => v - from[i]);
    const length = Math.hypot(...delta);
    if (length < 0.01) return 1;
    const car = queries.raycast(from, delta, length + 0.24, 'car');
    return car ? clamp((car.t - 0.24) / length, 0, 1) : 1;
  }
  const output = { pos: [0, 0, 0], fwd: [0, 0, -1], yaw: PI, fov: 60 };
  let epoch = -1,
    rev,
    carRev,
    yaw = PI,
    pitch = 0.12,
    delay = 0,
    shake = 0,
    boom = 0,
    vehicleBlend = 0,
    first = true,
    doorView = 0,
    crowd = 0,
    tail = 0,
    boxed = false,
    overhead = 0,
    aimBlend = 0,
    shop = null,
    shopFree = false,
    callAngle = null,
    clean = [0, 0, 0],
    wasCine = false,
    splashUntil = -1,
    splashEpoch = -1;
  function reset(car) {
    const p = state.player;
    epoch = state.epoch;
    rev = p.rev;
    carRev = car?.rev;
    const curb = !car && dist(p, opening) < 0.8;
    yaw = car ? car.h : curb ? PI - 0.601 : p.h;
    const home = !car && dist(p, city.pois.safehouse) < 0.8;
    pitch = car ? 0.214 : curb || home ? 0.079 : 0.157;
    // From the studio checkpoint, look back down the causeway. The
    // incoming cruisers are otherwise behind Vega until the first hit.
    vehicleBlend = car ? 1 : 0;
    first = true;
    boxed = false;
    overhead = 0;
    crowd = tail = doorView = delay = shake = aimBlend = 0;
    if (
      state.mission.active &&
      state.mission.id === 'm07' &&
      state.mission.step === 2 &&
      dist(p, city.pois.radio_pier) < 12
    ) {
      if (!car) {
        yaw = -PI / 2 - 0.07;
        pitch = 0.106;
      } else if (wasCine && abs(car.fwd) < 2 && car.x < 189) {
        yaw = -PI / 2 + 0.41;
        pitch = 0.275;
        delay = 1.54;
      }
    }
    shop = callAngle = null;
    boom = 0;
  }
  function prepare() {
    const p = state.player,
      car = state.vehicles.find((c) => c.id === p.inCar),
      s = state.cam;
    if (
      epoch !== state.epoch ||
      (p.rev !== rev && !p.transition) ||
      (car && carRev !== undefined && car.rev !== carRev && !p.transition)
    )
      reset(car);
    rev = p.rev;
    carRev = car?.rev;
    if (!state.menu && !s.cine) {
      const l = state.input.look,
        dt = state.simDt;
      if (l.dx || l.dy) {
        yaw = wrap(yaw - l.dx);
        pitch = clamp(pitch + l.dy, -0.97, 1.11);
        delay = car ? 1.42 : 2;
      } else delay = max(0, delay - dt);
      if (car && delay === 0 && !p.transition && !state.input.aim && !p.aimAt) {
        yaw += wrap(car.h - yaw) * (1 - Math.exp(-dt * (6.3 + 0.147 * abs(car.fwd))));
        pitch = damp(pitch, 0.205 + abs(car.fwd) * 0.00082, 5.8, dt);
      }
      if (state.mode === 'dead' || state.mode === 'busted') yaw += dt * 0.28;
    }
    const a = yaw + (s.rear ? PI : 0);
    return {
      camPos: clean.slice(),
      camYaw: a,
      camPitch: pitch,
      aimOrigin: clean.slice(),
      aimDir: direction(
        a,
        pitch + (state.input.aim ? 0 : s.mode === 'far' ? 0.085 : s.mode === 'cine' ? -0.081 : 0),
      ),
    };
  }
  function cine(c, actors) {
    const entity =
      c.focusId &&
      (actors.player.id === c.focusId
        ? actors.player
        : state.vehicles.find((v) => v.id === c.focusId) ||
          actors.peds.find((p) => p.id === c.focusId));
    const subject =
      c.shotId === 'm06_ferry' && c.progress >= 0.59
        ? state.player
        : entity || city.pois[c.anchorPoi];
    if (!subject && (!c.from || !c.look)) return false;
    const car = entity && VEHICLES[entity.model],
      portrait = entity && !car;
    const ride =
      portrait &&
      entity.inCar &&
      !entity.transition &&
      state.vehicles.find((v) => v.id === entity.inCar);
    const t = clamp(c.progress ?? 0, 0, 1),
      u = smooth(t),
      v = 1 - u,
      look = c.look
        ? V(...c.look)
        : V(
            subject.x,
            (subject.y ??
              (subject.kind === 'yacht' ? city.waterY : queries.groundY(subject.x, subject.z))) +
              (car ? car.H * 0.55 : portrait ? 1.56 : subject.kind === 'yacht' ? 6.1 : 2.9),
            subject.z,
          );
    let eye;
    if (ride && !c.look) {
      const m = VEHICLES[ride.model],
        seat = m.seats[entity.seat] || m.seats[0];
      const orientation = new T.Euler(ride.pitch, ride.h, ride.roll, 'YXZ');
      look.fromArray(seat.hip);
      look.y = m.belt + 0.445 * (m.H - m.belt);
      look.applyEuler(orientation).add(ride);
      const side = entity.seat % 2 ? -1 : 1;
      eye = V(side * (2.3 - 0.31 * u), 0.043, 0.912 - 0.41 * u)
        .applyEuler(orientation)
        .add(look);
    }
    if (c.from) eye = V(...c.from).lerp(V(...(c.to || c.from)), u);
    else if (!eye && !entity && !c.look && subject.kind === 'casino') {
      look.set(subject.x, 4.5, subject.z - 3.2);
      eye = V(subject.x - 3 + 6 * u, 1.62, subject.z + 11.91 - 0.42 * u);
    } else if (!eye && !entity && !c.look && subject.kind === 'studio') {
      const mast = city.colliders.find((v) => v.id === 'studio');
      look.set((mast.x0 + mast.x1) / 2, mast.y1 + 14, subject.z);
      eye = V(subject.x - 83 + u * 15, 14 + 7 * u, subject.z - 31 + 20 * u);
    } else if (!eye) {
      // Framing in subject space also tracks a moving convoy or a falling car.
      const a =
        subject.h +
        (portrait ? 0.52 : car ? 0.94 : subject.kind === 'yacht' ? 1.46 : PI + 0.34) -
        u * (portrait ? 0.34 : 0.61);
      const range = portrait
        ? 2.29 - 0.37 * u
        : car
          ? car.L * (1.52 - 0.36 * u)
          : subject.kind === 'yacht'
            ? 51 - 12 * u
            : 16 - 4 * u;
      eye = look
        .clone()
        .add(V(sin(a) * range, portrait ? 0.16 : car ? 1.14 - u * 0.77 : 3.3, cos(a) * range));
    }
    if (c.shotId === 'harbor_open') {
      // Bank out over the water. Arrive high enough to clear the roofs at Signal Street.
      const { coast } = city;
      const lift = 4 * u * v;
      eye.x += lift * 112;
      eye.z += lift * 73;
      eye.y += lift * 18;
      const focus = city.pois.ferry_terminal;
      // Keep the ferry clear of the lower-left credit. Level over the coast
      // before descending through the opening in the boulevard to the curb.
      const leave = 1 - smooth((t - 0.045) / 0.538),
        land = smooth((t - 0.598) / 0.264);
      eye.x += leave * 16;
      eye.y -= leave * 14;
      look.lerp(V(focus.x - 19, 2, coast.harborZ + 14), leave);
      look.y += lift * 8.5;
      eye.x = mix(eye.x, opening.x + 10.5 - 6.1 * smooth((t - 0.86) / 0.14), land);
      eye.z -= 22.5 * smooth((t - 0.72) / 0.28);
      eye.y = mix(eye.y, 5.62, smooth((t - 0.836) / 0.164));
    }
    let lens = story.stage(c, subject, eye, look, u, actors);
    if (c.shotId === 'stunt_jump') {
      // Truck alongside the actual arc, moving from front quarter to tail.
      // The director's anchor chooses the clear side of the beach or yard.
      const ride = state.vehicles.find((v) => v.id === state.player.inCar);
      if (ride) {
        const a = Math.atan2(ride.vx, ride.vz),
          x = sin(a),
          z = cos(a);
        const sign = (eye.x - ride.x) * z - (eye.z - ride.z) * x > 0 ? 1 : -1;
        const back = 6.6 - 14.8 * u,
          side = (9.68 - 1.75 * sin(PI * t)) * sign;
        eye.set(
          ride.x + x * back + z * side,
          ride.y + 1.9 - 2.33 * sin(PI * t) + 0.83 * u,
          ride.z + z * back - x * side,
        );
        look.set(ride.x + x * 0.86, ride.y + 0.59, ride.z + z * 0.86);
        const room = chaseSweep(look.toArray(), eye.toArray());
        if (room < 1) eye.y += (1 - room) * 6;
        eye.lerp(look, 1 - chaseSweep(look.toArray(), eye.toArray()));
        lens = 41 + 6 * u;
        illuminate(ride.x + z * sign * 4, ride.y + 2.5, ride.z - x * sign * 4, 8, 0xffb280, 0.81);
      }
    }
    if (c.shotId !== 'harbor_open' && entity && !c.look) {
      const gap = queries.sweepCamera(look.toArray(), eye.toArray(), 0.26);
      if (gap * eye.distanceTo(look) < (car ? car.L * 0.62 : 0.86)) return false;
      eye.lerp(look, 1 - gap);
    } else if (queries.sweepCamera(eye.toArray(), look.toArray(), 0.22) < 0.035) return false;
    if (!c.from) eye.y = max(eye.y, city.waterY + 0.29, queries.groundY(eye.x, eye.z) + 0.22);
    camera.position.copy(eye);
    camera.lookAt(look);
    if (ride && !c.look) U.uWindow.value.set(look.x, look.y, look.z, 1.28);
    camera.fov =
      lens || c.fov || (ride ? 27 : portrait ? 39 : subject?.kind === 'casino' ? 62 : 50);
    camera.rotation.reorder('YXZ');
    story.fill(c, subject === state.player ? subject : entity);
    output.yaw = camera.rotation.y + PI;
    return true;
  }
  // Cut to the storefront while browsing. Look or movement hands the lens
  // straight back to the chase rig. Don't redirect movement or the aim ray.
  function storefront(p, car) {
    const ui = state.ui.shop,
      inp = state.input;
    const key = ui?.title;
    if (shop !== key) {
      shop = key;
      shopFree = false;
    }
    if (!ui) return false;
    if (inp.aim || inp.fire || delay > 0 || p.transition || p.rag) shopFree = true;
    if (shopFree || (!car && p.speed > 0.24) || (car && abs(car.fwd) > 1.5)) return false;
    const anchor = car ? city.pois.respray : city.pois.ammu;
    const pos = car || p;
    const back = car ? 8.49 : 7.42,
      side = car ? 4.37 : -1.06;
    const tx = mix(pos.x, anchor.x, 0.23);
    const eye = V(pos.x + side, pos.y + (car ? 2.21 : 1.55), pos.z - back);
    const look = V(tx + (car ? 1.85 : 1.22), pos.y + (car ? 2.12 : 2.79), pos.z + 0.8);
    if (queries.sweepCamera([pos.x, pos.y + 1.3, pos.z], eye.toArray(), 0.26) < 1) return false;
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.fov = car ? 48 : 58;
    illuminate(pos.x - 1, pos.y + 3.6, pos.z - 2.7, 7.6, car ? 0x79edff : 0xffad75, 1.05);
    if (car) illuminate(pos.x + 3, pos.y + 2.6, pos.z + 1.61, 7, 0xff437d, 1.27);
    return true;
  }
  function phoneCloseup(p, car) {
    if (
      p.upper !== 'phone' ||
      car ||
      p.transition ||
      p.rag ||
      state.wanted.level ||
      p.speed > 0.12 ||
      delay > 0 ||
      state.input.aim ||
      state.cam.rear ||
      state.mode !== 'play'
    ) {
      callAngle = null;
      return false;
    }
    const tgt = [p.x, p.y + 1.37, p.z];
    if (callAngle === null) {
      callAngle = [p.h - 0.86, p.h + 0.71, p.h - 0.34, p.h + 1.44].find((a) => {
        const x = sin(a),
          z = cos(a);
        return (
          queries.sweepCamera(tgt, [p.x + x * 3, p.y + 1.74, p.z + z * 3], 0.32) >= 1 &&
          !state.vehicles.some((v) => {
            const u = v.x - p.x,
              w = v.z - p.z;
            return u * x + w * z > 0 && u * x + w * z < 5 && abs(u * z - w * x) < 1.76;
          })
        );
      });
    }
    if (callAngle == null) return false;
    const a = callAngle + 0.12 * sin(p.upperT * 0.41),
      r = 2.58 + 0.14 * cos(p.upperT * 0.47);
    const shot = [p.x + r * sin(a), p.y + 1.58, p.z + r * cos(a)];
    if (trafficSweep(tgt, shot) < 1) {
      callAngle = undefined;
      return false;
    }
    camera.position.fromArray(shot);
    camera.lookAt(p.x - cos(a) * 0.37, tgt[1], p.z + sin(a) * 0.37);
    camera.fov = 38;
    illuminate(camera.position.x, p.y + 2.41, camera.position.z, 5.6, 0xffbe97, 1.31);
    return true;
  }
  function frame(car, dt, actors) {
    U.uWindow.value.w = 0;
    const p = state.player,
      s = state.cam;
    if (s.cine ? cine(s.cine, actors) : story.exitShot()) {
      wasCine = true;
      if (!s.cine) {
        camera.rotation.reorder('YXZ');
        output.yaw = camera.rotation.y + PI;
      }
    } else {
      if (
        wasCine ||
        epoch !== state.epoch ||
        (!p.transition && rev !== p.rev) ||
        (!p.transition && car && carRev !== undefined && car.rev !== carRev)
      )
        reset(car);
      if (wasCine && !car && state.pickups.length) {
        const item = state.pickups.find((q) => q.kind === 'briefcase');
        if (item) {
          yaw = Math.atan2(item.x - p.x, item.z - p.z);
          pitch = 0.32;
        }
      }
      wasCine = false;
      rev = p.rev;
      carRev = car?.rev;
      const moving = car && !p.transition,
        speed = car ? Math.hypot(car.vx, car.vz) : 0;
      const height = car ? VEHICLES[car.model].H : 1.36;
      const out = state.mode === 'dead' || state.mode === 'busted',
        down = out || !!p.rag || p.anim === 'getup',
        far = s.mode === 'far',
        low = s.mode === 'cine',
        aim =
          !p.transition &&
          !down &&
          (state.input.aim || !!p.aimAt || (aimBlend > 0.2 && p.upper === 'reload'));
      aimBlend = first ? Number(aim) : damp(aimBlend, aim ? 1 : 0, aim ? 12 : 6.7, dt);
      const tr = p.transition,
        entering = tr && (tr.kind === 'jack' || tr.kind === 'enter');
      const a = yaw + (s.rear ? PI : 0);
      const goal = car ? (entering ? 0.22 : 1) : 0;
      vehicleBlend = damp(vehicleBlend, goal, moving ? 6.6 : 8.9, dt);
      const blend = vehicleBlend;
      const across = sin(a - (car?.h ?? a));
      const side =
        mix(low ? 0.89 : 0.63, 0.69, aimBlend) * (1 - blend) -
        blend * aimBlend * (1.27 * cos(a - (car?.h ?? a)) + across * 0.88);
      const k = tr ? smooth((state.time - tr.t0) / tr.dur) : 0;
      const focus = car || p;
      let tx = focus.x,
        tz = focus.z;
      if (tr) {
        const doorCar = state.vehicles.find((v) => v.id === tr.veh);
        if (doorCar) {
          const f = entering ? k : 1 - k;
          tx = mix(tr.outside.x, doorCar.x, f);
          tz = mix(tr.outside.z, doorCar.z, f);
        }
      }
      const water =
        !car && splashEpoch === state.epoch && p.anim === 'swim'
          ? smooth((splashUntil - state.time) / 1.46)
          : 0;
      const foot = water
        ? 4.56 + 3.45 * water
        : mix(far ? 6.49 : low ? 3.63 : 4.56, 1.95, aimBlend);
      const drive =
        (far ? 10.76 : low ? 6.67 : 7.74) +
        max(0, height - 1.25) +
        speed * 0.034 +
        (car?.model === 'limo' ? 1.81 : 0);
      doorView = damp(doorView, tr ? 1 : 0, tr ? 13 : 6.5, dt);
      // A close arrest lifts the lens over shoulders. Keep the control heading
      // fixed and never offset the reticle while the player is aiming.
      let occlusion = 0;
      if (!state.input.aim && !tr && speed < 8 && !water) {
        const radius = car ? drive : foot;
        for (const other of state.peds) {
          if (other.inCar || other.rag || other.health <= 0 || abs(other.y - focus.y) > 1.5)
            continue;
          const dx = other.x - tx,
            dz = other.z - tz;
          const back = -dx * sin(a) - dz * cos(a);
          if (back < 0.05 || back > radius + 1.1) continue;
          const across = abs(dx * cos(a) - dz * sin(a) + side);
          occlusion = max(occlusion, smooth((2.12 - across) / 1.54) * smooth((back + 0.23) / 1.65));
        }
        occlusion = max(occlusion, smooth(state.wanted.bust * 5), state.mode === 'busted' ? 1 : 0);
      }
      crowd = state.input.aim ? 0 : damp(crowd, occlusion, occlusion > crowd ? 10 : 3.9, dt);
      // Truck up over a pursuer's roof as it closes on the rear bumper.
      // Aiming or orbiting the camera always takes priority.
      let lift = 0;
      if (moving && !aim && !s.rear && delay === 0) {
        const x = sin(a),
          z = cos(a);
        for (const v of state.vehicles) {
          if (v === car || abs(v.y - car.y) > 2) continue;
          const dx = car.x - v.x,
            dz = car.z - v.z;
          const back = dx * x + dz * z;
          if (back < 1 || back > drive + 4) continue;
          const across = abs(dx * z - dz * x);
          if (across > 3.7) continue;
          const along = smooth((drive + 3.8 - back) / 4.7);
          const span = smooth((3.32 - across) / 1.69);
          lift = max(lift, span * along * (VEHICLES[v.model].H > 1.69 ? 1 : 0.78));
        }
      }
      tail = aim ? 0 : damp(tail, lift, lift > tail ? 10 : 3.35, dt);
      const target =
        (mix(
          foot,
          mix(
            drive,
            4.41 + height * 0.47 + (car?.model === 'limo' ? 1.9 : 0) - 2.38 * across ** 2,
            aimBlend,
          ),
          blend,
        ) +
          1.2 * doorView +
          1.52 * crowd) *
        clamp(1.29 / camera.aspect, 1, 1.66);
      boom = first ? target : damp(boom, target, 9, dt);
      let dir = pitch + (state.input.aim ? 0 : far ? 0.085 : low ? -0.081 : 0);
      dir += 0.071 * doorView + 0.271 * water + crowd * (car ? 0.17 : 0.296);
      dir += 0.245 * tail;
      if (state.mode === 'dead') dir += 0.46;
      // A bust can take over from a steep upward aim beside a cruiser.
      // Break out of that orbit before the camera clips a bumper or tire.
      if (out) dir = clamp(dir, 0.39, 1.08);
      const ty =
        focus.y -
        (state.mode === 'dead' ? 0.75 : 0) +
        mix(
          1.57,
          max(1.43, height + 0.34) + aimBlend * (0.54 * abs(sin(a - (car?.h ?? a))) - 0.12),
          blend,
        ) -
        0.39 * doorView +
        0.38 * water;
      const pivot = [tx, ty, tz];
      // When looking high over the bay the ground stops the boom well
      // before it reaches its usual length. Pull in horizontally too, so
      // Vega stays at the lower left as the aircraft comes overhead.
      const onFoot = !car && !tr && !water;
      const highAim = onFoot ? smooth((-dir - 0.3) / 0.45) : 0;
      const reach = highAim ? mix(boom, min(boom, 1.1 / Math.tan(-dir - 0.115)), highAim) : boom;
      const goalEye = [
        tx - cos(a) * side - sin(a) * reach,
        ty + Math.tan(dir) * reach,
        tz + sin(a) * side - cos(a) * reach,
      ];
      // Sweep the actual lens height. On a slope a steep upward view can
      // otherwise pass under a vehicle before the ground lifts it inside.
      if (highAim)
        goalEye[1] = max(
          goalEye[1],
          queries.groundY(goalEye[0], goalEye[2]) + 0.54,
          city.waterY + 0.33,
        );
      let fraction = chaseSweep(pivot, goalEye);
      if (onFoot) {
        // At a steep angle, a bumper behind Vega can wipe out the whole
        // view. Let the fleet clip that shell while the shot looks skyward.
        const traffic = trafficSweep(pivot, goalEye);
        fraction = min(fraction, down ? traffic : mix(traffic, 1, highAim));
        if (fraction < 0.88 && !down) {
          // Maintain the shoulder offset as the distance collapses. A
          // proportional offset would put Vega directly over the reticle.
          const extra = side * (1 / max(0.17, fraction) - 1) * smooth((0.88 - fraction) / 0.32);
          const shifted = [goalEye[0] - cos(a) * extra, goalEye[1], goalEye[2] + sin(a) * extra];
          const room = min(chaseSweep(pivot, shifted), trafficSweep(pivot, shifted));
          if (room > fraction * 0.81) {
            goalEye[0] = shifted[0];
            goalEye[2] = shifted[2];
            fraction = min(fraction, room);
          }
        }
        // Under a marquee, slide up to shoulder height instead of swinging
        // through the underside. Preserve the viewing direction for aiming.
        if (fraction < 0.68 && goalEye[1] > ty + 0.69 && dir > 0 && !aim) {
          goalEye[1] = min(goalEye[1], ty + 0.69 / max(fraction, 0.1));
          dir = Math.atan2(goalEye[1] - ty, boom);
          fraction = min(chaseSweep(pivot, goalEye), trafficSweep(pivot, goalEye));
        }
      } else if (fraction < 0.7) {
        const k = smooth((0.7 - fraction) / 0.56);
        goalEye[1] += k * (car ? 5.7 : 1.97);
        fraction = chaseSweep(pivot, goalEye);
        if (fraction < 0.4) {
          // Tight against a facade, keep the camera in front of the shop trim.
          goalEye[0] = mix(tx, goalEye[0], fraction);
          goalEye[2] = mix(tz, goalEye[2], fraction);
          fraction = chaseSweep(pivot, goalEye);
        }
        dir = Math.atan2(goalEye[1] - ty, max(0.1, Math.hypot(goalEye[0] - tx, goalEye[2] - tz)));
      }
      // A knockdown or piled-up vehicles can pin the lens against a wall.
      // Look down into the gap until the normal boom has room to recover.
      const space = fraction * Math.hypot(tx - goalEye[0], tz - goalEye[2]);
      // Keep checking traffic during a knockdown. If the cruiser is still
      // rolling over the pivot, stay above it until the recovery finishes.
      const tight = space < (boxed ? 2.65 : 1.38) && (fraction < 0.96 || !highAim);
      boxed = onFoot && !aim && (down || tight) &&
        ((tight && (boxed || space < 0.78 || down)) ||
          state.vehicles.some((v) => dist(v, p) < (down ? 4.6 : 3.86) && abs(v.y - p.y) < 2.7));
      let x = mix(tx, goalEye[0], fraction),
        z = mix(tz, goalEye[2], fraction);
      let y = max(queries.groundY(x, z) + 0.54, city.waterY + 0.33, mix(ty, goalEye[1], fraction));
      if (boxed || overhead > 0.001) {
        const high = [tx, ty + 4.83, tz];
        const up =
          boxed && chaseSweep(pivot, high) > 0.97 && queries.sweepCamera(pivot, high, 0.22) >= 1;
        overhead =
          aim || tr || car ? 0 : first ? Number(up) : damp(overhead, up ? 1 : 0, up ? 10 : 5.4, dt);
        // Rise first, then cross the roofs. Sweep the interpolated boom too,
        // so the path back out cannot pass through the edge of a marquee.
        const k = smooth(overhead),
          h = 1 - (1 - overhead) ** 3;
        const next = [mix(x, high[0], k), mix(y, high[1], h), mix(z, high[2], k)];
        const safe = chaseSweep(pivot, next);
        x = mix(tx, next[0], safe);
        y = mix(ty, next[1], safe);
        z = mix(tz, next[2], safe);
        const radius = (tx - x) * sin(a) + (tz - z) * cos(a);
        dir = mix(dir, Math.atan2(y - ty + 1.12 * h, max(0.32, radius + 0.84 * k)), smooth(h));
      }
      clean = [x, y, z];
      const intensity =
          (state.settings.shake === false ? 0 : shake + s.shake) * 0.235 * min(1, fraction * 3),
        t = state.time;
      shake = damp(shake, 0, 6.44, dt);
      camera.position.set(x + sin(t * 93) * intensity, y + cos(t * 106) * intensity, z);
      camera.rotation.set(
        -dir + intensity * 0.059 * sin(t * 87),
        a + PI,
        (car ? -car.roll * 0.39 : 0) + sin(t * 73) * intensity * 0.074,
        'YXZ',
      );
      const fov = mix(
        mix(60, 62 + min(10, speed * 0.168) + (car?.nitro ? 6 : 0), blend),
        car ? 51 : 46,
        aimBlend,
      );
      camera.fov = first ? fov : damp(camera.fov, mix(fov, 58, overhead), 6.8, dt);
      output.yaw = a;
      if (storefront(p, car) || phoneCloseup(p, car)) {
        camera.rotation.reorder('YXZ');
        output.yaw = camera.rotation.y + PI;
      }
      first = false;
    }
    return commit();
  }
  function commit() {
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    output.pos = camera.position.toArray();
    output.fwd = camera.getWorldDirection(V()).toArray();
    output.fov = camera.fov;
  }
  return {
    output,
    handle: story.handle,
    prepare,
    frame,
    splash() {
      splashUntil = state.time + 2.12;
      splashEpoch = state.epoch;
    },
    kick: (k) => {
      shake = max(shake, k);
    },
  };
}
