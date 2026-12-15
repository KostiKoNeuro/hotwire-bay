// Russian plural forms: plural(1,'миссия','миссии','миссий') → 'миссия'; 3 → 'миссии'; 5, 11 → 'миссий'.
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}
