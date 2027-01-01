<script lang="ts">
  import { onMount } from 'svelte';

  export let focused = false;
  export let pulseCount = 0;

  let canvas: HTMLCanvasElement | null = null;
  let focusTarget = focused;
  let pulseBoost = 0;
  let lastPulse = 0;

  $: focusTarget = focused;
  $: if (pulseCount > lastPulse) {
    pulseBoost = Math.min(1.4, pulseBoost + 0.45);
    lastPulse = pulseCount;
  }

  interface BristleSpec {
    offset: number;
    widthFrac: number;
    alphaMul: number;
    phase: number;
    color?: string;
  }

  interface ArcRibbon {
    cx: number;
    cy: number;
    radius: number;
    startAngle: number;
    endAngle: number;
    thickness: number;
    color: string;
    edgeColor: string;
    alpha: number;
    speed: number;
    driftAmp: number;
    phase: number;
    parallax: number;
    bristles: BristleSpec[];
    stripes?: { offset: number; widthFrac: number; color: string; alpha: number }[];
  }

  interface CurveRibbon {
    points: [number, number][];
    thickness: number;
    color: string;
    edgeColor: string;
    alpha: number;
    speed: number;
    waveAmp: number;
    phase: number;
    parallax: number;
    bristles: BristleSpec[];
  }

  function makeBristles(seed: number, count: number): BristleSpec[] {
    const out: BristleSpec[] = [];
    for (let i = 0; i < count; i++) {
      const f = count > 1 ? i / (count - 1) - 0.5 : 0;
      const n = Math.sin((seed + i * 17.3) * 12.9898) * 43758.5453;
      const r = n - Math.floor(n);
      out.push({
        offset: f * 0.88 + (r - 0.5) * 0.08,
        widthFrac: 0.045 + r * 0.085,
        alphaMul: 0.28 + r * 0.45,
        phase: seed + i * 1.1
      });
    }
    return out;
  }

  // Composition directly inspired by the translucent overlapping gouache/watercolor brush ribbons
  const ARC_RIBBONS: ArcRibbon[] = [
    // 1. Upper-left lemon-chartreuse watercolor wash
    {
      cx: 0.14, cy: 0.14, radius: 0.24,
      startAngle: -0.4, endAngle: 2.3,
      thickness: 0.17,
      color: '234, 242, 92', edgeColor: '220, 232, 66', alpha: 0.72,
      speed: 0.18, driftAmp: 0.018, phase: 0.3, parallax: 0.55,
      bristles: makeBristles(11, 5)
    },
    // 2. Upper-right luminous chartreuse glow wash
    {
      cx: 0.88, cy: 0.26, radius: 0.28,
      startAngle: 2.4, endAngle: 5.5,
      thickness: 0.18,
      color: '235, 244, 96', edgeColor: '214, 230, 60', alpha: 0.68,
      speed: -0.15, driftAmp: 0.02, phase: 1.9, parallax: 0.45,
      bristles: makeBristles(23, 5)
    },
    // 3. Upper-left iconic striped coral-pink & tangerine concentric brush arc
    {
      cx: 0.04, cy: 0.24, radius: 0.31,
      startAngle: -1.15, endAngle: 1.75,
      thickness: 0.19,
      color: '255, 118, 170', edgeColor: '240, 88, 146', alpha: 0.72,
      speed: 0.22, driftAmp: 0.015, phase: 0.8, parallax: 0.9,
      bristles: makeBristles(37, 9),
      stripes: [
        { offset: -0.32, widthFrac: 0.16, color: '248, 120, 44', alpha: 0.76 },
        { offset: 0.02, widthFrac: 0.18, color: '252, 134, 52', alpha: 0.72 },
        { offset: 0.34, widthFrac: 0.14, color: '244, 108, 40', alpha: 0.68 }
      ]
    },
    // 4. Mid-left to top-right translucent seafoam turquoise arc
    {
      cx: 0.12, cy: 0.78, radius: 0.56,
      startAngle: -1.75, endAngle: -0.35,
      thickness: 0.135,
      color: '76, 179, 168', edgeColor: '48, 146, 138', alpha: 0.64,
      speed: -0.19, driftAmp: 0.016, phase: 2.5, parallax: 0.7,
      bristles: makeBristles(53, 8)
    },
    // 5. Right sweeping turquoise-emerald top-right ribbon
    {
      cx: 0.96, cy: -0.04, radius: 0.36,
      startAngle: 1.15, endAngle: 3.05,
      thickness: 0.15,
      color: '82, 182, 166', edgeColor: '52, 152, 138', alpha: 0.68,
      speed: 0.21, driftAmp: 0.018, phase: 3.4, parallax: 0.8,
      bristles: makeBristles(67, 8)
    },
    // 6. Center-right cerulean sky-blue sweeping arc
    {
      cx: 0.68, cy: 0.68, radius: 0.45,
      startAngle: 3.45, endAngle: 5.95,
      thickness: 0.165,
      color: '92, 146, 214', edgeColor: '58, 112, 188', alpha: 0.66,
      speed: 0.17, driftAmp: 0.016, phase: 4.1, parallax: 0.85,
      bristles: makeBristles(79, 9)
    },
    // 7. Bold crimson-vermilion sweeping central-bottom arch
    {
      cx: 0.76, cy: 1.04, radius: 0.55,
      startAngle: 3.25, endAngle: 5.55,
      thickness: 0.16,
      color: '234, 38, 44', edgeColor: '198, 22, 32', alpha: 0.78,
      speed: -0.2, driftAmp: 0.014, phase: 5.0, parallax: 1.05,
      bristles: makeBristles(97, 10)
    },
    // 8. Dramatic deep midnight-indigo arc sweeping from bottom-left
    {
      cx: 0.08, cy: 1.12, radius: 0.52,
      startAngle: -1.65, endAngle: -0.05,
      thickness: 0.115,
      color: '26, 42, 124', edgeColor: '14, 24, 86', alpha: 0.82,
      speed: 0.24, driftAmp: 0.015, phase: 1.2, parallax: 1.15,
      bristles: makeBristles(113, 10)
    },
    // 9. Bottom-right glowing tangerine-coral brush sweep
    {
      cx: 1.02, cy: 0.96, radius: 0.28,
      startAngle: 2.35, endAngle: 4.55,
      thickness: 0.175,
      color: '248, 108, 42', edgeColor: '226, 78, 24', alpha: 0.78,
      speed: 0.26, driftAmp: 0.017, phase: 2.9, parallax: 1.0,
      bristles: makeBristles(131, 9)
    }
  ];

  // Signature deep cobalt vertical S-ribbon sweeping top-center down to bottom-right
  const CURVE_RIBBONS: CurveRibbon[] = [
    {
      points: [
        [0.54, -0.14],
        [0.49, 0.34],
        [0.64, 0.48],
        [0.82, 0.62],
        [0.84, 1.14]
      ],
      thickness: 0.085,
      color: '34, 78, 172',
      edgeColor: '18, 44, 122',
      alpha: 0.82,
      speed: 0.32,
      waveAmp: 0.022,
      phase: 0.6,
      parallax: 1.1,
      bristles: makeBristles(151, 11)
    }
  ];

  onMount(() => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let paperPattern: CanvasPattern | null = null;

    const buildPaperTexture = () => {
      const tile = document.createElement('canvas');
      tile.width = 96;
      tile.height = 96;
      const tctx = tile.getContext('2d');
      if (!tctx) return null;
      tctx.fillStyle = '#faf5ee';
      tctx.fillRect(0, 0, 96, 96);
      for (let i = 0; i < 420; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
        const px = Math.abs(x) * 96;
        const py = Math.abs(y) * 96;
        tctx.fillStyle = i % 2 === 0 ? 'rgba(180, 156, 128, 0.045)' : 'rgba(255, 255, 255, 0.07)';
        tctx.fillRect(px, py, 1.5, 1.5);
      }
      return ctx.createPattern(tile, 'repeat');
    };

    const resize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      if (!paperPattern) paperPattern = buildPaperTexture();
    };

    resize();
    window.addEventListener('resize', resize);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
    }

    const pointer = {
      active: false,
      targetX: 0.5,
      targetY: 0.5,
      normX: 0.5,
      normY: 0.5
    };

    const onPointerMove = (e: PointerEvent) => {
      pointer.active = true;
      pointer.targetX = e.clientX / Math.max(1, window.innerWidth);
      pointer.targetY = e.clientY / Math.max(1, window.innerHeight);
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastSec = performance.now() * 0.001;
    let flowT = 0;
    let focusMix = 0;

    const drawArcRibbon = (arc: ArcRibbon, t: number, scale: number, pxShift: number, pyShift: number) => {
      const driftX = Math.sin(t * arc.speed + arc.phase) * arc.driftAmp * width;
      const driftY = Math.cos(t * arc.speed * 0.8 + arc.phase) * arc.driftAmp * height;
      const cx = arc.cx * width + driftX + pxShift * arc.parallax;
      const cy = arc.cy * height + driftY + pyShift * arc.parallax;
      const breathe = 1 + Math.sin(t * 0.45 + arc.phase) * 0.025 + pulseBoost * 0.014;
      const r = arc.radius * scale * breathe;
      const thick = arc.thickness * scale;
      const rot = Math.sin(t * arc.speed * 0.7 + arc.phase) * 0.14;
      const a0 = arc.startAngle + rot;
      const a1 = arc.endAngle + rot;

      // Translucent gouache body
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a1);
      ctx.lineWidth = thick;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = `rgba(${arc.color}, ${(arc.alpha * 0.74).toFixed(3)})`;
      ctx.stroke();

      // Optional concentric painted stripes (for the pink-and-orange hero ring)
      if (arc.stripes) {
        for (const s of arc.stripes) {
          ctx.beginPath();
          ctx.arc(cx, cy, r + s.offset * thick, a0 - 0.03, a1 + 0.03);
          ctx.lineWidth = Math.max(2, s.widthFrac * thick);
          ctx.strokeStyle = `rgba(${s.color}, ${s.alpha.toFixed(3)})`;
          ctx.stroke();
        }
      }

      // Painterly bristle streaks along the arc
      for (const b of arc.bristles) {
        const br = r + b.offset * thick;
        if (br <= 2) continue;
        const wiggle = Math.sin(t * 0.6 + b.phase) * 0.025;
        ctx.beginPath();
        ctx.arc(cx, cy, br, a0 + wiggle, a1 - wiggle * 0.6);
        ctx.lineWidth = Math.max(1.2, b.widthFrac * thick);
        ctx.strokeStyle = `rgba(${arc.edgeColor}, ${(arc.alpha * b.alphaMul).toFixed(3)})`;
        ctx.stroke();
      }

      // Crisp dark pigment edge along outer/inner rim (dried watercolor edge effect)
      ctx.beginPath();
      ctx.arc(cx, cy, r + thick * 0.48, a0, a1);
      ctx.lineWidth = Math.max(1.5, thick * 0.032);
      ctx.strokeStyle = `rgba(${arc.edgeColor}, ${(arc.alpha * 0.55).toFixed(3)})`;
      ctx.stroke();
    };

    const drawCurveRibbon = (curve: CurveRibbon, t: number, scale: number, pxShift: number, pyShift: number) => {
      const pts = curve.points.map(([ux, uy], i) => {
        const wx = Math.sin(t * curve.speed + curve.phase + i * 1.15) * curve.waveAmp * width;
        const wy = Math.cos(t * curve.speed * 0.8 + curve.phase + i * 0.9) * curve.waveAmp * height;
        return [
          ux * width + wx + pxShift * curve.parallax,
          uy * height + wy + pyShift * curve.parallax
        ] as [number, number];
      });

      const strokePath = (offsetPx: number) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0] + offsetPx, pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = (pts[i][0] + pts[i + 1][0]) * 0.5 + offsetPx;
          const yc = (pts[i][1] + pts[i + 1][1]) * 0.5;
          ctx.quadraticCurveTo(pts[i][0] + offsetPx, pts[i][1], xc, yc);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last[0] + offsetPx, last[1]);
      };

      const thick = curve.thickness * scale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Main translucent cobalt wash
      strokePath(0);
      ctx.lineWidth = thick;
      ctx.strokeStyle = `rgba(${curve.color}, ${(curve.alpha * 0.72).toFixed(3)})`;
      ctx.stroke();

      // Multi-bristle brush hairs
      for (const b of curve.bristles) {
        strokePath(b.offset * thick);
        ctx.lineWidth = Math.max(1.2, b.widthFrac * thick);
        ctx.strokeStyle = `rgba(${curve.edgeColor}, ${(curve.alpha * b.alphaMul).toFixed(3)})`;
        ctx.stroke();
      }

      // Rich pigment outer edge
      strokePath(thick * 0.45);
      ctx.lineWidth = Math.max(1.6, thick * 0.04);
      ctx.strokeStyle = `rgba(${curve.edgeColor}, ${(curve.alpha * 0.7).toFixed(3)})`;
      ctx.stroke();
    };

    const render = (nowMs: number) => {
      const nowSec = nowMs * 0.001;
      const dt = Math.min(0.05, Math.max(0, nowSec - lastSec));
      lastSec = nowSec;

      const goalX = pointer.active && !prefersReducedMotion ? pointer.targetX : 0.5;
      const goalY = pointer.active && !prefersReducedMotion ? pointer.targetY : 0.5;
      pointer.normX += (goalX - pointer.normX) * 0.05;
      pointer.normY += (goalY - pointer.normY) * 0.05;
      focusMix += ((focusTarget && !prefersReducedMotion ? 1 : 0) - focusMix) * 0.06;
      pulseBoost *= 0.94;

      if (!prefersReducedMotion) {
        flowT += dt * (1 + focusMix * 0.45 + pulseBoost * 0.85);
      }
      const pxShift = (pointer.normX - 0.5) * -28;
      const pyShift = (pointer.normY - 0.5) * -16;
      const scale = Math.max(width, height * 1.35);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';

      // 1. Warm ivory art-paper base
      if (paperPattern) {
        ctx.fillStyle = paperPattern;
        ctx.fillRect(0, 0, width, height);
      } else {
        ctx.fillStyle = '#faf5ee';
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Translucent paint ribbons using multiply blending so overlapping pigments mix naturally
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';

      for (const arc of ARC_RIBBONS) {
        drawArcRibbon(arc, flowT, scale, pxShift, pyShift);
      }
      for (const curve of CURVE_RIBBONS) {
        drawCurveRibbon(curve, flowT, scale, pxShift, pyShift);
      }

      ctx.restore();

      // 3. Soft white bottom feather so the painterly artwork dissolves cleanly into the white country list below
      ctx.globalCompositeOperation = 'source-over';
      const bottomVeil = ctx.createLinearGradient(0, height * 0.72, 0, height);
      bottomVeil.addColorStop(0, 'rgba(255, 255, 255, 0)');
      bottomVeil.addColorStop(0.62, 'rgba(255, 255, 255, 0.55)');
      bottomVeil.addColorStop(1, 'rgba(255, 255, 255, 1)');
      ctx.fillStyle = bottomVeil;
      ctx.fillRect(0, height * 0.72, width, height * 0.28);

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(render);
      }
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  });
</script>

<canvas
  bind:this={canvas}
  aria-label="Animated painterly ribbon artwork background"
  class="art-ribbon-canvas"
></canvas>

<style>
  .art-ribbon-canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: default;
    user-select: none;
    -webkit-user-select: none;
  }
</style>
