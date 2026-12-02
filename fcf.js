/* Fuzzy Critter Footer — vanilla port of the component code Buddy provided
   (React/TSX original by @kedhareswer on 21st.dev). Same physics, fur shaders,
   shapes and behaviours; "shield" shape added (Buddy's request, 2026-12-02). */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { MeshSurfaceSampler } from "three/addons/math/MeshSurfaceSampler.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const CONFIG = {
  wordmark: "STAY WELL",
  gravity: 2600, bounce: 0.32, wind: 1, density: 1,
  sound: true, volume: 0.4, curve: true, idleHops: true,
  critters: [
    { shape: "shield",   colors: ["#e8402f", "#2b86d6"], eyes: "pills", size: 1.15, runner: true, split: ["#2b86d6", "#e8402f"] },
    { shape: "blob",     colors: ["#e4573d", "#ff9e80"], eyes: "short",  size: 1.0 },
    { shape: "runner",   colors: ["#4b7fe0", "#a8c2f7"], eyes: "pills",  size: 1.05 },
    { shape: "triangle", colors: ["#fc3b2f", "#ffa89c"], eyes: "short",  size: 1.05 },
    { shape: "bean",     colors: ["#32b763", "#baf3ca"], eyes: "big",    size: 0.96 },
    { shape: "puff",     colors: ["#a88cf0", "#e6dcff"], eyes: "pills",  size: 0.95 },
  ],
};


// ---------- physics (as shipped in the component) ----------
export function unitFor(w) { return Math.max(40, Math.min(150, w < 640 ? w / 8.8 : w / 9.4)); }
export function floorFor(unit) { return 10 + unit * 0.16; }
export function makeBody(r, wall = r) { return { x: 0, y: -9999, vx: 0, vy: 0, a: 0, va: 0, r, wall, live: false, held: false, onFloor: false }; }
export function dropStart(b, i, n, world, rnd) {
  const lane = (i + 0.5 + (rnd() - 0.5) * 0.6) / n;
  b.live = true; b.held = false; b.onFloor = false;
  b.x = Math.min(world.w - b.wall, Math.max(b.wall, lane * world.w));
  b.y = world.h + b.r + 40 + rnd() * 160;
  b.vx = (rnd() - 0.5) * 140; b.vy = -60 - rnd() * 120;
  b.a = (rnd() - 0.5) * 1.2; b.va = (rnd() - 0.5) * 3;
}
export function restInRow(bodies, world) {
  const gap = world.w / (bodies.length + 1);
  bodies.forEach((b, i) => { b.live = true; b.x = gap * (i + 1); b.y = world.floor + b.r; b.vx = b.vy = b.a = b.va = 0; b.onFloor = true; });
}
export function stepBodies(bodies, world, dt, hand) {
  const impacts = [];
  const e = Math.max(0, Math.min(0.9, world.bounce));
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    impacts[i] = 0;
    if (!b.live) continue;
    if (b.held && hand) {
      const tx = Math.min(world.w - b.wall, Math.max(b.wall, hand.x));
      const ty = Math.min(world.h - b.r * 0.6, Math.max(world.floor + b.r, hand.y));
      b.vx = (tx - b.x) * 18; b.vy = (ty - b.y) * 18;
      b.va += (-b.vx * 0.00025 - b.va) * 4 * dt;
    } else b.vy -= world.gravity * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
    b.onFloor = false;
    if (b.y - b.r < world.floor) {
      b.y = world.floor + b.r;
      if (b.vy < -80) impacts[i] = Math.min(1, -b.vy / 1400);
      b.vy = -b.vy * e;
      if (Math.abs(b.vy) < 60) b.vy = 0;
      b.onFloor = true;
      b.vx *= 1 - 3 * dt;
      b.va += (-b.vx / b.r - b.va) * Math.min(1, 3 * dt);
    }
    if (b.x - b.wall < 0) { b.x = b.wall; b.vx = Math.abs(b.vx) * e; }
    if (b.x + b.wall > world.w) { b.x = world.w - b.wall; b.vx = -Math.abs(b.vx) * e; }
    b.va *= 1 - 0.6 * dt;
    if (b.onFloor) {
      const tilt = Math.atan2(Math.sin(b.a), Math.cos(b.a));
      b.va += -tilt * 38 * dt;
      b.va *= 1 - 4 * dt;
    }
  }
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const p = bodies[i], q = bodies[j];
      if (!p.live || !q.live) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), min = (p.r + q.r) * 0.92;
      if (d <= 0 || d >= min) continue;
      const nx = dx / d, ny = dy / d, half = (min - d) / 2;
      p.x -= nx * half; p.y -= ny * half; q.x += nx * half; q.y += ny * half;
      const closing = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
      if (closing < 0) {
        const jn = (-(1 + e) * closing) / 2;
        p.vx -= jn * nx; p.vy -= jn * ny; q.vx += jn * nx; q.vy += jn * ny;
        const slide = (q.vx - p.vx) * -ny + (q.vy - p.vy) * nx;
        p.va += slide * 0.002; q.va -= slide * 0.002;
      }
    }
  }
  for (const b of bodies) {
    if (!b.live) continue;
    if (b.x - b.wall < 0) b.x = b.wall;
    if (b.x + b.wall > world.w) b.x = world.w - b.wall;
    if (b.y - b.r < world.floor) { b.y = world.floor + b.r; if (b.vy < 0) b.vy = 0; }
    if (b.held && hand && b.y > world.h - b.r * 0.6) b.y = world.h - b.r * 0.6;
  }
  return impacts;
}
export function bodyAt(bodies, x, y) {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if (b.live && Math.hypot(b.x - x, b.y - y) < b.r * 0.95) return i;
  }
  return -1;
}
export function arcFor(i, n, w) {
  const c = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
  return { x: w * 0.14 * c, y: w * 0.2 * c * c, deg: w * 13 * c };
}
export function bendFor(top, height, viewport) {
  const seen = (viewport - top) / Math.max(1, height);
  return 1 - Math.min(1, Math.max(0, seen));
}

