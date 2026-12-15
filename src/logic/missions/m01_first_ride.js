// m01 "First Ride": steal the yellow Comet GT at the Ocean Drive curb → drive to the Lucky Dragon. Opus.
export const M01 = {
  id: 'm01',
  title: 'First Ride',
  reward: 500,
  steps: [
    {
      id: 'steal', checkpoint: true, objective: 'Steal the yellow Comet GT',
      setup(G, ctx, fromCheckpoint) {
        // restart / retry from step 0: Vega back on the curb on foot, a fresh Comet in its bay
        if (fromCheckpoint) { const pl = G.state.player; if (pl.inCar) { const v = G.vehById.get(pl.inCar); if (v) G.forceExit(v); } }
        const c = G.missionCar('comet', 'comet_opening', fromCheckpoint);
        ctx.comet = c.id;
        if (fromCheckpoint) G.placePlayerAtPoi('spawn_opening');
        G.say('LOTUS', 'Yellow Comet at the curb. Keys are in it. Don\'t make me wait, Vega.', 4.5);
      },
      update(G, ctx) {
        const c = G.vehById.get(ctx.comet);
        if (!c || c.burnt || c.sinking) return { fail: 'The Comet is wrecked.' };
        G.markEntity(c, 'car', 0xffd54a);
        if (G.state.player.inCar === c.id) return { pass: true };
        return null;
      },
    },
    {
      id: 'drive', checkpoint: true, objective: 'Drive the Comet to the Lucky Dragon',
      setup(G, ctx, fromCheckpoint) {
        if (fromCheckpoint || !ctx.comet || !G.vehById.get(ctx.comet)) {
          const c = G.missionCar('comet', 'comet_opening', true);
          ctx.comet = c.id;
          G.seatPlayer(c);
        }
        G.say('LOTUS', 'Good. Now bring it to the Lucky Dragon on Silver Street. Under the bulbs.', 4.5);
      },
      update(G, ctx) {
        const c = G.vehById.get(ctx.comet), s = G.state;
        if (!c || c.burnt || c.sinking) return { fail: 'The Comet is wrecked.' };
        const T = G.city.pois.lucky_dragon;
        if (s.player.inCar !== c.id) {
          G.markEntity(c, 'car', 0xffd54a); G.gpsTo(c.x, c.z);
          G.setObjective('Get back in the Comet');
          return null;
        }
        G.setObjective('Drive the Comet to the Lucky Dragon');
        G.marker('objective', T.x, T.z, 6, 0xffd54a);
        G.gpsTo(T.x, T.z);
        const d = Math.hypot(c.x - T.x, c.z - T.z);
        if (d < 9 && Math.hypot(c.vx, c.vz) < 3) {
          if (s.wanted.level > 0) { G.help('Lose the cops before you pull up at the Lucky Dragon.', 'm01cops'); return null; }
          return { pass: true };
        }
        if (d < 30) G.help('Stop under the Lucky Dragon canopy.', 'm01stop');
        return null;
      },
    },
  ],
  sub: 'Act 1 · Golden Goose',
  offer(G) { const c = G.missionCar('comet', 'comet_opening', false); G.dir.setOffer({ id: 'm01', vehId: c.id, text: 'Lotus left you a ride: the yellow Comet GT on Ocean Drive.' }); },
  onPass(G) { G.say('LOTUS', 'Not a scratch... almost. You\'re hired.', 4); },
};
