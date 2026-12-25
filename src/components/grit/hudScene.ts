/**
 * The holographic attribute HUD: a three.js scene of glowing lines (projector rings, a radar
 * grid, a scanning sweep) with the hero's five attributes as a lit shape and a readout panel per
 * attribute. Loaded lazily by AttributeHud so three.js stays out of the main bundle.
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
  /** Line under the bar, e.g. "XP 62%". */
  sub: string;
  /** Line shown while the readout is locked on, e.g. "STRENGTH · 62% → LV 9". */
  detail: string;
  /** Full sentence for screen readers. */
  aria: string;
}

export interface SceneText {
  title: string;
  live: string;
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

const W = 540;
const H = 420;
const R = 100;
const SH = 18;

const CSS = `
.gh-stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;cursor:grab;touch-action:pan-y;user-select:none}
.gh-stage:active{cursor:grabbing}
.gh-stage canvas{display:block}
.gh-scan,.gh-vig{position:absolute;inset:0;pointer-events:none;z-index:3}
.gh-scan{background:repeating-linear-gradient(to bottom,rgba(0,0,0,.14) 0 1px,transparent 1px 3px)}
.gh-vig{background:radial-gradient(ellipse at center,transparent 55%,var(--grit-bg) 100%)}
.gh-hud{position:absolute;z-index:4;pointer-events:none;font:11px "Share Tech Mono",ui-monospace,monospace;color:var(--gh);letter-spacing:.14em;text-shadow:0 0 6px var(--gh);opacity:.8;text-transform:uppercase}
.gh-tl{top:14px;left:16px}.gh-tr{top:14px;right:16px}.gh-bl{bottom:14px;left:16px;opacity:.45}
.gh-blink{animation:gh-blink 1.2s steps(2) infinite}
@keyframes gh-blink{50%{opacity:.2}}
.gh-ro{position:relative;display:block;pointer-events:auto;text-align:left;padding:0;border:0;background:none;cursor:pointer;opacity:0;transition:opacity .3s;font:inherit;color:inherit}
.gh-ro:focus-visible{outline:2px solid var(--gh);outline-offset:6px}
.gh-box{display:block;font-family:"Share Tech Mono",ui-monospace,monospace;color:var(--gh);min-width:112px;padding:7px 10px 8px;background:linear-gradient(90deg,color-mix(in srgb,var(--gh) 14%,transparent),color-mix(in srgb,var(--gh) 2%,transparent));border-left:2px solid var(--gh);clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,0 100%);transition:background .15s}
.gh-hd{display:flex;justify-content:space-between;gap:12px;align-items:baseline}
.gh-k{font-size:13px;letter-spacing:.2em}
.gh-lv{font-size:22px;color:#fff;text-shadow:0 0 10px var(--gh)}
.gh-bar{display:block;height:3px;background:color-mix(in srgb,var(--gh) 18%,transparent);margin-top:5px}
.gh-bar i{display:block;height:100%;transition:width .5s}
.gh-sub{display:block;text-transform:uppercase;font-size:12px;opacity:.7;margin-top:4px;letter-spacing:.1em;white-space:nowrap}
.gh-lock{position:absolute;inset:-7px;opacity:0;transform:scale(1.3);transition:opacity .18s,transform .18s;pointer-events:none;--c:var(--gh);
background:linear-gradient(var(--c),var(--c)) 0 0/10px 1px,linear-gradient(var(--c),var(--c)) 0 0/1px 10px,linear-gradient(var(--c),var(--c)) 100% 0/10px 1px,linear-gradient(var(--c),var(--c)) 100% 0/1px 10px,linear-gradient(var(--c),var(--c)) 0 100%/10px 1px,linear-gradient(var(--c),var(--c)) 0 100%/1px 10px,linear-gradient(var(--c),var(--c)) 100% 100%/10px 1px,linear-gradient(var(--c),var(--c)) 100% 100%/1px 10px;background-repeat:no-repeat;filter:drop-shadow(0 0 4px var(--gh))}
.gh-ro.on .gh-box{background:linear-gradient(90deg,color-mix(in srgb,var(--gh) 28%,transparent),color-mix(in srgb,var(--gh) 6%,transparent))}
.gh-ro.on .gh-lock{opacity:1;transform:scale(1)}
.gh-ro.glitch .gh-box{animation:gh-glitch .45s steps(6)}
@keyframes gh-glitch{20%{transform:translate(-3px,1px) skewX(10deg);filter:hue-rotate(60deg)}40%{transform:translate(3px,-1px);opacity:.5}60%{transform:translate(-1px,0) skewX(-8deg)}80%{transform:translate(1px,1px);opacity:.8}}
.gh-core{pointer-events:none;text-align:center;font-family:"Share Tech Mono",ui-monospace,monospace;color:var(--gh);opacity:0;transition:opacity .4s;text-transform:uppercase}
.gh-core small{display:block;font-size:11px;letter-spacing:.3em;opacity:.7}
.gh-core b{display:block;font-size:32px;font-weight:400;color:#fff;text-shadow:0 0 14px var(--gh)}
.gh-pop{pointer-events:none;font:15px "Share Tech Mono",ui-monospace,monospace;letter-spacing:.2em;color:#fff;text-shadow:0 0 10px var(--gh),0 0 20px var(--gh);white-space:nowrap;text-transform:uppercase}
`;

const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / 5;
const dirOf = (i: number) => new THREE.Vector3(Math.cos(ang(i)), 0, -Math.sin(ang(i)));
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
  stage.innerHTML = `<div class="gh-hud gh-tl"></div><div class="gh-hud gh-tr"><span class="gh-blink">●</span> <span></span></div>
    <div class="gh-hud gh-bl">SYS 0x0000</div><div class="gh-scan"></div><div class="gh-vig"></div>`;
  (stage.querySelector(".gh-tl") as HTMLElement).textContent = text.title;
  (stage.querySelector(".gh-tr span:last-child") as HTMLElement).textContent = text.live;
  const coords = stage.querySelector(".gh-bl") as HTMLElement;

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

