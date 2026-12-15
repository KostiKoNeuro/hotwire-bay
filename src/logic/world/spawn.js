// findSafeSpot: the hero is never stuck in a building after a start, checkpoint, death or reload. Opus.
export function createSpawn(col, terrain, getWorld) {
  function isSafe(x, z, r, opts = {}) {
    const world = getWorld();
    if (terrain.isWater(x, z, world)) return false;
    const y = terrain.groundY(x, z, world);
    if (col.circleBlocked(x, z, r + 0.15, y + 0.1, y + 1.8)) return false;
    if (opts.offRoad && terrain.onRoad(x, z)) return false;
    return true;
  }
  /** spiral search; returns { x, z, y, moved } */
  function findSafeSpot(x, z, r = 0.45, opts = {}) {
    const world = getWorld();
    if (isSafe(x, z, r, opts)) return { x, z, y: terrain.groundY(x, z, world), moved: false };
    for (let ring = 1; ring <= 60; ring++) {
      const rad = ring * 0.75, n = Math.max(8, Math.round(rad * 6));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
        if (isSafe(px, pz, r, opts)) return { x: px, z: pz, y: terrain.groundY(px, pz, world), moved: true };
      }
    }
    return { x: -7.9, z: 118, y: 0.15, moved: true }; // last resort: the opening curb
  }
  return { findSafeSpot, isSafe };
}
