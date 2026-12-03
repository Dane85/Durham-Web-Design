// Durham Web Design: 3D network globe in the homepage hero.
// Decorative only (aria-hidden). Loads Three.js after the page has painted, on wide screens only,
// follows the light/dark theme, and shows a single still frame for prefers-reduced-motion.
(function () {
  var box = document.getElementById('hero3d');
  if (!box) return;
  var wide = window.matchMedia('(min-width: 861px)');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var started = false;

  function hasWebGL() {
    try {
      if (!window.WebGLRenderingContext) return false;
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      // Release the test context straight away so it does not count against the browser's limit.
      var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext();
      return true;
    } catch (e) { return false; }
  }

  function load() {
    if (started || !wide.matches || !hasWebGL()) return;
    started = true;
    var s = document.createElement('script');
    s.src = '/assets/js/vendor/three-r128.min.js';
    s.async = true;
    s.onload = init;
    document.head.appendChild(s);
  }

  function init() {
    var THREE = window.THREE; if (!THREE) return;
    var root = document.documentElement;
    var canvas = document.createElement('canvas');
    var renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true }); } catch (e) { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    box.appendChild(canvas);

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0, 9.5); // far enough back that the outer ring and its light never touch the box edge

    function dotTex() {
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var g = c.getContext('2d'); var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
    }
    var dot = dotTex();
    var cyan = new THREE.Color(0x22d3ee), blue = new THREE.Color(0x2563eb);

    var group = new THREE.Group(); group.scale.setScalar(1.55); scene.add(group);

    // Faceted core, logo cyan at the top fading to logo blue at the bottom.
    var coreGeo = new THREE.IcosahedronGeometry(0.72, 1);
    if (coreGeo.index) coreGeo = coreGeo.toNonIndexed();
    var p = coreGeo.attributes.position, cols = [];
    for (var i = 0; i < p.count; i++) { var c = blue.clone().lerp(cyan, (p.getY(i) + 0.72) / 1.44); cols.push(c.r, c.g, c.b); }
    coreGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    coreGeo.computeVertexNormals();
    var core = new THREE.Mesh(coreGeo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, metalness: 0.35, roughness: 0.25 }));
    group.add(core);

    // Wire shell with glowing nodes.
    var shellGeo = new THREE.IcosahedronGeometry(1.15, 2);
    var lineMat = new THREE.LineBasicMaterial({ transparent: true });
    var shell = new THREE.LineSegments(new THREE.WireframeGeometry(shellGeo), lineMat);
    var nodeMat = new THREE.PointsMaterial({ map: dot, size: 0.13, transparent: true, depthWrite: false });
    var nodes = new THREE.Points(shellGeo, nodeMat);
    group.add(shell, nodes);

    // Two orbit rings with a travelling light on each.
    var sats = [], ringMats = [], satMats = [];
    [[1.55, 0.35, 0, 0x22d3ee, 0.5], [1.8, -0.5, 0.9, 0x2563eb, -0.35]].forEach(function (o) {
      var rm = new THREE.MeshBasicMaterial({ color: o[3], transparent: true, opacity: 0.5 });
      var ring = new THREE.Mesh(new THREE.TorusGeometry(o[0], 0.006, 8, 160), rm);
      ring.rotation.set(Math.PI / 2 + o[1], o[2], 0);
      var holder = new THREE.Group(); holder.rotation.copy(ring.rotation);
      var sm = new THREE.SpriteMaterial({ map: dot, color: o[3], depthWrite: false });
      var sat = new THREE.Sprite(sm); sat.scale.setScalar(0.3);
      holder.add(sat); group.add(ring, holder);
      sats.push({ sat: sat, r: o[0], speed: o[4] }); ringMats.push(rm); satMats.push(sm);
    });

    scene.add(new THREE.AmbientLight(0x8fb8ff, 0.5));
    var key = new THREE.DirectionalLight(0xffffff, 1); key.position.set(3, 4, 5); scene.add(key);
    var rim = new THREE.PointLight(0x22d3ee, 2, 12); rim.position.set(-2, 1, 2); scene.add(rim);

    // Glow (additive) reads well on the dark theme; on the light theme it vanishes, so use normal blending and deeper blues there.
    function isDark() {
      var t = root.getAttribute('data-theme');
      if (t) return t === 'dark';
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    function applyTheme() {
      var dark = isDark();
      var blend = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
      lineMat.color.set(dark ? 0x38bdf8 : 0x0369a1); lineMat.opacity = dark ? 0.28 : 0.3;
      nodeMat.color.set(dark ? 0x7dd3fc : 0x2563eb); nodeMat.blending = blend; nodeMat.size = dark ? 0.13 : 0.1;
      satMats.forEach(function (m) { m.blending = blend; m.needsUpdate = true; });
      ringMats.forEach(function (m) { m.opacity = dark ? 0.5 : 0.6; });
      nodeMat.needsUpdate = true; lineMat.needsUpdate = true;
      if (reduce) draw();
    }
    applyTheme();
    new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', applyTheme);

    function size() {
      var w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      if (reduce) draw();
    }
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(box); else window.addEventListener('resize', size);
    size();

    // Lean toward the pointer anywhere over the hero.
    var mx = 0, my = 0, hero = box.closest('.hero') || box;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      mx = ((e.clientX - r.left) / r.width - 0.5) * 2; my = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    hero.addEventListener('pointerleave', function () { mx = 0; my = 0; });

    var lost = false;
    function draw() { if (!lost) renderer.render(scene, camera); }

    box.classList.add('is-live');

    // Pause when the hero is off screen or the tab is hidden. Time only moves while it is drawing,
    // so it carries on from where it stopped instead of jumping. Capped at 60 fps to spare batteries.
    var visible = true, raf = 0, last = 0, due = 0, elapsed = 0, FRAME = 1000 / 60;
    function kick() { if (!reduce && !raf && !lost && visible && !document.hidden) raf = requestAnimationFrame(frame); }

    // If the graphics driver drops the 3D context, stop drawing and pick up again when it comes back.
    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault(); lost = true; last = 0;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
    });
    canvas.addEventListener('webglcontextrestored', function () {
      lost = false; dot.needsUpdate = true; size();
      if (reduce) draw(); else kick();
    });

    if (reduce) { core.rotation.set(0.2, 0.6, 0); draw(); return; }

    function frame(now) {
      raf = 0;
      if (!visible || document.hidden || lost) { last = 0; return; }
      raf = requestAnimationFrame(frame);
      if (last) {
        if (now < due - 2) return; // skip extra frames on high refresh screens
        elapsed += Math.min(now - last, 100) / 1000; // a long pause counts as at most 0.1 s, so no jump
      }
      due = Math.max(due + FRAME, now); // keep an even 60 fps average without bursts
      if (!last) due = now + FRAME;
      last = now;
      var t = elapsed;
      core.rotation.y = t * 0.25; core.rotation.x = Math.sin(t * 0.3) * 0.25;
      shell.rotation.y = nodes.rotation.y = -t * 0.12; shell.rotation.x = nodes.rotation.x = t * 0.05;
      group.position.y = Math.sin(t * 0.8) * 0.06;
      group.rotation.y += (mx * 0.35 - group.rotation.y) * 0.05;
      group.rotation.x += (my * 0.25 - group.rotation.x) * 0.05;
      sats.forEach(function (o) { var a = t * o.speed; o.sat.position.set(Math.cos(a) * o.r, Math.sin(a) * o.r, 0); });
      draw();
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; kick(); }).observe(box);
    }
    document.addEventListener('visibilitychange', kick);
    kick();
  }

  // Wait until the page has loaded and the browser is idle, so the 3D never slows the first paint.
  function later() {
    if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 2000 }); else setTimeout(load, 600);
  }
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later);
  if (wide.addEventListener) wide.addEventListener('change', load);
})();
