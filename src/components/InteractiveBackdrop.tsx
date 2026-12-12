import { useEffect, useRef } from 'react';

interface ApertureRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

function parseCssColorRgb(rawColor: string): [number, number, number] {
  const clean = rawColor.trim();
  if (/^#[0-9a-f]{6}$/i.test(clean)) {
    return [
      parseInt(clean.slice(1, 3), 16),
      parseInt(clean.slice(3, 5), 16),
      parseInt(clean.slice(5, 7), 16),
    ];
  }
  if (/^#[0-9a-f]{3}$/i.test(clean)) {
    return [
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
      parseInt(clean[3] + clean[3], 16),
    ];
  }
  return [237, 230, 218];
}

export function InteractiveBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rawCtx = canvas.getContext('2d');
    if (!rawCtx) return;
    const ctx: CanvasRenderingContext2D = rawCtx;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    const spacing = 44;

    interface GridPoint {
      ox: number;
      oy: number;
      x: number;
      y: number;
      vx: number;
      vy: number;
    }

    let points: GridPoint[] = [];
    const pointer = {
      x: -9999,
      y: -9999,
      vx: 0,
      vy: 0,
      active: false,
      down: false,
    };
    const rings: ApertureRing[] = [];
    let accentRgb: [number, number, number] = [237, 230, 218];
    let rafId = 0;
    let running = false;

    const syncAccent = () => {
      const val = getComputedStyle(document.documentElement)
        .getPropertyValue('--lux-accent')
        .trim();
      accentRgb = parseCssColorRgb(val);
    };

    const drawStatic = () => {
      ctx.clearRect(0, 0, width, height);
      const [ar, ag, ab] = accentRgb;

      // Quiet studio spotlight centered behind the hero command surface
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.44,
        0,
        width * 0.5,
        height * 0.44,
        Math.max(width, height) * 0.56,
      );
      grad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, 0.062)`);
      grad.addColorStop(0.45, `rgba(${ar}, ${ag}, ${ab}, 0.018)`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Precision studio aperture halo behind command bar
      ctx.beginPath();
      ctx.arc(width * 0.5, height * 0.46, Math.min(width, height) * 0.34, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, 0.045)`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Machined micro-matrix ticks (architectural precision, zero constellation clutter)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        ctx.fillRect(pt.x - 0.75, pt.y - 0.75, 1.5, 1.5);
      }
    };

    const rebuild = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, rect.width || window.innerWidth);
      height = Math.max(320, rect.height || window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cols = Math.ceil(width / spacing) + 2;
      const rows = Math.ceil(height / spacing) + 2;
      const offsetX = ((width % spacing) - spacing) * 0.5;
      const offsetY = ((height % spacing) - spacing) * 0.5;

      const next: GridPoint[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const ox = offsetX + c * spacing;
          const oy = offsetY + r * spacing;
          next.push({ ox, oy, x: ox, y: oy, vx: 0, vy: 0 });
        }
      }
      points = next;
      drawStatic();
    };

    const wakeLoop = () => {
      if (reducedMotion || running) return;
      running = true;
      rafId = window.requestAnimationFrame(tick);
    };

    syncAccent();
    rebuild();
    if (reducedMotion) return;

    const spawnRing = (rx: number, ry: number, alpha = 0.42) => {
      rings.push({
        x: rx,
        y: ry,
        radius: 10,
        maxRadius: Math.max(width, height) * 0.42,
        alpha,
      });
      if (rings.length > 4) rings.shift();
      wakeLoop();
    };

    const onPointerMove = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ev.clientX - rect.left;
      const ny = ev.clientY - rect.top;
      if (pointer.active) {
        pointer.vx = Math.max(-14, Math.min(14, (nx - pointer.x) * 0.35));
        pointer.vy = Math.max(-14, Math.min(14, (ny - pointer.y) * 0.35));
      }
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = true;
      wakeLoop();
    };

    const onPointerDown = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const rx = ev.clientX - rect.left;
      const ry = ev.clientY - rect.top;
      pointer.x = rx;
      pointer.y = ry;
      pointer.active = true;
      pointer.down = true;
      spawnRing(rx, ry, 0.46);
    };

    const onPointerUp = () => {
      pointer.down = false;
      wakeLoop();
    };

    const onPointerLeave = () => {
      pointer.active = false;
      pointer.down = false;
      wakeLoop();
    };

    const onKeyPulse = (ev: KeyboardEvent) => {
      if (ev.key.length === 1 && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
        spawnRing(width * 0.5, height * 0.48, 0.16);
      }
    };

    const onResize = () => {
      syncAccent();
      rebuild();
      wakeLoop();
    };

    const themeObserver = new MutationObserver(() => {
      syncAccent();
      wakeLoop();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style'],
    });

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('keydown', onKeyPulse, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    window.addEventListener('resize', onResize);

    const influence = 195;
    const influenceSq = influence * influence;

    function tick() {
      if (document.hidden) {
        running = false;
        return;
      }

      ctx.clearRect(0, 0, width, height);
      const [ar, ag, ab] = accentRgb;

      // Soft cursor specular lighting over machined obsidian surface
      const sx = pointer.active ? pointer.x : width * 0.5;
      const sy = pointer.active ? pointer.y : height * 0.42;
      const sRadius = pointer.active ? 290 : Math.max(width, height) * 0.48;
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, sRadius);
      grad.addColorStop(
        0,
        `rgba(${ar}, ${ag}, ${ab}, ${pointer.active ? (pointer.down ? 0.11 : 0.068) : 0.04})`,
      );
      grad.addColorStop(0.55, `rgba(${ar}, ${ag}, ${ab}, 0.012)`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Single precision aperture pulse on interaction
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        rg.radius += 7.5;
        rg.alpha *= 0.945;
        if (rg.alpha < 0.015 || rg.radius > rg.maxRadius) {
          rings.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${rg.alpha * 0.34})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Subtle tactile matrix field (reacts physically without messy web lines)
      let totalMotion = 0;
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        let fx = (pt.ox - pt.x) * 0.11;
        let fy = (pt.oy - pt.y) * 0.11;
        let lum = 0;

        if (pointer.active) {
          const dx = pt.x - pointer.x;
          const dy = pt.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < influenceSq && d2 > 0.01) {
            const dist = Math.sqrt(d2);
            const t = 1 - dist / influence;
            lum = t * t;
            const dir = pointer.down ? -1 : 1;
            const force = t * (pointer.down ? 2.8 : 1.7) * dir;
            fx += (dx / dist) * force + pointer.vx * t * 0.08;
            fy += (dy / dist) * force + pointer.vy * t * 0.08;
          }
        }

        for (let r = 0; r < rings.length; r++) {
          const rg = rings[r];
          const dx = pt.x - rg.x;
          const dy = pt.y - rg.y;
          const dist = Math.hypot(dx, dy);
          const band = Math.abs(dist - rg.radius);
          if (band < 36 && dist > 1) {
            const wave = (1 - band / 36) * rg.alpha * 4.2;
            fx += (dx / dist) * wave;
            fy += (dy / dist) * wave;
            lum = Math.max(lum, (1 - band / 36) * rg.alpha * 0.9);
          }
        }

        pt.vx = (pt.vx + fx) * 0.78;
        pt.vy = (pt.vy + fy) * 0.78;
        pt.x += pt.vx;
        pt.y += pt.vy;

        totalMotion +=
          Math.abs(pt.vx) +
          Math.abs(pt.vy) +
          Math.abs(pt.x - pt.ox) +
          Math.abs(pt.y - pt.oy);

        if (lum > 0.03) {
          const size = 1.5 + lum * 1.9;
          ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.09 + lum * 0.56})`;
          ctx.fillRect(pt.x - size * 0.5, pt.y - size * 0.5, size, size);
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
          ctx.fillRect(pt.x - 0.75, pt.y - 0.75, 1.5, 1.5);
        }
      }

      pointer.vx *= 0.84;
      pointer.vy *= 0.84;

      if (!pointer.active && rings.length === 0 && totalMotion < 0.25) {
        for (let i = 0; i < points.length; i++) {
          points[i].x = points[i].ox;
          points[i].y = points[i].oy;
          points[i].vx = 0;
          points[i].vy = 0;
        }
        drawStatic();
        running = false;
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyPulse);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full"
    />
  );
}
