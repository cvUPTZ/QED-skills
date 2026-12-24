import React, { useEffect, useRef } from 'react';
import {
  DOMAIN_META,
  NODE_BY_ID,
  OrbitalLayout,
  PREREQS_MAP,
  SKILL_NODES,
  UNLOCKS_MAP,
} from '../lib/curriculum';
import { HalmosMascotSvg } from './HalmosMascot';

const SVG_NS = 'http://www.w3.org/2000/svg';
const STAMP_RED = '#B83B28';

type HalmosPoseKey = 'hello' | 'think' | 'solve' | 'eureka' | 'party' | 'proved';

// Exact expressions matched 1:1 with the Cahier Halmos engine: [mouthPath, browL, browR, openEyes, ticker]
const POSES: Record<HalmosPoseKey, [string, string, string, boolean, string]> = {
  hello: ['M84 128 Q100 140 116 128', 'M62 70 Q77 64 90 70', 'M110 70 Q123 64 138 70', true, 'QED'],
  think: ['M90 131 Q100 128 110 132', 'M63 72 Q77 64 91 71', 'M110 66 Q123 60 137 68', true, '؟'],
  solve: ['M88 130 L112 129', 'M63 70 Q77 68 91 72', 'M109 72 Q123 68 137 70', true, ''],
  eureka: ['M86 126 Q100 143 114 126', 'M62 64 Q77 56 91 64', 'M109 64 Q123 56 138 64', true, '!'],
  party: ['M80 124 Q100 146 120 124', 'M62 66 Q77 58 91 66', 'M109 66 Q123 58 138 66', false, '∎'],
  proved: ['M85 128 Q100 138 115 128', 'M63 68 Q77 64 91 68', 'M109 68 Q123 64 137 68', false, '∎'],
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const smooth = (u: number) => u * u * (3 - 2 * u);
const easeOutCubic = (u: number) => 1 - Math.pow(1 - u, 3);

export type HalmosSpeedMode = 'calm' | 'normal' | 'fast';

const SPEED_MULT: Record<HalmosSpeedMode, number> = {
  calm: 1.45,
  normal: 1.0,
  fast: 0.58,
};

export interface HalmosLiveStatus {
  currentSkillId: string;
  seenCount: number;
  caption: string;
}

export interface HalmosStampTrigger {
  skillId: string;
  nonce: number;
  celebrate?: boolean;
}

interface HalmosSvgLayerProps {
  layout: OrbitalLayout;
  cameraScale: number;
  selectedId: string | null;
  hoveredId: string | null;
  visibleNodeIds: Set<string>;
  exploring: boolean;
  speedMode: HalmosSpeedMode;
  camFollow: boolean;
  resetNonce: number;
  pausedByUserCamUntilRef: React.MutableRefObject<number>;
  pointerWorldRef: React.MutableRefObject<{ x: number; y: number } | null>;
  stampTrigger: HalmosStampTrigger | null;
  stampedSkillIds: Set<string>;
  effectiveMastery: Map<string, number>;
  showMasteryOverlay: boolean;
  onFollowCamera: (worldX: number, worldY: number, minScale?: number) => void;
  onStatusChange: (status: HalmosLiveStatus) => void;
  onClickHalmos: (currentSkillId: string) => void;
}

interface AnimTask {
  step: (now: number) => void;
  cancel: () => void;
}

/**
 * 60fps imperative SVG layer inside RadialAtlasCanvas.
 * Drives the Wooden QED Rubber-Stamp Halmos companion directly via requestAnimationFrame:
 * - Eye gaze tracking toward hovered skills, live cursor, or walking destination
 * - Natural randomized blinking + breathing bob + walk-cycle alternating legs & shoes
 * - Smooth curved hop between skills with velocity lean and landing squash-and-stretch
 * - Physical right-arm rubber-stamp press onto skill nodes with expanding ink ripple & celebration
 * - Autonomous graph exploration with magnifying-glass inspection, fading ink footprints,
 *   dashed visited rings, persistent crimson walked route, and smooth follow-camera.
 */
export const HalmosSvgLayer: React.FC<HalmosSvgLayerProps> = ({
  layout,
  cameraScale,
  selectedId,
  hoveredId,
  visibleNodeIds,
  exploring,
  speedMode,
  camFollow,
  resetNonce,
  pausedByUserCamUntilRef,
  pointerWorldRef,
  stampTrigger,
  stampedSkillIds,
  effectiveMastery,
  showMasteryOverlay,
  onFollowCamera,
  onStatusChange,
  onClickHalmos,
}) => {
  const seenLayerRef = useRef<SVGGElement | null>(null);
  const routeLayerRef = useRef<SVGGElement | null>(null);
  const trailLayerRef = useRef<SVGGElement | null>(null);
  const printsLayerRef = useRef<SVGGElement | null>(null);
  const rippleLayerRef = useRef<SVGGElement | null>(null);
  const measureLayerRef = useRef<SVGGElement | null>(null);

  const charRef = useRef<SVGGElement | null>(null);
  const moRef = useRef<SVGPathElement | null>(null);
  const b1Ref = useRef<SVGPathElement | null>(null);
  const b2Ref = useRef<SVGPathElement | null>(null);
  const p1Ref = useRef<SVGEllipseElement | null>(null);
  const p2Ref = useRef<SVGEllipseElement | null>(null);
  const hyRef = useRef<SVGPathElement | null>(null);
  const tkRef = useRef<SVGTextElement | null>(null);
  const hlRef = useRef<SVGCircleElement | null>(null);
  const hrRef = useRef<SVGGElement | null>(null);
  const armlRef = useRef<SVGPathElement | null>(null);
  const arml2Ref = useRef<SVGPathElement | null>(null);
  const armrRef = useRef<SVGPathElement | null>(null);
  const armr2Ref = useRef<SVGPathElement | null>(null);
  const magRef = useRef<SVGGElement | null>(null);
  const l1Ref = useRef<SVGLineElement | null>(null);
  const l2Ref = useRef<SVGLineElement | null>(null);
  const f1Ref = useRef<SVGEllipseElement | null>(null);
  const f2Ref = useRef<SVGEllipseElement | null>(null);
  const capGroupRef = useRef<SVGGElement | null>(null);
  const capBgRef = useRef<SVGRectElement | null>(null);
  const capTextRef = useRef<SVGTextElement | null>(null);

  // Latest props mirror for zero-stale rAF & async walker loops
  const propsRef = useRef({
    layout,
    cameraScale,
    selectedId,
    hoveredId,
    visibleNodeIds,
    exploring,
    speedMode,
    camFollow,
    stampedSkillIds,
    effectiveMastery,
    showMasteryOverlay,
    onFollowCamera,
    onStatusChange,
    onClickHalmos,
  });
  propsRef.current = {
    layout,
    cameraScale,
    selectedId,
    hoveredId,
    visibleNodeIds,
    exploring,
    speedMode,
    camFollow,
    stampedSkillIds,
    effectiveMastery,
    showMasteryOverlay,
    onFollowCamera,
    onStatusChange,
    onClickHalmos,
  };

  // Persistent mutable engine state across re-renders
  const engineRef = useRef<{
    initialized: boolean;
    cur: string;
    ax: number;
    ay: number;
    uv: [number, number];
    pose: HalmosPoseKey | null;
    tkOv: string | null;
    rch: number;
    rchTo: { x: number; y: number } | null;
    lean: number;
    sq: number;
    gz: [number, number];
    lastAx: number;
    lastAy: number;
    blink: number;
    nextBlink: number;
    tk: number;
    moving: boolean;
    free: boolean;
    busy: boolean;
    dest: string | null;
    lastSelectedId: string | null;
    capText: string;
    capUntil: number;
    capScript: boolean;
    tasks: Set<AnimTask>;
    seen: Set<string>;
    routeSet: Set<string>;
    exHist: string[];
    curLeg: [SVGLineElement, SVGLineElement] | null;
    exTok: number;
    lookAt: { x: number; y: number } | null;
    stride: number;
    strideS: number;
    tilt: number;
    magT: number;
    magS: number;
    printT: number;
    lastPoseKey: string;
    lastStampNonce: number;
    lastResetNonce: number;
    goFn?: (
      id: string,
      opts?: { straight?: boolean; walk?: boolean; trail?: boolean; pose?: HalmosPoseKey; spd?: number }
    ) => Promise<boolean>;
    stampFn?: (id: string, celebrate?: boolean) => Promise<void>;
    reactClickFn?: () => void;
    resetExploreFn?: () => void;
  }>({
    initialized: false,
    cur: '1AP-001',
    ax: 0,
    ay: -110,
    uv: [0, -1],
    pose: 'hello',
    tkOv: null,
    rch: 0,
    rchTo: null,
    lean: 0,
    sq: 0,
    gz: [0, 0],
    lastAx: 0,
    lastAy: -110,
    blink: 0,
    nextBlink: 2.4,
    tk: 0,
    moving: false,
    free: false,
    busy: false,
    dest: null,
    lastSelectedId: null,
    capText: '',
    capUntil: 0,
    capScript: false,
    tasks: new Set(),
    seen: new Set(),
    routeSet: new Set(),
    exHist: [],
    curLeg: null,
    exTok: 0,
    lookAt: null,
    stride: 0,
    strideS: 0,
    tilt: 0,
    magT: 0,
    magS: 0,
    printT: 0,
    lastPoseKey: '',
    lastStampNonce: -1,
    lastResetNonce: 0,
  });

  // Main imperative 60fps animation engine
  useEffect(() => {
    const st = engineRef.current;

    const getPos = (id: string) => propsRef.current.layout.byId.get(id);
    const uvOf = (id: string): [number, number] => {
      const p = getPos(id);
      if (!p) return [0, -1];
      const len = Math.hypot(p.x, p.y) || 1;
      return [p.x / len, p.y / len];
    };

    if (!st.initialized) {
      const startId = getPos('1AP-001') ? '1AP-001' : SKILL_NODES[0]?.id ?? '1AP-001';
      const p = getPos(startId);
      st.cur = startId;
      st.ax = p ? p.x : 0;
      st.ay = p ? p.y : -110;
      st.lastAx = st.ax;
      st.lastAy = st.ay;
      st.uv = uvOf(startId);
      st.initialized = true;
    }

    const emitStatus = (caption?: string) => {
      propsRef.current.onStatusChange({
        currentSkillId: st.cur,
        seenCount: st.seen.size,
        caption: caption ?? st.capText,
      });
    };

    const say = (text: string, ms: number, script = false) => {
      st.capText = text;
      st.capScript = script;
      st.capUntil = ms > 0 ? performance.now() + ms : 0;
      emitStatus(text);
    };

    const spawnRipple = (x: number, y: number, color = STAMP_RED) => {
      const host = rippleLayerRef.current;
      if (!host) return;
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', x.toFixed(1));
      c.setAttribute('cy', y.toFixed(1));
      c.setAttribute('r', '10');
      c.setAttribute('fill', 'none');
      c.setAttribute('stroke', color);
      c.setAttribute('stroke-width', '2.5');
      c.setAttribute('opacity', '0.9');
      host.appendChild(c);

      const t0 = performance.now();
      const dur = 680;
      const task: AnimTask = {
        step(now) {
          const u = Math.min(1, (now - t0) / dur);
          const e = easeOutCubic(u);
          c.setAttribute('r', (10 + e * 30).toFixed(1));
          c.setAttribute('opacity', ((1 - u) * 0.85).toFixed(2));
          if (u >= 1) {
            c.remove();
            st.tasks.delete(task);
          }
        },
        cancel() {
          c.remove();
          st.tasks.delete(task);
        },
      };
      st.tasks.add(task);
    };

    const anim = (ms: number, fn: (u: number) => void, ease = smooth): Promise<boolean> =>
      new Promise((res) => {
        if (ms <= 0) {
          fn(1);
          res(true);
          return;
        }
        const t0 = performance.now();
        const task: AnimTask = {
          step(now) {
            const u = Math.min(1, (now - t0) / ms);
            fn(ease(u));
            if (u >= 1) {
              st.tasks.delete(task);
              res(true);
            }
          },
          cancel() {
            st.tasks.delete(task);
            res(false);
          },
        };
        st.tasks.add(task);
      });

    const cancelTasks = () => {
      if (st.moving) st.free = true;
      [...st.tasks].forEach((t) => t.cancel());
      st.moving = false;
    };

    const mkPath = (d: string, host: SVGGElement) => {
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      host.appendChild(p);
      return p;
    };

    const hopSeg = (x0: number, y0: number, x1: number, y1: number) => {
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const perp = dx >= 0 ? [dy, -dx] : [-dy, dx];
      return `M${x0.toFixed(1)},${y0.toFixed(1)} Q${(mx + perp[0] * 0.16).toFixed(1)},${(my + perp[1] * 0.16).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
    };

    const travel = async (
      pathD: string,
      targetId: string,
      ms: number,
      withTrail: boolean,
      linear: boolean
    ): Promise<boolean> => {
      const measureHost = measureLayerRef.current;
      if (!measureHost) return false;
      const m = mkPath(pathD, measureHost);
      const total = m.getTotalLength() || 1;
      let tPath: SVGPathElement | null = null;
      if (withTrail && trailLayerRef.current) {
        tPath = mkPath(pathD, trailLayerRef.current);
        tPath.setAttribute('stroke', STAMP_RED);
        tPath.setAttribute('stroke-width', '2.6');
        tPath.setAttribute('stroke-linecap', 'round');
        tPath.setAttribute('stroke-dasharray', `0 ${total + 2}`);
      }
      const uvA: [number, number] = [st.uv[0], st.uv[1]];
      const uvB = uvOf(targetId);

      const ok = await anim(
        ms,
        (u) => {
          const loc = clamp(u * total, 0, total);
          const pt = m.getPointAtLength(loc);
          st.ax = pt.x;
          st.ay = pt.y;
          st.uv = [lerp(uvA[0], uvB[0], u), lerp(uvA[1], uvB[1], u)];
          if (tPath) {
            tPath.setAttribute('stroke-dasharray', `${(total * u).toFixed(1)} ${(total + 2).toFixed(1)}`);
          }
        },
        linear ? (u) => u : smooth
      );

      m.remove();
      if (!ok && tPath) tPath.remove();
      return ok;
    };

    const go = async (
      id: string,
      opts: { straight?: boolean; walk?: boolean; trail?: boolean; pose?: HalmosPoseKey; spd?: number } = {}
    ): Promise<boolean> => {
      const target = getPos(id);
      if (!target) return false;
      if (!st.free && st.cur === id && !st.moving) return true;
      cancelTasks();
      const my = ++st.tk;
      st.moving = true;
      st.dest = id;

      const pathD = opts.straight
        ? `M${st.ax.toFixed(1)},${st.ay.toFixed(1)} L${target.x.toFixed(1)},${target.y.toFixed(1)}`
        : hopSeg(st.ax, st.ay, target.x, target.y);

      st.pose = opts.pose ?? (opts.walk ? 'solve' : 'think');
      st.tkOv = opts.walk && propsRef.current.stampedSkillIds.size > 0
        ? String(propsRef.current.stampedSkillIds.size)
        : null;

      const dist = Math.hypot(target.x - st.ax, target.y - st.ay);
      const ms = opts.straight
        ? clamp((dist * 11 + 420) * (opts.spd ?? 1), 460, 3900)
        : clamp(dist * 0.72 + 190, 260, 620);

      const ok = await travel(pathD, id, ms, Boolean(opts.trail), Boolean(opts.straight));
      if (my !== st.tk || !ok) return false;

      st.cur = id;
      st.free = false;
      st.moving = false;
      st.ax = target.x;
      st.ay = target.y;
      st.uv = uvOf(id);

      // Landing bounce squash-and-stretch on hop
      if (!opts.straight) {
        void anim(300, (u) => {
          st.sq = Math.sin(Math.PI * u) * (1 - u * 0.4);
        });
      }
      if (!st.busy) {
        st.pose = null;
        st.tkOv = null;
      }
      emitStatus();
      return true;
    };

    const stampNode = async (id: string, celebrate = false) => {
      const target = getPos(id);
      if (!target) return;
      st.busy = true;
      const ok = await go(id, { pose: 'solve' });
      if (!ok) {
        st.busy = false;
        return;
      }
      const my = st.tk;
      st.pose = 'solve';
      st.rchTo = { x: target.x, y: target.y };

      if (!(await anim(130, (u) => { st.rch = u; }))) {
        st.busy = false;
        return;
      }
      if (st.tk !== my) {
        st.busy = false;
        return;
      }

      spawnRipple(target.x, target.y, STAMP_RED);
      st.pose = 'eureka';
      st.tkOv = '∎';
      void anim(190, (u) => {
        st.sq = -0.52 * Math.sin(Math.PI * u);
      });
      await anim(210, () => {});
      if (st.tk !== my) {
        st.busy = false;
        return;
      }
      await anim(120, (u) => {
        st.rch = 1 - u;
      });
      st.rchTo = null;
      st.rch = 0;
      st.busy = false;

      if (celebrate) {
        st.pose = 'party';
        st.tkOv = '∎';
        say('وهو المطلوب إثباته ∎', 2600, true);
        window.setTimeout(() => {
          if (st.tk === my) {
            st.pose = 'proved';
            st.tkOv = null;
          }
        }, 1700);
        window.setTimeout(() => {
          if (st.tk === my) st.pose = null;
        }, 3200);
      } else {
        st.pose = 'proved';
        st.tkOv = null;
        const nm = NODE_BY_ID.get(id)?.name ?? id;
        say(`خُتمت المهارة: ${nm.slice(0, 26)}`, 2000);
        window.setTimeout(() => {
          if (st.tk === my) st.pose = null;
        }, 1600);
      }
    };

    const reactClick = () => {
      const my = st.tk;
      const p = getPos(st.cur);
      if (p) spawnRipple(p.x, p.y, '#25788C');
      st.pose = 'eureka';
      st.tkOv = 'QED';
      void anim(280, (u) => {
        st.sq = -0.45 * Math.sin(Math.PI * u);
      });
      const node = NODE_BY_ID.get(st.cur);
      if (node) {
        say(`${node.g} · ${node.name.slice(0, 28)}`, 2200);
      }
      window.setTimeout(() => {
        if (st.tk === my && !st.busy && !st.moving) {
          st.pose = null;
          st.tkOv = null;
        }
      }, 1100);
    };

    const resetExplore = () => {
      st.seen.clear();
      st.routeSet.clear();
      st.exHist.length = 0;
      st.curLeg = null;
      if (seenLayerRef.current) seenLayerRef.current.innerHTML = '';
      if (routeLayerRef.current) routeLayerRef.current.innerHTML = '';
      if (trailLayerRef.current) trailLayerRef.current.innerHTML = '';
      if (printsLayerRef.current) printsLayerRef.current.innerHTML = '';
      emitStatus('تم مسح محطات الجولة');
    };

    st.goFn = go;
    st.stampFn = stampNode;
    st.reactClickFn = reactClick;
    st.resetExploreFn = resetExplore;

    // 60fps per-frame animation loop
    let rafId = 0;
    let lastNow = performance.now();

    const idlePoseOf = (id: string): HalmosPoseKey => {
      if (propsRef.current.stampedSkillIds.has(id)) return 'proved';
      if (propsRef.current.showMasteryOverlay) {
        const m = propsRef.current.effectiveMastery.get(id);
        if (m !== undefined) {
          if (m < 0.45) return 'think';
          if (m >= 0.85) return 'proved';
        }
      }
      return 'hello';
    };

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);

      st.tasks.forEach((task) => task.step(now));
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;

      const { selectedId: sel, hoveredId: hov, cameraScale: k, exploring: isExp, camFollow: follow } =
        propsRef.current;

      // Hop automatically whenever user selects a skill node
      if (sel !== st.lastSelectedId) {
        st.lastSelectedId = sel;
        if (sel && !st.busy && sel !== st.cur) {
          void go(sel);
        }
      }

      const t = now / 1000;
      // Adaptive scale so Halmos stays comfortably readable across zoom levels
      const s = clamp(0.28 / Math.pow(Math.max(k, 0.55), 0.58), 0.14, 0.34);

      const poseKey: HalmosPoseKey = st.pose ?? idlePoseOf(st.cur);
      const P = POSES[poseKey];
      if (poseKey !== st.lastPoseKey) {
        st.lastPoseKey = poseKey;
        moRef.current?.setAttribute('d', P[0]);
        b1Ref.current?.setAttribute('d', P[1]);
        b2Ref.current?.setAttribute('d', P[2]);
        if (hyRef.current) hyRef.current.style.display = P[3] ? 'none' : '';
        if (p1Ref.current) p1Ref.current.style.display = P[3] ? '' : 'none';
        if (p2Ref.current) p2Ref.current.style.display = P[3] ? '' : 'none';
      }
      if (tkRef.current) {
        tkRef.current.textContent = st.tkOv !== null ? st.tkOv : P[4];
      }

      // Natural blinking + walking bob
      if (t > st.nextBlink) {
        st.blink = 0.12;
        st.nextBlink = t + 2.2 + Math.random() * 3.1;
      }
      if (st.blink > 0) st.blink -= dt;

      st.strideS = lerp(st.strideS, st.stride, 0.12);
      const ph = t * 8.5;
      const bob =
        Math.sin(t * 2.4) * (st.moving ? 1.2 : 2.8) * (1 - st.strideS) -
        st.strideS * Math.abs(Math.sin(ph)) * 6;

      // Radial perch offset so Halmos stands cleanly beside/above the skill orb without covering it
      const KD = 122;
      const cx = st.ax + st.uv[0] * KD * s;
      const cy = st.ay + st.uv[1] * KD * s + bob * s;

      // Live eye gaze: hovered skill -> stamping target -> lookAt neighbor -> cursor pointer -> velocity -> current orb
      const hovPos = hov ? getPos(hov) : null;
      const ptr = pointerWorldRef.current;
      const tgt = hovPos || st.rchTo || st.lookAt || ptr || null;
      let gx = 0;
      let gy = 0;
      if (tgt) {
        gx = clamp((tgt.x - cx) / (240 * s), -1, 1) * 5.5;
        gy = clamp((tgt.y - cy) / (240 * s), -1, 1) * 4.5;
      } else if (st.moving) {
        gx = clamp((st.ax - st.lastAx) * k * 0.7, -1, 1) * 5.5;
        gy = clamp((st.ay - st.lastAy) * k * 0.7, -1, 1) * 4.5;
      } else {
        const curPos = getPos(st.cur);
        if (curPos) {
          gx = clamp((curPos.x - cx) / (240 * s), -1, 1) * 5.5;
          gy = clamp((curPos.y - cy) / (240 * s), -1, 1) * 4.5;
        }
      }
      st.gz = [lerp(st.gz[0], gx, 0.2), lerp(st.gz[1], gy, 0.2)];

      if (P[3]) {
        const ry = st.blink > 0 ? '1.1' : '6.2';
        p1Ref.current?.setAttribute('cx', (77 + st.gz[0]).toFixed(1));
        p1Ref.current?.setAttribute('cy', (95 + st.gz[1]).toFixed(1));
        p1Ref.current?.setAttribute('ry', ry);
        p2Ref.current?.setAttribute('cx', (123 + st.gz[0]).toFixed(1));
        p2Ref.current?.setAttribute('cy', (95 + st.gz[1]).toFixed(1));
        p2Ref.current?.setAttribute('ry', ry);
      }

      // Velocity lean + squash-and-stretch
      const vx = (st.ax - st.lastAx) * k;
      st.lastAx = st.ax;
      st.lastAy = st.ay;
      st.lean = lerp(st.lean, clamp(vx * 3.2, -12, 12) + st.tilt, 0.2);
      const sy = 1 - 0.16 * st.sq;
      const sx = 1 / sy;
      charRef.current?.setAttribute(
        'transform',
        `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${(st.lean + Math.sin(ph) * st.strideS * 3.5).toFixed(2)}) scale(${(s * sx).toFixed(4)} ${(s * sy).toFixed(4)}) translate(-100 -100)`
      );

      // Curved arms + magnifying glass + right-arm rubber stamp reach
      const sw = Math.cos(ph) * st.strideS;
      const hlx = 14 + Math.sin(ph) * 3 * st.strideS;
      const hly = 134 + Math.sin(t * 2.1) * 2 + sw * 6;
      const dl = `M38 112 Q18 122 ${hlx.toFixed(1)} ${hly.toFixed(1)}`;
      armlRef.current?.setAttribute('d', dl);
      arml2Ref.current?.setAttribute('d', dl);
      hlRef.current?.setAttribute('cx', hlx.toFixed(1));
      hlRef.current?.setAttribute('cy', hly.toFixed(1));

      let rx = 186 - Math.sin(ph) * 3 * st.strideS;
      let ry = 122 + Math.sin(t * 2.1 + 1) * 2.5 - sw * 6;
      st.magS = lerp(st.magS, st.magT, 0.14);
      if (st.magS > 0.02) {
        rx = lerp(rx, 150, st.magS);
        ry = lerp(ry, 122 + Math.sin(t * 3) * 2, st.magS);
      }
      magRef.current?.setAttribute('opacity', st.magS.toFixed(2));

      if (st.rchTo && st.rch > 0) {
        const dx = (st.rchTo.x - cx) / s;
        const dy = (st.rchTo.y - cy) / s;
        const ang = (-st.lean * Math.PI) / 180;
        const lx = 100 + dx * Math.cos(ang) - dy * Math.sin(ang);
        const ly = 100 + dx * Math.sin(ang) + dy * Math.cos(ang);
        const u = easeOutCubic(st.rch);
        rx = lerp(rx, lx, u);
        ry = lerp(ry, ly - 3 * Math.sin(u * Math.PI), u);
      }
      const dr = `M162 112 Q${((162 + rx) / 2).toFixed(1)} ${(Math.max(112, ry) + 18).toFixed(1)} ${rx.toFixed(1)} ${ry.toFixed(1)}`;
      armrRef.current?.setAttribute('d', dr);
      armr2Ref.current?.setAttribute('d', dr);
      hrRef.current?.setAttribute('transform', `translate(${rx.toFixed(1)} ${ry.toFixed(1)})`);

      // Alternating walk cycle legs + shoes
      const wob = st.strideS * Math.abs(Math.sin(ph)) * 6;
      const legs: Array<[SVGLineElement | null, SVGEllipseElement | null, number, number]> = [
        [l1Ref.current, f1Ref.current, 72, 0],
        [l2Ref.current, f2Ref.current, 128, Math.PI],
      ];
      for (const [lEl, fEl, bx, off] of legs) {
        const lift = Math.max(0, Math.sin(ph + off)) * 7 * st.strideS;
        const fx = bx + Math.cos(ph + off) * 5 * st.strideS;
        const fy = 196 + wob - lift;
        fEl?.setAttribute('cx', fx.toFixed(1));
        fEl?.setAttribute('cy', fy.toFixed(1));
        lEl?.setAttribute('x2', fx.toFixed(1));
        lEl?.setAttribute('y2', (fy - 3).toFixed(1));
      }

      // Fading terracotta ink footprints while walking along links
      if (st.strideS > 0.45 && st.moving && now - st.printT > 220 && printsLayerRef.current) {
        st.printT = now;
        const c = document.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', st.ax.toFixed(1));
        c.setAttribute('cy', st.ay.toFixed(1));
        c.setAttribute('r', clamp(2.6 / Math.max(k, 0.7), 1.4, 3.6).toFixed(2));
        c.setAttribute('fill', STAMP_RED);
        c.setAttribute('opacity', '0.58');
        printsLayerRef.current.appendChild(c);
        const born = now;
        const fadeTask: AnimTask = {
          step(curNow) {
            const p = Math.min(1, (curNow - born) / 4200);
            c.setAttribute('opacity', ((1 - p) * 0.58).toFixed(2));
            if (p >= 1) {
              c.remove();
              st.tasks.delete(fadeTask);
            }
          },
          cancel() {
            c.remove();
            st.tasks.delete(fadeTask);
          },
        };
        st.tasks.add(fadeTask);
        while (printsLayerRef.current.childNodes.length > 36) {
          printsLayerRef.current.firstChild?.remove();
        }
      }

      // Extend live red walked route segment behind Halmos
      if (st.curLeg && st.moving) {
        st.curLeg[0].setAttribute('x2', st.ax.toFixed(1));
        st.curLeg[0].setAttribute('y2', st.ay.toFixed(1));
        st.curLeg[1].setAttribute('x2', st.ax.toFixed(1));
        st.curLeg[1].setAttribute('y2', st.ay.toFixed(1));
      }

      // Floating Arabic speech pill above Halmos's cedar handle
      const capVisible = now < st.capUntil && Boolean(st.capText);
      if (capGroupRef.current && capTextRef.current && capBgRef.current) {
        const invScale = clamp(1 / Math.max(k, 0.75), 0.52, 1.15);
        capGroupRef.current.setAttribute(
          'transform',
          `translate(${cx.toFixed(1)} ${(cy - 134 * s).toFixed(1)}) scale(${invScale.toFixed(3)})`
        );
        capGroupRef.current.setAttribute('opacity', capVisible ? '1' : '0');
        if (capVisible) {
          if (capTextRef.current.textContent !== st.capText) {
            capTextRef.current.textContent = st.capText;
            capTextRef.current.setAttribute('font-size', st.capScript ? '13.5' : '11.5');
            const approxW = Math.max(88, st.capText.length * 6.8 + 22);
            capBgRef.current.setAttribute('x', (-approxW / 2).toFixed(1));
            capBgRef.current.setAttribute('width', approxW.toFixed(1));
          }
        }
      }

      // Smooth follow-camera during autonomous exploration (yields when user drags/zooms)
      if (isExp && follow && !sel && !st.busy && now > pausedByUserCamUntilRef.current && !document.hidden) {
        propsRef.current.onFollowCamera(cx, cy - bob * s);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      cancelTasks();
    };
  }, [pausedByUserCamUntilRef, pointerWorldRef]);

  // Trigger physical rubber-stamp animation whenever a skill is stamped or a Cahier lesson completes
  useEffect(() => {
    if (!stampTrigger) return;
    const st = engineRef.current;
    if (stampTrigger.nonce === st.lastStampNonce) return;
    st.lastStampNonce = stampTrigger.nonce;
    void st.stampFn?.(stampTrigger.skillId, stampTrigger.celebrate);
  }, [stampTrigger]);

  // Reset walked route & visited rings when requested from the Dock
  useEffect(() => {
    const st = engineRef.current;
    if (resetNonce === st.lastResetNonce) return;
    st.lastResetNonce = resetNonce;
    st.resetExploreFn?.();
  }, [resetNonce]);

  // Autonomous Frontier-Seeking Graph Exploration Loop
  useEffect(() => {
    const st = engineRef.current;
    const tok = ++st.exTok;

    if (!exploring) {
      st.lookAt = null;
      st.stride = 0;
      st.tilt = 0;
      st.magT = 0;
      if (!st.busy && !st.moving) st.pose = null;
      return;
    }

    const alive = () => propsRef.current.exploring && st.exTok === tok;
    const paused = () => st.busy || Boolean(propsRef.current.selectedId) || document.hidden;
    const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
    const isVisible = (id: string) =>
      propsRef.current.visibleNodeIds.has(id) && propsRef.current.layout.byId.has(id);

    const neighborsOf = (id: string): string[] => {
      const s = new Set<string>();
      for (const e of PREREQS_MAP.get(id) ?? []) if (e.s !== id && isVisible(e.s)) s.add(e.s);
      for (const e of UNLOCKS_MAP.get(id) ?? []) if (e.t !== id && isVisible(e.t)) s.add(e.t);
      return [...s];
    };

    const degOf = (id: string) =>
      (PREREQS_MAP.get(id)?.length ?? 0) + (UNLOCKS_MAP.get(id)?.length ?? 0);

    const markSeen = (id: string): boolean => {
      if (st.seen.has(id)) return false;
      const p = propsRef.current.layout.byId.get(id);
      if (!p) return false;
      st.seen.add(id);
      if (seenLayerRef.current) {
        const c = document.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', p.x.toFixed(1));
        c.setAttribute('cy', p.y.toFixed(1));
        c.setAttribute('r', (p.radius + 7).toFixed(1));
        c.setAttribute('fill', 'none');
        c.setAttribute('stroke', STAMP_RED);
        c.setAttribute('stroke-width', '1.6');
        c.setAttribute('stroke-opacity', '0.6');
        c.setAttribute('stroke-dasharray', '3.5 3');
        seenLayerRef.current.appendChild(c);
      }
      propsRef.current.onStatusChange({
        currentSkillId: st.cur,
        seenCount: st.seen.size,
        caption: st.capText,
      });
      return true;
    };

    const mkRouteLeg = (x0: number, y0: number): [SVGLineElement, SVGLineElement] | null => {
      const host = routeLayerRef.current;
      if (!host) return null;
      const halo = document.createElementNS(SVG_NS, 'line');
      halo.setAttribute('x1', x0.toFixed(1));
      halo.setAttribute('y1', y0.toFixed(1));
      halo.setAttribute('x2', x0.toFixed(1));
      halo.setAttribute('y2', y0.toFixed(1));
      halo.setAttribute('stroke', '#FDFBF7');
      halo.setAttribute('stroke-width', '5.5');
      halo.setAttribute('stroke-linecap', 'round');
      halo.setAttribute('opacity', '0.78');
      const ln = document.createElementNS(SVG_NS, 'line');
      ln.setAttribute('x1', x0.toFixed(1));
      ln.setAttribute('y1', y0.toFixed(1));
      ln.setAttribute('x2', x0.toFixed(1));
      ln.setAttribute('y2', y0.toFixed(1));
      ln.setAttribute('stroke', STAMP_RED);
      ln.setAttribute('stroke-width', '2.5');
      ln.setAttribute('stroke-linecap', 'round');
      host.appendChild(halo);
      host.appendChild(ln);
      return [halo, ln];
    };

    const bfsUnseen = (from: string): string[] | null => {
      const prev = new Map<string, string | null>([[from, null]]);
      const q = [from];
      while (q.length > 0) {
        const u = q.shift()!;
        if (u !== from && !st.seen.has(u)) {
          const path: string[] = [];
          let cur: string | null = u;
          while (cur && cur !== from) {
            path.unshift(cur);
            cur = prev.get(cur) ?? null;
          }
          return path;
        }
        for (const v of neighborsOf(u)) {
          if (!prev.has(v)) {
            prev.set(v, u);
            q.push(v);
          }
        }
      }
      return null;
    };

    const pickWeightedNeighbor = (at: string): string | null => {
      const nb = neighborsOf(at);
      if (!nb.length) return null;
      const recent = st.exHist.slice(-6);
      const weights = nb.map(
        (id) => (st.seen.has(id) ? 0.16 : 1) * (recent.includes(id) ? 0.3 : 1)
      );
      let r = Math.random() * weights.reduce((a, b) => a + b, 0);
      for (let i = 0; i < nb.length; i++) {
        r -= weights[i];
        if (r <= 0) return nb[i];
      }
      return nb[nb.length - 1];
    };

    const sayLocal = (text: string, ms: number, script = false) => {
      st.capText = text;
      st.capScript = script;
      st.capUntil = performance.now() + ms;
      propsRef.current.onStatusChange({
        currentSkillId: st.cur,
        seenCount: st.seen.size,
        caption: text,
      });
    };

    const lookAround = async (count: number) => {
      for (let i = 0; i < count && alive() && !paused(); i++) {
        const here = propsRef.current.layout.byId.get(st.cur);
        if (!here) break;
        const pool = neighborsOf(st.cur);
        const pickPos =
          pool.length && Math.random() < 0.85
            ? propsRef.current.layout.byId.get(pool[Math.floor(Math.random() * pool.length)])
            : null;
        const target = pickPos ?? {
          x: here.x + (Math.random() - 0.5) * 280,
          y: here.y + (Math.random() - 0.5) * 280,
        };
        st.lookAt = { x: target.x, y: target.y };
        st.tilt = clamp((target.x - here.x) / 120, -1, 1) * 6;
        st.pose = Math.random() < 0.5 ? 'think' : 'hello';
        await wait((550 + Math.random() * 650) * SPEED_MULT[propsRef.current.speedMode]);
      }
      st.lookAt = null;
      st.tilt = 0;
    };

    const inspectSkill = async (id: string) => {
      const p = propsRef.current.layout.byId.get(id);
      const node = NODE_BY_ID.get(id);
      if (!p || !node) return;
      st.stride = 0;
      st.magT = 1;
      st.pose = 'think';
      st.tkOv = '؟';
      st.lookAt = { x: p.x, y: p.y };
      st.tilt = 0;
      const shortName = node.name.length > 26 ? `${node.name.slice(0, 25)}…` : node.name;
      sayLocal(`${shortName} ✦`, 2600);
      await wait((1350 + Math.random() * 750) * SPEED_MULT[propsRef.current.speedMode]);
      if (alive() && degOf(id) >= 7) {
        st.pose = 'eureka';
        st.tkOv = '!';
        sayLocal(`عقدة محورية · ${degOf(id)} روابط`, 2200);
        await wait(1200 * SPEED_MULT[propsRef.current.speedMode]);
      }
      st.magT = 0;
      st.tkOv = null;
      st.lookAt = null;
      st.pose = null;
      await wait(280);
    };

    const walkStep = async (id: string): Promise<{ ok: boolean; fresh: boolean }> => {
      const p = propsRef.current.layout.byId.get(id);
      if (!p || !st.goFn) return { ok: false, fresh: false };
      st.lookAt = { x: p.x, y: p.y };
      st.tilt = 0;
      st.stride = 1;

      const edgeKey = [st.cur, id].sort().join('|');
      if (!st.routeSet.has(edgeKey)) {
        st.routeSet.add(edgeKey);
        st.curLeg = mkRouteLeg(st.ax, st.ay);
      }

      const ok = await st.goFn(id, {
        straight: true,
        pose: 'hello',
        spd: SPEED_MULT[propsRef.current.speedMode],
      });

      if (st.curLeg) {
        if (ok) {
          st.curLeg[0].setAttribute('x2', p.x.toFixed(1));
          st.curLeg[0].setAttribute('y2', p.y.toFixed(1));
          st.curLeg[1].setAttribute('x2', p.x.toFixed(1));
          st.curLeg[1].setAttribute('y2', p.y.toFixed(1));
        }
        st.curLeg = null;
      }

      if (!ok) return { ok: false, fresh: false };
      st.exHist.push(id);
      if (st.exHist.length > 30) st.exHist.shift();
      const fresh = markSeen(id);
      return { ok: true, fresh };
    };

    // Start exploration!
    markSeen(st.cur);
    const startP = propsRef.current.layout.byId.get(st.cur);
    if (startP && propsRef.current.camFollow) {
      propsRef.current.onFollowCamera(startP.x, startP.y, 1.55);
    }

    const runLoop = async () => {
      await wait(650);
      while (alive()) {
        if (paused()) {
          st.stride = 0;
          st.magT = 0;
          await wait(450);
          continue;
        }
        await lookAround(1 + Math.floor(Math.random() * 2));
        if (!alive()) break;
        if (paused()) continue;

        let route: string[] = [];
        const r = Math.random();
        const prereqs = (PREREQS_MAP.get(st.cur) ?? []).filter((e) => isVisible(e.s));
        const unlocks = (UNLOCKS_MAP.get(st.cur) ?? []).filter((e) => isVisible(e.t));
        const unseenNb = neighborsOf(st.cur).filter((x) => !st.seen.has(x));

        if ((r < 0.22 && prereqs.length > 0) || (r >= 0.22 && r < 0.38 && unlocks.length > 0)) {
          const back = r < 0.22;
          let at = st.cur;
          const steps = 2 + Math.floor(Math.random() * 3);
          for (let i = 0; i < steps; i++) {
            const list = back
              ? (PREREQS_MAP.get(at) ?? []).map((e) => e.s).filter(isVisible)
              : (UNLOCKS_MAP.get(at) ?? []).map((e) => e.t).filter(isVisible);
            if (!list.length) break;
            at = list[Math.floor(Math.random() * list.length)];
            route.push(at);
          }
          if (route.length) {
            sayLocal(back ? 'أتتبّع جذور هذه المهارة…' : 'إلى أين تقودنا هذه المهارة؟', 2100);
          }
        } else if (!unseenNb.length) {
          const path = bfsUnseen(st.cur);
          if (path && path.length > 0) {
            route = path.slice(0, 7);
            sayLocal('أبحث عن ركن لم أزره بعد…', 2100);
          } else {
            // Jump to any remaining unvisited visible component or celebrate completion
            const unseenAny = [...propsRef.current.visibleNodeIds].find((id) => !st.seen.has(id));
            if (unseenAny) {
              route = [unseenAny];
              sayLocal('أنتقل إلى قطاع جديد…', 2000);
            } else {
              st.pose = 'party';
              sayLocal('أنهيت الجولة كاملة ∎', 3000, true);
              await wait(3200);
              if (!alive()) break;
              st.resetExploreFn?.();
              markSeen(st.cur);
              st.pose = null;
              continue;
            }
          }
        } else {
          let at = st.cur;
          const legs = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < legs; i++) {
            const next = pickWeightedNeighbor(at);
            if (!next) break;
            route.push(next);
            at = next;
          }
        }

        let lastVisited: string | null = null;
        let wasFresh = false;
        for (let i = 0; i < route.length && alive() && !paused(); i++) {
          const res = await walkStep(route[i]);
          if (!alive() || !res.ok) break;
          lastVisited = route[i];
          wasFresh = res.fresh;
          if (res.fresh && (i === route.length - 1 || Math.random() < 0.35)) {
            await inspectSkill(lastVisited);
            if (!alive()) break;
          }
        }

        st.stride = 0;
        st.lookAt = null;
        if (!alive()) break;
        if (lastVisited && !wasFresh) {
          const my = st.tk;
          st.pose = Math.random() < 0.3 ? 'eureka' : 'hello';
          window.setTimeout(() => {
            if (st.tk === my && !st.busy && !st.moving) st.pose = null;
          }, 1100);
        }
        await wait((380 + Math.random() * 620) * SPEED_MULT[propsRef.current.speedMode]);
      }

      st.stride = 0;
      st.tilt = 0;
      st.magT = 0;
      st.lookAt = null;
    };

    void runLoop();
  }, [exploring]);

  return (
    <g id="halmos-map-layer">
      {/* Visited dashed rings, walked crimson route, temporary hop trail, fading footprints & ripples */}
      <g ref={seenLayerRef} className="pointer-events-none" />
      <g ref={routeLayerRef} className="pointer-events-none" />
      <g ref={trailLayerRef} fill="none" className="pointer-events-none" />
      <g ref={printsLayerRef} className="pointer-events-none" />
      <g ref={rippleLayerRef} className="pointer-events-none" />
      <g ref={measureLayerRef} style={{ visibility: 'hidden' }} className="pointer-events-none" />

      {/* Living Wooden QED Rubber-Stamp Halmos Character */}
      <g
        ref={charRef}
        data-atlas-interactive="true"
        onClick={(e) => {
          e.stopPropagation();
          engineRef.current.reactClickFn?.();
          propsRef.current.onClickHalmos(engineRef.current.cur);
        }}
        className="cursor-pointer"
      >
        {/* Walk-cycle articulated legs + terracotta shoes */}
        <line
          ref={l1Ref}
          x1="72"
          y1="176"
          x2="72"
          y2="193"
          stroke="#231F1B"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <line
          ref={l2Ref}
          x1="128"
          y1="176"
          x2="128"
          y2="193"
          stroke="#231F1B"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <ellipse
          ref={f1Ref}
          cx="72"
          cy="196"
          rx="13"
          ry="6"
          fill="#B83B28"
          stroke="#231F1B"
          strokeWidth="3.4"
        />
        <ellipse
          ref={f2Ref}
          cx="128"
          cy="196"
          rx="13"
          ry="6"
          fill="#B83B28"
          stroke="#231F1B"
          strokeWidth="3.4"
        />

        {/* Crisp paper-cut silhouette halo */}
        <path
          d="M84 44 C82 22 72 18 76 10 C82 2 118 2 124 10 C128 18 118 22 116 44 L161 50 C166 64 165 138 164 151 L167 171 C167 177 161 179 154 179 L46 179 C39 179 33 177 33 171 L36 151 C35 136 35 64 40 50 Z"
          fill="none"
          className="stroke-[#FDFBF7] dark:stroke-[#080C18]"
          strokeWidth="14"
          strokeLinejoin="round"
        />

        {/* Hand-inked curved arms (halo + ink stroke) */}
        <path
          ref={armlRef}
          d="M38 112 Q18 122 14 134"
          fill="none"
          className="stroke-[#FDFBF7] dark:stroke-[#080C18]"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          ref={arml2Ref}
          d="M38 112 Q18 122 14 134"
          fill="none"
          stroke="#231F1B"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <path
          ref={armrRef}
          d="M162 112 Q174 136 186 122"
          fill="none"
          className="stroke-[#FDFBF7] dark:stroke-[#080C18]"
          strokeWidth="11"
          strokeLinecap="round"
        />
        <path
          ref={armr2Ref}
          d="M162 112 Q174 136 186 122"
          fill="none"
          stroke="#231F1B"
          strokeWidth="5.5"
          strokeLinecap="round"
        />

        {/* Tucked yellow school pencil */}
        <g transform="translate(152 46) rotate(28)">
          <rect
            x="-5"
            y="-44"
            width="10"
            height="54"
            rx="1.5"
            fill="#E8C252"
            stroke="#231F1B"
            strokeWidth="2.4"
          />
          <rect
            x="-5"
            y="-54"
            width="10"
            height="11"
            rx="2"
            fill="#D98B80"
            stroke="#231F1B"
            strokeWidth="2.2"
          />
          <polygon points="-5,10 5,10 0,22" fill="#F2DEC0" stroke="#231F1B" strokeWidth="2.2" />
          <polygon points="-2,17 2,17 0,22" fill="#231F1B" />
        </g>

        {/* Carved cedar-wood stamp handle */}
        <path
          d="M84 44 C82 22 72 18 76 10 C82 2 118 2 124 10 C128 18 118 22 116 44 Z"
          fill="#C78A52"
          stroke="#231F1B"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <path d="M86 12 Q100 7 114 12" fill="none" stroke="#ECC396" strokeWidth="2.6" strokeLinecap="round" />

        {/* Hand-inked square cahier body */}
        <path
          d="M40 50 C44 43 156 42 161 50 C166 64 165 138 159 152 C152 157 48 158 41 151 C35 136 35 64 40 50 Z"
          fill="#FCF9F0"
          stroke="#231F1B"
          strokeWidth="3.8"
          strokeLinejoin="round"
        />
        <path
          d="M148 58 L156 64 M148 72 L156 78 M148 86 L156 92 M148 100 L156 106 M148 114 L156 120 M148 128 L156 134"
          stroke="#231F1B"
          strokeOpacity="0.22"
          strokeWidth="1.8"
          strokeLinecap="round"
        />

        {/* Terracotta rubber-stamp sole */}
        <path
          d="M36 151 L164 151 L167 171 C167 177 161 179 154 179 L46 179 C39 179 33 177 33 171 Z"
          fill="#B83B28"
          stroke="#231F1B"
          strokeWidth="3.6"
          strokeLinejoin="round"
        />
        <line
          x1="42"
          y1="165"
          x2="158"
          y2="165"
          stroke="#FCF9F0"
          strokeOpacity="0.35"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Round wire spectacles */}
        <circle cx="77" cy="95" r="20" fill="#FFFFFF" stroke="#231F1B" strokeWidth="3.4" />
        <circle cx="123" cy="95" r="20" fill="#FFFFFF" stroke="#231F1B" strokeWidth="3.4" />
        <path d="M97 95 Q100 90 103 95" fill="none" stroke="#231F1B" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="41" y1="90" x2="57" y2="93" stroke="#231F1B" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="143" y1="93" x2="159" y2="90" stroke="#231F1B" strokeWidth="2.8" strokeLinecap="round" />

        {/* Dynamic eyebrows, tracking ink pupils, happy arcs, mouth & cheek marks */}
        <path
          ref={b1Ref}
          d="M62 70 Q77 64 90 70"
          fill="none"
          stroke="#231F1B"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <path
          ref={b2Ref}
          d="M110 70 Q123 64 138 70"
          fill="none"
          stroke="#231F1B"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <ellipse ref={p1Ref} cx="77" cy="95" rx="6.2" ry="6.2" fill="#231F1B" />
        <ellipse ref={p2Ref} cx="123" cy="95" rx="6.2" ry="6.2" fill="#231F1B" />
        <path
          ref={hyRef}
          d="M66 98 Q77 84 88 98 M112 98 Q123 84 134 98"
          stroke="#231F1B"
          strokeWidth="4.4"
          fill="none"
          strokeLinecap="round"
          style={{ display: 'none' }}
        />
        <path
          ref={moRef}
          d="M84 128 Q100 140 116 128"
          fill="none"
          stroke="#231F1B"
          strokeWidth="3.8"
          strokeLinecap="round"
        />
        <path
          d="M56 116 L62 120 M62 116 L68 120 M132 120 L138 116 M138 120 L144 116"
          stroke="#B83B28"
          strokeOpacity="0.45"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Upright JetBrains Mono ticker badge */}
        <text
          ref={tkRef}
          x="100"
          y="-12"
          textAnchor="middle"
          fontSize="34"
          fontWeight="800"
          fontFamily="JetBrains Mono, IBM Plex Mono, ui-monospace, monospace"
          fill="#B83B28"
          className="stroke-[#FDFBF7] dark:stroke-[#080C18]"
          style={{ paintOrder: 'stroke', strokeWidth: '8px', strokeLinejoin: 'round' }}
        >
          QED
        </text>

        {/* Left & right hands (right hand holds the inspection magnifying glass) */}
        <circle ref={hlRef} cx="14" cy="134" r="9.5" fill="#FCF9F0" stroke="#231F1B" strokeWidth="3.4" />
        <g ref={hrRef} transform="translate(186 122)">
          <g ref={magRef} opacity="0">
            <line x1="-8" y1="-16" x2="2" y2="-2" stroke="#231F1B" strokeWidth="5" strokeLinecap="round" />
            <circle cx="-22" cy="-30" r="19" fill="rgba(255,255,255,0.65)" stroke="#231F1B" strokeWidth="3.6" />
            <path d="M-33 -37 Q-27 -44 -19 -43" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle r="9.5" fill="#FCF9F0" stroke="#231F1B" strokeWidth="3.4" />
          <circle r="3.8" fill="#B83B28" />
        </g>
      </g>

      {/* Floating Arabic caption above Halmos's cedar handle */}
      <g ref={capGroupRef} opacity="0" className="pointer-events-none">
        <rect
          ref={capBgRef}
          x="-60"
          y="-16"
          width="120"
          height="24"
          rx="4"
          className="fill-[#FFFFFF] stroke-[#D5CFC2] dark:fill-[#111624] dark:stroke-[#2A3348]"
          strokeWidth="1.2"
        />
        <text
          ref={capTextRef}
          x="0"
          y="0"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="11.5"
          fontWeight="800"
          className="fill-[#17161B] dark:fill-[#F3F4F6]"
        />
      </g>
    </g>
  );
};

/* ============================================================================
 * Compact Bottom Halmos Exploration & Journey Dock (flat hairline, zero blur)
 * ============================================================================ */

interface HalmosExplorationDockProps {
  open: boolean;
  onToggleOpen: (next: boolean) => void;
  exploring: boolean;
  onToggleExplore: () => void;
  speedMode: HalmosSpeedMode;
  onCycleSpeed: () => void;
  camFollow: boolean;
  onToggleCamFollow: () => void;
  onResetExplore: () => void;
  onInspectCurrentSkill: (skillId: string) => void;
  status: HalmosLiveStatus;
  stampsCount: number;
  totalSkills: number;
}

const SPEED_LABELS: Record<HalmosSpeedMode, string> = {
  calm: 'هادئة',
  normal: 'عادية',
  fast: 'سريعة',
};

export const HalmosExplorationDock: React.FC<HalmosExplorationDockProps> = ({
  open,
  onToggleOpen,
  exploring,
  onToggleExplore,
  speedMode,
  onCycleSpeed,
  camFollow,
  onToggleCamFollow,
  onResetExplore,
  onInspectCurrentSkill,
  status,
  stampsCount,
  totalSkills,
}) => {
  const curNode = NODE_BY_ID.get(status.currentSkillId);
  const prereqCount = curNode ? (PREREQS_MAP.get(curNode.id)?.length ?? 0) : 0;
  const unlockCount = curNode ? (UNLOCKS_MAP.get(curNode.id)?.length ?? 0) : 0;
  const pct = Math.min(100, Math.round((status.seenCount / Math.max(1, totalSkills)) * 100));

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onToggleOpen(true)}
        title="هالموس — الاستكشاف والتجوّل على الخريطة (E)"
        aria-label="إظهار لوحة هالموس"
        className="pointer-events-auto absolute bottom-4 left-1/2 z-20 inline-flex h-10 -translate-x-1/2 items-center gap-2 rounded-full border border-[#D5CFC2] bg-[#FFFFFF] pr-2 pl-3 text-xs font-bold text-[#17161B] transition-colors hover:border-[#B83B28] dark:border-[#2A3348] dark:bg-[#111624] dark:text-[#F3F4F6]"
      >
        <HalmosMascotSvg size={26} />
        <span>{exploring ? 'هالموس يتجوّل…' : 'هالموس'}</span>
        {status.seenCount > 0 && (
          <span className="font-mono-math text-[10.5px] text-[#B83B28]">
            {status.seenCount}/{totalSkills}
          </span>
        )}
      </button>
    );
  }

  return (
    <div
      dir="rtl"
      className="pointer-events-auto absolute bottom-4 left-1/2 z-20 w-[min(600px,calc(100vw-2rem))] -translate-x-1/2 rounded-md border border-[#D5CFC2] bg-[#FFFFFF] p-2.5 text-xs dark:border-[#2A3348] dark:bg-[#111624]"
    >
      <div className="flex items-center gap-2.5">
        <HalmosMascotSvg size={34} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-extrabold text-[#17161B] dark:text-[#F3F4F6]">
            {curNode ? curNode.name : 'هالموس جاهز للاستكشاف'}
          </div>
          <div className="truncate text-[11px] text-[#64606E] dark:text-[#94A3B8]">
            {curNode
              ? `${curNode.g} · ${DOMAIN_META[curNode.d].labelAr} · ${prereqCount} قبلية · ${unlockCount} لاحقة · ✦ كرّاس متحرك`
              : 'اضغط «استكشاف» أو مفتاح E ليتجوّل بين المهارات وحده'}
          </div>
        </div>
        <div dir="ltr" className="font-mono-math shrink-0 text-right text-[11px] font-bold text-[#17161B] dark:text-[#F3F4F6]">
          <div>
            {status.seenCount} / {totalSkills}
          </div>
          <div className="text-[#B83B28]">∎ {stampsCount}</div>
        </div>
        <button
          type="button"
          onClick={() => onToggleOpen(false)}
          aria-label="إخفاء لوحة هالموس"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#E2DDD2] text-[12px] text-[#64606E] hover:border-[#17161B] hover:text-[#17161B] dark:border-[#242C40] dark:text-[#94A3B8] dark:hover:text-[#F3F4F6]"
        >
          ✕
        </button>
      </div>

      {/* Thin progress bar */}
      <div className="my-2 h-[3px] w-full overflow-hidden rounded bg-[#EFEAE0] dark:bg-[#1E2436]">
        <div
          className="h-full bg-[#B83B28] transition-[width] duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleExplore}
          aria-pressed={exploring}
          className={`rounded border px-2.5 py-1 text-[11px] font-bold transition-colors ${
            exploring
              ? 'border-[#17161B] bg-[#17161B] text-white dark:border-[#F3F4F6] dark:bg-[#F3F4F6] dark:text-[#0A0E1A]'
              : 'border-[#B83B28] bg-[#B83B28] text-white hover:bg-[#9E2E1D]'
          }`}
        >
          {exploring ? '■ إيقاف الاستكشاف' : '▶ استكشاف (E)'}
        </button>

        <button
          type="button"
          onClick={onCycleSpeed}
          className="rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold text-[#17161B] hover:border-[#25788C] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]"
        >
          السرعة: {SPEED_LABELS[speedMode]}
        </button>

        <button
          type="button"
          onClick={onToggleCamFollow}
          aria-pressed={camFollow}
          className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            camFollow
              ? 'border-[#25788C] bg-[#25788C]/10 text-[#25788C] dark:border-[#62C3D8] dark:text-[#62C3D8]'
              : 'border-[#E2DDD2] bg-[#FAF8F3] text-[#64606E] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]'
          }`}
        >
          الكاميرا: {camFollow ? 'تتبّع' : 'حرّة'}
        </button>

        {curNode && (
          <button
            type="button"
            onClick={() => onInspectCurrentSkill(curNode.id)}
            className="rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold text-[#17161B] hover:border-[#25788C] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#E6E9F0]"
          >
            افتح المهارة
          </button>
        )}

        <button
          type="button"
          onClick={onResetExplore}
          className="mr-auto rounded border border-[#E2DDD2] bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold text-[#64606E] hover:border-[#B83B28] hover:text-[#B83B28] dark:border-[#242C40] dark:bg-[#0D1322] dark:text-[#94A3B8]"
        >
          مسح المحطات
        </button>
      </div>
    </div>
  );
};
