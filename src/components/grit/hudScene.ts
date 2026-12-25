/**
 * The holographic attribute HUD, "orbital core" style: a wireframe core on a projector disc with
 * one tilted orbit per attribute. Each attribute is a glowing satellite; a higher level means a
 * wider orbit, and the coloured arc trailing it is the XP toward the next level. Readouts sit in
 * two side columns, tied to their satellites by leader lines. Loaded lazily by AttributeHud so
 * three.js stays out of the main bundle.
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";

export interface SceneStat {
  short: string;
  level: number;
  pct: number;
  /** Hex colour of the attribute. */
  color: string;
  /** Line shown while the readout is locked on, e.g. "STRENGTH · 62% → LV 9". */
  detail: string;
  /** Full sentence for screen readers. */
  aria: string;
}

export interface SceneText {
  power: string;
  levelUp: string;
}

export interface HudHandle {
  update(
    stats: SceneStat[],
    scale: number,
    changes: { index: number; kind: "level" | "xp" }[],
  ): void;
  setColors(holo: string, bg: string): void;
  dispose(): void;
}

const W = 460;
const H = 360;
/** Readout order in the two side columns (indexes into the attribute list). */
const LEFT = [3, 4, 0];
const RIGHT = [2, 1];
const PITCH_MIN = -0.35;
const PITCH_MAX = 0.6;

const CSS = `
.gh-stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;cursor:grab;touch-action:none;user-select:none}
.gh-stage:active{cursor:grabbing}
.gh-stage canvas{display:block}
.gh-scan,.gh-vig{position:absolute;inset:0;pointer-events:none;z-index:3}
.gh-scan{background:repeating-linear-gradient(to bottom,rgba(0,0,0,.12) 0 1px,transparent 1px 3px)}
.gh-vig{background:radial-gradient(ellipse at center,transparent 55%,var(--grit-bg) 100%)}
.gh-col{position:absolute;top:0;bottom:0;z-index:5;display:flex;flex-direction:column;justify-content:center;gap:10px;pointer-events:none}
.gh-col.l{left:6px;align-items:flex-start}.gh-col.r{right:6px;align-items:flex-end}
.gh-ro{position:relative;display:block;text-align:left;padding:0;border:0;background:none;cursor:pointer;opacity:0;transition:opacity .3s;font:inherit;color:inherit;pointer-events:auto}
.gh-ro:focus-visible{outline:2px solid var(--gh);outline-offset:5px}
.gh-box{display:block;font-family:"Share Tech Mono",ui-monospace,monospace;color:var(--gh);min-width:68px;padding:4px 8px 5px;background:linear-gradient(90deg,color-mix(in srgb,var(--gh) 14%,transparent),color-mix(in srgb,var(--gh) 2%,transparent));border-left:2px solid var(--gh);clip-path:polygon(0 0,calc(100% - 8px) 0,100% 8px,100% 100%,0 100%);transition:background .15s}
.gh-ro.right .gh-box{border-left:0;border-right:2px solid var(--gh);clip-path:polygon(8px 0,100% 0,100% 100%,0 100%,0 8px);background:linear-gradient(270deg,color-mix(in srgb,var(--gh) 14%,transparent),color-mix(in srgb,var(--gh) 2%,transparent))}
.gh-hd{display:flex;justify-content:space-between;gap:8px;align-items:baseline}
.gh-k{font-size:12px;letter-spacing:.16em}
.gh-lv{font-size:20px;line-height:1;color:#fff;text-shadow:0 0 10px var(--gh)}
.gh-bar{display:block;height:3px;background:color-mix(in srgb,var(--gh) 18%,transparent);margin-top:4px}
.gh-bar i{display:block;height:100%;transition:width .5s}
.gh-sub{display:block;font-size:11px;opacity:.75;letter-spacing:.08em;white-space:nowrap;text-transform:uppercase;display:none;margin-top:4px}
.gh-ro.on .gh-sub{display:block}
.gh-lock{position:absolute;inset:-6px;opacity:0;transform:scale(1.3);transition:opacity .18s,transform .18s;pointer-events:none;--c:var(--gh);
background:linear-gradient(var(--c),var(--c)) 0 0/10px 1px,linear-gradient(var(--c),var(--c)) 0 0/1px 10px,linear-gradient(var(--c),var(--c)) 100% 0/10px 1px,linear-gradient(var(--c),var(--c)) 100% 0/1px 10px,linear-gradient(var(--c),var(--c)) 0 100%/10px 1px,linear-gradient(var(--c),var(--c)) 0 100%/1px 10px,linear-gradient(var(--c),var(--c)) 100% 100%/10px 1px,linear-gradient(var(--c),var(--c)) 100% 100%/1px 10px;background-repeat:no-repeat;filter:drop-shadow(0 0 4px var(--gh))}
.gh-ro.on .gh-box{background:linear-gradient(90deg,color-mix(in srgb,var(--gh) 28%,transparent),color-mix(in srgb,var(--gh) 6%,transparent))}
.gh-ro.on .gh-lock{opacity:1;transform:scale(1)}
.gh-ro.glitch .gh-box{animation:gh-glitch .45s steps(6)}
@keyframes gh-glitch{20%{transform:translate(-3px,1px) skewX(10deg);filter:hue-rotate(60deg)}40%{transform:translate(3px,-1px);opacity:.5}60%{transform:translate(-1px,0) skewX(-8deg)}80%{transform:translate(1px,1px);opacity:.8}}
.gh-core{pointer-events:none;text-align:center;font-family:"Share Tech Mono",ui-monospace,monospace;color:var(--gh);opacity:0;transition:opacity .4s;text-transform:uppercase}
.gh-core small{display:block;font-size:11px;letter-spacing:.3em;opacity:.7}
.gh-core b{display:block;font-size:30px;font-weight:400;line-height:1.1;color:#fff;text-shadow:0 0 14px var(--gh)}
.gh-pop{pointer-events:none;font:14px "Share Tech Mono",ui-monospace,monospace;letter-spacing:.2em;color:#fff;text-shadow:0 0 10px var(--gh),0 0 20px var(--gh);white-space:nowrap;text-transform:uppercase}
.gh-leaders{position:absolute;inset:0;z-index:4;pointer-events:none;overflow:visible}
`;

