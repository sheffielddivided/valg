// Største brøks metode (Hare), brukt ved det første valget med forholdstall i 1918.
export function largestRemainderSeats(votes, seats) {
  const t = Object.values(votes).reduce((a, b) => a + b, 0);
  const out = {};
  const rest = [];
  let used = 0;
  for (const [k, v] of Object.entries(votes)) {
    const q = (v / t) * seats;
    out[k] = Math.floor(q);
    used += out[k];
    rest.push([k, q - out[k]]);
  }
  rest.sort((a, b) => b[1] - a[1]);
  for (let i = 0; i < seats - used; i++) out[rest[i][0]] += 1;
  return out;
}