  const fit = () => {
    stage.style.transform = `scale(${host.clientWidth / W})`;
  };
  const ro = new ResizeObserver(fit);
  ro.observe(host);
  fit();

  /* ---------- scene ---------- */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(opts.bg);
  const camera = new THREE.PerspectiveCamera(32, W / H, 1, 3000);
  camera.position.set(0, 300, 500);
  camera.lookAt(0, 34, 0);
  const rig = new THREE.Group();
  scene.add(rig);

  const mats: GlowMat[] = [];
  const base = new Map<GlowMat, number>();
  function lineMat(opacity: number, dashed = false): GlowMat {
    const common = {
      color: HOLO,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    };
    const m = dashed
      ? new THREE.LineDashedMaterial({ ...common, dashSize: 3, gapSize: 4 })
      : new THREE.LineBasicMaterial(common);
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
      parent = rig as THREE.Object3D,
    }: { delay?: number; dur?: number; segments?: boolean; parent?: THREE.Object3D } = {},
  ) {
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const obj = segments ? new THREE.LineSegments(geo, mat) : new THREE.Line(geo, mat);
    if (mat instanceof THREE.LineDashedMaterial) obj.computeLineDistances();
    parent.add(obj);
    draws.push({ obj, n: points.length, delay, dur });
    return obj;
  }
  const group = () => {
    const g = new THREE.Group();
    rig.add(g);
    return g;
  };

  // projector base: rings, ticks, turning arc segments
  addLine(circle(R + 34, 0), lineMat(0.7), { delay: 0, dur: 1 });
  addLine(circle(R + 30, 0), lineMat(0.25), { delay: 0.1, dur: 1 });
  const ticks: THREE.Vector3[] = [];
  for (let k = 0; k < 90; k++) {
    const a = (k / 90) * Math.PI * 2;
    const r0 = R + 38;
    const r1 = r0 + (k % 9 === 0 ? 9 : 3.5);
    ticks.push(
      new THREE.Vector3(Math.cos(a) * r0, 0, Math.sin(a) * r0),
      new THREE.Vector3(Math.cos(a) * r1, 0, Math.sin(a) * r1),
    );
  }
  const tickRing = group();
  addLine(ticks, lineMat(0.55), { delay: 0.2, dur: 1, segments: true, parent: tickRing });
  const arcs = group();
  for (let k = 0; k < 3; k++)
    addLine(circle(R + 20, 0.5, 40, (k * Math.PI * 2) / 3, 1.3), lineMat(0.9), {
      delay: 0.35,
      dur: 0.7,
      parent: arcs,
    });
  const arcs2 = group();
  for (let k = 0; k < 6; k++)
    addLine(circle(R + 46, 0, 12, (k * Math.PI) / 3, 0.32), lineMat(0.6), {
      delay: 0.45,
      dur: 0.6,
      parent: arcs2,
    });

  // radar grid
  for (const f of [0.25, 0.5, 0.75, 1])
    addLine(
      [0, 1, 2, 3, 4, 0].map((i) =>
        dirOf(i)
          .multiplyScalar(R * f)
          .setY(0.3),
      ),
      lineMat(f === 1 ? 0.55 : 0.22, f !== 1),
      { delay: 0.5 + f * 0.3, dur: 0.6 },
    );
  for (let i = 0; i < 5; i++)
    addLine([new THREE.Vector3(0, 0.3, 0), dirOf(i).multiplyScalar(R).setY(0.3)], lineMat(0.25), {
      delay: 0.7,
      dur: 0.5,
    });

  // layers that fade in: dot lattice, sweep, fill, walls
  const fades: { m: GlowMat; base: number }[] = [];
  const glow = () => ({
    color: HOLO,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dots: number[] = [];
  for (let x = -R - 30; x <= R + 30; x += 11)
    for (let z = -R - 30; z <= R + 30; z += 11) if (Math.hypot(x, z) < R + 28) dots.push(x, 0, z);
  const dotMat = new THREE.PointsMaterial({ ...glow(), size: 1.3 });
  mats.push(dotMat);
  fades.push({ m: dotMat, base: 0.22 });
  rig.add(
    new THREE.Points(
      new THREE.BufferGeometry().setAttribute(
        "position",
        new THREE.Float32BufferAttribute(dots, 3),
      ),
      dotMat,
    ),
  );

  const sweepTex = texture((g) => {
    g.translate(128, 128);
    const cg = g.createConicGradient(0, 0, 0);
    cg.addColorStop(0, "rgba(255,255,255,.55)");
    cg.addColorStop(0.09, "rgba(255,255,255,.08)");
    cg.addColorStop(0.16, "rgba(255,255,255,0)");
    cg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = cg;
    g.beginPath();
    g.arc(0, 0, 128, 0, Math.PI * 2);
    g.fill();
  });
  const sweepMat = new THREE.MeshBasicMaterial({
    ...glow(),
    map: sweepTex,
    side: THREE.DoubleSide,
  });
  mats.push(sweepMat);
  fades.push({ m: sweepMat, base: 0.32 });
  const sweep = new THREE.Mesh(
    new THREE.PlaneGeometry(2 * (R + 30), 2 * (R + 30)).rotateX(-Math.PI / 2),
    sweepMat,
  );
  sweep.position.y = 0.6;
  rig.add(sweep);

  // projector beam and floating crown
  addLine([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 92, 0)], lineMat(0.5, true), {
    delay: 0.6,
    dur: 0.6,
  });
  const crown = group();
  crown.position.y = 92;
  addLine(circle(22, 0, 64), lineMat(0.8), { delay: 0.9, dur: 0.6, parent: crown });
  const crownTicks: THREE.Vector3[] = [];
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const r1 = k % 6 ? 27 : 31;
    crownTicks.push(
      new THREE.Vector3(Math.cos(a) * 25, 0, Math.sin(a) * 25),
      new THREE.Vector3(Math.cos(a) * r1, 0, Math.sin(a) * r1),
    );
  }
  addLine(crownTicks, lineMat(0.6), { delay: 1, dur: 0.5, segments: true, parent: crown });
  const crown2 = group();
  crown2.position.y = 96;
  for (let k = 0; k < 4; k++)
    addLine(circle(13, 0, 16, (k * Math.PI) / 2, 1), lineMat(0.9), {
      delay: 1.1,
      dur: 0.4,
      parent: crown2,
    });

  /* ---------- data shape ---------- */
  let stats = initial;
  let scale = initialScale;
  const vals = stats.map((s) => s.level);
  const radiusFor = (v: number) => R * (0.12 + 0.88 * Math.min(1, v / scale));
  const vert = (i: number) => dirOf(i).multiplyScalar(radiusFor(vals[i])).setY(SH);
  const buf = (n: number) =>
    new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(n), 3),
    );
  const setPos = (geo: THREE.BufferGeometry, values: number[]) => {
    const attr = geo.attributes.position as THREE.BufferAttribute;
    (attr.array as Float32Array).set(values);
    attr.needsUpdate = true;
  };

  const outlineMat = lineMat(1);
  const outline = new THREE.Line(buf(18), outlineMat);
  const outlineLow = new THREE.Line(buf(18), lineMat(0.35));
  const fillMat = new THREE.MeshBasicMaterial({ ...glow(), side: THREE.DoubleSide });
  const wallMat = fillMat.clone();
  mats.push(fillMat, wallMat);
  fades.push({ m: fillMat, base: 0.05 }, { m: wallMat, base: 0.03 });
  const fill = new THREE.Mesh(new THREE.BufferGeometry(), fillMat);
  const walls = new THREE.Mesh(new THREE.BufferGeometry(), wallMat);
  rig.add(outline, outlineLow, fill, walls);

  const glowTex = texture((g) => {
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.15, "rgba(255,255,255,.8)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  });

  let hovered: number | null = null;
  let pinned: number | null = null;
  const nodes = stats.map((s, i) => {
    const col = new THREE.Color(s.color);
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ ...glow(), map: glowTex, color: col }));
    dot.userData.i = i;
    const lock = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(circle(1, 0, 48)),
      new THREE.LineBasicMaterial({ ...glow(), color: col }),
    );
    const drop = new THREE.Line(buf(6), lineMat(0.45, true));
    const leadMat = lineMat(0.5);
    const lead = new THREE.Line(buf(9), leadMat);
    rig.add(dot, lock, drop, lead);

    const el = document.createElement("button");
    el.type = "button";
    el.className = "gh-ro";
    el.innerHTML = `<span class="gh-lock"></span><span class="gh-box"><span class="gh-hd"><span class="gh-k"></span><span class="gh-lv"></span></span><span class="gh-bar"><i></i></span><span class="gh-sub"></span></span>`;
    const label = new CSS2DObject(el);
    rig.add(label);
    el.addEventListener("pointerenter", () => setHover(i));
    el.addEventListener("pointerleave", () => setHover(pinned));
    el.addEventListener("focus", () => setHover(i));
    el.addEventListener("blur", () => setHover(pinned));
    el.addEventListener("click", () => {
      pinned = pinned === i ? null : i;
      setHover(pinned ?? i);
    });
    return { dot, lock, drop, lead, leadMat, el, label, hover: 0, pulse: 0, typed: false };
  });

  function fillReadout(i: number, typed = 1) {
    const n = nodes[i];
    const s = stats[i];
    const lv = String(s.level).padStart(2, "0");
    const sub = hovered === i ? s.detail : s.sub;
    n.el.setAttribute("aria-label", s.aria);
    const k = n.el.querySelector(".gh-k") as HTMLElement;
    k.textContent = s.short;
    k.style.color = s.color;
    (n.el.querySelector(".gh-lv") as HTMLElement).textContent =
      typed < 1 ? lv.slice(0, Math.ceil(lv.length * typed)) : lv;
    (n.el.querySelector(".gh-sub") as HTMLElement).textContent = sub.slice(
      0,
      Math.ceil(sub.length * typed),
    );
    const bar = n.el.querySelector(".gh-bar i") as HTMLElement;
    bar.style.width = `${s.pct * typed}%`;
    bar.style.background = s.color;
    bar.style.boxShadow = `0 0 6px ${s.color}`;
  }

  const core = document.createElement("div");
  core.className = "gh-core";
  core.innerHTML = `<small></small><b></b>`;
  const powerEl = core.querySelector("small") as HTMLElement;
  powerEl.textContent = text.power;
  const powerNum = core.querySelector("b") as HTMLElement;
  const coreObj = new CSS2DObject(core);
  coreObj.position.set(0, 150, 0);
  rig.add(coreObj);

  function shapeUpdate() {
    const v = [0, 1, 2, 3, 4, 0].map(vert);
    setPos(
      outline.geometry,
      v.flatMap((p) => [p.x, p.y, p.z]),
    );
    setPos(
      outlineLow.geometry,
      v.flatMap((p) => [p.x, 0.4, p.z]),
    );
    const fp: number[] = [];
    const wp: number[] = [];
    for (let i = 0; i < 5; i++) {
      const a = vert(i);
      const b = vert((i + 1) % 5);
      fp.push(0, SH, 0, a.x, SH, a.z, b.x, SH, b.z);
      wp.push(a.x, 0, a.z, b.x, 0, b.z, b.x, SH, b.z, a.x, 0, a.z, b.x, SH, b.z, a.x, SH, a.z);
    }
    fill.geometry.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3));
    walls.geometry.setAttribute("position", new THREE.Float32BufferAttribute(wp, 3));
    nodes.forEach((n, i) => {
      const p = vert(i);
      setPos(n.drop.geometry, [p.x, SH, p.z, p.x, 0, p.z]);
      n.drop.computeLineDistances();
      const d = dirOf(i);
      const anchor = d
        .clone()
        .multiplyScalar(Math.abs(d.x) > 0.5 ? R + 52 : R + 64)
        .setY(SH + 16);
      const mid = d
        .clone()
        .multiplyScalar(R + 30)
        .setY(SH + 16);
      setPos(n.lead.geometry, [p.x, p.y, p.z, mid.x, mid.y, mid.z, anchor.x, anchor.y, anchor.z]);
      n.label.position.copy(anchor);
    });
    powerNum.textContent = String(stats.reduce((sum, s) => sum + s.level, 0)).padStart(2, "0");
  }

  /* ---------- effects ---------- */
  const waves: { m: THREE.Line; t: number }[] = [];
  const pops: { o: CSS2DObject; d: HTMLElement; t: number }[] = [];
  const anims: { i: number; from: number; to: number; t: number }[] = [];
  function wave(i: number) {
    const m = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(circle(1, 0, 64)),
      new THREE.LineBasicMaterial({
        ...glow(),
        opacity: 1,
        color: new THREE.Color(stats[i].color),
      }),
    );
    m.position.copy(vert(i)).setY(0.8);
    rig.add(m);
    waves.push({ m, t: 0 });
  }
  function pop(i: number, label: string) {
    const d = document.createElement("div");
    d.className = "gh-pop";
    d.textContent = label;
    const o = new CSS2DObject(d);
    o.position.copy(vert(i)).add(new THREE.Vector3(0, 16, 0));
    rig.add(o);
    pops.push({ o, d, t: 0 });
  }
  function glitch(i: number) {
    const el = nodes[i].el;
    el.classList.remove("glitch");
    void el.offsetWidth;
    el.classList.add("glitch");
  }

  function setHover(i: number | null) {
    const prev = hovered;
    hovered = i;
    nodes.forEach((n, k) => n.el.classList.toggle("on", k === i));
    if (prev !== null && nodes[prev].typed) fillReadout(prev);
    if (i !== null && nodes[i].typed) fillReadout(i);
    kick();
  }

  /* ---------- bloom ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.75, 0.35, 0.12));
  composer.addPass(new OutputPass());

  /* ---------- turning by drag, hover by raycast ---------- */
  const clock = new THREE.Clock();
  let yaw = 0;
  let vel = 0;
  let held = false;
  let lastX = 0;
  let lastDrag = -1e9;
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const onReadout = (e: Event) => !!(e.target as HTMLElement).closest(".gh-ro");
  const onDown = (e: PointerEvent) => {
    if (onReadout(e)) return;
    held = true;
    vel = 0;
    lastX = e.clientX;
    stage.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (held) {
      const dx = (e.clientX - lastX) / (host.clientWidth / W || 1);
      lastX = e.clientX;
      yaw += dx * 0.008;
      vel = dx * 0.008 * 60;
      lastDrag = clock.elapsedTime;
      kick();
      return;
    }
    if (onReadout(e) || e.pointerType !== "mouse") return;
    const b = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(nodes.map((n) => n.dot))[0];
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
  let lastCoord = -1;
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
    const t = clock.elapsedTime;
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
    for (const f of fades) f.m.opacity = f.base * fade * flicker;

    const grow = clamp01((boot - 1.0) / 1.0);
    let dirty = grow < 1;
    for (const an of anims) {
      an.t = Math.min(1, an.t + dt / 0.9);
      vals[an.i] = an.from + (an.to - an.from) * easeOutBack(an.t);
      dirty = true;
    }
    for (let k = anims.length - 1; k >= 0; k--)
      if (anims[k].t >= 1) {
        vals[anims[k].i] = anims[k].to;
        anims.splice(k, 1);
      }
    if (dirty) shapeUpdate();
    const gs = easeOutBack(grow);
    for (const o of [outline, fill, walls, outlineLow]) o.scale.set(gs, 1, gs);
    outlineMat.opacity = grow > 0 ? flicker : 0;

    nodes.forEach((n, i) => {
      const typed = clamp01((boot - 1.6 - i * 0.12) / 0.5);
      n.el.style.opacity = typed > 0 ? "1" : "0";
      if (typed > 0 && typed < 1) fillReadout(i, typed);
      if (typed >= 1 && !n.typed) {
        n.typed = true;
        fillReadout(i);
      }
      n.pulse = Math.max(0, n.pulse - dt * 1.3);
      n.hover += ((hovered === i ? 1 : 0) - n.hover) * (reduced ? 1 : Math.min(1, dt * 12));
      const p = vert(i).multiply(new THREE.Vector3(gs, 1, gs));
      n.dot.position.copy(p);
      n.dot.scale.setScalar(
        10 + n.hover * 8 + n.pulse * 18 + (reduced ? 0 : Math.sin(t * 3 + i) * 1.5),
      );
      n.dot.material.opacity = grow;
      n.lock.position.copy(p).setY(0.8);
      n.lock.scale.setScalar(7 + (1 - n.hover) * 14);
      (n.lock.material as THREE.LineBasicMaterial).opacity = n.hover * 0.9;
      n.leadMat.opacity = (0.35 + n.hover * 0.6) * fade;
    });
    core.style.opacity = boot > 1.4 ? "1" : "0";

    if (!reduced) {
      if (!held) {
        if (Math.abs(vel) > 0.01) {
          yaw += vel * dt;
          vel *= Math.pow(0.04, dt);
        } else if (hovered === null && t - lastDrag > 3) {
          yaw += dt * 0.06;
        }
      }
      tickRing.rotation.y = t * 0.05;
      arcs.rotation.y = -t * 0.35;
      arcs2.rotation.y = t * 0.12;
      crown.rotation.y = t * 0.6;
      crown2.rotation.y = -t * 1.1;
      sweep.rotation.y = -t * 1.2;
    }
    rig.rotation.y = yaw;

    for (let k = waves.length - 1; k >= 0; k--) {
      const w = waves[k];
      w.t += dt;
      w.m.scale.setScalar(2 + w.t * 60);
      (w.m.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - w.t);
      if (w.t >= 1) {
        rig.remove(w.m);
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
        rig.remove(p.o);
        p.d.remove();
        pops.splice(k, 1);
      }
    }
    const c = Math.floor(t * 8);
    if (!reduced && c !== lastCoord) {
      lastCoord = c;
      const hex = ((Math.random() * 0xffff) | 0).toString(16).padStart(4, "0").toUpperCase();
      coords.textContent = `SYS 0x${hex} · ${(((yaw % 6.283) + 6.283) % 6.283).toFixed(2)}`;
    }

    composer.render();
    labels.render(scene, camera);

    const busy = anims.length > 0 || waves.length > 0 || pops.length > 0 || Math.abs(vel) > 0.01;
    if (visible && (!reduced || busy)) kick();
  }

  shapeUpdate();
  kick();

  return {
    update(next, nextScale, changes) {
      stats = next;
      scale = nextScale;
      next.forEach((s, i) => {
        if (reduced) vals[i] = s.level;
        else if (vals[i] !== s.level) anims.push({ i, from: vals[i], to: s.level, t: 0 });
      });
      for (const ch of changes) {
        nodes[ch.index].pulse = ch.kind === "level" ? 1 : 0.5;
        if (reduced) continue;
        glitch(ch.index);
        if (ch.kind === "level") {
          wave(ch.index);
          pop(ch.index, text.levelUp);
        } else pop(ch.index, "+XP");
      }
      shapeUpdate();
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
      sweepTex.dispose();
      composer.dispose();
      renderer.dispose();
      stage.remove();
      style.remove();
    },
  };
}
