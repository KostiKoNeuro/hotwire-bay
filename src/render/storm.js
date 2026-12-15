import { T, U, V, camera, scene, noShadow, canvas, sin, cos, clamp, max } from './core.js';
import { rng } from '../shared/math.js';

// A distant fork on a vertical plane, behind the sea and the skyline.
// Draw once, including its soft penumbra. All flashes run on simulation time.
function lightning() {
  const c = canvas(512, 768),
    rand = rng('storm:sea');
  function fork(x, y, dx, length, width) {
    const points = [[x, y]];
    for (let i = 0; i < length; i++) {
      x += dx + rand.range(-10, 10);
      y += rand.range(4, 10);
      points.push([x, y]);
      if (width > 1 && i > 9 && i % 16 === 3) fork(x, y, rand.range(-8, 8), 16 + rand() * 11, 0.88);
    }
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.lineJoin = 'round';
    for (const [weight, opacity] of [
      [18, 0.035],
      [8, 0.08],
      [3, 0.29],
      [1, 1],
    ]) {
      c.lineWidth = width * weight;
      c.strokeStyle = 'rgba(255,255,255,' + opacity + ')';
      c.stroke();
    }
  }
  fork(260, 0, 0.41, 128, 2.8);
  const mat = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c.canvas),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    color: 0xc9edff,
  });
  const bolt = new T.Mesh(new T.PlaneGeometry(173, 260), mat);
  scene.add(bolt);
  noShadow.push(bolt);
  return bolt;
}

export function storm() {
  const bolt = lightning(),
    ray = V();
  let last,
    bearing = 0;
  return (s) => {
    const ci = s.cam.cine;
    const rain = s.weather.rain;
    U.uWet.value = max(s.weather.wet, rain);
    U.uStorm.value = clamp((rain - 0.12) * 1.85, 0, 1);
    // One soft flash per beat. Only use the extra lightning in heavy rain.
    let t = s.time % 9.74,
      side = Math.floor(s.time / 9.74) % 2 ? 1 : -1;
    if (ci) {
      const cue = cues[ci.shotId];
      if (!cue) t = -1;
      else {
        t = ci.progress * cue[0] - cue[1];
        side = cue[2];
      }
    }
    bolt.visible = false;
    U.uLightning.value = s.settings.flashes === false ? 0 : s.weather.lightning || 0;
    if (s.settings.flashes === false || rain < 0.42 || t < 0 || t > 1.11) {
      last = undefined;
      return;
    }
    if (last !== ci) {
      camera.getWorldDirection(ray);
      bearing = Math.atan2(ray.x, ray.z) + side * camera.fov * 0.0093;
      last = ci;
    }
    const intensity = Math.exp(-4.4 * t) + 0.48 * Math.exp(-19 * Math.abs(t - 0.19));
    U.uLightning.value = max(U.uLightning.value, intensity * U.uStorm.value);
    U.uStrike.value.set(sin(bearing), 0.17, cos(bearing)).normalize();
    bolt.visible = t < 0.61;
    bolt.position.copy(camera.position).addScaledVector(U.uStrike.value, 418);
    bolt.position.y = 122;
    bolt.rotation.y = bearing;
    bolt.scale.x = side;
    bolt.material.opacity = intensity * 1.5;
  };
}

// Shot length, strike time and side of the lens.
const cues = {
  m07_board: [5.6, 1.24, -1],
  m07_studio: [5.2, 2.44, 1],
  m07_jump: [1.5, 0.36, 1],
  m07_deck: [4.6, 2.46, 1],
  m07_onair: [5.4, 0.28, -1],
};
