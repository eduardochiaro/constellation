// Settings page logic. STATE ({ edition, platform, settings }) is written in by
// pkjs; null when the page is opened straight from disk for design work, where
// ?edition=standard&platform=emery picks what to show.
(function () {
  var query = new URLSearchParams(location.search);
  var state = STATE || { edition: query.get('edition'), platform: query.get('platform') };
  var EDITION = state.edition === 'standard' ? 'standard' : 'chronomark';
  var settings = Settings.clean(EDITION, state.settings);
  var CHOICES = Settings.choices(EDITION);

  // ==========================================================================
  // Copy
  // ==========================================================================

  var PLATFORMS = {
    aplite: { name: 'Pebble Classic', w: 144, h: 168 },
    basalt: { name: 'Pebble Time', w: 144, h: 168 },
    chalk: { name: 'Pebble Time Round', w: 180, h: 180, round: true },
    diorite: { name: 'Pebble 2', w: 144, h: 168 },
    flint: { name: 'Pebble 2 Duo', w: 144, h: 168 },
    emery: { name: 'Pebble Time 2', w: 200, h: 228 },
    gabbro: { name: 'Pebble Round 2', w: 260, h: 260, round: true }
  };
  var PLATFORM = PLATFORMS[state.platform] ? state.platform : (EDITION === 'standard' ? 'basalt' : 'gabbro');
  var SCREEN = PLATFORMS[PLATFORM];

  var FORMAT_NAMES = {
    weekday: 'Weekday', month_day: 'Month day', yyyy_mm_dd: 'YYYY-MM-DD', dd_mm_yyyy: 'DD/MM/YYYY',
    mm_dd_yyyy: 'MM/DD/YYYY', month_year: 'Month year', weekday_day: 'Weekday day',
    step_count: 'Steps', distance: 'Distance', heart_rate: 'Heart rate'
  };
  var NAMES = {
    WEATHER_SCALE: { '1': 'Celsius', '2': 'Fahrenheit' },
    TOP_MODULE_FORMAT: FORMAT_NAMES,
    BOTTOM_MODULE_FORMAT: FORMAT_NAMES
  };
  // Index = SPLASH_LOGO_STYLE / CENTER_LOGO_STYLE; files from shared/resources/splash_logos.
  var EMBLEMS = [
    { name: 'None' },
    { name: 'Constellation', file: 'constellation_bw_logo.png' },
    { name: 'Constellation color', file: 'constellation_color_logo.png' },
    { name: 'House Va’ruun', file: 'house_varuun_logo.png' },
    { name: 'Freestar Collective', file: 'freestar_logo.png' },
    { name: 'UC SysDef', file: 'sysdef_logo.png' },
    { name: 'Crimson Fleet', file: 'crimson_logo.png' },
    { name: 'Planet', file: 'moon_background.png' },
    { name: 'Trackers Alliance', file: 'tracker_alliance_bw_logo.png' },
    { name: 'Trackers Alliance color', file: 'tracker_alliance_color_logo.png' }
  ];
  function emblemSrc(i) {
    var file = EMBLEMS[i] && EMBLEMS[i].file;
    if (!file) { return null; }
    return LOGOS ? LOGOS[file] : '../../resources/splash_logos/' + file;
  }

  // Rows only show when the edition has the key; `needs` greys a row out.
  var TABS = [
    { id: 'display', title: 'Display', groups: [
      { title: 'Clock', rows: [
        { key: 'SHOW_CLOCK_ANALOG', label: 'Analog ring', note: 'Hour and minute tickers around the edge.' },
        { key: 'SHOW_SECOND_TICKER', label: 'Second ticker', note: 'Ticks every second. Uses more battery.', needs: EDITION === 'chronomark' ? 'SHOW_CLOCK_ANALOG' : null },
        { key: 'SHOW_DECORATIVE_RING', label: 'Minute track' },
        { key: 'SHOW_CLOCK_RING', label: 'Minute track' }
      ] },
      { title: 'Views', rows: [
        { key: 'TRACKER_STYLE', label: 'Line tracker', note: 'Step tracker along the edges. Suits square screens.' },
        { key: 'SHOW_MOON_VIEW', label: 'Moon view', note: EDITION === 'chronomark' ? 'Tap the screen or flick your wrist for moon phase, sunrise and sunset.' : 'Flick your wrist for moon phase, sunrise and sunset.' }
      ] }
    ] },
    { id: 'data', title: 'Data', groups: [
      { title: 'Modules', rows: [
        { key: 'TOP_MODULE_FORMAT', label: 'Above time' },
        { key: 'BOTTOM_MODULE_FORMAT', label: 'Below time' },
        { key: 'USE_MILES', label: 'Miles', note: 'Distance in miles and feet instead of kilometres.' }
      ] },
      { title: 'Weather', rows: [
        { key: 'SHOW_WEATHER', label: 'Show weather' },
        { key: 'WEATHER_SCALE', label: 'Scale', needs: 'SHOW_WEATHER' }
      ] }
    ] },
    { id: 'emblems', title: 'Emblems', groups: [
      { title: 'Splash screen', rows: [
        { key: 'SPLASH_LOGO_STYLE', kind: 'emblems' }
      ] },
      { title: 'Center emblem', rows: [
        { key: 'USE_CENTER_LOGO', label: 'Emblem at center', note: 'Replaces the time, date and battery with an emblem.' },
        { key: 'CENTER_LOGO_STYLE', kind: 'emblems', needs: 'USE_CENTER_LOGO' }
      ] }
    ] },
    { id: 'health', title: 'Health', groups: [
      { title: 'Step tracker', rows: [
        { key: 'SHOW_STEP_TRACKER', label: 'Show tracker' },
        { key: 'STEP_GOAL', label: 'Daily goal', needs: 'SHOW_STEP_TRACKER' }
      ] }
    ] }
  ];

  // ==========================================================================
  // DOM helpers
  // ==========================================================================

  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === 'text') { node.textContent = attrs[k]; } else { node.setAttribute(k, attrs[k]); }
    }
    (kids || []).forEach(function (kid) { if (kid) { node.appendChild(kid); } });
    return node;
  }

  function labelBlock(row) {
    return el('span', {}, [
      el('span', { 'class': 'label', text: row.label }),
      row.note ? el('span', { 'class': 'note', text: row.note }) : null
    ]);
  }

  var updaters = [];  // each re-reads `settings` into its controls
  function refresh() {
    updaters.forEach(function (fn) { fn(); });
    drawPreview();
  }
  function set(key, value) {
    settings[key] = value;
    refresh();
  }

  // ==========================================================================
  // Controls
  // ==========================================================================

  function toggleRow(row) {
    var node = el('button', { 'class': 'row', type: 'button', role: 'switch' }, [
      labelBlock(row),
      el('span', { 'class': 'seg', 'aria-hidden': 'true' }, [el('span', { text: 'ON' }), el('span', { text: 'OFF' })])
    ]);
    node.addEventListener('click', function () { set(row.key, !settings[row.key]); });
    return { node: node, update: function () { node.setAttribute('aria-checked', String(settings[row.key])); } };
  }

  function cycleRow(row) {
    var list = CHOICES[row.key];
    var out = el('output', {});
    var prev = el('button', { type: 'button', 'aria-label': 'Previous', text: '‹' });
    var next = el('button', { type: 'button', 'aria-label': 'Next', text: '›' });
    function step(d) {
      var i = list.indexOf(settings[row.key]);
      set(row.key, list[(i + d + list.length) % list.length]);
    }
    prev.addEventListener('click', function () { step(-1); });
    next.addEventListener('click', function () { step(1); });
    var node = el('div', { 'class': 'row' }, [labelBlock(row), el('span', { 'class': 'cycle' }, [prev, out, next])]);
    return { node: node, update: function () { out.textContent = NAMES[row.key][settings[row.key]]; } };
  }

  function goalRow(row) {
    var min = Settings.STEP_MIN, max = Settings.STEP_MAX, inc = Settings.STEP_STEP;
    var out = el('output', {});
    var prev = el('button', { type: 'button', 'aria-label': 'Less', text: '‹' });
    var next = el('button', { type: 'button', 'aria-label': 'More', text: '›' });
    var range = el('input', { type: 'range', min: min, max: max, step: inc, 'aria-label': 'Daily step goal' });
    function bump(d) { set(row.key, String(Math.min(max, Math.max(min, +settings[row.key] + d)))); }
    prev.addEventListener('click', function () { bump(-inc); });
    next.addEventListener('click', function () { bump(inc); });
    range.addEventListener('input', function () { set(row.key, range.value); });
    var node = el('div', { 'class': 'row goal' }, [
      el('div', { 'class': 'head' }, [labelBlock(row), el('span', { 'class': 'cycle' }, [prev, out, next])]),
      range,
      el('div', { 'class': 'scale' }, [el('span', { text: '1K' }), el('span', { text: '50K' })])
    ]);
    return { node: node, update: function () {
      var v = +settings[row.key];
      out.textContent = v.toLocaleString('en-US') + ' STEPS';
      if (document.activeElement !== range) { range.value = v; }
      range.style.setProperty('--p', ((v - min) / (max - min) * 100) + '%');
    } };
  }

  function emblemRow(row) {
    var list = CHOICES[row.key];
    var tiles = list.map(function (v) {
      var src = emblemSrc(+v);
      var tile = el('button', { 'class': 'tile', type: 'button', role: 'radio' }, [
        src ? el('img', { src: src, alt: '' }) : el('span', { 'class': 'empty' }),
        el('small', { text: EMBLEMS[+v].name })
      ]);
      tile.addEventListener('click', function () {
        set(row.key, v);
        if (row.key === 'SPLASH_LOGO_STYLE' && v !== '0') { flashSplash(); }
      });
      return tile;
    });
    var node = el('div', { 'class': 'tiles', role: 'radiogroup', 'aria-label': row.key === 'SPLASH_LOGO_STYLE' ? 'Splash emblem' : 'Center emblem' }, tiles);
    return { node: node, update: function () {
      tiles.forEach(function (t, i) { t.setAttribute('aria-checked', String(list[i] === settings[row.key])); });
    } };
  }

  function control(row) {
    if (row.kind === 'emblems') { return emblemRow(row); }
    if (row.key === 'STEP_GOAL') { return goalRow(row); }
    if (typeof settings[row.key] === 'boolean') { return toggleRow(row); }
    return cycleRow(row);
  }

  // ==========================================================================
  // Tabs and panels
  // ==========================================================================

  var tabButtons = [], panels = [];
  function showTab(id) {
    tabButtons.forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === id)); });
    panels.forEach(function (p) { p.hidden = p.dataset.tab !== id; });
  }

  TABS.forEach(function (tab) {
    var panel = el('section', { role: 'tabpanel' });
    panel.dataset.tab = tab.id;
    tab.groups.forEach(function (group) {
      var rows = group.rows.filter(function (r) { return r.key in settings; });
      if (!rows.length) { return; }
      var box = el('div', { 'class': 'group' }, [el('h2', { text: group.title })]);
      rows.forEach(function (row) {
        var c = control(row);
        box.appendChild(c.node);
        updaters.push(function () {
          c.update();
          if (row.needs) { c.node.classList.toggle('off', !settings[row.needs]); }
        });
      });
      panel.appendChild(box);
    });
    if (!panel.children.length) { return; }
    var button = el('button', { type: 'button', role: 'tab', text: tab.title });
    button.dataset.tab = tab.id;
    button.addEventListener('click', function () { showTab(tab.id); });
    tabButtons.push(button);
    panels.push(panel);
    document.getElementById('tabs').appendChild(button);
    document.getElementById('panels').appendChild(panel);
  });

  // ==========================================================================
  // Preview: the watchface drawn from the same numbers as the C code
  // ==========================================================================

  var CAP = 0.69;  // Oxanium cap height / em
  var GRAY = '#555555', LIGHT = '#AAAAAA';
  var DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  var MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  var SAMPLE = { steps: 5432, meters: 4120, bpm: 72, celsius: 18, progress: 0.62 };
  var splashUntil = 0;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // date_format.c, in English
  function moduleText(format, now) {
    var d = now.getDate(), m = now.getMonth(), y = now.getFullYear();
    switch (format) {
      case 'weekday': return DAYS[now.getDay()];
      case 'month_day': return MONTHS[m] + ' ' + pad(d);
      case 'yyyy_mm_dd': return y + '-' + pad(m + 1) + '-' + pad(d);
      case 'dd_mm_yyyy': return pad(d) + '/' + pad(m + 1) + '/' + y;
      case 'mm_dd_yyyy': return pad(m + 1) + '/' + pad(d) + '/' + y;
      case 'month_year': return MONTHS[m].slice(0, 3) + ' ' + y;
      case 'weekday_day': return DAYS[now.getDay()].slice(0, 3) + ' ' + pad(d);
      case 'step_count': return String(SAMPLE.steps);
      case 'distance':
        if (settings.USE_MILES) { return (Math.floor(SAMPLE.meters * 10 / 1609) / 10).toFixed(1) + ' MI'; }
        return (Math.floor(SAMPLE.meters / 100) / 10).toFixed(1) + ' KM';
      case 'heart_rate': return SAMPLE.bpm + ' BPM';
    }
    return '';
  }

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  // Text with its cap middle on y, as ftext.c draws it.
  function text(x, y, cap, str, anchor, fill) {
    return '<text x="' + x + '" y="' + (y + cap / 2) + '" font-size="' + (cap / CAP).toFixed(2) +
      '" text-anchor="' + (anchor || 'middle') + '" fill="' + (fill || '#fff') + '">' + esc(str) + '</text>';
  }

  // Pebble angles: degrees clockwise from 12 o'clock.
  function polar(cx, cy, r, deg) {
    var a = deg * Math.PI / 180;
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  }

  // graphics_fill_radial: a band `width` deep inside radius r, from a to b.
  function radial(cx, cy, r, width, a, b, fill) {
    if (b - a >= 360) { b = a + 359.99; }
    var ri = r - width, large = b - a > 180 ? 1 : 0;
    var p1 = polar(cx, cy, r, a), p2 = polar(cx, cy, r, b), p3 = polar(cx, cy, ri, b), p4 = polar(cx, cy, ri, a);
    return '<path fill="' + fill + '" d="M' + p1 + 'A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + p2 +
      'L' + p3 + 'A' + ri + ' ' + ri + ' 0 ' + large + ' 0 ' + p4 + 'Z"/>';
  }

  function ticks(cx, cy, rOut, major, minor, color) {
    var s = '';
    for (var i = 0; i < 60; i++) {
      var big = i % 5 === 0, len = big ? major : minor;
      var a = polar(cx, cy, rOut, i * 6), b = polar(cx, cy, rOut - len, i * 6);
      s += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + color + '" stroke-width="' + (big ? 2 : 1) + '"/>';
    }
    return s;
  }

  function walker(x, y, size) {
    var k = size / 20;
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round">' +
      '<circle cx="11" cy="3.5" r="2" fill="#fff" stroke="none"/><path d="M10 7 8 12l3 2 1 5M8 12l-3 6M10 7l4 3 3 0M10 7 6 9 5 12"/></g>';
  }

  function flag(x, y, size) {
    var s = '', c = size / 5;
    for (var r = 0; r < 2; r++) {
      for (var q = 0; q < 5; q++) {
        s += '<rect x="' + (x + q * c) + '" y="' + (y + size / 2 - c + r * c) + '" width="' + c + '" height="' + c + '" fill="' + ((q + r) % 2 ? '#000' : '#fff') + '" stroke="#fff" stroke-width=".4"/>';
      }
    }
    return s;
  }

  function sun(x, y, size) {
    var c = size / 2;
    return '<circle cx="' + (x + c) + '" cy="' + (y + c) + '" r="' + (c * 0.55) + '" fill="none" stroke="#fff" stroke-width="1.5"/>' +
      '<circle cx="' + (x + c) + '" cy="' + (y + c) + '" r="' + (c * 0.2) + '" fill="#fff"/>';
  }

  function center(W, H, now, o) {
    var s = '';
    if (EDITION === 'chronomark' && settings.USE_CENTER_LOGO) {
      var src = emblemSrc(+settings.CENTER_LOGO_STYLE);
      return src ? '<image href="' + src + '" x="' + (W / 2 - 50) + '" y="' + (H / 2 - 50) + '" width="100" height="100"/>' : '';
    }
    var cx = W / 2, cy = H / 2;
    s += text(cx, cy + o.time, 20, pad(now.getHours()) + ':' + pad(now.getMinutes()));
    s += text(cx, cy + o.top, 10, moduleText(settings.TOP_MODULE_FORMAT, now));
    s += text(cx, cy + o.bottom, 10, moduleText(settings.BOTTOM_MODULE_FORMAT, now));
    s += '<rect x="' + (cx - 12.5) + '" y="' + (cy + o.battery + 2) + '" width="25" height="2" fill="#fff"/>';
    if (settings.SHOW_WEATHER) {
      var t = settings.WEATHER_SCALE === '2' ? Math.round(SAMPLE.celsius * 9 / 5 + 32) : SAMPLE.celsius;
      s += text(cx, cy + o.weather + 12, 10, t + '°', 'end');
      s += sun(cx + 7, cy + o.weather + 6, 15);
    }
    return s;
  }

  function chronomark(W, H, now) {
    var cx = W / 2, cy = H / 2, s = '';
    var analog = settings.SHOW_CLOCK_ANALOG;
    if (analog) {
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (W / 2 - 2) + '" fill="none" stroke="' + LIGHT + '" stroke-width="2"/>';
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (W / 2 - 28) + '" fill="none" stroke="#fff"/>';
    }
    if (settings.SHOW_DECORATIVE_RING) {
      s += ticks(cx, cy, 64 + (settings.SHOW_STEP_TRACKER ? 0 : 10), 3, 2, '#fff');
    }
    if (settings.SHOW_STEP_TRACKER) {
      var acx = cx, acy = cy + 3, r = 91;  // arc_bounds in canvas_update_proc
      s += radial(acx, acy, r, 20, 90, 270, GRAY);
      s += radial(acx, acy, r, 20, 270 - 180 * SAMPLE.progress, 270, '#fff');
      s += walker(cx - r, cy - 20, 20) + flag(cx + r - 20, cy - 20, 20);
    }
    if (analog) {
      var h = (now.getHours() % 12 * 60 + now.getMinutes()) / 2, m = now.getMinutes() * 6;
      s += radial(cx, cy, W / 2, 25, h - 4, h + 4, LIGHT) + radial(cx, cy, W / 2, 6, h - 4, h + 4, '#fff');
      s += radial(cx, cy, W / 2, 25, m - 2, m + 2, '#0055AA') + radial(cx, cy, W / 2, 6, m - 2, m + 2, '#55AAFF');
      if (settings.SHOW_SECOND_TICKER) {
        var sec = now.getSeconds() * 6;
        s += radial(cx, cy, W / 2, 25, sec - 1, sec + 1, '#AA0000') + radial(cx, cy, W / 2, 6, sec - 1, sec + 1, '#FF0000');
      }
      ['12', '3', '6', '9'].forEach(function (n, i) {
        var p = polar(cx, cy, W / 2 - 15, i * 90);
        s += text(p[0], p[1], 13, n);
      });
    }
    return s + center(W, H, now, { time: -2, top: -24, bottom: 20, battery: 39, weather: -92 });
  }

  function standard(W, H, now) {
    var cx = W / 2, cy = H / 2, s = '', round = SCREEN.round, TW = 15;
    var radius = round ? 79 : W / 2 + 4;
    if (settings.SHOW_CLOCK_RING) {
      var rOut = radius - TW - 3 + (settings.SHOW_STEP_TRACKER ? 0 : 10) - (PLATFORM === 'emery' ? 15 : 0);
      s += ticks(cx, cy, rOut, 5, 2, GRAY);
    }
    if (settings.SHOW_STEP_TRACKER) {
      if (settings.TRACKER_STYLE) {
        var lx = 3, rx = W - 3 - TW, ty = H / 2 + 7, by = H - 3 - TW, lh = by - ty + 15, bw = rx - lx;
        s += '<path fill="' + GRAY + '" d="M' + lx + ' ' + ty + 'h' + TW + 'V' + by + 'H' + rx + 'V' + ty + 'h' + TW + 'v' + lh + 'H' + lx + 'Z"/>';
        var left = (lh * 2 + bw) * SAMPLE.progress;
        s += '<rect x="' + lx + '" y="' + ty + '" width="' + TW + '" height="' + Math.min(left, lh) + '" fill="#fff"/>';
        if (left > lh) { s += '<rect x="' + lx + '" y="' + by + '" width="' + Math.min(left - lh, bw) + '" height="' + TW + '" fill="#fff"/>'; }
      } else {
        var r = round ? 79 : (radius * 2 - 15) / 2;
        var acx = round ? cx : 4 + r, acy = round ? (H - 168) / 2 + 7 + 79 : 22 + r;
        s += radial(acx, acy, r, TW, 90, 270, GRAY);
        s += radial(acx, acy, r, TW, 270 - 180 * SAMPLE.progress, 270, '#fff');
        s += walker(acx - r, acy - 17, 15) + flag(acx + r - 15, acy - 17, 15);
      }
    }
    if (settings.SHOW_SECOND_TICKER) {
      s += '<rect x="' + (cx - 2) + '" y="' + (round ? 4 : 1) + '" width="4" height="4" fill="#FF0000"/>';
    }
    return s + center(W, H, now, { time: -6, top: -28, bottom: 16, battery: 35, weather: -65 });
  }

  function drawPreview() {
    var W = SCREEN.w, H = SCREEN.h, now = new Date();
    var face = SCREEN.round
      ? '<circle cx="' + W / 2 + '" cy="' + H / 2 + '" r="' + W / 2 + '" fill="#000"/>'
      : '<rect width="' + W + '" height="' + H + '" rx="3" fill="#000"/>';
    var body;
    if (Date.now() < splashUntil) {
      var src = emblemSrc(+settings.SPLASH_LOGO_STYLE);
      body = src ? '<image href="' + src + '" x="' + (W / 2 - 50) + '" y="' + (H / 2 - 50) + '" width="100" height="100"/>' : '';
    } else {
      body = EDITION === 'chronomark' ? chronomark(W, H, now) : standard(W, H, now);
    }
    var clip = SCREEN.round ? '<clipPath id="screen"><circle cx="' + W / 2 + '" cy="' + H / 2 + '" r="' + W / 2 + '"/></clipPath>' : '<clipPath id="screen"><rect width="' + W + '" height="' + H + '" rx="3"/></clipPath>';
    // Scaled to sit inside the orbit with a margin.
    var fit = (SCREEN.round ? 196 : 164) / Math.max(W, H);
    var svg = document.getElementById('preview');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('width', Math.round(W * fit));
    svg.setAttribute('height', Math.round(H * fit));
    svg.innerHTML = '<defs>' + clip + '</defs>' + face +
      '<g clip-path="url(#screen)" font-family="Oxanium, sans-serif" font-weight="600">' + body + '</g>';
  }

  function flashSplash() {
    splashUntil = Date.now() + 1500;
    drawPreview();
    setTimeout(drawPreview, 1550);
  }

  // ==========================================================================
  // Header, caption, buttons
  // ==========================================================================

  document.getElementById('edition').textContent = EDITION === 'chronomark' ? 'Chronomark' : 'Standard';
  document.getElementById('platform').textContent = PLATFORM;
  document.getElementById('caption-title').textContent = EDITION === 'chronomark' ? 'Chronomark edition' : 'Standard edition';
  document.getElementById('caption-text').textContent = 'Preview on ' + SCREEN.name + '. Sample steps and weather.';

  // The emulator passes return_to; the phone app listens for pebblejs://close.
  function close(payload) {
    var returnTo = new URLSearchParams(location.search).get('return_to');
    location.href = (returnTo || 'pebblejs://close#') + payload;
  }
  document.getElementById('save').addEventListener('click', function () {
    close(encodeURIComponent(JSON.stringify(settings)));
  });
  document.getElementById('cancel').addEventListener('click', function () { close(''); });
  document.getElementById('defaults').addEventListener('click', function () {
    settings = Settings.defaults(EDITION);
    refresh();
  });

  showTab(TABS[0].id);
  refresh();
  setInterval(drawPreview, 1000);
})();
