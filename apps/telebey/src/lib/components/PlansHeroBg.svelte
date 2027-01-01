<script lang="ts">
  import { onMount } from 'svelte';

  let canvas: HTMLCanvasElement | null = null;
  let parallaxX = 0;
  let parallaxY = 0;

  interface Spark {
    phase: number;
    speed: number;
    arcLift: number;
    size: number;
    gold: boolean;
  }

  const SPARKS: Spark[] = [
    { phase: 0.0, speed: 0.32, arcLift: -28, size: 3.4, gold: true },
    { phase: 0.24, speed: 0.29, arcLift: 18, size: 2.8, gold: false },
    { phase: 0.48, speed: 0.35, arcLift: -16, size: 3.2, gold: true },
    { phase: 0.72, speed: 0.31, arcLift: 26, size: 2.6, gold: false },
    { phase: 0.9, speed: 0.27, arcLift: -6, size: 2.4, gold: true }
  ];

  onMount(() => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const pointer = { active: false, tx: 0.5, ty: 0.5, nx: 0.5, ny: 0.5 };

    const resize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    };

    resize();
    window.addEventListener('resize', resize);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
    }

    const onPointerMove = (e: PointerEvent) => {
      pointer.active = true;
      pointer.tx = e.clientX / Math.max(1, window.innerWidth);
      pointer.ty = e.clientY / Math.max(1, window.innerHeight);
    };
    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startSec = performance.now() * 0.001;

    const render = (nowMs: number) => {
      const t = prefersReducedMotion ? 0 : nowMs * 0.001 - startSec;
      const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

      const gx = pointer.active && !prefersReducedMotion ? pointer.tx : 0.5;
      const gy = pointer.active && !prefersReducedMotion ? pointer.ty : 0.5;
      pointer.nx += (gx - pointer.nx) * 0.05;
      pointer.ny += (gy - pointer.ny) * 0.05;

      parallaxX = (pointer.nx - 0.5) * -14;
      parallaxY = (pointer.ny - 0.5) * -9;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Coordinates of the eSIM card -> smartphone transfer zone on the right artwork area
      const isDesktop = width >= 820;
      const cardX = isRtl
        ? isDesktop ? width * 0.34 : width * 0.65
        : isDesktop ? width * 0.66 : width * 0.35;
      const phoneX = isRtl
        ? isDesktop ? width * 0.16 : width * 0.25
        : isDesktop ? width * 0.84 : width * 0.75;
      const midY = height * 0.48;

      // 1. Expanding wireless eSIM signal pulses between eSIM card and smartphone
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.34 + i / 3) % 1;
        const r = 18 + p * (isDesktop ? 135 : 95);
        const alpha = Math.sin(p * Math.PI) * 0.34;
        ctx.beginPath();
        ctx.arc((cardX + phoneX) * 0.5, midY, r, 0, Math.PI * 2);
        ctx.strokeStyle = i % 2 === 0 ? `rgba(56, 149, 161, ${alpha.toFixed(3)})` : `rgba(246, 193, 92, ${(alpha * 1.15).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 2. Flowing eSIM activation sparks gliding from the eSIM chip into the smartphone screen
      for (const s of SPARKS) {
        const u = (t * s.speed + s.phase) % 1;
        const inv = 1 - u;
        const cx = (cardX + phoneX) * 0.5;
        const cy = midY + s.arcLift * (isDesktop ? 1.4 : 0.9);
        const x = inv * inv * cardX + 2 * inv * u * cx + u * u * phoneX;
        const y = inv * inv * (midY + 4) + 2 * inv * u * cy + u * u * (midY - 6);
        const alpha = Math.sin(u * Math.PI) * 0.85;

        const glow = ctx.createRadialGradient(x, y, 0.5, x, y, s.size * 3.8);
        if (s.gold) {
          glow.addColorStop(0, `rgba(246, 193, 92, ${alpha.toFixed(3)})`);
          glow.addColorStop(1, 'rgba(246, 193, 92, 0)');
        } else {
          glow.addColorStop(0, `rgba(56, 149, 161, ${alpha.toFixed(3)})`);
          glow.addColorStop(1, 'rgba(56, 149, 161, 0)');
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, s.size * 3.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = s.gold ? `rgba(255, 224, 138, ${alpha.toFixed(3)})` : `rgba(118, 210, 220, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Soft warm ambient shimmer motes across the backdrop
      for (let i = 0; i < 14; i++) {
        const fx = ((Math.sin(i * 19.7) * 43758.5453) % 1 + 1) % 1;
        const fy = ((Math.sin(i * 41.3) * 43758.5453) % 1 + 1) % 1;
        const x = fx * width + Math.sin(t * 0.45 + i) * 16;
        const y = fy * height * 0.82 + Math.cos(t * 0.38 + i * 1.4) * 10;
        const a = (Math.sin(t * 0.9 + i * 2.1) * 0.5 + 0.5) * 0.24;
        ctx.fillStyle = i % 2 === 0 ? `rgba(246, 193, 92, ${a.toFixed(3)})` : `rgba(56, 149, 161, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
        ctx.fill();
      }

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

<div class="plans-bg" aria-hidden="true">
  <div
    class="plans-bg-art"
    style="transform: translate3d({parallaxX.toFixed(1)}px, {parallaxY.toFixed(1)}px, 0)"
  >
    <img src="/plans-esim-bg.jpg?v=3" alt="" class="plans-bg-img" decoding="async" />
  </div>
  <canvas bind:this={canvas} class="plans-bg-canvas"></canvas>
  <div class="plans-bg-wash"></div>
  <div class="plans-bg-bottom"></div>
</div>

<style>
  .plans-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: hidden;
    background: #f3e0c2;
    pointer-events: none;
  }

  .plans-bg-art {
    position: absolute;
    inset: -14px;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    transition: transform 180ms ease-out;
  }

  .plans-bg-img {
    height: 112%;
    width: auto;
    max-width: none;
    object-fit: cover;
    object-position: center;
    opacity: 0.96;
    animation: esimHeroDrift 14s ease-in-out infinite;
    will-change: transform;
  }

  :global([dir='rtl']) .plans-bg-img {
    transform: scaleX(-1);
    animation: esimHeroDriftRtl 14s ease-in-out infinite;
  }

  .plans-bg-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }

  .plans-bg-wash {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      rgba(243, 224, 194, 0.98) 0%,
      rgba(243, 224, 194, 0.93) 36%,
      rgba(243, 224, 194, 0.52) 56%,
      rgba(243, 224, 194, 0.04) 76%,
      rgba(243, 224, 194, 0) 100%
    );
  }

  :global([dir='rtl']) .plans-bg-wash {
    background: linear-gradient(
      270deg,
      rgba(243, 224, 194, 0.98) 0%,
      rgba(243, 224, 194, 0.93) 36%,
      rgba(243, 224, 194, 0.52) 56%,
      rgba(243, 224, 194, 0.04) 76%,
      rgba(243, 224, 194, 0) 100%
    );
  }

  .plans-bg-bottom {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    height: 22%;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.72) 72%, #ffffff 100%);
  }

  @keyframes esimHeroDrift {
    0%, 100% {
      transform: scale(1) translate3d(0, 0, 0);
    }
    50% {
      transform: scale(1.045) translate3d(-10px, -6px, 0);
    }
  }

  @keyframes esimHeroDriftRtl {
    0%, 100% {
      transform: scaleX(-1) scale(1) translate3d(0, 0, 0);
    }
    50% {
      transform: scaleX(-1) scale(1.045) translate3d(-10px, -6px, 0);
    }
  }

  @media (max-width: 820px) {
    .plans-bg-art {
      justify-content: center;
      align-items: flex-end;
    }

    .plans-bg-img {
      width: 112%;
      height: 112%;
      object-fit: cover;
      object-position: 62% center;
      opacity: 0.48;
    }

    .plans-bg-wash {
      background: linear-gradient(
        180deg,
        rgba(243, 224, 194, 0.9) 0%,
        rgba(243, 224, 194, 0.76) 55%,
        rgba(243, 224, 194, 0.45) 100%
      );
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .plans-bg-img {
      animation: none !important;
    }
  }
</style>
