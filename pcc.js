/* Paper Curl Carousel — Stay Well "care beyond the treatment table" section.
   Every slide is a printed sheet: drag its edge, click, or press an arrow and it
   rolls over a cylinder, shows the paper stock on its back and lays a shadow on
   the sheet underneath. One fragment-shader pass over two textures, raw WebGL,
   no libraries. A slide may carry a muted looping video (data-video); its frames
   are fed to the same sheet texture, so the moving picture curls too. */
(function () {
  'use strict';

  var RADIUS = 0.09;
  var FLICK = 0.11;
  var OMEGA_TURN = 4.5;
  var EXIT_PUSH = 0.3;
  var LAND_PUSH = 0.2;
  var DEFAULT_TILT = -0.4;
  var PEEK_NEXT = 0.22;
  var PEEK_PREV = 0.07;
  var OMEGA_PEEK = 16;

  function wrapIndex(i, n, loop) {
    if (n <= 0) return 0;
    return loop ? ((i % n) + n) % n : Math.min(Math.max(i, 0), n - 1);
  }
  function foldDir(tilt) {
    var l = Math.hypot(1, tilt);
    return [1 / l, tilt / l];
  }
  function foldEnds(dir, aspect, r) {
    var ds = [0, aspect * dir[0], dir[1], aspect * dir[0] + dir[1]];
    var lo = Math.min.apply(null, ds);
    var hi = Math.max.apply(null, ds);
    return { rest: hi + 0.001, gone: lo - r * 1.6, mid: (lo + hi) / 2, lo: lo };
  }
  function dragFoldNext(rest, travel, r) {
    var t = Math.max(travel, 0);
    var knee = Math.PI * r;
    return t < knee ? rest - t : rest - t / 2 - knee / 2;
  }
  function travelForFoldNext(rest, fold, r) {
    var k = Math.max(rest - fold, 0);
    var knee = Math.PI * r;
    return k < knee ? k : 2 * k - knee;
  }
  function shouldCommit(travelled, halfway, velocity) {
    if (Math.abs(velocity) > FLICK) return velocity > 0;
    return travelled > halfway;
  }
  function shadeFor(fold, lo, r) {
    return Math.min(Math.max((fold + r - lo) / (r * 0.6), 0), 1);
  }
  function springStep(x, v, target, omega, dt) {
    var a = -omega * omega * (x - target) - 2 * omega * v;
    var nv = v + a * dt;
    return [x + nv * dt, nv];
  }

  var VERT = [
    'attribute vec2 a_position;',
    'varying vec2 v_uv;',
    'void main() {',
    '  v_uv = a_position * 0.5 + 0.5;',
    '  gl_Position = vec4(a_position, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FRAG = [
    'precision highp float;',
    'uniform sampler2D u_from;',
    'uniform sampler2D u_to;',
    'uniform vec2 u_res;',
    'uniform float u_fromAspect;',
    'uniform float u_toAspect;',
    'uniform vec2 u_dir;',
    'uniform float u_fold;',
    'uniform float u_r;',
    'uniform float u_shade;',
    'uniform float u_turning;',
    'uniform vec3 u_paper;',
    'varying vec2 v_uv;',
    'const float PI = 3.14159265;',
    'const vec2 LIGHT = vec2(0.33, 0.944);',
    'float stageAspect() { return u_res.x / u_res.y; }',
    'vec3 sampleCover(sampler2D tex, float imgAspect, vec2 P) {',
    '  float a = stageAspect();',
    '  vec2 uv = vec2(P.x / a, P.y);',
    '  vec2 s = a > imgAspect ? vec2(1.0, imgAspect / a) : vec2(a / imgAspect, 1.0);',
    '  return texture2D(tex, (uv - 0.5) * s + 0.5).rgb;',
    '}',
    'float sdPage(vec2 P) {',
    '  vec2 h = vec2(stageAspect(), 1.0) * 0.5;',
    '  vec2 q = abs(P - h) - h;',
    '  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);',
    '}',
    'float onSheet(vec2 P, float aa) { return clamp(0.5 - sdPage(P) / aa, 0.0, 1.0); }',
    'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float backLight(float theta) {',
    '  vec2 n = vec2(sin(theta), -cos(theta));',
    '  float diff = dot(n, LIGHT);',
    '  return 0.64 + 0.34 * clamp(diff, 0.0, 1.0) + pow(max(diff, 0.0), 14.0) * 0.07;',
    '}',
    'vec3 paperBack(vec2 P, float light) {',
    '  vec3 ink = sampleCover(u_from, u_fromAspect, P);',
    '  float lum = dot(ink, vec3(0.299, 0.587, 0.114));',
    '  vec3 c = u_paper * mix(1.0, 0.72 + 0.28 * lum, 0.35);',
    '  float tooth = hash(floor(P * u_res.y * 0.7)) - 0.5;',
    '  float fibre = hash(vec2(floor(P.x * 9.0), floor(P.y * u_res.y * 0.25))) - 0.5;',
    '  return (c + tooth * 0.03 + fibre * 0.012) * light;',
    '}',
    'void main() {',
    '  vec2 p = vec2(v_uv.x * stageAspect(), v_uv.y);',
    '  float aa = 1.2 / u_res.y;',
    '  float grain = (hash(floor(v_uv * u_res)) - 0.5) * 0.024;',
    '  if (u_turning < 0.5) {',
    '    gl_FragColor = vec4(sampleCover(u_from, u_fromAspect, p) + grain, 1.0);',
    '    return;',
    '  }',
    '  float d = dot(p, u_dir);',
    '  float f = u_fold;',
    '  float R = u_r;',
    '  vec3 col = sampleCover(u_to, u_toAspect, p) + grain;',
    '  vec2 rollTop = p + u_dir * (f + R * PI * 0.5 - d);',
    '  float along = 1.0 - smoothstep(0.0, R * 0.8, sdPage(rollTop));',
    '  float beyond = max(d - f - R, 0.0);',
    '  col *= 1.0 - 0.42 * u_shade * along * exp(-beyond / (R * 0.8)) * step(f, d);',
    '  vec2 laid = p + u_dir * (2.0 * f + PI * R - 2.0 * d);',
    '  if (d < f) {',
    '    float occl = 0.3 * exp(-max(sdPage(laid), 0.0) / (R * 0.28));',
    '    float gutter = 0.1 * exp(-(f - d) / (R * 0.4));',
    '    col = (sampleCover(u_from, u_fromAspect, p) + grain) * (1.0 - occl - gutter);',
    '  }',
    '  float inRoll = step(f, d) * (1.0 - smoothstep(f + R - aa, f + R, d));',
    '  if (inRoll > 0.0) {',
    '    float a = asin(clamp((d - f) / R, 0.0, 1.0));',
    '    vec2 under = p + u_dir * (f + R * a - d);',
    '    float lightIn = 0.42 + 0.6 * clamp(dot(vec2(-sin(a), cos(a)), LIGHT), 0.0, 1.0);',
    '    col = mix(col, (sampleCover(u_from, u_fromAspect, under) + grain) * lightIn, onSheet(under, aa) * inRoll);',
    '    float theta = PI - a;',
    '    vec2 over = p + u_dir * (f + R * theta - d);',
    '    col = mix(col, paperBack(over, backLight(theta)), onSheet(over, aa) * inRoll);',
    '  }',
    '  if (d < f) {',
    '    col = mix(col, paperBack(laid, backLight(PI)), onSheet(laid, aa));',
    '  }',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var shader = gl.createShader(type);
    if (!shader) throw new Error('could not create shader');
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('shader compile failed: ' + log);
    }
    return shader;
  }
  function link(gl) {
    var vert = compile(gl, gl.VERTEX_SHADER, VERT);
    var frag = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    var program = gl.createProgram();
    if (!program) throw new Error('could not create program');
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      var log = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error('program link failed: ' + log);
    }
    return program;
  }
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('could not load ' + src)); };
      img.src = src;
    });
  }
  function hexToRgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
    var v = parseInt(m ? m[1] : 'EDEEE9', 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  }
  function pad(i) { return String(i).padStart(2, '0'); }
  function el(tag, cls, attrs) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (attrs) for (var k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }
  var SVGNS = 'http://www.w3.org/2000/svg';
  function arrow(points) {
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('width', '16'); svg.setAttribute('height', '16'); svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor'); svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    var pl = document.createElementNS(SVGNS, 'polyline');
    pl.setAttribute('points', points);
    svg.appendChild(pl);
    return svg;
  }

  function mount(host) {
    var itemEls = Array.prototype.slice.call(host.querySelectorAll('[data-pcc-item]'));
    var items = itemEls.map(function (node) {
      return {
        node: node,
        src: node.getAttribute('data-src') || '',
        video: node.getAttribute('data-video') || '',
        title: node.getAttribute('data-title') || '',
        caption: node.getAttribute('data-caption') || '',
        alt: node.getAttribute('data-alt') || ''
      };
    });
    var n = items.length;
    if (!n) return;
    var autoplay = parseInt(host.getAttribute('data-autoplay') || '0', 10) || 0;
    var loop = host.getAttribute('data-loop') !== 'false';
    var paper = host.getAttribute('data-paper') || '#EDEEE9';

    // ---- state ----
    var active = 0;
    var previous = 0;
    var failed = false, ready = false, reduced = false, hoverable = false, hidden = false, inView = true;
    var focused = false, holding = false, zone = 0, overRail = false, stopped = false;
    var renderedActive = -1, clockKey = null;

    // ---- DOM ----
    var root = el('section', 'pcc-root', { role: 'region', 'aria-roledescription': 'carousel', 'aria-label': 'How care works at Stay Well' });
    var stage = el('div', 'pcc-stage', { tabindex: '0', 'aria-label': 'Slides. Drag a sheet or use the arrow keys to turn it.' });
    stage.style.background = paper;
    var canvas = el('canvas', 'pcc-canvas', { 'aria-hidden': 'true' });
    canvas.style.opacity = '0';
    stage.appendChild(canvas);
    var fallback = null;
    var rail = el('div', 'pcc-rail');
    var caption = el('div', 'pcc-caption');
    var controls = el('div', 'pcc-controls');
    var prevBtn = el('button', 'pcc-btn', { type: 'button', 'aria-label': 'Previous slide' });
    prevBtn.appendChild(arrow('15 18 9 12 15 6'));
    var nextBtn = el('button', 'pcc-btn', { type: 'button', 'aria-label': 'Next slide' });
    var nextArrow = arrow('9 18 15 12 9 6');
    nextBtn.appendChild(nextArrow);
    controls.appendChild(prevBtn); controls.appendChild(nextBtn);
    rail.appendChild(caption); rail.appendChild(controls);
    var sr = el('p', 'pcc-sr', { 'aria-live': 'polite' });
    root.appendChild(stage); root.appendChild(rail); root.appendChild(sr);
    host.insertBefore(root, host.firstChild);
    host.classList.add('pcc-js');
    var ring = null, clock = null;

    // ---- engine ----
    var E = { cur: active, turn: null, aspect: 1.6, kick: function () {} };

    function makeTurn(kind, tilt, from, to, peek) {
      var dir = foldDir(tilt);
      var ends = foldEnds(dir, E.aspect, RADIUS);
      var fold = kind === 1 ? ends.rest : ends.gone;
      return { kind: kind, from: from, to: to, dir: dir, ends: ends, fold: fold, v: 0, target: fold, omega: peek ? OMEGA_PEEK : OMEGA_TURN, peek: peek, dragging: false };
    }
    function startEnd(t) { return t.kind === 1 ? t.ends.rest : t.ends.gone; }
    function commitEnd(t) { return t.kind === 1 ? t.ends.gone : t.ends.rest; }
    function landsOn(t) { return t.kind === 1 ? t.to : t.from; }
    function resolve(t, end) {
      E.cur = end === t.ends.gone ? t.to : t.from;
      E.turn = null;
      syncVideos();
    }
    function finishNow() {
      var t = E.turn;
      if (!t) return;
      resolve(t, t.target === t.ends.gone || t.target === t.ends.rest ? t.target : startEnd(t));
    }

    // Index changes from buttons, keys or autoplay start a turn. A drag that
    // commits sets `previous` first, so it does not start a second one.
    function onActive() {
      if (previous === active) return;
      previous = active;
      var t = E.turn;
      if (t && landsOn(t) === active) {
        t.peek = false;
        t.dragging = false;
        t.omega = OMEGA_TURN;
        t.target = commitEnd(t);
        if (reduced) resolve(t, t.target);
        E.kick();
        return;
      }
      finishNow();
      if (active !== E.cur) {
        if (reduced) {
          E.cur = active;
        } else {
          var forward = loop ? ((active - E.cur + n) % n) * 2 <= n : active > E.cur;
          var next = forward ? makeTurn(1, DEFAULT_TILT, E.cur, active, false) : makeTurn(-1, DEFAULT_TILT, active, E.cur, false);
          next.target = commitEnd(next);
          E.turn = next;
        }
      }
      E.kick();
    }
    function go(next) {
      var w = wrapIndex(next, n, loop);
      if (w === active) return;
      active = w;
      onActive();
      render();
    }
    function commitTo(dest) {
      previous = dest;
      go(dest);
    }

    // ---- videos: muted loops that feed the sheet texture ----
    var videos = items.map(function (item) {
      if (!item.video) return null;
      var v = document.createElement('video');
      v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
      v.preload = 'none';
      v.crossOrigin = 'anonymous';
      var rec = { el: v, loaded: false, ok: true, last: -1 };
      v.addEventListener('playing', function () { E.kick(); });
      v.addEventListener('error', function () { rec.ok = false; });
      return rec;
    });
    function wanted(i) {
      var t = E.turn;
      return i === E.cur || (t && (i === t.from || i === t.to));
    }
    function syncVideos() {
      var live = ready && inView && !hidden && !reduced;
      for (var i = 0; i < n; i++) {
        var rec = videos[i];
        if (!rec || !rec.ok) continue;
        if (live && wanted(i)) {
          if (!rec.loaded) { rec.loaded = true; rec.el.src = items[i].video; }
          if (rec.el.paused) { var p = rec.el.play(); if (p && p.catch) p.catch(function () {}); }
        } else if (!rec.el.paused) {
          rec.el.pause();
        }
      }
    }
    function videoLive() {
      if (!inView || hidden || reduced) return false;
      for (var i = 0; i < n; i++) {
        var rec = videos[i];
        if (rec && rec.ok && wanted(i) && !rec.el.paused && rec.el.readyState >= 2) return true;
      }
      return false;
    }

    // ---- WebGL ----
    function setupGL() {
      var gl = canvas.getContext('webgl', { alpha: false, antialias: false }) || canvas.getContext('experimental-webgl');
      if (!gl) { failed = true; render(); return function () {}; }

      var program = null, buffer = null;
      var textures = items.map(function () { return null; });
      var aspects = items.map(function () { return 1; });
      var U = {};
      var raf = 0, last = 0, disposed = false, started = false;

      function onLost(e) { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; }
      function onRestored() { dispose(); dispose = setupGL(); }
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);

      function pick(i) {
        if (textures[i]) return textures[i];
        for (var k = 0; k < textures.length; k++) if (textures[k]) return textures[k];
        return null;
      }
      function feedVideo(i) {
        var rec = videos[i];
        if (!rec || !rec.ok || !textures[i]) return;
        var v = rec.el;
        if (v.readyState < 2 || !v.videoWidth || v.currentTime === rec.last) return;
        try {
          gl.bindTexture(gl.TEXTURE_2D, textures[i]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v);
          aspects[i] = v.videoWidth / Math.max(v.videoHeight, 1);
          rec.last = v.currentTime;
        } catch (err) {
          rec.ok = false;
        }
      }
      function draw() {
        if (disposed || !started) return;
        var t = E.turn;
        var fromIdx = t ? t.from : E.cur;
        var toIdx = t ? t.to : E.cur;
        feedVideo(fromIdx);
        if (toIdx !== fromIdx) feedVideo(toIdx);
        var fromTex = pick(fromIdx);
        var toTex = pick(toIdx);
        if (!fromTex || !toTex) return;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, fromTex);
        gl.uniform1i(U.from, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, toTex);
        gl.uniform1i(U.to, 1);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform2f(U.res, canvas.width, canvas.height);
        gl.uniform1f(U.fromAspect, aspects[fromIdx] || 1);
        gl.uniform1f(U.toAspect, aspects[toIdx] || 1);
        gl.uniform3fv(U.paper, hexToRgb(paper));
        gl.uniform1f(U.turning, t ? 1 : 0);
        if (t) {
          gl.uniform2f(U.dir, t.dir[0], t.dir[1]);
          gl.uniform1f(U.fold, t.fold);
          gl.uniform1f(U.r, RADIUS);
          gl.uniform1f(U.shade, shadeFor(t.fold, t.ends.lo, RADIUS));
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      function atEnd(t) { return t.target === t.ends.gone || t.target === t.ends.rest; }
      function isMoving(t) {
        return !!t && !t.dragging && (atEnd(t) || Math.abs(t.fold - t.target) > 0.0015 || Math.abs(t.v) > 0.02);
      }
      function frame(now) {
        raf = 0;
        var dt = Math.min((now - last) / 1000, 1 / 20);
        last = now;
        var t = E.turn;
        if (t && !t.dragging) {
          var end = atEnd(t);
          var aim = !end ? t.target : t.target === t.ends.gone ? t.target - EXIT_PUSH : t.target + LAND_PUSH;
          var s = springStep(t.fold, t.v, aim, t.omega, dt);
          t.fold = Math.min(Math.max(s[0], t.ends.gone), t.ends.rest);
          t.v = t.fold === s[0] ? s[1] : 0;
          if (end && t.fold === t.target) resolve(t, t.target);
          else if (!end && !isMoving(t)) { t.fold = t.target; t.v = 0; }
        }
        draw();
        // A parked peek, a held drag and a still sheet draw nothing new, so the
        // loop only runs while paper is moving or a video is playing on it.
        if (isMoving(E.turn) || videoLive()) raf = requestAnimationFrame(frame);
      }
      E.kick = function () {
        syncVideos();
        if (raf || disposed) return;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      };
      function resize() {
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var w = Math.round(canvas.clientWidth * dpr);
        var h = Math.round(canvas.clientHeight * dpr);
        if (w === 0 || h === 0) return;
        E.aspect = w / h;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          gl.viewport(0, 0, w, h);
        }
        draw();
      }
      var observer = new ResizeObserver(resize);
      observer.observe(canvas);

      try {
        program = link(gl);
        gl.useProgram(program);
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        var loc = gl.getAttribLocation(program, 'a_position');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        ['from', 'to', 'res', 'fromAspect', 'toAspect', 'dir', 'fold', 'r', 'shade', 'turning', 'paper'].forEach(function (name) {
          U[name] = gl.getUniformLocation(program, 'u_' + name);
        });
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      } catch (err) {
        failed = true;
        render();
        return function () {};
      }

      var refused = 0;
      items.forEach(function (item, i) {
        loadImage(item.src).then(function (img) {
          if (disposed) return;
          var tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          textures[i] = tex;
          aspects[i] = img.naturalWidth / Math.max(img.naturalHeight, 1);
          if (videos[i]) videos[i].last = -1;
          if (!started) {
            started = true;
            ready = true;
            resize();
            render();
            E.kick();
          } else {
            draw();
          }
        }, function () {
          refused += 1;
          if (refused === items.length && !disposed) { failed = true; render(); }
        });
      });

      function dispose() {
        disposed = true;
        cancelAnimationFrame(raf);
        E.kick = function () {};
        observer.disconnect();
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        textures.forEach(function (tex) { if (tex) gl.deleteTexture(tex); });
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
      }
      return dispose;
    }

    // ---- render: the parts React would re-render ----
    function render() {
      var playing = autoplay > 0 && !reduced && n > 1 && ready && !stopped && (loop || active < n - 1);
      var paused = zone !== 0 || overRail || focused || holding || hidden || !inView;
      root.setAttribute('data-paused', String(paused));
      stage.setAttribute('data-holding', String(holding));
      canvas.style.opacity = ready ? '1' : '0';
      var current = items[active];

      if (failed) {
        if (!fallback) {
          fallback = el('img', 'pcc-fallback', { draggable: 'false' });
          if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
          stage.appendChild(fallback);
        }
        if (fallback.getAttribute('src') !== current.src) fallback.setAttribute('src', current.src);
        fallback.alt = current.alt || current.title || '';
      }

      if (renderedActive !== active) {
        renderedActive = active;
        while (caption.firstChild) caption.removeChild(caption.firstChild);
        var count = el('span', 'pcc-count');
        var b = document.createElement('b');
        b.textContent = pad(active + 1);
        count.appendChild(b);
        count.appendChild(document.createTextNode(' / ' + pad(n)));
        caption.appendChild(count);
        if (current.title) { var ti = el('span', 'pcc-title'); ti.textContent = current.title; caption.appendChild(ti); }
        if (current.caption) { var su = el('span', 'pcc-sub'); su.textContent = current.caption; caption.appendChild(su); }
        sr.textContent = (current.title || current.alt || 'Slide') + ', ' + (active + 1) + ' of ' + n;
        items.forEach(function (item, i) { item.node.classList.toggle('is-on', i === active); });
      }
      prevBtn.disabled = (!loop && active === 0) || n < 2;
      nextBtn.disabled = (!loop && active === n - 1) || n < 2;

      // The autoplay clock is a CSS animation: the ring on Next runs off the same
      // duration and pause state, so what counts down is what fires the turn.
      var key = playing ? active : null;
      if (key !== clockKey) {
        clockKey = key;
        if (ring && ring.parentNode) ring.parentNode.removeChild(ring);
        if (clock && clock.parentNode) clock.parentNode.removeChild(clock);
        ring = clock = null;
        if (playing) {
          ring = document.createElementNS(SVGNS, 'svg');
          ring.setAttribute('class', 'pcc-ring'); ring.setAttribute('viewBox', '0 0 40 40'); ring.setAttribute('aria-hidden', 'true');
          var c = document.createElementNS(SVGNS, 'circle');
          c.setAttribute('cx', '20'); c.setAttribute('cy', '20'); c.setAttribute('r', '19.25');
          c.style.animationDuration = autoplay + 'ms';
          ring.appendChild(c);
          nextBtn.insertBefore(ring, nextArrow);
          clock = el('span', 'pcc-clock', { 'aria-hidden': 'true' });
          clock.style.animationDuration = autoplay + 'ms';
          clock.addEventListener('animationend', function () { go(active + 1); });
          root.appendChild(clock);
        }
      }
      syncVideos();
    }

    // ---- environment ----
    function bind(q, set) {
      var mq = window.matchMedia(q);
      set(mq.matches);
      var h = function (e) { set(e.matches); render(); };
      if (mq.addEventListener) mq.addEventListener('change', h); else if (mq.addListener) mq.addListener(h);
    }
    bind('(prefers-reduced-motion: reduce)', function (v) { reduced = v; });
    bind('(hover: hover) and (pointer: fine)', function (v) { hoverable = v; });
    hidden = document.hidden;
    document.addEventListener('visibilitychange', function () { hidden = document.hidden; render(); E.kick(); });
    if (typeof IntersectionObserver !== 'undefined') {
      new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        render();
        E.kick();
      }, { threshold: 0.25 }).observe(root);
    }
    root.addEventListener('focusin', function () { focused = true; render(); });
    root.addEventListener('focusout', function (e) {
      if (!root.contains(e.relatedTarget)) { focused = false; render(); }
    });

    // ---- pointer ----
    var drag = null;
    function canTurn(kind) { return n > 1 && (loop || (kind === 1 ? E.cur < n - 1 : E.cur > 0)); }
    function tiltAt(clientY, r) { return (0.5 - (clientY - r.top) / r.height) * 0.9; }
    function sheets(kind) {
      return kind === 1 ? [E.cur, wrapIndex(E.cur + 1, n, loop)] : [wrapIndex(E.cur - 1, n, loop), E.cur];
    }
    function peekTo(z, tilt) {
      var t = E.turn;
      if (t && !t.peek) return;
      if (z === 0 || !canTurn(z)) {
        if (t) { t.target = startEnd(t); E.kick(); }
        return;
      }
      if (t && t.kind !== z) { E.turn = null; t = null; }
      if (!t) {
        var s = sheets(z);
        t = E.turn = makeTurn(z, tilt, s[0], s[1], true);
      }
      t.target = z === 1 ? t.ends.rest - PEEK_NEXT : t.ends.lo - RADIUS + PEEK_PREV;
      E.kick();
    }
    stage.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || !ready || failed) return;
      stopped = true;
      var r = stage.getBoundingClientRect();
      var kind = e.clientX - r.left > r.width / 2 ? 1 : -1;
      if (!canTurn(kind)) { render(); return; }
      var t = E.turn;
      if (t && !(t.peek && t.kind === kind)) { finishNow(); t = null; }
      if (!t) {
        var s = sheets(kind);
        t = E.turn = makeTurn(kind, tiltAt(e.clientY, r), s[0], s[1], false);
        if (kind === -1) t.fold = t.ends.lo - RADIUS;
      }
      t.dragging = true;
      t.peek = false;
      t.v = 0;
      var grab = kind === 1 ? travelForFoldNext(t.ends.rest, t.fold, RADIUS) : Math.max(t.fold - (t.ends.lo - RADIUS), 0);
      if (stage.setPointerCapture) { try { stage.setPointerCapture(e.pointerId); } catch (err) {} }
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, lastX: e.clientX, lastY: e.clientY, lastT: e.timeStamp, h: r.height, grab: grab, vel: 0, moved: false };
      holding = true;
      render();
      E.kick();
    });
    stage.addEventListener('pointermove', function (e) {
      var d = drag;
      var t = E.turn;
      if (!d || e.pointerId !== d.id || !t) {
        if (!d && hoverable && !reduced && ready && !failed) {
          var r = stage.getBoundingClientRect();
          var x = (e.clientX - r.left) / r.width;
          var tilt = Math.min(Math.max(tiltAt(e.clientY, r) * 1.8, -0.75), 0.75);
          var z = x > 0.86 ? 1 : x < 0.14 ? -1 : 0;
          if (z !== zone) { zone = z; render(); }
          peekTo(z, tilt);
        }
        return;
      }
      var sign = t.kind === 1 ? -1 : 1;
      var along = ((e.clientX - d.x0) * t.dir[0] - (e.clientY - d.y0) * t.dir[1]) / d.h;
      var travel = d.grab + sign * along;
      var fold = t.kind === 1 ? dragFoldNext(t.ends.rest, travel, RADIUS) : t.ends.lo - RADIUS + Math.max(travel, 0);
      t.fold = Math.min(Math.max(fold, t.ends.gone), t.ends.rest);
      var dt = Math.max(e.timeStamp - d.lastT, 1);
      var step = ((e.clientX - d.lastX) * t.dir[0] - (e.clientY - d.lastY) * t.dir[1]) * sign;
      d.vel = d.vel * 0.6 + (step / dt) * 0.4;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.lastT = e.timeStamp;
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6) d.moved = true;
      E.kick();
    });
    function release(e, cancelled) {
      var d = drag;
      if (!d || e.pointerId !== d.id) return;
      drag = null;
      holding = false;
      var t = E.turn;
      if (!t) { render(); return; }
      t.dragging = false;
      t.omega = OMEGA_TURN;
      var rest = t.ends.rest, gone = t.ends.gone, mid = t.ends.mid;
      var commit = false;
      if (!cancelled) {
        commit = d.moved
          ? shouldCommit(t.kind === 1 ? rest - t.fold : t.fold - gone, t.kind === 1 ? rest - mid : mid - gone, d.vel)
          : true;
      }
      t.target = commit ? commitEnd(t) : startEnd(t);
      var perSecond = (d.vel * 1000) / d.h;
      var ratio = t.kind === 1 && rest - t.fold >= Math.PI * RADIUS ? 0.5 : 1;
      t.v = d.moved ? (t.kind === 1 ? -perSecond : perSecond) * ratio : 0;
      if (commit) commitTo(landsOn(t));
      if (reduced) resolve(t, t.target);
      render();
      E.kick();
    }
    stage.addEventListener('pointerup', function (e) { release(e, false); });
    stage.addEventListener('pointercancel', function (e) { release(e, true); });
    stage.addEventListener('pointerleave', function () {
      if (zone !== 0) { zone = 0; render(); }
      if (!drag) peekTo(0, 0);
    });
    stage.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') stopped = true;
      if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1); render(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); go(active - 1); render(); }
    });
    rail.addEventListener('pointerenter', function () { overRail = true; render(); });
    rail.addEventListener('pointerleave', function () { overRail = false; render(); });
    prevBtn.addEventListener('click', function () { stopped = true; go(active - 1); render(); });
    nextBtn.addEventListener('click', function () { stopped = true; go(active + 1); render(); });

    render();
    var dispose = setupGL();
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-pcc]'), function (host) {
      try { mount(host); } catch (err) { /* leave the plain text version in place */ }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
