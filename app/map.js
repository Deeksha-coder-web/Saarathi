/*
 * Saarathi map: a drawn street map of south Bengaluru (no map service needed).
 * Shows the auto, the route to the pickup and the drop, and pans to fit what matters now.
 */
(function (root) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';

  // Rough positions of each area (north is up), in map units.
  const AREAS = {
    'MG Road': [560, 250], 'Indiranagar': [770, 230], 'Koramangala': [660, 560],
    'HSR Layout': [770, 730], 'BTM': [560, 705], 'Jayanagar': [420, 640],
    'Basavanagudi': [330, 470], 'Banashankari': [300, 770]
  };

  const ROADS = [
    { pts: [[560, 250], [660, 240], [770, 230]], major: true },                     // CMH Road
    { pts: [[560, 300], [600, 450], [640, 600], [700, 700], [780, 830]], major: true }, // Hosur Road
    { pts: [[240, 830], [420, 785], [560, 745], [700, 725], [830, 650], [890, 450], [850, 240]], major: true }, // Outer Ring Road
    { pts: [[330, 330], [330, 470], [320, 620], [300, 770], [290, 920]], major: true }, // Kanakapura Road
    { pts: [[660, 560], [705, 420], [770, 230]] },                                  // 100 Feet Road
    { pts: [[420, 640], [490, 680], [560, 705], [660, 560]] },
    { pts: [[330, 470], [380, 560], [420, 640], [430, 780]] },
    { pts: [[560, 250], [480, 360], [420, 480], [420, 640]] },                      // Lalbagh Road
    { pts: [[380, 300], [560, 300], [700, 330]] },
    { pts: [[560, 705], [570, 820], [520, 920]] },
    { pts: [[770, 730], [700, 725]] },
    { pts: [[300, 770], [420, 785]] }
  ];

  let svg, layer, auto, view = [180, 180, 640, 640], anim = null, move = null;
  const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  const line = pts => 'M' + pts.map(p => p.join(',')).join(' L');

  function init(container) {
    svg = el('svg', { viewBox: view.join(' '), preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
    container.appendChild(svg);
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id: 'streets', width: 34, height: 34, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(8)' }, defs);
    el('path', { d: 'M0,17 H34 M17,0 V34', stroke: '#F7F8F3', 'stroke-width': 3 }, pat);

    el('rect', { x: -500, y: -500, width: 2000, height: 2000, fill: '#E4E9DF' }, svg);
    el('rect', { x: -500, y: -500, width: 2000, height: 2000, fill: 'url(#streets)' }, svg);
    // Parks and lakes
    el('path', { d: 'M385,450 q40,-30 80,0 q15,45 -20,70 q-50,10 -65,-30 z', fill: '#C5DBB1' }, svg);  // Lalbagh
    el('path', { d: 'M470,215 q50,-25 80,10 q0,40 -45,45 q-40,-10 -35,-55 z', fill: '#C5DBB1' }, svg); // Cubbon Park
    el('ellipse', { cx: 605, cy: 645, rx: 38, ry: 22, fill: '#B9D5E3' }, svg);                           // Madiwala Lake
    el('ellipse', { cx: 820, cy: 560, rx: 26, ry: 34, fill: '#B9D5E3' }, svg);                           // Agara Lake
    // Roads: white casing, then fill
    for (const r of ROADS) el('path', { d: line(r.pts), fill: 'none', stroke: '#FFFFFF', 'stroke-width': r.major ? 14 : 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    for (const r of ROADS) if (r.major) el('path', { d: line(r.pts), fill: 'none', stroke: '#F3D98A', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    // Area names
    for (const [name, [x, y]] of Object.entries(AREAS)) {
      const t = el('text', { x, y: y - 22, class: 'map-label', 'text-anchor': 'middle', 'data-area': name }, svg);
      t.textContent = name;
    }
    const lb = el('text', { x: 425, y: 492, class: 'map-label park', 'text-anchor': 'middle' }, svg); lb.textContent = 'Lalbagh';

    layer = el('g', {}, svg);
    auto = el('g', { class: 'auto' }, svg);
    el('circle', { r: 30, class: 'auto-halo' }, auto);
    el('circle', { r: 15, fill: '#FFFFFF' }, auto);
    // A tiny top-down auto rickshaw: green body, yellow canopy.
    el('path', { d: 'M-7,-10 h14 q4,0 4,4 v14 q0,4 -4,4 h-14 q-4,0 -4,-4 v-14 q0,-4 4,-4 z', fill: '#1E6B3A' }, auto);
    el('path', { d: 'M-6,-3 h12 v10 h-12 z', fill: '#F6C91C' }, auto);
    el('circle', { cx: 0, cy: -9, r: 2.5, fill: '#F6C91C' }, auto);
    placeAuto(AREAS['Jayanagar']);
  }

  function placeAuto(p) { auto.setAttribute('transform', `translate(${p[0]},${p[1]})`); auto.dataset.x = p[0]; auto.dataset.y = p[1]; }
  const autoPos = () => [parseFloat(auto.dataset.x), parseFloat(auto.dataset.y)];

  // An L-shaped route with one turn, like driving the grid.
  function route(a, b) { return [a, [a[0], b[1]], b]; }

  function pin(p, kind, label) {
    const g = el('g', { transform: `translate(${p[0]},${p[1]})`, class: 'pin pin-' + kind }, layer);
    el('path', { d: 'M0,0 C-12,-18 -14,-22 -14,-30 a14,14 0 1 1 28,0 c0,8 -2,12 -14,30 z' }, g);
    el('circle', { cx: 0, cy: -30, r: 5.5, fill: '#FFFFFF' }, g);
    if (label) {
      const t = el('text', { x: 0, y: -50, 'text-anchor': 'middle', class: 'pin-label' }, g);
      t.textContent = label;
    }
  }

  function path(pts, kind) {
    el('path', { d: line(pts), class: 'route-casing' }, layer);
    el('path', { d: line(pts), class: 'route route-' + kind }, layer);
  }

  // Fit the points into the part of the map you can actually see: below the top bar, above the sheet.
  function fit(points, pad) {
    const box = svg.getBoundingClientRect();
    const W = box.width || 390, H = box.height || 844;
    const sheet = document.getElementById('card');
    const top = 120;
    const bottom = sheet ? Math.max(top + 160, sheet.getBoundingClientRect().top - box.top) : H * 0.55;
    const visH = bottom - top;
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    const cw = Math.max(...xs) - Math.min(...xs) + pad * 2, ch = Math.max(...ys) - Math.min(...ys) + pad * 2;
    const unitsPerPx = Math.max(cw / W, ch / visH, 1.15);   // never zoom in closer than this
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    panTo([cx - (W / 2) * unitsPerPx, cy - (top + visH / 2) * unitsPerPx, W * unitsPerPx, H * unitsPerPx]);
  }

  // Hide an area's map name when a pin is showing the same name.
  function dimLabels(names) {
    svg.querySelectorAll('.map-label[data-area]').forEach(t => {
      t.style.opacity = names.includes(t.dataset.area) ? '0' : '';
    });
  }

  function panTo(target) {
    if (anim) cancelAnimationFrame(anim);
    const from = view.slice();
    if (reduce) { view = target; svg.setAttribute('viewBox', view.join(' ')); return; }
    const t0 = performance.now(), dur = 700;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      view = from.map((v, i) => v + (target[i] - v) * e);
      svg.setAttribute('viewBox', view.join(' '));
      if (k < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  // Drive the auto along a route (purely visual).
  function drive(pts, ms) {
    if (move) cancelAnimationFrame(move);
    if (reduce) { placeAuto(pts[pts.length - 1]); return; }
    const segs = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segs.push([pts[i - 1], pts[i], len]); total += len;
    }
    const t0 = performance.now();
    const step = now => {
      let d = Math.min(1, (now - t0) / ms) * total;
      for (const [a, b, len] of segs) {
        if (d <= len || len === 0) { const k = len ? d / len : 1; placeAuto([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); break; }
        d -= len;
      }
      if (now - t0 < ms) move = requestAnimationFrame(step);
    };
    move = requestAnimationFrame(step);
  }

  function stopDriving() { if (move) cancelAnimationFrame(move); move = null; }

  // Where the driver's auto waits before an offer: a short way west of the pickup.
  function pickupFor(offer) { return AREAS[offer.from] || AREAS['Jayanagar']; }
  function dropFor(offer) { return AREAS[offer.to] || AREAS['BTM']; }
  const unitsPerMetre = 47 / 1000;

  /*
   * scene: { mode, offer, ride } from the app. Draws pins and routes for the step.
   */
  function show(scene) {
    if (!svg) return;
    while (layer.firstChild) layer.removeChild(layer.firstChild);
    const m = scene.mode, o = scene.offer || scene.ride;
    dimLabels(o && !['offline', 'waiting', 'askHomeArea'].includes(m) ? [o.from, o.to] : []);
    if (!o || ['offline', 'waiting', 'askHomeArea'].includes(m)) {
      stopDriving();
      fit([autoPos()], 160);
      return;
    }
    const pick = pickupFor(o), drop = dropFor(o);
    if (m === 'offer' || m === 'undo') {
      stopDriving();
      const start = [pick[0] - o.m * unitsPerMetre, pick[1] + o.m * unitsPerMetre * 0.4];
      placeAuto(start);
      path([start, pick], 'pickup');
      path(route(pick, drop), 'trip');
      pin(pick, 'pickup', o.from);
      pin(drop, 'drop', o.to);
      fit([start, pick, drop], 70);
      return;
    }
    if (['toPickup', 'askMinutes'].includes(m)) {
      const a = autoPos();
      path([a, pick], 'pickup');
      pin(pick, 'pickup', o.from);
      fit([a, pick], 90);
      drive([a, pick], 25000);
      return;
    }
    if (['atPickup', 'otpConfirm'].includes(m)) {
      stopDriving();
      placeAuto(pick);
      path(route(pick, drop), 'trip');
      pin(drop, 'drop', o.to);
      fit([pick, drop], 70);
      return;
    }
    // On the ride, and while settling the fare
    const r = route(pick, drop);
    path(r, 'trip');
    pin(drop, 'drop', o.to);
    fit([pick, drop], 70);
    if (m === 'onRide') drive(r, 40000); else { stopDriving(); placeAuto(drop); }
  }

  root.SaarathiMap = { init, show, AREAS };
})(window);
