// Settings schema for both editions: defaults, allowed values, cleaning, and
// the AppMessage the watch expects. Runs in pkjs and, inlined, in the page.
//
// Stored shape is Clay's: toggles as true/false, everything else as strings,
// so a watch upgraded from the Clay page keeps its settings ('clay-settings').
var Settings = (function () {
  var FORMATS = ['weekday', 'month_day', 'yyyy_mm_dd', 'dd_mm_yyyy', 'mm_dd_yyyy',
    'month_year', 'weekday_day', 'step_count', 'distance'];
  var LOGOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  var COMMON = {
    SHOW_SECOND_TICKER: false,
    SHOW_MOON_VIEW: true,
    SPLASH_LOGO_STYLE: '1',
    SHOW_WEATHER: true,
    WEATHER_SCALE: '1',
    TOP_MODULE_FORMAT: 'weekday',
    BOTTOM_MODULE_FORMAT: 'month_day',
    USE_MILES: false,
    SHOW_STEP_TRACKER: true,
    STEP_GOAL: '8000'
  };
  var EDITION = {
    chronomark: { SHOW_CLOCK_ANALOG: true, SHOW_DECORATIVE_RING: true, USE_CENTER_LOGO: false, CENTER_LOGO_STYLE: '1' },
    standard: { SHOW_CLOCK_RING: false, TRACKER_STYLE: false }
  };

  var STEP_MIN = 1000, STEP_MAX = 50000, STEP_STEP = 500;

  function choices(edition) {
    var formats = edition === 'standard' ? FORMATS.concat('heart_rate') : FORMATS;
    return {
      SPLASH_LOGO_STYLE: ['0'].concat(LOGOS),
      CENTER_LOGO_STYLE: LOGOS,
      WEATHER_SCALE: ['1', '2'],
      TOP_MODULE_FORMAT: formats,
      BOTTOM_MODULE_FORMAT: formats
    };
  }

  function defaults(edition) {
    var out = {}, k;
    for (k in COMMON) { out[k] = COMMON[k]; }
    var extra = EDITION[edition] || {};
    for (k in extra) { out[k] = extra[k]; }
    return out;
  }

  function bool(v, def) {
    if (v === true || v === 1 || v === '1' || v === 'true') { return true; }
    if (v === false || v === 0 || v === '0' || v === 'false') { return false; }
    return def;
  }

  function stepGoal(v) {
    var n = parseInt(v, 10);
    if (isNaN(n)) { return COMMON.STEP_GOAL; }
    n = Math.round(n / STEP_STEP) * STEP_STEP;
    return String(Math.min(STEP_MAX, Math.max(STEP_MIN, n)));
  }

  // Every key of the edition, each one valid; anything unknown is dropped.
  function clean(edition, raw) {
    raw = raw || {};
    var out = defaults(edition), list = choices(edition);
    for (var k in out) {
      if (!(k in raw)) { continue; }
      if (typeof out[k] === 'boolean') {
        out[k] = bool(raw[k], out[k]);
      } else if (k === 'STEP_GOAL') {
        out[k] = stepGoal(raw[k]);
      } else if (list[k] && list[k].indexOf(String(raw[k])) >= 0) {
        out[k] = String(raw[k]);
      }
    }
    return out;
  }

  // The watch reads toggles as int32 and the rest as C strings.
  function toMessage(settings) {
    var msg = {};
    for (var k in settings) {
      msg[k] = typeof settings[k] === 'boolean' ? (settings[k] ? 1 : 0) : String(settings[k]);
    }
    return msg;
  }

  return {
    defaults: defaults, choices: choices, clean: clean, toMessage: toMessage,
    STEP_MIN: STEP_MIN, STEP_MAX: STEP_MAX, STEP_STEP: STEP_STEP
  };
})();

if (typeof module !== 'undefined') {
  module.exports = Settings;
}
