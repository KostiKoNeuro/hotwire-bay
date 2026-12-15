/*! Hotwire Bay © 2026 Ботанутый Костя · rating.kostya.app | All rights reserved. See LICENSE for terms and third-party exceptions. */
import {
  T,
  $,
  scene,
  renderer,
  camera,
  initRenderer,
  U,
  sun,
  render as draw,
  noShadow,
  initPatches,
  beginPatches,
  endPatches,
  disposeScene,
} from './core.js';
import { buildCity } from './city.js';
import { fleet } from './fleet.js';
import { people } from './people.js';
import { beginLights } from './lights.js';
import { roadside } from './roadside.js';
import { effects } from './fx.js';
import { follow } from './camera.js';
import { arrestStage } from './storyCamera.js';
import { overlayHUD } from './hud.js';
import { storm } from './storm.js';
import { studioDeck, equipmentCrate } from './tape.js';
import { jammer } from './jammer.js';
import { activities } from './activities.js';

// Scene objects are owned here. Simulation records are only read, never decorated.
export function createView({ canvas, cityData, state, actions, queries, bindings, buildOverlay, meters }) {
  initRenderer(canvas);
  initPatches();
  const city = buildCity(cityData),
    vehicles = fleet(),
    actors = people(queries, meters),
    equipment = roadside(state, queries);
  const cam = follow(state, cityData, queries),
    stage = arrestStage(),
    fx = effects(state, queries, cam, cityData.waterY, actors);
  const hud = overlayHUD(state, cityData, actions, bindings, meters);
  const weather = storm();
  const markers = activities(cityData);
  const studio = cityData.colliders.find((b) => b.id === 'studio');
  const deck = studioDeck(studio, meters),
    crate = equipmentCrate(studio);
  const crane = jammer(cityData, queries);
  // Build the shader variants for spray, smoke and tracers during the loading screen.
  renderer.compile(scene, camera);
  let warmup = true;
  const stats = { draws: 0, tris: 0, ms: 0 },
    cars = new Map();
  let epoch = -1,
    overlay = null;
  function sync() {
    if (state.epoch === epoch) return;
    epoch = state.epoch;
    fx.reset();
    vehicles.clear();
    actors.clear();
  }
  function lines() {
    if (state.debug.overlay && !overlay) {
      const data = buildOverlay(cityData),
        g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(data.positions, 3));
      g.setAttribute('color', new T.BufferAttribute(data.colors, 3));
      overlay = new T.LineSegments(
        g,
        new T.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.77,
          depthTest: false,
          depthWrite: false,
        }),
      );
      overlay.renderOrder = 99;
      scene.add(overlay);
      noShadow.push(overlay);
    }
    if (overlay) overlay.visible = state.debug.overlay;
  }
  function render(realDt, dt) {
    const start = performance.now();
    sync();
    cars.clear();
    for (const v of state.vehicles) cars.set(v.id, v);
    const car = cars.get(state.player.inCar);
    beginLights();
    const shot = stage(state);
    cam.frame(car, dt, shot);
    const focus = state.cam.cine ? camera.position : car || state.player;
    const { hour, night } = state.clock;
    sun
      .set(
        0.28,
        0.205 + 0.72 * Math.max(0, Math.cos(((hour - 12) * Math.PI) / 12)) + 0.14 * night,
        -1,
      )
      .normalize();
    U.uTime.value = state.time;
    U.uNight.value = night;
    U.uClearance.value = state.cam.cine
      ? 0
      : Math.min(
          car ? 10.8 : 6.6,
          Math.hypot(camera.position.x - focus.x, camera.position.z - focus.z) * 0.96,
        );
    weather(state);
    U.uFog.value = state.weather.fog;
    beginPatches();
    city(state, focus.x, focus.z);
    deck(state);
    crate(state);
    crane(state);
    const hidden = vehicles.render(shot, focus);
    equipment();
    markers(state);
    actors.update(shot, focus, cars, dt, hidden);
    fx.update(dt, car, cars, shot.cast);
    endPatches();
    if (warmup) {
      // Submit empty effect batches once to initialize their textures and uniforms.
      for (const o of noShadow) if (o.isInstancedMesh && o.count === 0) o.visible = true;
      warmup = false;
    }
    lines();
    draw(focus.x, focus.z);
    crane.monitor();
    hud(car, cam.output.yaw, realDt);
    stats.draws = renderer.info.render.calls;
    stats.tris = renderer.info.render.triangles;
    stats.ms = performance.now() - start;
    $('loader').style.display = 'none';
  }
  return {
    prepare: cam.prepare,
    handle(e) {
      sync();
      cam.handle(e);
      city.handle(e);
      crate.handle(e);
      crane.handle(e);
      hud.handle(e);
      actors.handle(e);
      fx.handle(e);
    },
    render,
    camera: cam.output,
    stats,
    dispose: disposeScene,
  };
}
