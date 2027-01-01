<script lang="ts">
  import { onMount } from 'svelte';

  export let focused = false;
  export let pulseCount = 0;
  export let still = false;

  interface Ripple {
    x: number;
    y: number;
    startTime: number;
    strength: number;
  }

  // Exact ASCII density ramp from Phylena: sparse cool slate -> mid cobalt -> dense warm coral crests
  const GLYPHS = ' .:-=+*#%@';

  let canvas: HTMLCanvasElement | null = null;
  let focusTarget = false;
  let pulseQueue = 0;
  let lastPulse = 0;

  $: focusTarget = focused;
  $: if (pulseCount > lastPulse) {
    pulseQueue += 1;
    lastPulse = pulseCount;
  }

  function hash2(ix: number, iy: number): number {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function noise2D(x: number, y: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);

    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }

  function fbm(x: number, y: number): number {
    return (
      noise2D(x, y) * 0.62 +
      noise2D(x * 2.04 + 3.1, y * 2.04 - 1.7) * 0.28 +
      noise2D(x * 4.1 - 2.3, y * 4.1 + 5.2) * 0.1
    );
  }

  onMount(() => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const pointer = {
      active: false,
      x: -9999,
      y: -9999,
      smoothX: -9999,
      smoothY: -9999,
      hoverMix: 0
    };

    const ripples: Ripple[] = [];
    let focusMix = 0;

    let drawStatic: (() => void) | null = null;

    const resize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      if (still && drawStatic) drawStatic();
    };

    resize();
    window.addEventListener('resize', resize);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const inside = cy >= -40 && cy <= rect.height + 60 && cx >= -40 && cx <= rect.width + 40;
      pointer.active = inside;
      if (pointer.smoothX < -5000) {
        pointer.smoothX = cx;
        pointer.smoothY = cy;
      }
      pointer.x = cx;
      pointer.y = cy;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      if (cy >= 0 && cy <= rect.height && cx >= 0 && cx <= rect.width) {
        ripples.push({
          x: cx,
          y: cy,
          startTime: performance.now() * 0.001,
          strength: 1
        });
        if (ripples.length > 5) ripples.shift();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startSec = performance.now() * 0.001;

    const render = (nowMs: number) => {
      const nowSec = nowMs * 0.001;
      const t = prefersReducedMotion ? 0 : nowSec - startSec;

      if (pointer.active && !prefersReducedMotion) {
        pointer.smoothX += (pointer.x - pointer.smoothX) * 0.12;
        pointer.smoothY += (pointer.y - pointer.smoothY) * 0.12;
      }
      pointer.hoverMix += ((pointer.active && !prefersReducedMotion ? 1 : 0) - pointer.hoverMix) * 0.07;
      focusMix += ((focusTarget && !prefersReducedMotion ? 1 : 0) - focusMix) * 0.06;

      const isDesktop = window.innerWidth >= 1024;
      const originX = isDesktop ? width * 0.34 : width * 0.5;
      const originY = isDesktop ? height * 0.56 : height * 0.45;

      if (pulseQueue > 0 && !prefersReducedMotion) {
        pulseQueue = 0;
        ripples.push({
          x: originX + (Math.random() - 0.5) * 44,
          y: originY,
          startTime: nowSec,
          strength: 0.9
        });
        if (ripples.length > 6) ripples.shift();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        if (nowSec - ripples[i].startTime > 2.6) ripples.splice(i, 1);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Airy cool-alabaster studio base with soft corner vignette
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        Math.min(width, height) * 0.12,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      bgGrad.addColorStop(0, '#f8fafd');
      bgGrad.addColorStop(0.68, '#f3f6fa');
      bgGrad.addColorStop(1, '#eaeef5');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Monospace ASCII character matrix flowing in diagonal cool-blue -> warm-coral wave bands
      const cellW = width < 640 ? 9.5 : 10.5;
      const cellH = width < 640 ? 12.5 : 13.5;
      const cols = Math.ceil(width / cellW) + 1;
      const rows = Math.ceil(height / cellH) + 1;

      ctx.font = `600 ${width < 640 ? 10 : 11}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const maxGlyph = GLYPHS.length - 1;

      for (let r = 0; r < rows; r++) {
        const y = r * cellH + cellH * 0.5;
        const ny = y / Math.max(1, height);

        const bottomFade = ny > 0.74 ? Math.max(0, 1 - (ny - 0.74) / 0.26) : 1;
        if (bottomFade <= 0.02) continue;

        for (let c = 0; c < cols; c++) {
          const x = c * cellW + cellW * 0.5;
          const nx = x / Math.max(1, width);

          const diag = nx * 2.4 - ny * 1.45;
          const n1 = fbm(nx * 2.6 + t * 0.11, ny * 2.4 - t * 0.08);
          const ribbon1 = Math.sin(diag * 3.1 + n1 * 4.4 - t * 0.65) * 0.5 + 0.5;
          const ribbon2 = Math.cos((nx * 1.6 + ny * 2.1) * 2.7 + n1 * 3.2 + t * 0.42) * 0.5 + 0.5;

          let density = Math.pow(ribbon1 * 0.68 + ribbon2 * 0.32, 1.55);

          // Gentle upward wave radiating out of the interactive input
          const dxOrig = x - originX;
          const dyOrig = originY - y;
          let focusBoost = 0;
          if (!prefersReducedMotion && dyOrig > -30) {
            const env =
              Math.exp(-(dxOrig * dxOrig) / (2 * 240 * 240)) *
              Math.exp(-Math.max(0, dyOrig) / (height * 0.7));
            const pulse = Math.sin(dyOrig * 0.038 - t * 2.2) * 0.5 + 0.5;
            focusBoost = env * pulse * (0.14 + focusMix * 0.32);
            density += focusBoost;
          }

          // Interactive cursor wave swell
          let cursorBoost = 0;
          if (pointer.hoverMix > 0.01) {
            const dx = x - pointer.smoothX;
            const dy = y - pointer.smoothY;
            const d2 = dx * dx + dy * dy;
            if (d2 < 240 * 240) {
              const d = Math.sqrt(d2);
              const falloff = Math.exp(-d2 / (2 * 115 * 115)) * pointer.hoverMix;
              const wave = Math.sin(d * 0.045 - t * 4.2) * 0.5 + 0.5;
              cursorBoost = falloff * (0.28 + 0.25 * wave);
              density += cursorBoost;
            }
          }

          // Expanding click / typing ripples
          for (let ri = 0; ri < ripples.length; ri++) {
            const rip = ripples[ri];
            const age = nowSec - rip.startTime;
            const ringR = age * 330;
            const dist = Math.hypot(x - rip.x, y - rip.y);
            const band = Math.abs(dist - ringR);
            if (band < 72) {
              const env = Math.cos((band / 72) * Math.PI * 0.5);
              const decay = Math.max(0, 1 - age / 2.6);
              density += env * env * decay * 0.42;
            }
          }

          density = Math.min(1, Math.max(0, density));
          const glyphIdx = Math.floor(density * maxGlyph);
          if (glyphIdx <= 0) continue;

          const ch = GLYPHS[glyphIdx];

          let rCol: number;
          let gCol: number;
          let bCol: number;
          let alpha: number;

          if (density < 0.42) {
            const k = density / 0.42;
            rCol = Math.round(196 - k * 42);
            gCol = Math.round(205 - k * 25);
            bCol = Math.round(220 + k * 14);
            alpha = (0.34 + k * 0.34) * bottomFade;
          } else if (density < 0.72) {
            const k = (density - 0.42) / 0.3;
            rCol = Math.round(115 - k * 45);
            gCol = Math.round(158 - k * 28);
            bCol = Math.round(238 + k * 10);
            alpha = (0.64 + k * 0.22) * bottomFade;
          } else {
            const k = Math.min(1, (density - 0.72) / 0.28);
            rCol = Math.round(232 + k * 14);
            gCol = Math.round(138 - k * 22);
            bCol = Math.round(88 - k * 28);
            alpha = (0.76 + k * 0.2) * bottomFade;
          }

          if (cursorBoost > 0.15 || focusBoost > 0.12) {
            alpha = Math.min(0.96, alpha + 0.12);
          }

          ctx.fillStyle = `rgba(${rCol},${gCol},${bCol},${alpha.toFixed(3)})`;
          ctx.fillText(ch, x, y);
        }
      }

      // 3. Soft white bottom feather so the ASCII wave dissolves effortlessly into the white page below
      const bottomVeil = ctx.createLinearGradient(0, height * 0.74, 0, height);
      bottomVeil.addColorStop(0, 'rgba(255, 255, 255, 0)');
      bottomVeil.addColorStop(0.65, 'rgba(255, 255, 255, 0.58)');
      bottomVeil.addColorStop(1, 'rgba(255, 255, 255, 1)');
      ctx.fillStyle = bottomVeil;
      ctx.fillRect(0, height * 0.74, width, height * 0.26);

      // Subtle warm/cool studio halo right behind the interactive search area
      const halo = ctx.createRadialGradient(
        originX,
        originY,
        16,
        originX,
        originY,
        isDesktop ? 320 : 220
      );
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      halo.addColorStop(0.55, 'rgba(220, 232, 248, 0.28)');
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      if (!prefersReducedMotion && !still) {
        animId = requestAnimationFrame(render);
      }
    };

    drawStatic = () => render(0);
    if (still) {
      render(0);
    } else {
      animId = requestAnimationFrame(render);
    }

    return () => {
      cancelAnimationFrame(animId);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  });
</script>

<canvas
  bind:this={canvas}
  aria-label="Interactive ASCII wave background"
  class="ascii-wave-canvas"
></canvas>

<style>
  .ascii-wave-canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: default;
    user-select: none;
    -webkit-user-select: none;
  }
</style>
