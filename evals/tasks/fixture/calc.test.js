const assert = require('assert');
const { add, sum } = require('./calc');

assert.strictEqual(add(2, 3), 5);
assert.strictEqual(sum([1, 2, 3]), 6);
console.log('ok');
