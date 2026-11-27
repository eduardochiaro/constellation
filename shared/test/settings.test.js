// node shared/test/settings.test.js (npm test): what reaches the watch.
const assert = require('assert');
const Settings = require('../src/pkjs/settings');

// Defaults per edition, and only that edition's keys.
const chrono = Settings.clean('chronomark', null);
assert.strictEqual(chrono.SHOW_CLOCK_ANALOG, true);
assert.strictEqual(chrono.STEP_GOAL, '8000');
assert.ok(!('TRACKER_STYLE' in chrono));
const std = Settings.clean('standard', null);
assert.strictEqual(std.SHOW_CLOCK_RING, false);
assert.ok(!('USE_CENTER_LOGO' in std));
assert.ok(Settings.choices('standard').TOP_MODULE_FORMAT.includes('heart_rate'));
assert.ok(!Settings.choices('chronomark').TOP_MODULE_FORMAT.includes('heart_rate'));

// Clay's saved shape carries over; junk falls back to defaults.
const clay = Settings.clean('chronomark', {
  SHOW_WEATHER: false, SPLASH_LOGO_STYLE: '4', TOP_MODULE_FORMAT: 'distance',
  CENTER_LOGO_STYLE: '0', WEATHER_SCALE: 3, STEP_GOAL: '123456', BOGUS: 1
});
assert.strictEqual(clay.SHOW_WEATHER, false);
assert.strictEqual(clay.SPLASH_LOGO_STYLE, '4');
assert.strictEqual(clay.TOP_MODULE_FORMAT, 'distance');
assert.strictEqual(clay.CENTER_LOGO_STYLE, '1');  // 0 is splash-only
assert.strictEqual(clay.WEATHER_SCALE, '1');
assert.strictEqual(clay.STEP_GOAL, '50000');
assert.ok(!('BOGUS' in clay));
assert.strictEqual(Settings.clean('standard', { STEP_GOAL: '7740' }).STEP_GOAL, '7500');
assert.strictEqual(Settings.clean('standard', { STEP_GOAL: 'x' }).STEP_GOAL, '8000');
assert.strictEqual(Settings.clean('standard', { USE_MILES: 1 }).USE_MILES, true);

// The watch reads toggles with ->int32 and the rest with ->cstring.
const msg = Settings.toMessage(clay);
assert.strictEqual(msg.SHOW_WEATHER, 0);
assert.strictEqual(msg.SHOW_CLOCK_ANALOG, 1);
assert.strictEqual(msg.STEP_GOAL, '50000');
assert.strictEqual(msg.SPLASH_LOGO_STYLE, '4');

// The built page still has everything pkjs and the inliner fill in.
const page = require('../src/pkjs/page');
assert.ok(page.includes('var STATE = null; //$$STATE$$'));
assert.ok(!page.includes('<script src='));
assert.ok(!page.includes('$$LOGOS$$'));
assert.ok(!page.includes('../../resources/fonts/'));

console.log('settings: ok');
