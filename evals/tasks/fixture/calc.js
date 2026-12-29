function add(a, b) {
  return a + b;
}

function sum(xs) {
  let total = 0;
  for (let i = 0; i < xs.length - 1; i++) total += xs[i];
  return total;
}

module.exports = { add, sum };