// ---------- fur shaders (as shipped) ----------
const FUR_VERT =
  "attribute vec3 aRoot;attribute vec3 aNrm;attribute vec4 aHair;" +
  "uniform float uTime,uWind,uJolt,uStroke;uniform vec3 uHand;" +
  "varying float vS;varying float vTint;varying vec3 vN;varying float vY;" +
  "void main(){" +
  "vY=aRoot.y;" +
  "float s=position.y;float s2=s*s;vec3 n=normalize(aNrm);" +
  "vec3 ref=abs(n.y)<0.9?vec3(0.,1.,0.):vec3(1.,0.,0.);" +
  "vec3 u=normalize(cross(n,ref));vec3 v=cross(n,u);" +
  "float cs=cos(aHair.x),sn=sin(aHair.x);vec3 side=u*cs+v*sn;vec3 lean=v*cs-u*sn;" +
  "float len=aHair.y;" +
  "vec3 p=aRoot+side*position.x+n*s*len+lean*aHair.z*s2*len;" +
  "float sway=0.7*sin(uTime*1.1+dot(aRoot,vec3(1.6,1.2,1.4)))+0.3*sin(uTime*1.7+dot(aRoot,vec3(-2.,2.5,.6)));" +
  "vec3 wd=normalize(vec3(1.,0.,.45));wd-=n*dot(wd,n);" +
  "p+=wd*(sway*uWind*s2*len*.55);" +
  "p+=side*(sin(uTime*32.+aHair.w*40.)*uJolt*s2*len*.45);" +
  "vec3 off=aRoot-uHand;float f=uStroke*smoothstep(.42,0.,length(off));" +
  "vec3 tang=off-n*dot(off,n);tang=length(tang)>1e-4?normalize(tang):side;" +
  "p+=tang*(f*s2*len*1.5)-n*(f*s*len*.35);" +
  "vS=s;vTint=aHair.w;vN=normalize(mat3(modelMatrix)*n);" +
  "gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}";
const FUR_FRAG =
  "uniform vec3 uRoot,uMid,uTip,uSun;uniform float uSplit;uniform vec3 uColTop,uColBot;varying float vS;varying float vTint;varying vec3 vN;varying float vY;" +
  "void main(){" +
  "vec3 c=mix(uRoot,uMid,smoothstep(0.,.45,vS));c=mix(c,uTip,smoothstep(.5,1.,vS));" +
  "if(uSplit>0.5){vec3 base=mix(uColBot,uColTop,smoothstep(-0.04,0.14,vY));c=base*(0.8+0.24*vS);}" +
  "c*=.94+vTint*.12;" +
  "float lit=max(dot(normalize(vN),normalize(uSun)),0.)*.32+.8;" +
  "c*=lit*mix(.86,1.,smoothstep(0.,.5,vS));" +
  "gl_FragColor=vec4(c,1.);}";

