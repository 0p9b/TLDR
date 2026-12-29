function chunk(xs, n) {
  const out = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n - 1));
  return out;
}

module.exports = { chunk };
