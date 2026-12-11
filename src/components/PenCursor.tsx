import React, { useEffect, useRef, useState } from 'react';

interface GlitterParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  rotation: number;
  vRot: number;
  color: string;
  shape: 'star' | 'dot';
  twinklePhase: number;
}

const GLITTER_COLORS = [
  '#D4AF37', // antique gold
  '#F5DC8E', // warm champagne shimmer
  '#C59532', // aged brass
  '#FFF3C4', // bright gold highlight
  '#B86B43', // warm copper glint
];

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerRadius: number,
  rotation: number
) {
  const innerRadius = outerRadius * 0.28;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function PenCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [isOverWritingField, setIsOverWritingField] = useState(false);

  const penRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const posRef = useRef({ x: -100, y: -100 });
  const visibleRef = useRef(false);
  const particlesRef = useRef<GlitterParticle[]>([]);
  const lastSpawnRef = useRef({ x: -100, y: -100, time: 0 });
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const finePointerQuery = window.matchMedia('(pointer: fine)');
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const syncCapabilities = () => {
      reducedMotionRef.current = reducedMotionQuery.matches;
      const shouldEnable = finePointerQuery.matches;
      setEnabled(shouldEnable);
      document.documentElement.classList.toggle('pen-cursor-active', shouldEnable);
    };

    syncCapabilities();
    finePointerQuery.addEventListener('change', syncCapabilities);
    reducedMotionQuery.addEventListener('change', syncCapabilities);

    return () => {
      finePointerQuery.removeEventListener('change', syncCapabilities);
      reducedMotionQuery.removeEventListener('change', syncCapabilities);
      document.documentElement.classList.remove('pen-cursor-active');
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const spawnGlitter = (x: number, y: number, count: number, burst = false) => {
      if (reducedMotionRef.current) return;
      const particles = particlesRef.current;

      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = burst ? 0.8 + Math.random() * 2.2 : 0.2 + Math.random() * 0.9;
        const offsetRadius = burst ? Math.random() * 6 : Math.random() * 14;
        const shape: 'star' | 'dot' = Math.random() > 0.38 ? 'star' : 'dot';

        particles.push({
          x: x + Math.cos(angle) * offsetRadius,
          y: y + Math.sin(angle) * offsetRadius,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed + (burst ? 0.15 : 0.35),
          size: shape === 'star' ? 3.2 + Math.random() * 4.2 : 1.2 + Math.random() * 1.9,
          alpha: 0.78 + Math.random() * 0.22,
          decay: burst ? 0.022 + Math.random() * 0.018 : 0.018 + Math.random() * 0.016,
          rotation: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 0.09,
          color: GLITTER_COLORS[Math.floor(Math.random() * GLITTER_COLORS.length)],
          shape,
          twinklePhase: Math.random() * Math.PI * 2,
        });
      }

      if (particles.length > 90) {
        particles.splice(0, particles.length - 90);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      const { clientX, clientY } = e;
      posRef.current = { x: clientX, y: clientY };

      if (!visibleRef.current) {
        visibleRef.current = true;
        setVisible(true);
      }

      if (penRef.current) {
        penRef.current.style.transform = `translate3d(${clientX}px, ${clientY}px, 0)`;
      }

      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')
      );
      setIsOverWritingField(isEditable);

      const dx = clientX - lastSpawnRef.current.x;
      const dy = clientY - lastSpawnRef.current.y;
      const dist = Math.hypot(dx, dy);
      const now = performance.now();

      if (dist > 7 || now - lastSpawnRef.current.time > 75) {
        spawnGlitter(clientX + 4, clientY - 4, dist > 26 ? 2 : 1, false);
        lastSpawnRef.current = { x: clientX, y: clientY, time: now };
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      setIsPressed(true);
      spawnGlitter(e.clientX, e.clientY, 8, true);
    };

    const handlePointerUp = () => {
      setIsPressed(false);
    };

    const handleMouseLeave = () => {
      visibleRef.current = false;
      setVisible(false);
      setIsPressed(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('blur', handleMouseLeave);

    // Canvas resize & 60fps glitter render loop
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    let rafId = 0;

    const resizeCanvas = () => {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    let tick = 0;
    const render = () => {
      if (ctx && canvas) {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        // Soft ambient shimmer around the nib even when resting
        tick += 1;
        if (visibleRef.current && !reducedMotionRef.current && tick % 14 === 0) {
          spawnGlitter(posRef.current.x + 8, posRef.current.y - 8, 1, false);
        }

        const particles = particlesRef.current;
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= 0.97;
          p.vy *= 0.97;
          p.rotation += p.vRot;
          p.twinklePhase += 0.22;
          p.alpha -= p.decay;

          if (p.alpha <= 0.02) {
            particles.splice(i, 1);
            continue;
          }

          const twinkle = 0.65 + 0.35 * Math.sin(p.twinklePhase);
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha * twinkle));
          ctx.fillStyle = p.color;
          ctx.shadowColor = 'rgba(212, 175, 55, 0.55)';
          ctx.shadowBlur = 5;

          if (p.shape === 'star') {
            drawFourPointStar(ctx, p.x, p.y, p.size, p.rotation);
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      document.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('blur', handleMouseLeave);
      window.removeEventListener('resize', resizeCanvas);
      window.cancelAnimationFrame(rafId);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      {/* Shimmering antique gold glitter trail */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-[9998]"
      />

      {/* Custom vintage fountain pen cursor (exact nib tip sits at 0,0) */}
      <div
        ref={penRef}
        aria-hidden="true"
        style={{ transform: 'translate3d(-100px, -100px, 0)' }}
        className={`fixed top-0 left-0 pointer-events-none z-[9999] will-change-transform transition-opacity duration-150 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className={`origin-top-left transition-transform duration-100 ease-out ${
            isPressed
              ? '-rotate-6 scale-95'
              : isOverWritingField
                ? '-rotate-3 scale-100'
                : 'rotate-0 scale-100'
          }`}
          style={{ marginLeft: '-2px', marginTop: '-2px' }}
        >
          <svg
            width="38"
            height="38"
            viewBox="0 0 38 38"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="drop-shadow-[0_2px_3px_rgba(38,28,21,0.34)]"
          >
            {/* Subtle warm shimmer stars right beside the nib */}
            <path
              d="M21 4L21.9 6.1L24 7L21.9 7.9L21 10L20.1 7.9L18 7L20.1 6.1L21 4Z"
              fill="#D4AF37"
              opacity="0.9"
            />
            <path
              d="M7 20L7.65 21.5L9.15 22.15L7.65 22.8L7 24.3L6.35 22.8L4.85 22.15L6.35 21.5L7 20Z"
              fill="#E8C66A"
              opacity="0.85"
            />

            {/* Burgundy & walnut fountain pen barrel extending cleanly down-right */}
            <path
              d="M19.2 13.8L34.5 29.5C35.8 30.8 35.8 32.8 34.5 34.1L34.1 34.5C32.8 35.8 30.8 35.8 29.5 34.5L13.8 19.2L19.2 13.8Z"
              fill="#6B241E"
              stroke="#261C15"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
            {/* Barrel lacquer sheen */}
            <path
              d="M19.6 16.8L32.2 29.4"
              stroke="#B2564D"
              strokeWidth="1.25"
              strokeLinecap="round"
              opacity="0.85"
            />
            {/* Antique gold pocket clip accent */}
            <path
              d="M23.5 18.2L30.8 25.5"
              stroke="#E6C35C"
              strokeWidth="1.2"
              strokeLinecap="round"
            />

            {/* Antique brass grip collar */}
            <path
              d="M16.8 11.2L19.3 13.7L13.7 19.3L11.2 16.8L16.8 11.2Z"
              fill="#D4AF37"
              stroke="#5C4415"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />

            {/* Symmetric gold fountain pen nib pointing cleanly to (2, 2) */}
            <path
              d="M2 2L12.5 5.5L16.5 11.5L11.5 16.5L5.5 12.5L2 2Z"
              fill="url(#nibGold)"
              stroke="#4A3512"
              strokeWidth="1.15"
              strokeLinejoin="round"
            />

            {/* Nib ink slit and breather hole */}
            <path
              d="M2.5 2.5L9.8 9.8"
              stroke="#3B2916"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <circle cx="10.4" cy="10.4" r="1.4" fill="#261C15" />

            <defs>
              <linearGradient id="nibGold" x1="2" y1="2" x2="16.5" y2="16.5" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFF2BF" />
                <stop offset="50%" stopColor="#DEB74B" />
                <stop offset="100%" stopColor="#A67C23" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>
    </>
  );
}
