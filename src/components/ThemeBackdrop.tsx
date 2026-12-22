import React, { useEffect, useRef } from 'react';
import { SiteThemeId } from '../types';

interface ThemeBackdropProps {
  theme: SiteThemeId;
}

interface Particle {
  x: number;
  y: number;
  size: number;
  speedX: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  rotation: number;
  rotSpeed: number;
  color: string;
  secondaryColor?: string;
  kind?: 'primary' | 'secondary';
}

interface Sparkle {
  x: number;
  y: number;
  size: number;
  age: number;
  duration: number;
  maxAlpha: number;
  color: string;
}

const NEW_YEARS_COLORS = ['#facc15', '#fde68a', '#e5e7eb', '#d4af37', '#fef3c7'];
const EASTER_COLORS = ['#f9a8d4', '#c4b5fd', '#99f6e4', '#fde68a', '#fbcfe8'];
const VALENTINES_COLORS = ['#f43f5e', '#fb7185', '#e11d48', '#fda4af'];
const AUTUMN_COLORS = ['#f97316', '#d97706', '#dc2626', '#eab308', '#b45309'];
const HALLOWEEN_EMBER_COLORS = ['#f97316', '#fb923c', '#fbbf24', '#ea580c'];

function drawHeart(ctx: CanvasRenderingContext2D, size: number) {
  const s = size;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(-s * 0.55, -s * 0.15, -s * 1.1, s * 0.35, 0, s * 1.05);
  ctx.bezierCurveTo(s * 1.1, s * 0.35, s * 0.55, -s * 0.15, 0, s * 0.35);
  ctx.closePath();
  ctx.fill();
}

function drawLeaf(ctx: CanvasRenderingContext2D, size: number) {
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size * 0.72, -size * 0.3, size * 0.32, size * 0.58);
  ctx.quadraticCurveTo(0, size * 0.85, 0, size);
  ctx.quadraticCurveTo(0, size * 0.85, -size * 0.32, size * 0.58);
  ctx.quadraticCurveTo(-size * 0.72, -size * 0.3, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.7);
  ctx.lineTo(0, size * 1.25);
  ctx.stroke();
}

function drawBat(ctx: CanvasRenderingContext2D, size: number, wingFlap: number) {
  const flap = Math.sin(wingFlap) * size * 0.28;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.12);
  // Left wing
  ctx.quadraticCurveTo(-size * 0.55, -size * 0.65 + flap, -size * 1.35, -size * 0.1 + flap * 1.2);
  ctx.quadraticCurveTo(-size * 0.9, size * 0.18, -size * 0.68, size * 0.05);
  ctx.quadraticCurveTo(-size * 0.38, size * 0.25, -size * 0.18, size * 0.12);
  // Body bottom
  ctx.quadraticCurveTo(0, size * 0.32, size * 0.18, size * 0.12);
  // Right wing
  ctx.quadraticCurveTo(size * 0.38, size * 0.25, size * 0.68, size * 0.05);
  ctx.quadraticCurveTo(size * 0.9, size * 0.18, size * 1.35, -size * 0.1 + flap * 1.2);
  ctx.quadraticCurveTo(size * 0.55, -size * 0.65 + flap, 0, -size * 0.12);
  ctx.closePath();
  ctx.fill();
}

function drawPetal(ctx: CanvasRenderingContext2D, size: number) {
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.55, size * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
}

