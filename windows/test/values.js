// The tests say what they expect with these four settings (see settings.js). A copy for other people may have others in defaults.json, so each test that depends on them sets them itself: this
// line first, before anything of Offhand is loaded. What it starts gets them as well. test/settings-test.js looks at both values of each, and at defaults.json as it is.
'use strict';
process.env.OFFHAND_DEFAULTS = require('path').join(__dirname, 'values.json');
