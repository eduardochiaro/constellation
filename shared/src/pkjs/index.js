// Shared by both editions (src/pkjs is a symlink, see setup.sh). The edition
// is read from the message keys it was built with: only Chronomark has an
// analog clock ring.
var keys = require('message_keys');
var Settings = require('./settings');
var PAGE = require('./page');  // config.html + config.js, built by shared/scripts/inline-config.mjs
var send = require('./send');

var EDITION = keys.SHOW_CLOCK_ANALOG !== undefined ? 'chronomark' : 'standard';
var SETTINGS_KEY = 'constellation-settings';

// Saved settings; the Clay page's, the first time after an upgrade.
function savedSettings() {
  var raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || localStorage.getItem('clay-settings'));
  } catch (e) {}
  return Settings.clean(EDITION, raw);
}

// ============================================================================
// Weather
// ============================================================================

// Moon phase, 0 = new moon, 0.5 = full moon, 1 = new moon.
function calculateMoonPhase(date) {
  var year = date.getFullYear();
  var month = date.getMonth() + 1;
  var day = date.getDate();

  if (month < 3) {
    year--;
    month += 12;
  }

  var a = Math.floor(year / 100);
  var b = Math.floor(a / 4);
  var c = 2 - a + b;
  var e = Math.floor(365.25 * (year + 4716));
  var f = Math.floor(30.6001 * (month + 1));
  var jd = c + day + e + f - 1524.5;

  var daysSinceNew = jd - 2451549.5;
  var newMoons = daysSinceNew / 29.53;
  return newMoons - Math.floor(newMoons);
}

function getMoonPhaseInfo(phase) {
  var phaseNames = [
    { name: 'New Moon', icon: 0, min: 0, max: 0.033 },
    { name: 'Waxing Crescent', icon: 1, min: 0.033, max: 0.216 },
    { name: 'First Quarter', icon: 2, min: 0.216, max: 0.283 },
    { name: 'Waxing Gibbous', icon: 3, min: 0.283, max: 0.466 },
    { name: 'Full Moon', icon: 4, min: 0.466, max: 0.533 },
    { name: 'Waning Gibbous', icon: 5, min: 0.533, max: 0.716 },
    { name: 'Last Quarter', icon: 6, min: 0.716, max: 0.783 },
    { name: 'Waning Crescent', icon: 7, min: 0.783, max: 0.967 },
    { name: 'New Moon', icon: 0, min: 0.967, max: 1.0 }
  ];

  for (var i = 0; i < phaseNames.length; i++) {
    if (phase >= phaseNames[i].min && phase < phaseNames[i].max) {
      return phaseNames[i];
    }
  }
  return phaseNames[0];
}

// Current weather from Open-Meteo, sent to the watch as one JSON string.
function fetchWeatherData(latitude, longitude) {
  var url = 'https://api.open-meteo.com/v1/forecast?' +
    'latitude=' + latitude +
    '&longitude=' + longitude +
    '&current=temperature_2m,weather_code' +
    '&daily=sunrise,sunset' +
    '&timezone=auto' +
    '&forecast_days=1';

  var xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.onload = function() {
    if (xhr.status !== 200) {
      console.log('Weather request failed: ' + xhr.status);
      return;
    }
    try {
      var response = JSON.parse(xhr.responseText);
      var moonPhase = calculateMoonPhase(new Date());
      var moonInfo = getMoonPhaseInfo(moonPhase);
      var weatherData = {
        temperature: Math.round(response.current.temperature_2m),
        weatherCode: response.current.weather_code,
        sunrise: response.daily.sunrise[0],
        sunset: response.daily.sunset[0],
        moonPhase: Math.round(moonPhase * 100), // 0-100
        moonPhaseName: moonInfo.name,
        moonPhaseIcon: moonInfo.icon,
        timestamp: Date.now()
      };
      send({ 'WEATHER_DATA': JSON.stringify(weatherData) }, null, function(e) {
        console.log('Failed to send weather data: ' + JSON.stringify(e));
      });
    } catch (e) {
      console.log('Error parsing weather data: ' + e.message);
    }
  };
  xhr.onerror = function() {
    console.log('Weather request error');
  };
  xhr.send();
}

// Weather only when something on the watch shows it.
function updateWeather() {
  var settings = savedSettings();
  if (!settings.SHOW_WEATHER && !settings.SHOW_MOON_VIEW) {
    return;
  }
  navigator.geolocation.getCurrentPosition(
    function(pos) {
      fetchWeatherData(pos.coords.latitude, pos.coords.longitude);
    },
    function(err) {
      console.log('Location error: ' + err.message);
    },
    { timeout: 15000, maximumAge: 600000 }
  );
}

// ============================================================================
// Pebble events
// ============================================================================

Pebble.addEventListener('ready', function() {
  updateWeather();
  setInterval(updateWeather, 60 * 60 * 1000);
});

Pebble.addEventListener('appmessage', function(e) {
  if (e.payload && e.payload.REQUEST_WEATHER) {
    updateWeather();
  }
});

// The page is handed over whole, with the saved settings, the edition and the
// watch model written into it. No hosting, no network.
Pebble.addEventListener('showConfiguration', function() {
  var watch = Pebble.getActiveWatchInfo && Pebble.getActiveWatchInfo();
  var state = { edition: EDITION, platform: watch && watch.platform, settings: savedSettings() };
  var json = JSON.stringify(state).replace(/</g, '\\u003c');
  var page = PAGE.replace('var STATE = null; //$$STATE$$', function() {
    return 'var STATE = ' + json + ';';
  });
  Pebble.openURL('data:text/html;charset=utf-8,' + encodeURIComponent(page));
});

Pebble.addEventListener('webviewclosed', function(e) {
  if (!e || !e.response) { return; }  // cancelled
  var settings;
  try {
    settings = Settings.clean(EDITION, JSON.parse(decodeURIComponent(e.response)));
  } catch (err) {
    return;
  }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  send(Settings.toMessage(settings), updateWeather, function(err) {
    console.log('Settings send failed: ' + JSON.stringify(err));
  });
});