export const ThemeBackdrop: React.FC<ThemeBackdropProps> = ({ theme }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (theme === 'normal') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionQuery.matches) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const isMobile = width < 640;

    // Pre-rendered soft circular glow sprite (used by Christmas snow & Halloween embers)
    const createGlowSprite = (rgb: string) => {
      const spriteSize = 32;
      const sprite = document.createElement('canvas');
      sprite.width = spriteSize;
      sprite.height = spriteSize;
      const sctx = sprite.getContext('2d');
      if (sctx) {
        const half = spriteSize / 2;
        const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, `rgba(${rgb}, 1)`);
        grad.addColorStop(0.45, `rgba(${rgb}, 0.7)`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        sctx.fillStyle = grad;
        sctx.fillRect(0, 0, spriteSize, spriteSize);
      }
      return sprite;
    };

    const snowSprite = theme === 'christmas' ? createGlowSprite('255, 255, 255') : null;
    const emberSprite = theme === 'halloween' ? createGlowSprite('249, 115, 22') : null;

    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    // Initialize particles per theme
    const particles: Particle[] = [];
    const sparkles: Sparkle[] = [];

    if (theme === 'christmas') {
      const count = isMobile ? 38 : 65;
      for (let i = 0; i < count; i++) {
        const depth = Math.random();
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: 0.9 + depth * 1.9,
          speedX: 0,
          speedY: 18 + depth * 34,
          swayAmp: 10 + depth * 18,
          swayFreq: 0.45 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.16 + depth * 0.38,
          rotation: 0,
          rotSpeed: 0,
          color: '#ffffff',
        });
      }
    } else if (theme === 'new_years') {
      const count = isMobile ? 28 : 48;
      for (let i = 0; i < count; i++) {
        const depth = Math.random();
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: 2.2 + depth * 2.8,
          speedX: (Math.random() - 0.5) * 8,
          speedY: 16 + depth * 28,
          swayAmp: 12 + depth * 18,
          swayFreq: 0.6 + Math.random() * 0.7,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.22 + depth * 0.36,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 2.8,
          color: pick(NEW_YEARS_COLORS),
        });
      }
      const sparkleCount = isMobile ? 10 : 18;
      for (let i = 0; i < sparkleCount; i++) {
        sparkles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: 2.5 + Math.random() * 3.5,
          age: Math.random() * 3.2,
          duration: 2.2 + Math.random() * 2.4,
          maxAlpha: 0.25 + Math.random() * 0.4,
          color: pick(['#facc15', '#fef08a', '#ffffff']),
        });
      }
    } else if (theme === 'halloween') {
      const emberCount = isMobile ? 26 : 44;
      for (let i = 0; i < emberCount; i++) {
        const depth = Math.random();
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: 1.4 + depth * 2.4,
          speedX: (Math.random() - 0.5) * 6,
          speedY: -(14 + depth * 26), // rising embers
          swayAmp: 10 + depth * 16,
          swayFreq: 0.55 + Math.random() * 0.6,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.2 + depth * 0.42,
          rotation: 0,
          rotSpeed: 0,
          color: pick(HALLOWEEN_EMBER_COLORS),
          kind: 'primary',
        });
      }
      const batCount = isMobile ? 3 : 6;
      for (let i = 0; i < batCount; i++) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        particles.push({
          x: Math.random() * width,
          y: height * (0.1 + Math.random() * 0.45),
          size: 6 + Math.random() * 4.5,
          speedX: dir * (22 + Math.random() * 24),
          speedY: 0,
          swayAmp: 8 + Math.random() * 14,
          swayFreq: 0.9 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.2 + Math.random() * 0.2,
          rotation: 0,
          rotSpeed: 5.5 + Math.random() * 2.2, // wing flap speed
          color: '#a1a1aa',
          kind: 'secondary',
        });
      }
    } else if (theme === 'easter') {
      const count = isMobile ? 24 : 42;
      for (let i = 0; i < count; i++) {
        const depth = Math.random();
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: 2.6 + depth * 3.0,
          speedX: (Math.random() - 0.5) * 6,
          speedY: 14 + depth * 22,
          swayAmp: 14 + depth * 22,
          swayFreq: 0.5 + Math.random() * 0.6,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.18 + depth * 0.28,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 1.4,
          color: pick(EASTER_COLORS),
        });
      }
    } else if (theme === 'valentines') {
      const count = isMobile ? 18 : 30;
      for (let i = 0; i < count; i++) {
        const depth = Math.random();
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: 3.4 + depth * 4.2,
          speedX: 0,
          speedY: -(12 + depth * 22), // gently rising hearts
          swayAmp: 12 + depth * 18,
          swayFreq: 0.5 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.14 + depth * 0.24,
          rotation: (Math.random() - 0.5) * 0.35,
          rotSpeed: 0,
          color: pick(VALENTINES_COLORS),
        });
      }
    } else if (theme === 'autumn') {
      const count = isMobile ? 20 : 34;
      for (let i = 0; i < count; i++) {
        const depth = Math.random();
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: 4 + depth * 4.4,
          speedX: 8 + Math.random() * 12,
          speedY: 20 + depth * 26,
          swayAmp: 18 + depth * 26,
          swayFreq: 0.65 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.22 + depth * 0.34,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 1.8,
          color: pick(AUTUMN_COLORS),
          secondaryColor: 'rgba(69, 26, 3, 0.45)',
        });
      }
    }

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      if (theme === 'christmas' && snowSprite) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.speedY * dt;
          let drawX = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
          if (p.y - p.size * 2 > height) {
            p.y = -p.size * 2;
            p.x = Math.random() * width;
            drawX = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
          }
          if (drawX < -10) drawX += width + 20;
          if (drawX > width + 10) drawX -= width + 20;
          const drawSize = p.size * 3.2;
          ctx.globalAlpha = p.alpha;
          ctx.drawImage(snowSprite, drawX - drawSize * 0.5, p.y - drawSize * 0.5, drawSize, drawSize);
        }
      } else if (theme === 'new_years') {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.speedY * dt;
          p.x += p.speedX * dt;
          p.rotation += p.rotSpeed * dt;
          const drawX = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
          if (p.y > height + 16) {
            p.y = -16;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;

          const spinWidth = Math.max(0.25, Math.abs(Math.cos(p.rotation * 1.4)));
          ctx.save();
          ctx.translate(drawX, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * spinWidth, -p.size * 0.35, p.size * 2 * spinWidth, p.size * 0.7);
          ctx.restore();
        }
        for (let i = 0; i < sparkles.length; i++) {
          const s = sparkles[i];
          s.age += dt;
          if (s.age >= s.duration) {
            s.age = 0;
            s.x = Math.random() * width;
            s.y = Math.random() * height;
            s.duration = 2.0 + Math.random() * 2.5;
          }
          const t = s.age / s.duration;
          const a = Math.sin(t * Math.PI) * s.maxAlpha;
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.globalAlpha = a;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.moveTo(0, -s.size);
          ctx.quadraticCurveTo(0, 0, s.size, 0);
          ctx.quadraticCurveTo(0, 0, 0, s.size);
          ctx.quadraticCurveTo(0, 0, -s.size, 0);
          ctx.quadraticCurveTo(0, 0, 0, -s.size);
          ctx.fill();
          ctx.restore();
        }
      } else if (theme === 'halloween') {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          if (p.kind === 'secondary') {
            p.x += p.speedX * dt;
            const drawY = p.y + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
            if (p.speedX > 0 && p.x > width + 40) {
              p.x = -40;
              p.y = height * (0.08 + Math.random() * 0.45);
            } else if (p.speedX < 0 && p.x < -40) {
              p.x = width + 40;
              p.y = height * (0.08 + Math.random() * 0.45);
            }
            ctx.save();
            ctx.translate(p.x, drawY);
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            drawBat(ctx, p.size, elapsed * p.rotSpeed + p.phase);
            ctx.restore();
          } else {
            p.y += p.speedY * dt;
            p.x += p.speedX * dt;
            let drawX = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
            if (p.y < -20) {
              p.y = height + 20;
              p.x = Math.random() * width;
              drawX = p.x;
            }
            if (drawX < -10) drawX += width + 20;
            if (drawX > width + 10) drawX -= width + 20;
            if (emberSprite) {
              const drawSize = p.size * 3.8;
              ctx.globalAlpha = p.alpha * 0.85;
              ctx.drawImage(
                emberSprite,
                drawX - drawSize * 0.5,
                p.y - drawSize * 0.5,
                drawSize,
                drawSize
              );
            }
            ctx.globalAlpha = Math.min(1, p.alpha * 1.15);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(drawX, p.y, p.size * 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (theme === 'easter') {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.speedY * dt;
          p.x += p.speedX * dt;
          p.rotation += p.rotSpeed * dt;
          const drawX = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
          if (p.y > height + 16) {
            p.y = -16;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;

          ctx.save();
          ctx.translate(drawX, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          drawPetal(ctx, p.size);
          ctx.restore();
        }
      } else if (theme === 'valentines') {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.speedY * dt;
          const drawX = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
          if (p.y < -24) {
            p.y = height + 24;
            p.x = Math.random() * width;
          }
          ctx.save();
          ctx.translate(drawX, p.y);
          ctx.rotate(p.rotation + Math.sin(elapsed * 0.9 + p.phase) * 0.12);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          drawHeart(ctx, p.size);
          ctx.restore();
        }
      } else if (theme === 'autumn') {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.speedY * dt;
          p.x += p.speedX * dt;
          p.rotation += p.rotSpeed * dt;
          const drawX = p.x + Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp;
          if (p.y > height + 24) {
            p.y = -24;
            p.x = Math.random() * width;
          }
          if (p.x > width + 30) {
            p.x = -30;
          }
          ctx.save();
          ctx.translate(drawX, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.strokeStyle = p.secondaryColor || 'rgba(69,26,3,0.4)';
          ctx.lineWidth = 0.9;
          drawLeaf(ctx, p.size);
          ctx.restore();
        }
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    window.addEventListener('resize', resize, { passive: true });

    const onMotionChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        window.cancelAnimationFrame(rafId);
        ctx.clearRect(0, 0, width, height);
      } else {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, [theme]);

  if (theme === 'normal') return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 select-none"
    />
  );
};
