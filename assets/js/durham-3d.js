// Durham Web Design: 3D hero scene ("Durham Region at night").
// A living dot-terrain of Durham Region with Lake Ontario to the south, the seven towns lit up,
// and data arcs travelling out from Oshawa. Three.js r128 (vendored, same-origin, CSP 'self').
//
// Rules this file keeps (from Faramir's 2026-12-02 review):
// - nothing loads until the page has finished loading and the browser is idle
// - no three.js download when WebGL is missing, on Save-Data or very slow connections
// - the test context is released; context loss falls back to the CSS scene quietly
// - frame rate capped at 60 fps; paused off screen and in hidden tabs; clock does not jump
// - reduced motion = one still frame (re-checked live); theme changes redraw in the new colours
(function () {
  'use strict';
  var host = document.getElementById('scene3d');
  if (!host) return;

  var root = document.documentElement;
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var mqDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var conn = navigator.connection || {};
  if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')) return;

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      var ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
      return true;
    } catch (e) { return false; }
  }

  function isDark() {
    var t = root.getAttribute('data-theme');
    if (t) return t === 'dark';
    return !!(mqDark && mqDark.matches);
  }

  function whenIdle(fn) {
    if ('requestIdleCallback' in window) window.requestIdleCallback(fn, { timeout: 2500 });
    else setTimeout(fn, 300);
  }

  function start() {
    if (!hasWebGL()) return;
    var s = document.createElement('script');
    s.src = '/assets/js/vendor/three-r128.min.js';
    s.async = true;
    s.onload = function () { try { build(window.THREE); } catch (e) { host.classList.remove('is-live'); } };
    document.head.appendChild(s);
  }

  if (document.readyState === 'complete') whenIdle(start);
  else window.addEventListener('load', function () { whenIdle(start); }, { once: true });

  // ---------------------------------------------------------------------------
  function build(THREE) {
    var small = window.innerWidth < 760;
    var lowPower = small || (navigator.deviceMemory && navigator.deviceMemory < 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4);

    var renderer = new THREE.WebGLRenderer({ antialias: !lowPower, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 1.75));
    renderer.setClearColor(0x000000, 0);
    var canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    var world = new THREE.Group();
    scene.add(world);

    // --- Palette (from the brand tokens) ---
    var PAL = {
      dark:  { land: new THREE.Color('#22d3ee'), land2: new THREE.Color('#2563eb'), water: new THREE.Color('#2563eb'), node: new THREE.Color('#a5f3fc'), arc: new THREE.Color('#38bdf8'), alpha: 1.0, blend: THREE.AdditiveBlending },
      light: { land: new THREE.Color('#0369a1'), land2: new THREE.Color('#2563eb'), water: new THREE.Color('#60a5fa'), node: new THREE.Color('#0b1220'), arc: new THREE.Color('#2563eb'), alpha: 0.9, blend: THREE.NormalBlending }
    };

    // --- Towns: rough real positions (lat/long) mapped onto the scene ---
    var TOWNS = [
      { name: 'Pickering',   lat: 43.835, lon: -79.090 },
      { name: 'Ajax',        lat: 43.851, lon: -79.025 },
      { name: 'Whitby',      lat: 43.877, lon: -78.942 },
      { name: 'Brooklin',    lat: 43.958, lon: -78.958 },
      { name: 'Oshawa',      lat: 43.897, lon: -78.865, home: true },
      { name: 'Courtice',    lat: 43.910, lon: -78.787 },
      { name: 'Bowmanville', lat: 43.912, lon: -78.688 }
    ];
    var SX = 14, SZ = 20, LON0 = -78.89, LAT0 = 43.895;
    TOWNS.forEach(function (t) { t.x = (t.lon - LON0) * SX; t.z = -(t.lat - LAT0) * SZ; });

    // Shoreline: a smooth curve just south of the towns (z grows to the south / toward camera).
    function shore(x) { return 0.6 - 0.25 * x + 0.12 * Math.sin(x * 1.7) + 0.06 * Math.sin(x * 4.1); }

    // --- Terrain points (animated in the vertex shader, so the CPU does almost nothing) ---
    var COLS = lowPower ? 90 : 150, ROWS = lowPower ? 54 : 84;
    var W = 16, D = 10;
    var count = COLS * ROWS;
    var pos = new Float32Array(count * 3), kind = new Float32Array(count), seed = new Float32Array(count);
    var i = 0;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var x = (c / (COLS - 1) - 0.5) * W;
        var z = (r / (ROWS - 1) - 0.62) * D;
        pos[i * 3] = x; pos[i * 3 + 1] = 0; pos[i * 3 + 2] = z;
        kind[i] = z > shore(x) ? 1 : 0;   // 1 = lake
        seed[i] = Math.random();
        i++;
      }
    }
    var tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tg.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    tg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

    var townVec = TOWNS.map(function (t) { return new THREE.Vector2(t.x, t.z); });
    var terrainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uTime: { value: 0 }, uPx: { value: renderer.getPixelRatio() },
        uLand: { value: new THREE.Color() }, uLand2: { value: new THREE.Color() }, uWater: { value: new THREE.Color() },
        uAlpha: { value: 1 }, uMouse: { value: new THREE.Vector2(99, 99) }, uTowns: { value: townVec }
      },
      vertexShader: [
        'uniform float uTime; uniform float uPx; uniform vec2 uMouse; uniform vec2 uTowns[7];',
        'attribute float aKind; attribute float aSeed;',
        'varying float vKind; varying float vGlow; varying float vFade; varying float vSeed;',
        'void main(){',
        '  vec3 p = position;',
        '  float glow = 0.0;',
        '  for (int k = 0; k < 7; k++) { float d = distance(p.xz, uTowns[k]); glow += exp(-d*d*6.0); }',
        '  float h;',
        '  if (aKind < 0.5) {',
        '    h = 0.22*sin(p.x*0.7 + uTime*0.35) * cos(p.z*0.9 - uTime*0.25) + 0.12*sin(p.x*1.9 + p.z*1.3 + uTime*0.6);',
        '    h = h*0.6 + 0.18 + glow*0.28;',
        '  } else {',
        '    h = 0.035*sin(p.x*2.6 + uTime*1.2 + p.z*3.0) + 0.025*sin(p.z*5.0 - uTime*1.6);',
        '  }',
        '  float md = distance(p.xz, uMouse);',
        '  h += 0.35*exp(-md*md*1.4);',
        '  glow += 0.6*exp(-md*md*1.8);',
        '  p.y = h;',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  float size = (aKind < 0.5 ? 3.0 : 2.3) + glow*2.6;',
        '  gl_PointSize = size * uPx * (7.0 / -mv.z);',
        '  vKind = aKind; vGlow = glow; vSeed = aSeed;',
        '  vFade = smoothstep(18.0, 6.0, -mv.z) * smoothstep(8.2, 5.5, abs(p.x));',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uLand; uniform vec3 uLand2; uniform vec3 uWater; uniform float uAlpha; uniform float uTime;',
        'varying float vKind; varying float vGlow; varying float vFade; varying float vSeed;',
        'void main(){',
        '  vec2 c = gl_PointCoord - 0.5; float d = length(c);',
        '  if (d > 0.5) discard;',
        '  float a = smoothstep(0.5, 0.0, d);',
        '  vec3 col = mix(uLand2, uLand, clamp(vGlow*1.4 + 0.25, 0.0, 1.0));',
        '  float base = 0.5 + vGlow*0.8;',
        '  if (vKind > 0.5) { col = uWater; base = 0.2 + 0.18*sin(uTime*1.5 + vSeed*40.0); }',
        '  gl_FragColor = vec4(col, a * base * vFade * uAlpha);',
        '}'
      ].join('\n')
    });
    var terrain = new THREE.Points(tg, terrainMat);
    world.add(terrain);

    // Terrain height at a point, mirrored from the shader so beams and arcs sit on the land.
    function landH(x, z, t) {
      var glow = 0;
      for (var k = 0; k < TOWNS.length; k++) { var dx = x - TOWNS[k].x, dz = z - TOWNS[k].z; glow += Math.exp(-(dx * dx + dz * dz) * 6.0); }
      var h = 0.22 * Math.sin(x * 0.7 + t * 0.35) * Math.cos(z * 0.9 - t * 0.25) + 0.12 * Math.sin(x * 1.9 + z * 1.3 + t * 0.6);
      return h * 0.6 + 0.18 + glow * 0.28;
    }

    // --- A soft round sprite texture drawn on a canvas (no image request) ---
    function dotTexture() {
      var cv = document.createElement('canvas'); cv.width = cv.height = 64;
      var g = cv.getContext('2d');
      var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.85)');
      grd.addColorStop(0.6, 'rgba(255,255,255,.18)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
      var tex = new THREE.CanvasTexture(cv); return tex;
    }
    var dotTex = dotTexture();

    // --- Town nodes, beams and pulse rings ---
    var towns = new THREE.Group(); world.add(towns);
    var beamGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true);
    beamGeo.translate(0, 0.5, 0);
    var ringGeo = new THREE.RingGeometry(0.9, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    var nodes = TOWNS.map(function (t) {
      var g = new THREE.Group();
      var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, transparent: true, depthWrite: false }));
      var s = t.home ? 0.5 : 0.3; spr.scale.set(s, s, s);
      var beamH = t.home ? 1.35 : 0.45 + Math.random() * 0.35;
      var beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      beam.scale.y = beamH;
      var ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      g.add(beam); g.add(spr); g.add(ring);
      g.position.set(t.x, 0, t.z);
      towns.add(g);
      return { t: t, g: g, spr: spr, beam: beam, ring: ring, beamH: beamH, phase: Math.random() * 3 };
    });

    // --- Arcs from Oshawa to every other town, with a light travelling along each ---
    var home = TOWNS.filter(function (t) { return t.home; })[0];
    var arcs = [];
    var arcGroup = new THREE.Group(); world.add(arcGroup);
    TOWNS.forEach(function (t, idx) {
      if (t.home) return;
      var a = new THREE.Vector3(home.x, 0.45, home.z), b = new THREE.Vector3(t.x, 0.4, t.z);
      var mid = a.clone().add(b).multiplyScalar(0.5); mid.y += 0.35 + a.distanceTo(b) * 0.3;
      var curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      var pts = curve.getPoints(48);
      var geo = new THREE.BufferGeometry().setFromPoints(pts);
      var line = new THREE.Line(geo, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false }));
      arcGroup.add(line);
      var pulse = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, transparent: true, depthWrite: false }));
      pulse.scale.set(0.16, 0.16, 0.16);
      arcGroup.add(pulse);
      arcs.push({ curve: curve, line: line, pulse: pulse, speed: 0.12 + Math.random() * 0.08, off: idx / 6 + Math.random() * 0.2, out: idx % 2 === 0 });
    });

    // --- Drifting "stars" above the land (light theme: soft blue specks) ---
    var STARS = lowPower ? 160 : 320;
    var sp = new Float32Array(STARS * 3);
    for (var k = 0; k < STARS; k++) { sp[k * 3] = (Math.random() - 0.5) * 22; sp[k * 3 + 1] = 1 + Math.random() * 6; sp[k * 3 + 2] = (Math.random() - 0.8) * 14; }
    var sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    var stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.05, map: dotTex, transparent: true, depthWrite: false, sizeAttenuation: true }));
    scene.add(stars);

    // --- HTML labels for the towns (decorative; the same names are in the page text) ---
    var labelLayer = document.getElementById('sceneLabels');
    var labels = [];
    if (labelLayer) {
      nodes.forEach(function (n) {
        var el = document.createElement('span');
        el.className = 'scene-label' + (n.t.home ? ' is-home' : '');
        el.textContent = n.t.home ? n.t.name + ' · HQ' : n.t.name;
        labelLayer.appendChild(el);
        labels.push({ el: el, n: n });
      });
    }

    // --- Colours per theme ---
    function applyTheme() {
      var p = isDark() ? PAL.dark : PAL.light;
      terrainMat.uniforms.uLand.value.copy(p.land);
      terrainMat.uniforms.uLand2.value.copy(p.land2);
      terrainMat.uniforms.uWater.value.copy(p.water);
      terrainMat.uniforms.uAlpha.value = p.alpha;
      terrainMat.blending = p.blend; terrainMat.needsUpdate = true;
      nodes.forEach(function (n) {
        n.spr.material.color.copy(isDark() ? p.node : p.land2); n.spr.material.blending = p.blend;
        n.beam.material.color.copy(p.arc); n.beam.material.opacity = isDark() ? 0.75 : 0.55; n.beam.material.blending = p.blend;
        n.ring.material.color.copy(p.arc); n.ring.material.blending = p.blend;
      });
      arcs.forEach(function (a) {
        a.line.material.color.copy(p.arc); a.line.material.opacity = isDark() ? 0.42 : 0.38; a.line.material.blending = p.blend;
        a.pulse.material.color.copy(isDark() ? p.node : p.land2); a.pulse.material.blending = p.blend;
      });
      stars.material.color.copy(isDark() ? p.node : p.land2);
      stars.material.opacity = isDark() ? 0.55 : 0.28; stars.material.blending = p.blend;
      requestRender();
    }

    // --- Size ---
    var vw = 1, vh = 1, FOCUS_X = 0.74, stacked = false;
    function resize() {
      var r = host.getBoundingClientRect();
      vw = Math.max(1, r.width); vh = Math.max(1, r.height);
      renderer.setSize(vw, vh, false);
      // Frame the region: wide screens put the land to the right of the headline; phones look from higher up.
      // On wide screens the projection centre is moved right with a view offset, so the towns stay clear of
      // the copy at any window shape (a world shift alone drifts under the headline on short, wide windows).
      var wide = vw / vh;
      // Above 1100px the CSS lays the scene behind the copy; at 1100px and below it sits under the copy (site.css).
      // Same test as the CSS media query (viewport width, scrollbar included), not the scene's own width.
      stacked = window.matchMedia('(max-width: 1100px)').matches;
      camera.fov = stacked ? 50 : 40;
      if (!stacked) {
        var full = vw * 2 * FOCUS_X;
        camera.aspect = full / vh;
        camera.setViewOffset(full, vh, 0, 0, vw, vh);
        // Shrink the region to fit the free right half (about 0.34 x aspect keeps Pickering to Bowmanville in it).
        camera.zoom = Math.min(1, Math.max(0.45, 0.34 * wide));
      } else {
        camera.aspect = vw / vh;
        camera.clearViewOffset();
        camera.zoom = 1;
      }
      camera.updateProjectionMatrix();
      world.position.x = 0;
      world.position.z = 0;
      onScroll();
      requestRender();
    }
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(host);
    else window.addEventListener('resize', resize);

    // --- Pointer: tilt the camera and light the land under the cursor ---
    var mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    var ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
    var hero = host.closest('.hero') || host;
    hero.addEventListener('pointermove', function (e) {
      var r = host.getBoundingClientRect();
      mouse.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
      mouse.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
      ndc.set(mouse.tx, -mouse.ty);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) {
        world.worldToLocal(hit);
        terrainMat.uniforms.uMouse.value.set(hit.x, hit.z);
      }
      requestRender();
    }, { passive: true });
    hero.addEventListener('pointerleave', function () { mouse.tx = 0; mouse.ty = 0; terrainMat.uniforms.uMouse.value.set(99, 99); });

    // --- Scroll: camera rises and pulls back as you leave the hero ---
    var scrollK = 0;
    // Lift the camera as the scene scrolls away. Measured from the scene itself, so a scene placed under the
    // copy (phones) starts level instead of already fully lifted.
    function onScroll() { var d = stacked ? -host.getBoundingClientRect().top : window.scrollY; scrollK = Math.min(1, Math.max(0, d / Math.max(1, vh))); }
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

    // --- Loop: 60 fps cap, pause off screen / hidden, smooth clock ---
    var running = false, visible = true, onScreen = true, raf = 0, last = 0, simT = 8, needOne = true;
    function reduced() { return !!(mqReduce && mqReduce.matches); }
    function requestRender() { needOne = true; if (!running) schedule(); }

    function frame(now) {
      raf = 0;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      if (last && now - last < 15.5 && !needOne) { schedule(); return; }
      last = now;
      var animate = !reduced() && visible && onScreen;
      if (animate) simT += dt;
      draw(simT, animate ? dt : 1);
      needOne = false;
      if (animate) schedule(); else running = false;
    }
    function schedule() { running = true; if (!raf) raf = requestAnimationFrame(frame); }

    function draw(t, dt) {
      mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 3);
      mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 3);
      terrainMat.uniforms.uTime.value = t;

      var narrow = stacked;
      var baseY = narrow ? 4.3 : 3.9, baseZ = narrow ? 5.4 : 6.2, drift = narrow ? 0.25 : 0.6;
      camera.position.set(Math.sin(t * 0.05) * drift + mouse.x * 0.8, baseY + scrollK * 2.2 - mouse.y * 0.35, baseZ + scrollK * 1.5);
      camera.lookAt(world.position.x * 0.62, 0.1, narrow ? -0.15 : 0.1);

      nodes.forEach(function (n) {
        var y = landH(n.t.x, n.t.z, t);
        n.g.position.y = y;
        var pulse = (t * 0.45 + n.phase) % 1;
        var s = 0.08 + pulse * (n.t.home ? 0.7 : 0.4);
        n.ring.scale.set(s, s, s);
        n.ring.material.opacity = (1 - pulse) * (isDark() ? 0.7 : 0.5);
        var tw = 0.85 + 0.15 * Math.sin(t * 3 + n.phase * 5);
        var base = n.t.home ? 0.5 : 0.3;
        n.spr.scale.set(base * tw, base * tw, 1);
        n.spr.position.y = 0.04;
        n.beam.scale.y = n.beamH * (0.92 + 0.08 * Math.sin(t * 1.3 + n.phase));
      });

      arcs.forEach(function (a) {
        var u = (t * a.speed + a.off) % 1; if (!a.out) u = 1 - u;
        a.curve.getPoint(u, a.pulse.position);
        var f = Math.sin(u * Math.PI); a.pulse.scale.set(0.08 + f * 0.12, 0.08 + f * 0.12, 1);
      });
      stars.rotation.y = t * 0.01;

      renderer.render(scene, camera);
      host.classList.add('is-live');

      // Labels
      if (labels.length) {
        var v = new THREE.Vector3();
        var showLabels = vw > 700, copyEdge = vw > 1100 ? vw * 0.5 : 0;
        labels.forEach(function (l) {
          if (!showLabels) { l.el.style.opacity = '0'; return; }
          l.n.spr.getWorldPosition(v); v.y += 0.18; v.project(camera);
          var x = (v.x * 0.5 + 0.5) * vw, y = (-v.y * 0.5 + 0.5) * vh;
          l.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-140%)';
          // Keep labels off the headline column so text stays clean.
          l.el.style.opacity = (v.z < 1 && x > copyEdge) ? '1' : '0';
        });
      }
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { onScreen = en[0].isIntersecting; if (onScreen) { last = 0; requestRender(); } }, { threshold: 0 }).observe(host);
    }
    document.addEventListener('visibilitychange', function () { visible = !document.hidden; if (visible) { last = 0; requestRender(); } });
    if (mqReduce && mqReduce.addEventListener) mqReduce.addEventListener('change', function () { last = 0; requestRender(); });

    // Theme follows the toggle and the system setting.
    new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    if (mqDark && mqDark.addEventListener) mqDark.addEventListener('change', applyTheme);

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault(); cancelAnimationFrame(raf); raf = 0; running = false;
      host.classList.remove('is-live');
    }, false);

    resize();
    applyTheme();
    requestRender();
  }
})();
