<script lang="ts">
  import { onMount } from 'svelte';

  export let dark = false;
  export let progress = 0.74;
  export let anomalyActive = false;
  export let showPlayhead = false;
  export let focused = false;
  export let pulseCount = 0;
  export let still = false;

  interface Ripple {
    x: number;
    y: number;
    startTime: number;
    strength: number;
  }

  let canvas: HTMLCanvasElement | null = null;
  let darkVal = dark;
  let progressVal = progress;
  let anomalyVal = anomalyActive;
  let showPlayheadVal = showPlayhead;
  let focusTarget = focused;
  let pulseQueue = 0;
  let lastPulse = 0;

  $: darkVal = dark;
  $: progressVal = progress;
  $: anomalyVal = anomalyActive;
  $: showPlayheadVal = showPlayhead;
  $: focusTarget = focused;
  $: if (pulseCount > lastPulse) {
    pulseQueue += 1;
    lastPulse = pulseCount;
  }

  function hash1(n: number): number {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function hash2(ix: number, iy: number): number {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function noise1D(x: number): number {
    const ix = Math.floor(x);
    const fx = x - ix;
    const u = fx * fx * (3 - 2 * fx);
    return hash1(ix) * (1 - u) + hash1(ix + 1) * u;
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

  function fbm1D(x: number, octaves = 4): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      sum += (noise1D(x * freq) * 2 - 1) * amp;
      freq *= 2.07;
      amp *= 0.5;
    }
    return sum;
  }

  function fbm2D(x: number, y: number, octaves = 4): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      sum += noise2D(x * freq, y * freq) * amp;
      freq *= 2.04;
      amp *= 0.48;
    }
    return sum;
  }

  function ridged2D(x: number, y: number, octaves = 4): number {
    let sum = 0;
    let amp = 0.55;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(noise2D(x * freq, y * freq) * 2 - 1);
      sum += n * n * amp;
      freq *= 2.1;
      amp *= 0.48;
    }
    return sum;
  }

  function gauss1D(x: number, c: number, s: number): number {
    const d = (x - c) / s;
    return Math.exp(-0.5 * d * d);
  }

  function gauss2D(x: number, y: number, cx: number, cy: number, sx: number, sy: number): number {
    const dx = (x - cx) / sx;
    const dy = (y - cy) / sy;
    return Math.exp(-0.5 * (dx * dx + dy * dy));
  }

  function tent1D(x: number, c: number, w: number): number {
    const d = Math.abs(x - c) / w;
    return d >= 1 ? 0 : (1 - d) * (1 - d * 0.35);
  }

  function sampleSkyline(u: number): number {
    let h = 0.42;

    h += 0.16 * gauss1D(u, 0.02, 0.075);
    h += 0.19 * gauss1D(u, 0.175, 0.068);
    h -= 0.045 * gauss1D(u, 0.095, 0.042);

    h += 0.36 * tent1D(u, 0.308, 0.115) + 0.09 * gauss1D(u, 0.308, 0.036);
    h += 0.24 * tent1D(u, 0.395, 0.105) + 0.06 * gauss1D(u, 0.395, 0.034);
    h -= 0.065 * gauss1D(u, 0.352, 0.02);

    h += 0.11 * gauss1D(u, 0.495, 0.068);
    h += 0.075 * gauss1D(u, 0.615, 0.055);
    h -= 0.055 * gauss1D(u, 0.68, 0.045);

    h += 0.155 * gauss1D(u, 0.835, 0.085);
    h -= 0.07 * gauss1D(u, 0.925, 0.032);
    h += 0.145 * gauss1D(u, 0.992, 0.055);

    const crags = fbm1D(u * 15.5 + 3.1, 4) * 0.048 + fbm1D(u * 38.0 + 7.4, 2) * 0.016;
    return Math.min(0.98, Math.max(0.18, h + crags));
  }

  function sampleInkDensity(u: number, depthBelowCrest: number, vNorm: number): number {
    let ink = 0.98;

    const diagRibs = ridged2D(u * 15.5 - depthBelowCrest * 8.5, depthBelowCrest * 11.0 + 1.4, 4);
    const crossRibs = ridged2D(u * 11.0 + depthBelowCrest * 5.2, depthBelowCrest * 8.0 + 3.7, 3);
    const fineRock = fbm2D(u * 28.0 + 2.3, depthBelowCrest * 24.0 + 4.1, 3);

    const summitCapGuard = Math.min(1, Math.max(0, (depthBelowCrest - 0.075) / 0.095));

    const heroChuteL = gauss2D(u, depthBelowCrest, 0.275, 0.185, 0.032, 0.095);
    const heroChuteC = gauss2D(u, depthBelowCrest, 0.335, 0.225, 0.036, 0.105);
    const heroChuteLow = gauss2D(u, depthBelowCrest, 0.295, 0.305, 0.052, 0.085);

    const leftSnowFlank = gauss2D(u, depthBelowCrest, 0.115, 0.34, 0.088, 0.125);
    const rightCrestStreaks = gauss2D(u, depthBelowCrest, 0.86, 0.105, 0.082, 0.075);

    const ribCarve = Math.max(0, 1.05 - diagRibs * 1.18 - crossRibs * 0.45);
    const snowAmount =
      ((heroChuteL * 0.95 + heroChuteC * 0.9 + heroChuteLow * 0.72) * summitCapGuard +
        leftSnowFlank * 0.78 +
        rightCrestStreaks * 0.65) *
      (0.32 + 0.92 * ribCarve);

    ink -= snowAmount * (1.02 - fineRock * 0.42);

    const shadowBoost = gauss2D(u, depthBelowCrest, 0.425, 0.16, 0.11, 0.18) * 0.18;
    ink += shadowBoost;

    if (depthBelowCrest < 0.045) {
      const edgeFactor = 1 - depthBelowCrest / 0.045;
      ink = Math.max(ink, 0.78 * edgeFactor + (fineRock - 0.3) * 0.28);
    }

    ink += (fineRock - 0.5) * (0.14 + vNorm * 0.08);
    return Math.min(1, Math.max(0, ink));
  }

  onMount(() => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    interface GridData {
      cols: number;
      rows: number;
      pitchX: number;
      pitchY: number;
      baseDot: number;
      skyline: Float32Array;
      ink: Float32Array;
      jitter: Float32Array;
      depthNorm: Float32Array;
      slopeWarpX: Float32Array;
    }

    let grid: GridData | null = null;

    const buildGrid = () => {
      const pitchX = Math.max(6.8, Math.min(8.8, width / 172));
      const pitchY = pitchX * 0.52;
      const cols = Math.ceil(width / pitchX) + 8;
      const rows = Math.ceil(height / pitchY) + 8;
      const baseDot = pitchX * 0.54;

      const skyline = new Float32Array(cols);
      for (let c = 0; c < cols; c++) {
        const u = (c - 4) / Math.max(1, cols - 8);
        skyline[c] = sampleSkyline(u);
      }

      const total = cols * rows;
      const ink = new Float32Array(total);
      const jitter = new Float32Array(total);
      const depthNorm = new Float32Array(total);
      const slopeWarpX = new Float32Array(total);

      for (let r = 0; r < rows; r++) {
        const yFracFromBottom = 1 - (r - 2) / Math.max(1, rows - 6);
        const stagger = (r & 1) * 0.5;
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const u = (c + stagger - 4) / Math.max(1, cols - 8);
          const ridgeH = sampleSkyline(u);
          const depthBelowCrest = ridgeH - yFracFromBottom;
          depthNorm[idx] = depthBelowCrest;

          if (depthBelowCrest >= -0.06) {
            ink[idx] = sampleInkDensity(u, Math.max(0, depthBelowCrest), Math.max(0, 1 - yFracFromBottom));
          } else {
            ink[idx] = 0;
          }

          const ridgeL = sampleSkyline(u - 0.012);
          const ridgeR = sampleSkyline(u + 0.012);
          slopeWarpX[idx] = (ridgeR - ridgeL) * 12;
          jitter[idx] = hash2(c * 1.73, r * 2.41);
        }
      }

      grid = { cols, rows, pitchX, pitchY, baseDot, skyline, ink, jitter, depthNorm, slopeWarpX };
    };

    let drawStatic: (() => void) | null = null;

    const resize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      buildGrid();
      if (still && drawStatic) drawStatic();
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
      inRange: false,
      targetNormX: 0.5,
      targetNormY: 0.5,
      normX: 0.5,
      normY: 0.5,
      rawX: -9999,
      rawY: -9999,
      smoothX: -9999,
      smoothY: -9999,
      vx: 0,
      vy: 0,
      speedEnergy: 0,
      hoverMix: 0
    };

    const ripples: Ripple[] = [];
    let focusGlowMix = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      pointer.active = true;
      pointer.targetNormX = e.clientX / Math.max(1, window.innerWidth);
      pointer.targetNormY = e.clientY / Math.max(1, window.innerHeight);

      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      const inside = cy > -110 && cy <= rect.height + 40 && cx >= -40 && cx <= rect.width + 40;
      pointer.inRange = inside;

      if (pointer.smoothX < -5000) {
        pointer.smoothX = cx;
        pointer.smoothY = cy;
      }

      const dx = cx - pointer.rawX;
      const dy = cy - pointer.rawY;
      if (Math.abs(dx) < 260 && Math.abs(dy) < 260) {
        pointer.vx = pointer.vx * 0.62 + dx * 0.38;
        pointer.vy = pointer.vy * 0.62 + dy * 0.38;
        const speed = Math.hypot(dx, dy);
        pointer.speedEnergy = Math.min(1, pointer.speedEnergy + speed * 0.016);
      }

      pointer.rawX = cx;
      pointer.rawY = cy;
    };

    const onPointerLeave = () => {
      pointer.inRange = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      if (cy > -60 && cy <= rect.height + 20 && cx >= 0 && cx <= rect.width) {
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
      if (!grid) {
        animId = requestAnimationFrame(render);
        return;
      }

      const nowSec = nowMs * 0.001;
      const t = prefersReducedMotion ? 0 : nowSec - startSec;

      const goalNX = pointer.active && !prefersReducedMotion ? pointer.targetNormX : 0.5;
      const goalNY = pointer.active && !prefersReducedMotion ? pointer.targetNormY : 0.5;
      pointer.normX += (goalNX - pointer.normX) * 0.055;
      pointer.normY += (goalNY - pointer.normY) * 0.055;

      if (pointer.inRange && !prefersReducedMotion) {
        pointer.smoothX += (pointer.rawX - pointer.smoothX) * 0.14;
        pointer.smoothY += (pointer.rawY - pointer.smoothY) * 0.14;
      }
      pointer.hoverMix += ((pointer.inRange && !prefersReducedMotion ? 1 : 0) - pointer.hoverMix) * 0.075;
      pointer.vx *= 0.87;
      pointer.vy *= 0.87;
      pointer.speedEnergy *= 0.935;

      const isDesktop = window.innerWidth >= 1024;
      const originX = isDesktop ? width * 0.34 : width * 0.5;
      const originY = isDesktop ? height * 0.62 : height * 0.45;

      focusGlowMix += ((focusTarget && !prefersReducedMotion ? 1 : 0) - focusGlowMix) * 0.06;

      if (pulseQueue > 0 && !prefersReducedMotion) {
        pulseQueue = 0;
        ripples.push({
          x: originX + (Math.random() - 0.5) * 48,
          y: originY,
          startTime: nowSec,
          strength: 0.95
        });
        if (ripples.length > 6) ripples.shift();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        if (nowSec - ripples[i].startTime > 2.4) ripples.splice(i, 1);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const { cols, rows, pitchX, pitchY, baseDot, ink, jitter, depthNorm, slopeWarpX } = grid;

      const globalShiftX = (pointer.normX - 0.5) * -22;
      const globalShiftY = (pointer.normY - 0.5) * -10;

      const interactRadius = Math.max(155, Math.min(245, width * 0.175));
      const invRadiusSq = 1 / (interactRadius * interactRadius);
      const maxDistSq = interactRadius * interactRadius * 1.75;

      const hasPlayhead = showPlayheadVal;
      const playheadX = width * (0.06 + progressVal * 0.88);
      const anomaly = anomalyVal;

      if (hasPlayhead) {
        ctx.save();
        ctx.strokeStyle = anomaly ? 'rgba(180, 83, 9, 0.34)' : 'rgba(26, 86, 255, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(playheadX, 12);
        ctx.lineTo(playheadX, height - 10);
        ctx.stroke();
        ctx.restore();
      }

      const isDark = darkVal;

      for (let r = 0; r < rows; r++) {
        const yBase = (r - 2) * pitchY;
        const yNorm = yBase / Math.max(1, height);
        const stagger = (r & 1) * (pitchX * 0.5);

        const depthParallax = 0.45 + yNorm * 0.95;

        const mistStart = 0.64;
        const mistFactor =
          yNorm <= mistStart
            ? 0
            : Math.min(0.92, Math.pow((yNorm - mistStart) / (1 - mistStart), 1.35));

        if (mistFactor >= 0.985) continue;

        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const depth = depthNorm[idx];

          if (depth < -0.055) continue;

          const u = (c - 4) / Math.max(1, cols - 8);

          const ambientWave =
            Math.sin(u * 9.0 + t * 0.85 + yNorm * 3.2) * 0.009 +
            Math.cos(u * 17.0 - t * 0.55 + yNorm * 4.5) * 0.0045;

          const effectiveDepth = depth + ambientWave;
          if (effectiveDepth < 0) continue;

          let sx = (c - 4) * pitchX + stagger + globalShiftX * depthParallax + slopeWarpX[idx] * 0.18;
          let sy = yBase + globalShiftY * depthParallax - ambientWave * height * 0.42;

          let cursorInfluence = 0;
          let waveCrest = 0;

          if (pointer.hoverMix > 0.004) {
            const dx = sx - pointer.smoothX;
            const dy = sy - pointer.smoothY;
            const distSq = dx * dx + dy * dy;

            if (distSq < maxDistSq) {
              const dist = Math.sqrt(distSq);
              const falloff = Math.exp(-distSq * invRadiusSq * 2.1);
              cursorInfluence = falloff * pointer.hoverMix;

              const wave = Math.sin(dist * 0.052 - t * 4.8) * 0.5 + 0.5;
              const lift = (13 + pointer.speedEnergy * 13) * cursorInfluence * (0.6 + 0.55 * wave);

              sy -= lift;

              const invDist = dist > 0.5 ? 1 / dist : 0;
              sx += (dx * invDist * 4.5 + pointer.vx * 0.28) * cursorInfluence;
              sy += pointer.vy * 0.14 * cursorInfluence;

              waveCrest = wave * cursorInfluence;
            }
          }

          for (let ri = 0; ri < ripples.length; ri++) {
            const rip = ripples[ri];
            const age = nowSec - rip.startTime;
            const ringRadius = age * 360;
            const dx = sx - rip.x;
            const dy = sy - rip.y;
            const dist = Math.hypot(dx, dy);
            const band = Math.abs(dist - ringRadius);
            if (band < 76) {
              const env = Math.cos((band / 76) * Math.PI * 0.5);
              const decay = Math.max(0, 1 - age / 2.4);
              const pulse = env * env * decay * rip.strength;
              sy -= pulse * 18;
              waveCrest = Math.min(1, waveCrest + pulse * 0.9);
            }
          }

          const dxOrig = sx - originX;
          const dyOrig = originY - sy;
          let focusEmanation = 0;
          if (!prefersReducedMotion && dyOrig > -20) {
            const plumeWidth = isDesktop ? 260 : 185;
            const horizEnv = Math.exp(-(dxOrig * dxOrig) / (2 * plumeWidth * plumeWidth));
            const vertEnv = Math.exp(-Math.max(0, dyOrig) / (height * 0.72));
            const risingWave = Math.sin(dyOrig * 0.036 - t * 2.1) * 0.5 + 0.5;
            const plume = horizEnv * vertEnv * (0.28 + focusGlowMix * 0.72);
            sy -= plume * (4.5 + risingWave * 5.5);
            focusEmanation = plume * risingWave;
          }

          if (sx < -8 || sx > width + 8 || sy < -12 || sy > height + 8) continue;

          let cellInk = ink[idx];

          if (effectiveDepth < 0.018) {
            const crestEdge = effectiveDepth / 0.018;
            if (jitter[idx] > crestEdge * 0.95 + 0.15) continue;
          }

          const snowThreshold = 0.28 - waveCrest * 0.14;
          if (cellInk < snowThreshold) {
            if (jitter[idx] > cellInk * 1.45) continue;
            cellInk = Math.max(0.28, cellInk * 1.35);
          }

          const sizeFactor = 0.42 + Math.min(1, cellInk) * 0.62;
          const hoverScale = 1 + cursorInfluence * 0.18 + waveCrest * 0.14;
          const dotSize = baseDot * sizeFactor * hoverScale * (1 - mistFactor * 0.14);

          if (dotSize < 0.8) continue;

          const baseGray = isDark
            ? Math.round(238 - (1 - cellInk) * 72 - mistFactor * 195)
            : Math.round(14 + (1 - cellInk) * 58 + mistFactor * 218);
          const alpha = Math.min(
            isDark ? 0.92 : 0.98,
            (isDark ? 0.72 + cellInk * 0.22 : 0.82 + cellInk * 0.18) * (1 - mistFactor * 0.92)
          );

          if (alpha < 0.025) continue;

          const playheadDist = Math.abs(sx - playheadX);
          const playheadGlow =
            hasPlayhead && playheadDist < 42
              ? Math.cos((playheadDist / 42) * Math.PI * 0.5) * 0.65
              : 0;

          const activeGlow = Math.max(
            waveCrest,
            playheadGlow * 0.65,
            focusEmanation * (0.4 + focusGlowMix * 0.65)
          );
          if (activeGlow > 0.1) {
            const tint = Math.min(isDark ? 0.78 : 0.65, (activeGlow - 0.1) * 0.85);
            const targetR = anomaly && playheadGlow > waveCrest ? 180 : isDark ? 74 : 30;
            const targetG = anomaly && playheadGlow > waveCrest ? 83 : isDark ? 120 : 86;
            const targetB = anomaly && playheadGlow > waveCrest ? 9 : 255;
            const rCol = Math.round(baseGray * (1 - tint) + targetR * tint);
            const gCol = Math.round(baseGray * (1 - tint) + targetG * tint);
            const bCol = Math.round(baseGray * (1 - tint) + targetB * tint);
            ctx.fillStyle = `rgba(${rCol},${gCol},${bCol},${alpha.toFixed(3)})`;
          } else {
            ctx.fillStyle = `rgba(${baseGray},${baseGray},${Math.min(255, baseGray + (isDark ? 8 : 2))},${alpha.toFixed(3)})`;
          }

          const half = dotSize * 0.5;
          if (cursorInfluence > 0.12 || waveCrest > 0.18) {
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(0.18 + cursorInfluence * 0.34 + waveCrest * 0.24);
            ctx.fillRect(-half, -half, dotSize, dotSize);
            ctx.restore();
          } else {
            ctx.fillRect(sx - half, sy - half, dotSize, dotSize);
          }
        }
      }

      // Soft feather mist at bottom so mountain blends cleanly into the page
      const veilRgb = isDark ? '22, 22, 22' : '255, 255, 255';
      const veil = ctx.createLinearGradient(0, height * 0.7, 0, height);
      veil.addColorStop(0, `rgba(${veilRgb}, 0)`);
      veil.addColorStop(0.62, `rgba(${veilRgb}, 0.45)`);
      veil.addColorStop(1, `rgba(${veilRgb}, 0.98)`);
      ctx.fillStyle = veil;
      ctx.fillRect(0, height * 0.7, width, height * 0.3);

      // Subtle atmospheric cobalt blue aura rising from the interactive search origin
      const auraRadius = isDesktop ? 310 : 220;
      const aura = ctx.createRadialGradient(
        originX,
        originY,
        14,
        originX,
        originY,
        auraRadius
      );
      const blueAlpha = isDark ? 0.16 + focusGlowMix * 0.14 : 0.045 + focusGlowMix * 0.085;
      aura.addColorStop(0, `rgba(30, 86, 255, ${blueAlpha.toFixed(3)})`);
      aura.addColorStop(0.48, `rgba(11, 42, 143, ${(blueAlpha * 0.55).toFixed(3)})`);
      aura.addColorStop(1, `rgba(${veilRgb}, 0)`);
      ctx.fillStyle = aura;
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
  aria-label="Interactive halftone mountain terrain"
  class="mountain-canvas"
></canvas>

<style>
  .mountain-canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: default;
    user-select: none;
    -webkit-user-select: none;
  }
</style>