const circle = (r: number, y: number, n = 128, a0 = 0, len = Math.PI * 2) =>
  Array.from({ length: n + 1 }, (_, k) => {
    const a = a0 + (k / n) * len;
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  });
const easeOutBack = (x: number) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function texture(draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type GlowMat = THREE.Material & { color: THREE.Color; opacity: number };

export function createHud(
  host: HTMLElement,
  initial: SceneStat[],
  initialScale: number,
  text: SceneText,
  opts: { reduced: boolean; holo: string; bg: string },
): HudHandle {
  const reduced = opts.reduced;
  const HOLO = new THREE.Color(opts.holo);

  /* ---------- DOM ---------- */
  const style = document.createElement("style");
  style.textContent = CSS;
  const stage = document.createElement("div");
  stage.className = "gh-stage";
  stage.style.setProperty("--gh", opts.holo);
  stage.innerHTML = `<div class="gh-scan"></div><div class="gh-vig"></div>`;

  // Throws when WebGL is unavailable; nothing is attached yet, so the caller can fall back.
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  host.append(style, stage);
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.setSize(W, H);
  stage.prepend(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.setSize(W, H);
  Object.assign(labels.domElement.style, {
    position: "absolute",
    inset: "0",
    pointerEvents: "none",
    zIndex: "2",
  });
  stage.appendChild(labels.domElement);

  let fitScale = 1;
  const fit = () => {
    fitScale = host.clientWidth / W || 1;
    stage.style.transform = `scale(${fitScale})`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  fit();

  /* ---------- scene ---------- */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(opts.bg);
  const camera = new THREE.PerspectiveCamera(32, W / H, 1, 3000);
  camera.position.set(0, 140, 430);
  camera.lookAt(0, 52, 0);
  // The rig turns (yaw) and tilts (pitch) about the core's height, so dragging pivots on the core.
  const rig = new THREE.Group();
  rig.position.y = 40;
  const inner = new THREE.Group();
  inner.position.y = -40;
  rig.add(inner);
  scene.add(rig);

  const mats: GlowMat[] = [];
  const base = new Map<GlowMat, number>();
  const glow = () => ({
    color: HOLO,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  function lineMat(opacity: number, dashed = false): GlowMat {
    const m = dashed
      ? new THREE.LineDashedMaterial({ ...glow(), opacity, dashSize: 3, gapSize: 4 })
      : new THREE.LineBasicMaterial({ ...glow(), opacity });
    mats.push(m);
    base.set(m, opacity);
    return m;
  }

  const draws: { obj: THREE.Line; n: number; delay: number; dur: number }[] = [];
  function addLine(
    points: THREE.Vector3[],
    mat: GlowMat,
    {
      delay = 0,
      dur = 0.8,
      segments = false,
      parent = inner as THREE.Object3D,
    }: { delay?: number; dur?: number; segments?: boolean; parent?: THREE.Object3D } = {},
  ) {
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const obj = segments ? new THREE.LineSegments(geo, mat) : new THREE.Line(geo, mat);
    if (mat instanceof THREE.LineDashedMaterial) obj.computeLineDistances();
    parent.add(obj);
    draws.push({ obj, n: points.length, delay, dur });
    return obj;
  }
  const group = (parent: THREE.Object3D = inner) => {
    const g = new THREE.Group();
    parent.add(g);
    return g;
  };
  const glowTex = texture((g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.15, "rgba(255,255,255,.8)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  });
  const sprite = (color: THREE.ColorRepresentation) =>
    new THREE.Sprite(new THREE.SpriteMaterial({ ...glow(), map: glowTex, color }));

  // projector disc: rings, tick marks, turning arcs, beam up to the core
  addLine(circle(92, 0), lineMat(0.55), { dur: 1 });
  addLine(circle(87, 0), lineMat(0.2), { delay: 0.1, dur: 1 });
  const ticks: THREE.Vector3[] = [];
  for (let j = 0; j < 72; j++) {
    const a = (j / 72) * Math.PI * 2;
    const r0 = 96;
    const r1 = r0 + (j % 6 ? 3 : 8);
    ticks.push(
      new THREE.Vector3(Math.cos(a) * r0, 0, Math.sin(a) * r0),
      new THREE.Vector3(Math.cos(a) * r1, 0, Math.sin(a) * r1),
    );
  }
  const tickRing = group();
  addLine(ticks, lineMat(0.5), { segments: true, delay: 0.2, dur: 1, parent: tickRing });
  const floorArcs = group();
  for (let j = 0; j < 4; j++)
    addLine(circle(78, 0.5, 30, (j * Math.PI) / 2, 0.9), lineMat(0.8), {
      delay: 0.3,
      dur: 0.6,
      parent: floorArcs,
    });
  addLine([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 60, 0)], lineMat(0.5, true), {
    delay: 0.5,
    dur: 0.6,
  });

  // the core: two counter-turning wireframe icosahedra and a soft glow
  const coreG = group();
  coreG.position.y = 60;
  const ico = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(20, 1)),
    lineMat(0.65),
  );
  const ico2 = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(11, 0)),
    lineMat(0.95),
  );
  const coreGlow = sprite(0xfff2d0);
  coreGlow.scale.setScalar(38);
  coreG.add(ico, ico2, coreGlow);

  const core = document.createElement("div");
  core.className = "gh-core";
  core.innerHTML = `<small></small><b></b>`;
  (core.querySelector("small") as HTMLElement).textContent = text.power;
  const powerNum = core.querySelector("b") as HTMLElement;
  const coreObj = new CSS2DObject(core);
  coreObj.position.set(0, 114, 0);
  inner.add(coreObj);

  /* ---------- orbits ---------- */
  let stats = initial;
  let scale = initialScale;
  const radiusFor = (v: number) => 30 + 50 * Math.min(1, v / scale);
  let hovered: number | null = null;
  let pinned: number | null = null;

  const orbits = stats.map((s, i) => {
    const g = group(coreG);
    g.rotation.set(0.35 + (i % 2 ? -1 : 1) * 0.18 * i, i * 1.25, (i % 2 ? 1 : -1) * 0.22);
    const ring = addLine(circle(1, 0, 128), lineMat(0.3, true), {
      delay: 0.6 + i * 0.1,
      dur: 0.8,
      parent: g,
    });
    const col = new THREE.Color(s.color);
    const arcMat = new THREE.LineBasicMaterial({ ...glow(), color: col });
    const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circle(1, 0, 96)), arcMat);
    const sat = sprite(col);
    sat.userData.i = i;
    const halo = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(circle(1, 0, 40)),
      new THREE.LineBasicMaterial({ ...glow(), color: col }),
    );
    halo.rotation.x = Math.PI / 2;
    g.add(arc, sat, halo);
    const r = radiusFor(s.level);
    return {
      g,
      ring,
      arc,
      arcMat,
      sat,
      halo,
      col,
      r,
      from: r,
      to: r,
      t: 1,
      phase: i * 1.3,
      speed: 0.22 + i * 0.04,
      pulse: 0,
      hover: 0,
    };
  });

  /* ---------- readouts in side columns ---------- */
  const colL = document.createElement("div");
  colL.className = "gh-col l";
  const colR = document.createElement("div");
  colR.className = "gh-col r";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("gh-leaders");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  stage.append(colL, colR, svg);

  const nodes = stats.map((_, i) => {
    const right = RIGHT.includes(i);
    const el = document.createElement("button");
    el.type = "button";
    el.className = "gh-ro" + (right ? " right" : "");
    el.innerHTML = `<span class="gh-lock"></span><span class="gh-box"><span class="gh-hd"><span class="gh-k"></span><span class="gh-lv"></span></span><span class="gh-bar"><i></i></span><span class="gh-sub"></span></span>`;
    el.addEventListener("pointerenter", () => setHover(i));
    el.addEventListener("pointerleave", () => setHover(pinned));
    el.addEventListener("focus", () => setHover(i));
    el.addEventListener("blur", () => setHover(pinned));
    el.addEventListener("click", () => {
      pinned = pinned === i ? null : i;
      setHover(pinned ?? i);
    });
    const leader = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    leader.setAttribute("fill", "none");
    leader.setAttribute("stroke-width", "1");
    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("r", "2.5");
    svg.append(leader, dot);
    return { el, right, leader, dot, typed: false };
  });
  for (const i of LEFT) colL.append(nodes[i].el);
  for (const i of RIGHT) colR.append(nodes[i].el);

  function fillReadout(i: number, typed = 1) {
    const n = nodes[i];
    const s = stats[i];
    const lv = String(s.level).padStart(2, "0");
    n.el.setAttribute("aria-label", s.aria);
    const k = n.el.querySelector(".gh-k") as HTMLElement;
    k.textContent = s.short;
    k.style.color = s.color;
    (n.el.querySelector(".gh-lv") as HTMLElement).textContent =
      typed < 1 ? lv.slice(0, Math.ceil(lv.length * typed)) : lv;
    (n.el.querySelector(".gh-sub") as HTMLElement).textContent = s.detail;
    const bar = n.el.querySelector(".gh-bar i") as HTMLElement;
    bar.style.width = `${s.pct * typed}%`;
    bar.style.background = s.color;
    bar.style.boxShadow = `0 0 6px ${s.color}`;
    n.leader.setAttribute("stroke", s.color);
    n.dot.setAttribute("fill", s.color);
  }

  const tmp = new THREE.Vector3();
  /** Where satellite i is, in the scene's inner space (for pops). */
  const satLocal = (i: number) => {
    orbits[i].sat.getWorldPosition(tmp);
    return inner.worldToLocal(tmp.clone());
  };
  function drawLeaders(fade: number) {
    nodes.forEach((n, i) => {
      orbits[i].sat.getWorldPosition(tmp);
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * W;
      const y = (-tmp.y * 0.5 + 0.5) * H;
      const col = n.right ? colR : colL;
      const ex = col.offsetLeft + n.el.offsetLeft + (n.right ? -4 : n.el.offsetWidth + 4);
      const ey = col.offsetTop + n.el.offsetTop + n.el.offsetHeight / 2;
      const mx = n.right ? ex - 16 : ex + 16;
      n.leader.setAttribute("points", `${ex},${ey} ${mx},${ey} ${x.toFixed(1)},${y.toFixed(1)}`);
      const o = String((0.3 + (hovered === i ? 0.6 : 0)) * fade);
      n.leader.setAttribute("opacity", o);
      n.dot.setAttribute("cx", x.toFixed(1));
      n.dot.setAttribute("cy", y.toFixed(1));
      n.dot.setAttribute("opacity", o);
    });
  }

  /* ---------- effects ---------- */
  const waves: { m: THREE.Line; t: number }[] = [];
  const pops: { o: CSS2DObject; d: HTMLElement; t: number }[] = [];
  function wave(i: number) {
    const m = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(circle(1, 0, 64)),
      new THREE.LineBasicMaterial({ ...glow(), opacity: 1, color: orbits[i].col }),
    );
    m.position.y = 0.5;
    inner.add(m);
    waves.push({ m, t: 0 });
  }
  function pop(i: number, label: string) {
    const d = document.createElement("div");
    d.className = "gh-pop";
    d.textContent = label;
    const o = new CSS2DObject(d);
    o.position.copy(satLocal(i)).add(new THREE.Vector3(0, 14, 0));
    inner.add(o);
    pops.push({ o, d, t: 0 });
  }
  function glitch(i: number) {
    const el = nodes[i].el;
    el.classList.remove("glitch");
    void el.offsetWidth;
    el.classList.add("glitch");
  }
  function setHover(i: number | null) {
    hovered = i;
    nodes.forEach((n, k) => n.el.classList.toggle("on", k === i));
    kick();
  }

  /* ---------- bloom ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.75, 0.35, 0.12));
  composer.addPass(new OutputPass());

  /* ---------- drag to turn and tilt; hover satellites by raycast ---------- */
  const clock = new THREE.Clock();
  let yaw = 0;
  let pitch = 0;
  let vel = 0;
  let held = false;
  let lastX = 0;
  let lastY = 0;
  let lastDrag = -1e9;
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const onReadout = (e: Event) => !!(e.target as HTMLElement).closest(".gh-ro");
  const onDown = (e: PointerEvent) => {
    if (onReadout(e)) return;
    held = true;
    vel = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    stage.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (held) {
      const dx = (e.clientX - lastX) / fitScale;
      const dy = (e.clientY - lastY) / fitScale;
      lastX = e.clientX;
      lastY = e.clientY;
      yaw += dx * 0.008;
      pitch = Math.min(PITCH_MAX, Math.max(PITCH_MIN, pitch + dy * 0.006));
      vel = dx * 0.008 * 60;
      lastDrag = clock.elapsedTime;
      kick();
      return;
    }
    if (onReadout(e) || e.pointerType !== "mouse") return;
    const b = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(orbits.map((o) => o.sat))[0];
    const i = hit ? (hit.object.userData.i as number) : pinned;
    if (i !== hovered) setHover(i);
  };
  const onUp = () => {
    held = false;
    lastDrag = clock.elapsedTime;
  };
  const onLeave = () => {
    if (!held && hovered !== pinned) setHover(pinned);
  };
  stage.addEventListener("pointerdown", onDown);
  stage.addEventListener("pointermove", onMove);
  stage.addEventListener("pointerup", onUp);
  stage.addEventListener("pointercancel", onUp);
  stage.addEventListener("pointerleave", onLeave);

  /* ---------- loop ---------- */
  let boot = reduced ? 10 : 0;
  let visible = true;
  let raf = 0;
  let disposed = false;
  let lastRender = 0;
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) kick();
  });
  io.observe(host);

  function kick() {
    if (!raf && !disposed) raf = requestAnimationFrame(frame);
  }

  function frame(now: number) {
    raf = 0;
    // About 30 fps is plenty for slow glowing lines and halves the GPU cost of the bloom.
    if (!reduced && !held && now - lastRender < 30) {
      kick();
      return;
    }
    lastRender = now;
    const dt = Math.min(0.05, clock.getDelta());
    const t = reduced ? 0 : clock.elapsedTime;
    boot += dt;
    for (const d of draws) {
      const p = clamp01((boot - d.delay) / d.dur);
      d.obj.geometry.setDrawRange(0, Math.floor(d.n * p) + (p > 0 ? 1 : 0));
    }
    const fade = clamp01((boot - 0.6) / 0.8);
    const flicker = reduced
      ? 1
      : 0.94 + Math.sin(t * 37) * 0.025 + (Math.random() < 0.008 ? -0.25 : 0);
    for (const [m, o] of base) m.opacity = o * flicker;

    const grow = easeOutBack(clamp01((boot - 0.9) / 1.1));
    coreG.scale.setScalar(Math.max(0.001, grow) * (1 + Math.sin(t * 2.2) * 0.03));
    coreGlow.material.opacity = 0.1 * fade;
    ico.rotation.set(t * 0.3, t * 0.45, 0);
    ico2.rotation.set(-t * 0.6, -t * 0.4, 0);
    tickRing.rotation.y = t * 0.05;
    floorArcs.rotation.y = -t * 0.3;

    let moving = false;
    orbits.forEach((o, i) => {
      if (o.t < 1) {
        o.t = Math.min(1, o.t + dt / 0.9);
        o.r = o.from + (o.to - o.from) * easeOutBack(o.t);
        moving = true;
      }
      o.ring.scale.setScalar(o.r);
      o.arc.scale.setScalar(o.r);
      o.arc.geometry.setDrawRange(0, Math.max(0, Math.floor(97 * (stats[i].pct / 100) * fade)));
      o.arcMat.opacity = 0.9 * fade;
      const a = o.phase + t * o.speed;
      o.sat.position.set(Math.cos(a) * o.r, 0, -Math.sin(a) * o.r);
      o.arc.rotation.y = a; // the XP arc starts at the satellite and trails behind it
      o.pulse = Math.max(0, o.pulse - dt * 1.3);
      o.hover += ((hovered === i ? 1 : 0) - o.hover) * (reduced ? 1 : Math.min(1, dt * 12));
      o.sat.scale.setScalar(12 + o.hover * 8 + o.pulse * 20 + Math.sin(t * 3 + i) * 1.2);
      o.sat.material.opacity = fade;
      o.halo.position.copy(o.sat.position);
      o.halo.scale.setScalar(6 + (1 - o.hover) * 12);
      (o.halo.material as THREE.LineBasicMaterial).opacity = o.hover * 0.9;
    });

    nodes.forEach((n, i) => {
      const typed = clamp01((boot - 1.6 - i * 0.12) / 0.5);
      n.el.style.opacity = typed > 0 ? "1" : "0";
      if (typed > 0 && typed < 1) fillReadout(i, typed);
      if (typed >= 1 && !n.typed) {
        n.typed = true;
        fillReadout(i);
      }
    });
    core.style.opacity = boot > 1.4 ? "1" : "0";

    if (!reduced && !held) {
      if (Math.abs(vel) > 0.01) {
        yaw += vel * dt;
        vel *= Math.pow(0.04, dt);
      } else if (hovered === null && t - lastDrag > 3) {
        yaw += dt * 0.06;
      }
    }
    rig.rotation.set(pitch, yaw, 0);

    for (let k = waves.length - 1; k >= 0; k--) {
      const w = waves[k];
      w.t += dt;
      w.m.scale.setScalar(2 + w.t * 110);
      (w.m.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - w.t);
      if (w.t >= 1) {
        inner.remove(w.m);
        w.m.geometry.dispose();
        (w.m.material as THREE.Material).dispose();
        waves.splice(k, 1);
      }
    }
    for (let k = pops.length - 1; k >= 0; k--) {
      const p = pops[k];
      p.t += dt;
      p.o.position.y += dt * 18;
      p.d.style.opacity = String(Math.max(0, 1 - p.t / 1.2));
      if (p.t > 1.2) {
        inner.remove(p.o);
        p.d.remove();
        pops.splice(k, 1);
      }
    }

    composer.render();
    labels.render(scene, camera);
    drawLeaders(clamp01((boot - 1.4) / 0.6));

    const busy = moving || waves.length > 0 || pops.length > 0 || Math.abs(vel) > 0.01 || boot < 3;
    if (visible && (!reduced || busy)) kick();
  }

  powerNum.textContent = String(stats.reduce((sum, s) => sum + s.level, 0)).padStart(2, "0");
  kick();

  return {
    update(next, nextScale, changes) {
      stats = next;
      scale = nextScale;
      orbits.forEach((o, i) => {
        const to = radiusFor(next[i].level);
        if (Math.abs(to - o.to) > 0.01) {
          o.from = o.r;
          o.to = to;
          o.t = reduced ? 1 : 0;
          if (reduced) o.r = to;
        }
        o.col.set(next[i].color);
        o.arcMat.color.copy(o.col);
        o.sat.material.color.copy(o.col);
        (o.halo.material as THREE.LineBasicMaterial).color.copy(o.col);
      });
      for (const ch of changes) {
        orbits[ch.index].pulse = ch.kind === "level" ? 1 : 0.5;
        if (reduced) continue;
        glitch(ch.index);
        if (ch.kind === "level") {
          wave(ch.index);
          pop(ch.index, text.levelUp);
        } else pop(ch.index, "+XP");
      }
      powerNum.textContent = String(next.reduce((sum, s) => sum + s.level, 0)).padStart(2, "0");
      nodes.forEach((n, i) => n.typed && fillReadout(i));
      kick();
    },
    setColors(holo, bg) {
      HOLO.set(holo);
      for (const m of mats) m.color.copy(HOLO);
      (scene.background as THREE.Color).set(bg);
      stage.style.setProperty("--gh", holo);
      kick();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      glowTex.dispose();
      composer.dispose();
      renderer.dispose();
      stage.remove();
      style.remove();
    },
  };
}
