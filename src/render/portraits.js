// Small hand-drawn two-tone portraits shared by the campaign poster and
// caller ID. 128-unit square, local fills only, no external images.
const colors = {
  lotus: ['#ff689b', '#ffb484', '#b33660', '#8a155f'],
  vance: ['#ffce61', '#e89a62', '#944334', '#fff1ca'],
  hale: ['#72d5ff', '#c87345', '#833539', '#4a9cc8'],
  lux: ['#40edd9', '#ae5a49', '#602442', '#12b5af'],
  driver: ['#f1b664', '#c37757', '#73373b', '#37324a'],
  swat: ['#b8cdef', '#85472b', '#523543', '#34394d'],
  vega: ['#ff904f', '#d97546', '#883639', '#f23529'],
};
export const portraitId = (who) =>
  String(who ?? '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .find((x) => Object.hasOwn(colors, x));
export function portrait(c, id) {
  const [bright, skin, shade, coat] = colors[id] || ['#84bfcf', '#2d2851', '#211930', '#191533'];
  const ink = '#1e142d',
    gold = '#ffd465',
    cream = '#fff1d3',
    hair = id === 'vance' ? '#fff2d6' : id === 'hale' ? '#411c2c' : ink;
  function path(d, col) {
    c.fillStyle = col;
    c.fill(new Path2D(d));
  }
  function disk(x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  c.save();
  c.beginPath();
  c.rect(0, 0, 128, 128);
  c.clip();
  c.fillStyle = bright;
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#24183b55';
  for (let i = 0; i < 6; i++) c.fillRect(0, 70 + i * 12, 128, 1.2 * i);
  const lot = id === 'lotus',
    va = id === 'vance',
    lux = id === 'lux',
    det = id === 'hale',
    drv = id === 'driver';
  if (lot) disk(76, 22, 21, ink);
  if (det) disk(97, 63, 25, hair);
  disk(67, 54, 36, hair);
  path('M0 130L8 112L49 88L51 69H85L89 88L124 104L132 130Z', ink);
  path('M52 76H82L85 95L55 126L44 99Z', shade);
  path('M50 82L68 89L50 102Z', skin);
  path('M10 128L15 111L44 92L57 128ZM64 128L90 90L125 110L131 128Z', coat);
  if (va || drv) {
    path('M44 90L56 99L84 88L59 127L48 126Z', cream);
    path('M55 97L63 100L58 107L62 128H49L54 107L50 102Z', '#c61b44');
    path(
      'M30 101L41 90L52 126L35 113L40 109ZM68 126L88 90L105 102L87 106L94 110Z',
      va ? '#d0a178' : ink,
    );
  }
  if (lot || det) {
    path('M13 88L39 80L50 128H33ZM67 128L95 74L113 89L94 117Z', coat);
    path('M16 91L35 84L49 127L30 109L34 103ZM68 128L98 91L105 95L84 120Z', lot ? '#fc4990' : '#a4ecf2');
    path('M37 95L54 116L82 95L54 121Z', gold);
    disk(54, 119, 5, det ? gold : '#46ffdb');
  }
  if (lux) path('M3 113L33 92L57 105L103 84L118 100L75 124L53 116L64 128H39Z', coat);
  path('M37 39L57 30L84 34L89 66L83 79L65 94L48 92L34 74L36 60Z', skin);
  path('M82 39L63 42L73 50L72 64L65 70L75 74L69 84L48 92L64 94L88 78L95 49Z', shade);
  disk(88, 64, 7, skin);
  path('M49 56L49 64L43 70L52 72L56 69L48 68Z', shade);
  path('M33 52L47 54L47 57L38 55ZM56 54L76 48L69 54L56 57Z', ink);
  path('M35 58L45 60L41 62H37ZM56 60L71 56L65 61Z', ink);
  path('M42 78L51 76L64 76L53 81L47 80Z', lot ? '#d00e45' : ink);
  if (lot || det) {
    path('M28 63L28 32L50 18L88 23L97 47L84 64L78 43L60 34L33 49Z', hair);
    disk(88, 73, 4, gold);
    if (lot) {
      path('M44 23L112 9L109 13ZM88 76L93 92L86 93Z', gold);
      for (let i = -2; i < 3; i++) disk(84 + i * 5, 33 + i * i * 2, 5, i % 2 ? '#ff4078' : '#ffaa86');
      disk(84, 41, 5, gold);
    } else path('M28 48L54 19L90 32L61 29L44 44Z', '#873f38');
  }
  if (va || drv || id === 'vega') {
    path('M26 50L80 49L92 43L91 50L79 56L74 66H58L50 58L46 65H31Z', va ? gold : ink);
    path('M32 53L47 54L43 62H34ZM53 54L76 52L72 63L59 62Z', ink);
    path('M38 54H42L37 60H34ZM63 54L71 53L61 60H57Z', '#835079');
    if (va) {
      path('M28 50L23 26L29 31L37 15L42 19L65 9L92 17L105 31L96 55L86 60L73 34L39 39Z', hair);
      path('M37 34L79 19L54 33L80 29L92 53L84 57L73 36L34 40Z', '#b4a7ac');
      path('M40 76L45 71L56 71L70 75L58 75L52 74Z', '#633039');
      path('M42 78L63 76L54 80L46 80Z', cream);
    } else if (drv) {
      path('M15 32L54 16L104 29L99 41L26 49L12 44L24 39Z', ink);
      path('M20 36L92 33L35 39Z', gold);
    }
  }
  if (lux) {
    for (let i = 0; i < 7; i++)
      disk(31 + i * 11, 40 - 11 * Math.sin(i * 0.46), 12, i % 2 ? '#412054' : ink);
    path('M31 45L50 24L40 49ZM59 46L74 28L66 48Z', '#fc447c');
    path('M25 69Q15 -4 71 9Q113 11 106 68L100 65Q102 12 64 14Q27 10 30 63Z', gold);
    for (let x of [26, 95]) {
      disk(x, 64, 14, ink);
      disk(x, 64, 11, '#ff4385');
      disk(x, 64, 6, gold);
    }
  }
  if (!id || id === 'swat') {
    disk(63, 57, 36, ink);
    if (!id) {
      c.fillStyle = bright;
      c.font = '66px Race';
      c.fillText('?', 43, 80);
    } else path('M21 47L90 44L77 63L29 60Z', '#7593aa');
  }
  c.restore();
  return bright;
}
