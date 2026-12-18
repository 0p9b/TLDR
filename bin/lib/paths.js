'use strict';
// Path shorthand used by the provider table.
const os = require('os');

function expandHome(p) { return p.replace(/^\$HOME/, os.homedir()).replace(/^~/, os.homedir()); }

module.exports = { expandHome };