const EYES = { pills: [0.055, 0.11, 0, 0.13], short: [0.04, 0.06, 0, 0.1], dashes: [0.038, 0.13, 1.2, 0.15], big: [0.068, 0.11, 0, 0.115] };
const EYE_LINE = { cloud: 0.05, flower: 0.05, cube: 0.05, triangle: -0.16, bean: 0.02, puff: -0.03, shield: 0.1, blob: 0.04, runner: 0.1 };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function darker(hex, k) {
  const s = { r: 0, g: 0, b: 0 };
  new THREE.Color(hex).getRGB(s, THREE.SRGBColorSpace);
  return new THREE.Color().setRGB(s.r * (1 - k), s.g * (1 - k), s.b * (1 - k), THREE.SRGBColorSpace);
}
function puffUp(outline) {
  const g = new THREE.ExtrudeGeometry(outline, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 6, curveSegments: 24 });
  g.center();
  return smooth(g);
}
function smooth(g) {
  g.deleteAttribute("normal"); g.deleteAttribute("uv");
  const m = mergeVertices(g, 1e-3);
  m.computeVertexNormals();
  g.dispose();
  return m;
}
function polar(radius, sx = 1, sy = 1, steps = 180) {
  const s = new THREE.Shape();
  for (let k = 0; k <= steps; k++) {
    const t = (k / steps) * Math.PI * 2;
    const r = radius(t);
    const x = Math.cos(t + Math.PI / 2) * r * sx, y = Math.sin(t + Math.PI / 2) * r * sy;
    if (k) s.lineTo(x, y); else s.moveTo(x, y);
  }
  return s;
}
function bodyGeometry(shape) {
  if (shape === "cube") return new RoundedBoxGeometry(1, 1, 1, 8, 0.24);
  if (shape === "cloud") return puffUp(polar((t) => 0.5 + 0.055 * Math.cos(5 * t + 0.6) + 0.03 * Math.cos(3 * t + 1.4)));
  if (shape === "flower") return puffUp(polar((t) => 0.47 + 0.15 * Math.cos(5 * t)));
  if (shape === "shield") {
    const s = new THREE.Shape();
    s.moveTo(-0.52, 0.46);
    s.quadraticCurveTo(0, 0.36, 0.52, 0.46);
    s.bezierCurveTo(0.52, 0.02, 0.47, -0.3, 0, -0.6);
    s.bezierCurveTo(-0.47, -0.3, -0.52, 0.02, -0.52, 0.46);
    return puffUp(s);
  }
  if (shape === "puff") {
    const s = new THREE.Shape();
    for (let k = 0; k <= 200; k++) {
      const t = (k / 200) * Math.PI * 2;
      const top = Math.min(1, Math.max(0, Math.sin(t) * 1.6));
      const r = 0.46 + 0.08 * Math.cos(6 * t + Math.PI) * top;
      const x = Math.cos(t) * r * 1.32, y = Math.sin(t) * r * 0.82;
      if (k) s.lineTo(x, y); else s.moveTo(x, y);
    }
    return puffUp(s);
  }
  if (shape === "bean") {
    const s = new THREE.Shape(), half = 0.64, rad = 0.36;
    s.moveTo(-half + rad, -rad);
    s.lineTo(half - rad, -rad * 0.92);
    s.absarc(half - rad, 0, rad * 0.97, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-half + rad, rad);
    s.absarc(-half + rad, 0, rad, Math.PI / 2, (Math.PI * 3) / 2, false);
    return puffUp(s);
  }

  if (shape === "blob") return puffUp(polar((t) => 0.46 + 0.07 * Math.cos(t + 0.4) + 0.09 * Math.cos(2 * t + 2.2) + 0.05 * Math.cos(3 * t + 0.5), 1.3, 1.0));
  if (shape === "runner") {
    const stadium = (x1, y1, x2, y2, r) => {
      const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const sh = new THREE.Shape();
      sh.absarc(x1, y1, r, a + Math.PI / 2, a + Math.PI * 1.5, false);
      sh.absarc(x2, y2, r, a - Math.PI / 2, a + Math.PI / 2, false);
      sh.closePath();
      return sh;
    };
    const head = new THREE.Shape();
    head.absarc(0.21, 0.5, 0.125, 0, Math.PI * 2, false);
    const parts = [
      head,
      stadium(0.14, 0.4, -0.08, 0.05, 0.09),
      stadium(-0.02, 0.3, 0.19, 0.18, 0.06), stadium(0.19, 0.18, 0.1, 0.0, 0.06),
      stadium(-0.02, 0.3, -0.27, 0.21, 0.06), stadium(-0.27, 0.21, -0.18, 0.38, 0.06),
      stadium(-0.08, 0.05, 0.18, -0.16, 0.075), stadium(0.18, -0.16, 0.05, -0.43, 0.075),
      stadium(-0.08, 0.05, -0.37, -0.11, 0.075), stadium(-0.37, -0.11, -0.52, -0.35, 0.075),
      stadium(-0.62, 0.18, -0.34, 0.18, 0.022), stadium(-0.68, 0.0, -0.36, 0.0, 0.022), stadium(-0.62, -0.18, -0.4, -0.18, 0.022),
    ];
    const g = new THREE.ExtrudeGeometry(parts, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.08, bevelSegments: 5, curveSegments: 20 });
    g.center();
    return smooth(g);
  }
  const pts = [[0, 0.6], [-0.66, -0.46], [0.66, -0.46]], cut = 0.16, s = new THREE.Shape();
  pts.forEach((p, k) => {
    const prev = pts[(k + 2) % 3], next = pts[(k + 1) % 3];
    const lp = Math.hypot(prev[0] - p[0], prev[1] - p[1]), ln = Math.hypot(next[0] - p[0], next[1] - p[1]);
    const a = [p[0] + ((prev[0] - p[0]) * cut) / lp, p[1] + ((prev[1] - p[1]) * cut) / lp];
    const b = [p[0] + ((next[0] - p[0]) * cut) / ln, p[1] + ((next[1] - p[1]) * cut) / ln];
    if (k) s.lineTo(a[0], a[1]); else s.moveTo(a[0], a[1]);
    s.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  });
  s.closePath();
  return puffUp(s);
}
function halfWidth(geo, tilt, yaw) {
  const pos = geo.getAttribute("position"), v = new THREE.Vector3(), turn = new THREE.Euler(tilt, yaw, 0);
  let m = 0;
  for (let k = 0; k < pos.count; k++) m = Math.max(m, Math.abs(v.fromBufferAttribute(pos, k).applyEuler(turn).x));
  return m;
}
function strandCard() {
  const segs = 5, pos = [], idx = [];
  for (let k = 0; k <= segs; k++) {
    const t = k / segs, half = 0.019 * Math.pow(1 - t, 0.85) + 0.0008;
    pos.push(-half, t, 0, half, t, 0);
  }
  for (let k = 0; k < segs; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return { pos, idx };
}

// ---------- scene ----------
function initFooter(root) {
  const stage = root.querySelector(".fcf-stage");
  const word = root.querySelector(".fcf-word");
  const haze = root.querySelector(".fcf-haze");
  if (!stage) return;
  const { gravity, bounce, wind, density, idleHops, curve } = CONFIG;
  const critters = CONFIG.critters;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let gl;
  try {
    gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch { return; }
  gl.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  gl.setClearColor(0x000000, 0);
  gl.domElement.className = "fcf-canvas";
  stage.appendChild(gl.domElement);
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000);
  cam.position.z = 1000;
  const world = { w: 1, h: 1, floor: 10, gravity, bounce };
  let unit = 100;

  const place = () => {
    const row = root.querySelector(".fcf-bottom");
    if (row) {
      const top = row.offsetTop + row.offsetHeight + 6;
      stage.style.top = top + "px";
      if (haze) {
        haze.style.top = top + "px";
        haze.style.height = Math.max(36, (word ? word.offsetTop : top + 150) - top - 4) + "px";
      }
    }
    world.w = Math.max(1, stage.clientWidth);
    world.h = Math.max(1, stage.clientHeight);
    gl.setSize(world.w, world.h, false);
    cam.right = world.w; cam.top = world.h;
    cam.updateProjectionMatrix();
    unit = unitFor(world.w);
    world.floor = floorFor(unit);
  };
  place();

  const clock = { value: 0 };
  const windU = { value: reduced ? 0 : wind };
  const sun = { value: new THREE.Vector3(0.4, 1, 0.8) };
  const blob = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d");
    if (x) {
      const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
      g.addColorStop(0, "rgba(20,20,30,0.34)");
      g.addColorStop(0.5, "rgba(20,20,30,0.14)");
      g.addColorStop(1, "rgba(20,20,30,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(c);
  })();
  const card = strandCard();
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const strands = Math.round(10000 * Math.max(0.2, density) * (world.w < 640 ? 0.6 : 1));

  const bodies = [];
  const rigs = critters.map((spec, i) => {
    const k = Math.max(0.5, Math.min(1.8, spec.size ?? 1));
    const geo = bodyGeometry(spec.shape);
    geo.computeBoundingBox();
    const front = geo.boundingBox ? geo.boundingBox.max.z : 0.3;
    const yaw = -0.22 + hash(i * 3.3) * 0.3;
    const reach = halfWidth(geo, 0.16, yaw) + 0.24;
    const core = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.colors[0]) }));
    const [er, el, tilt, gap] = EYES[spec.eyes];
    const eyeY = EYE_LINE[spec.shape];
    const clear = er + el / 2 + 0.09;
    const sampler = new MeshSurfaceSampler(core).build();
    const roots = new Float32Array(strands * 3), nrms = new Float32Array(strands * 3), hair = new Float32Array(strands * 4);
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    for (let s = 0; s < strands; s++) {
      const seed = s * 7.13 + i * 97;
      sampler.sample(p, n);
      n.normalize();
      let len = 0.15 * (0.86 + hash(seed + 3.1) * 0.28);
      if (n.z > 0.4 && p.z > front - 0.2) {
        if (spec.runner) {
          const ed = Math.hypot(p.x / 0.36, (p.y - 0.0) / 0.44);
          if (ed < 1) len *= 0.05 + 0.95 * ed ** 2;
        } else {
          const d = Math.min(Math.hypot(p.x - gap, p.y - eyeY), Math.hypot(p.x + gap, p.y - eyeY));
          if (d < clear) len *= 0.08 + 0.92 * (d / clear) ** 2;
        }
      }
      const bend = n.z > 0.55 ? (0.42 + hash(seed + 7.9) * 0.36) * Math.min(1, len / 0.12) : (hash(seed + 7.9) - 0.5) * 0.38;
      roots.set([p.x, p.y, p.z], s * 3);
      nrms.set([n.x, n.y, n.z], s * 3);
      hair.set([hash(seed + 5.3) * Math.PI * 2, len, bend, hash(seed + 9.2)], s * 4);
    }
    const fg = new THREE.InstancedBufferGeometry();
    fg.setAttribute("position", new THREE.Float32BufferAttribute(card.pos, 3));
    fg.setIndex(card.idx);
    fg.setAttribute("aRoot", new THREE.InstancedBufferAttribute(roots, 3));
    fg.setAttribute("aNrm", new THREE.InstancedBufferAttribute(nrms, 3));
    fg.setAttribute("aHair", new THREE.InstancedBufferAttribute(hair, 4));
    fg.instanceCount = strands;
    const u = { uJolt: { value: 0 }, uStroke: { value: 0 }, uHand: { value: new THREE.Vector3(9, 9, 9) } };
    const disp = (c) => c.clone().convertLinearToSRGB();
    const fur = new THREE.Mesh(fg, new THREE.ShaderMaterial({
      vertexShader: FUR_VERT, fragmentShader: FUR_FRAG, side: THREE.DoubleSide,
      uniforms: { uTime: clock, uWind: windU, uSun: sun, uRoot: { value: disp(darker(spec.colors[0], 0.2)) }, uMid: { value: disp(new THREE.Color(spec.colors[0])) }, uTip: { value: disp(new THREE.Color(spec.colors[1])) }, uSplit: { value: spec.runner && spec.split ? 1 : 0 }, uColTop: { value: disp(new THREE.Color(spec.split ? spec.split[1] : "#ffffff")) }, uColBot: { value: disp(new THREE.Color(spec.split ? spec.split[0] : "#ffffff")) }, ...u },
    }));
    fur.frustumCulled = false;
    const face = new THREE.Group();
    face.position.set(0, eyeY, front + 0.13);
    if (spec.runner) {
      const run = new THREE.Group();
      const wm = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const limb = (x1, y1, x2, y2, r) => {
        const len = Math.hypot(x2 - x1, y2 - y1);
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), wm);
        m.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0);
        m.rotation.z = Math.atan2(y2 - y1, x2 - x1) - Math.PI / 2;
        m.scale.z = 0.35;
        run.add(m);
      };
      const head = new THREE.Mesh(new THREE.CircleGeometry(0.078, 24), wm);
      head.position.set(0.13, 0.31, 0);
      run.add(head);
      limb(0.09, 0.25, -0.05, 0.03, 0.058);   // torso
      limb(-0.01, 0.19, 0.12, 0.11, 0.04);    // front arm upper
      limb(0.12, 0.11, 0.06, -0.01, 0.04);    // front arm lower
      limb(-0.01, 0.19, -0.17, 0.13, 0.04);   // back arm upper
      limb(-0.17, 0.13, -0.11, 0.24, 0.04);   // back arm lower
      limb(-0.05, 0.03, 0.11, -0.1, 0.048);   // front leg upper
      limb(0.11, -0.1, 0.03, -0.27, 0.048);   // front leg lower
      limb(-0.05, 0.03, -0.23, -0.07, 0.048); // back leg upper
      limb(-0.23, -0.07, -0.33, -0.22, 0.048);// back leg lower
      run.position.set(0, -0.08, -0.03);
      run.scale.setScalar(0.92);
      face.add(run);
    }
    const pill = new THREE.CapsuleGeometry(er, el, 6, 16);
    const eyes = [], pupils = [];
    for (const side of spec.runner ? [] : [-1, 1]) {
      const lid = new THREE.Group();
      lid.position.x = side * gap;
      const m = new THREE.Mesh(pill, white);
      m.rotation.z = -tilt;
      m.scale.z = 0.45;
      lid.add(m);
      face.add(lid);
      eyes.push(lid);
      pupils.push(m);
    }
    const inner = new THREE.Group();
    inner.add(core, fur, face);
    inner.rotation.set(0.16, yaw, 0);
    const outer = new THREE.Group();
    outer.add(inner);
    outer.scale.setScalar(unit * k);
    scene.add(outer);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
    shadow.position.z = -900;
    shadow.visible = false;
    scene.add(shadow);
    bodies.push(makeBody(unit * 0.68 * k, unit * reach * k));
    return { shape: spec.shape, reach, outer, inner, eyes, pupils, shadow, u, k, yaw, spin: 0, spinV: 0, sq: 0, sqV: 0, jx: 0, jy: 0, jvx: 0, jvy: 0, blinkAt: 1 + hash(i * 5.5) * 4, blink: -1, lastThud: 0 };
  });

  // sound: tiny synthesised blips, only after a gesture
  let audio = null;
  const wake = () => {
    if (!CONFIG.sound) return;
    try {
      if (!audio) audio = new AudioContext();
      if (audio.state === "suspended") void audio.resume();
    } catch { audio = null; }
  };
  const blip = (from, to, dur, gain, type = "sine") => {
    if (!audio || audio.state !== "running" || !CONFIG.sound) return;
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    const peak = Math.max(0, Math.min(1, CONFIG.volume)) * gain;
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + dur + 0.02);
  };
  const timers = [];
  const later = (ms, fn) => { timers.push(window.setTimeout(fn, ms)); };

  // dropping in
  const leaving = bodies.map(() => 0);
  let held = -1;
  const dropIn = (i) => {
    leaving[i] = 0;
    dropStart(bodies[i], i, bodies.length, world, Math.random);
    const r = rigs[i];
    r.spin = (Math.random() - 0.5) * 2;
    r.spinV = (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4);
    r.sq = r.sqV = 0;
  };
  const releaseRef = { fn: () => {} };
  const drop = () => {
    timers.forEach(clearTimeout);
    timers.length = 0;
    if (reduced) { restInRow(bodies, world); return; }
    const start = performance.now();
    bodies.forEach((b, i) => {
      const at = i * 260 + Math.random() * 120;
      if (!b.live) { b.y = -9999; later(at, () => dropIn(i)); return; }
      later(i * 70, () => {
        if (held === i) releaseRef.fn();
        b.onFloor = false;
        b.vy = 1.25 * Math.sqrt(2 * world.gravity * Math.max(0, world.h - b.y + b.r * 1.5 + 60));
        b.vx += (Math.random() - 0.5) * 120;
        b.va += (Math.random() - 0.5) * 6;
        leaving[i] = start + 520 + at;
      });
    });
  };
  const againBtn = root.querySelector(".fcf-again");
  if (againBtn) againBtn.addEventListener("click", drop);
  let dropped = false;
  const watch = () => {
    if (dropped) return;
    const r = root.getBoundingClientRect();
    if (bendFor(r.top, r.height, window.innerHeight) <= 0.015 || r.bottom <= window.innerHeight + 2) {
      dropped = true;
      later(curve && !reduced ? 260 : 0, drop);
    }
  };
  window.addEventListener("scroll", watch, { passive: true });
  window.addEventListener("resize", watch);

  // pointer: gaze, brushing, grab, throw, click-to-hop
  let hx = -1e4, hy = -1e4, hvx = 0, hvy = 0, lastMove = 0;
  let grabAt = { x: 0, y: 0 }, moved = false;
  const local = (e) => {
    const r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: r.bottom - e.clientY };
  };
  const track = (e) => {
    const p = local(e), now = performance.now(), dt = Math.max(8, now - lastMove) / 1000;
    hvx = (p.x - hx) / dt; hvy = (p.y - hy) / dt;
    hx = p.x; hy = p.y; lastMove = now;
    if (Math.abs(hvx) > 4000 || Math.abs(hvy) > 4000) hvx = hvy = 0;
    if (held < 0) root.classList.toggle("fcf-over", bodyAt(bodies, p.x, p.y) >= 0);
  };
  const leave = () => { hx = hy = -1e4; root.classList.remove("fcf-over"); };
  const dragMove = (e) => { track(e); if (Math.hypot(hx - grabAt.x, hy - grabAt.y) > 6) moved = true; };
  const release = () => {
    window.removeEventListener("pointermove", dragMove);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    root.classList.remove("fcf-grab");
    const i = held;
    held = -1;
    if (i < 0) return;
    const b = bodies[i];
    b.held = false;
    if (!moved) {
      b.vy = 950 + Math.random() * 250;
      b.vx += (Math.random() - 0.5) * 300;
      b.va += (Math.random() - 0.5) * 9;
      b.onFloor = false;
      blip(220, 520, 0.12, 0.35);
      later(90, () => blip(520, 240, 0.18, 0.25));
    } else {
      const v = Math.hypot(b.vx, b.vy), cap = 2600;
      if (v > cap) { b.vx *= cap / v; b.vy *= cap / v; }
    }
  };
  releaseRef.fn = release;
  const grab = (e) => {
    if (reduced || e.target.closest("a,button,input")) return;
    const p = local(e), i = bodyAt(bodies, p.x, p.y);
    if (i < 0) return;
    e.preventDefault();
    wake();
    blip(520, 980, 0.07, 0.35);
    held = i;
    bodies[i].held = true;
    grabAt = p; moved = false;
    hx = p.x; hy = p.y;
    root.classList.add("fcf-grab");
    window.addEventListener("pointermove", dragMove);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
  };
  root.addEventListener("pointermove", track);
  root.addEventListener("pointerleave", leave);
  root.addEventListener("pointerdown", grab);

  const ro = new ResizeObserver(() => {
    place();
    bodies.forEach((b, i) => {
      b.r = unit * 0.68 * rigs[i].k;
      b.wall = unit * rigs[i].reach * rigs[i].k;
      b.x = Math.min(world.w - b.wall, Math.max(b.wall, b.x));
      if (b.live && b.y - b.r < world.floor) b.y = world.floor + b.r;
    });
    if (reduced && dropped) restInRow(bodies, world);
  });
  ro.observe(stage);
  ro.observe(root);

  // frame loop, paused off screen
  let onScreen = false, raf = 0, last = performance.now(), time = 0, nextHop = 4;
  const handLocal = new THREE.Vector3();
  const frame = (now) => {
    raf = 0;
    if (!onScreen) return;
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    time += dt;
    clock.value = time;
    if (!reduced) {
      const hand = held >= 0 ? { x: hx, y: hy } : null;
      for (let s = 0; s < 3; s++) {
        const hits = stepBodies(bodies, world, dt / 3, hand);
        hits.forEach((h, i) => {
          if (h <= 0) return;
          const r = rigs[i];
          r.u.uJolt.value = h;
          r.sqV -= h * 9;
          r.jvy -= h * 2.4;
          const t = performance.now();
          if (h >= 0.12 && t - r.lastThud > 140) {
            r.lastThud = t;
            blip(150 - r.k * 30, 60, 0.16, 0.5 * h, "triangle");
          }
        });
      }
      leaving.forEach((at, i) => {
        const b = bodies[i];
        if (at <= 0 || !b.live) return;
        if (b.y - b.r * 1.5 > world.h || now > at + 400) {
          b.live = false; b.y = -9999; b.vx = b.vy = 0;
          leaving[i] = -1;
          later(Math.max(0, at - now), () => dropIn(i));
        }
      });
    }
    const aware = hx > -1000;
    bodies.forEach((b, i) => {
      const r = rigs[i];
      r.shadow.visible = b.live;
      r.outer.visible = b.live;
      if (!b.live) return;
      if (!reduced) {
        if (held < 0 && aware && Math.hypot(b.x - hx, b.y - hy) < b.r * 1.05) {
          b.vx += hvx * 0.06;
          if (hvy > 0) b.vy += hvy * 0.05;
          b.va -= hvx * 0.0006;
          r.inner.worldToLocal(handLocal.set(hx, hy, unit * 0.5));
          r.u.uHand.value.copy(handLocal);
          r.u.uStroke.value = Math.min(1, r.u.uStroke.value + 0.2);
        }
        r.u.uStroke.value *= Math.pow(0.05, dt);
        r.u.uJolt.value *= Math.pow(0.03, dt);
        if (r.blink < 0 && time > r.blinkAt) r.blink = 0;
        let lid = 1;
        if (r.blink >= 0) {
          r.blink += dt / 0.15;
          lid = 1 - Math.sin(Math.min(1, r.blink) * Math.PI) * 0.9;
          if (r.blink >= 1) { r.blink = -1; r.blinkAt = time + 2 + Math.random() * 4; }
        }
        r.eyes.forEach((g) => (g.scale.y = lid));
        const dx = aware ? hx - b.x : 0, dy = aware ? hy - b.y : 0, dist = Math.hypot(dx, dy) || 1;
        const reachP = aware ? Math.min(1, dist / 220) : 0;
        const ca = Math.cos(-b.a), sa = Math.sin(-b.a);
        const gx = ((dx / dist) * ca - (dy / dist) * sa) * reachP, gy = ((dx / dist) * sa + (dy / dist) * ca) * reachP;
        r.jvx += (-r.jx * 140 - r.jvx * 7 - b.vx * 0.0009) * dt;
        r.jvy += (-r.jy * 140 - r.jvy * 7 - b.vy * 0.0009) * dt;
        r.jx += r.jvx * dt; r.jy += r.jvy * dt;
        const range = 0.035;
        r.pupils.forEach((m) => {
          let tx = gx * range + r.jx * range * 3, ty = gy * range + r.jy * range * 3;
          const l = Math.hypot(tx, ty);
          if (l > range) { tx *= range / l; ty *= range / l; }
          m.position.x += (tx - m.position.x) * Math.min(1, dt * 14);
          m.position.y += (ty - m.position.y) * Math.min(1, dt * 14);
        });
        r.inner.rotation.x = 0.16 - gy * 0.12;
        r.inner.rotation.y = r.yaw + r.spin + gx * 0.18;
        if (b.onFloor || b.y - b.r < world.floor + 3) r.spinV += (-r.spin * 60 - r.spinV * 9) * dt;
        else r.spinV *= 1 - 0.3 * dt;
        r.spin += r.spinV * dt;
        const target = b.onFloor ? 0 : Math.min(0.14, Math.abs(b.vy) / 6000);
        r.sqV += ((target - r.sq) * 220 - r.sqV * 11) * dt;
        r.sq += r.sqV * dt;
      }
      const breath = reduced ? 1 : 1 + Math.sin(time * 2 + b.r) * 0.015;
      const sy = breath * (1 + r.sq), sx = (2 - breath) * (1 - r.sq * 0.55);
      r.outer.position.set(b.x, b.y - (1 - sy) * b.r * 0.55, 0);
      r.outer.rotation.z = b.a;
      r.outer.scale.set(unit * r.k * sx, unit * r.k * sy, unit * r.k);
      const lift = Math.max(0, b.y - b.r - world.floor);
      r.shadow.position.set(b.x, world.floor - 1, -900);
      r.shadow.scale.set(b.r * 2.1 * (1 - Math.min(0.55, lift / 500)), b.r * 0.42, 1);
      r.shadow.material.opacity = 0.9 - Math.min(0.75, lift / 420);
    });
    hvx *= 0.6; hvy *= 0.6;
    if (idleHops && !reduced && time > nextHop) {
      nextHop = time + 3.5 + Math.random() * 3;
      const resting = bodies.filter((b) => b.live && b.onFloor && !b.held);
      const b = resting[Math.floor(Math.random() * resting.length)];
      if (b) { b.vy = 650 + Math.random() * 300; b.va += (Math.random() - 0.5) * 5; }
    }
    gl.render(scene, cam);
    raf = requestAnimationFrame(frame);
  };
  const io = new IntersectionObserver(([en]) => {
    onScreen = en.isIntersecting;
    if (onScreen) watch();
    if (onScreen && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }, { threshold: [0, 0.2, 0.4] });
  io.observe(root);
  stage.classList.add("fcf-ready");

  // wordmark fit
  if (word) {
    const fit = () => {
      word.style.fontSize = "100px";
      const natural = word.scrollWidth;
      if (natural > 0) word.style.fontSize = Math.max(40, (100 * root.clientWidth * 0.965) / natural) + "px";
    };
    fit();
    new ResizeObserver(fit).observe(root);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit).catch(() => {});
    // arc
    if (curve && !reduced) {
      const glyphs = Array.from(word.querySelectorAll(".fcf-ch"));
      let bend = 1, araf = 0;
      const aim = () => { const r = root.getBoundingClientRect(); return bendFor(r.top, r.height, window.innerHeight); };
      const paint = (w) => {
        glyphs.forEach((g, i) => {
          const a = arcFor(i, glyphs.length, w);
          g.style.transform = w < 1e-3 ? "" : "translate(" + a.x.toFixed(4) + "em," + a.y.toFixed(4) + "em) rotate(" + a.deg.toFixed(2) + "deg)";
        });
      };
      const tick = () => {
        araf = 0;
        const goal = aim();
        bend += (goal - bend) * 0.14;
        if (Math.abs(goal - bend) < 1e-3) bend = goal;
        paint(bend);
        if (bend !== goal) araf = requestAnimationFrame(tick);
      };
      const kick = () => { if (!araf) araf = requestAnimationFrame(tick); };
      bend = aim();
      paint(bend);
      window.addEventListener("scroll", kick, { passive: true });
      window.addEventListener("resize", kick);
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".fcf-root").forEach(initFooter);
});
