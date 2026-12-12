import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  cancelScheduledFrame,
  createParchmentPageTexture,
  detectWebGLCapabilities,
  scheduleNextFrame,
} from '../lib/threeUtils';
import type { FrameHandle } from '../lib/threeUtils';

interface FloatingPagesOverlayProps {
  enabled: boolean;
}

interface FloatingSheet {
  mesh: THREE.Mesh;
  geometry: THREE.PlaneGeometry;
  basePositions: Float32Array;
  posX: number;
  posY: number;
  baseZ: number;
  idleDriftX: number;
  idleDriftY: number;
  windScaleX: number;
  windScaleY: number;
  swayAmpX: number;
  swayFreq: number;
  rotSpeedX: number;
  rotSpeedY: number;
  rotSpeedZ: number;
  phase: number;
  flutterAmp: number;
}

/**
 * Full-viewport foreground 3D floating parchment overlay (pointer-events-none).
 * Pages drift slowly across the entire webpage while still, and surge smoothly
 * along a directional diagonal breeze when scrolling—like loose pages caught in wind.
 */
export function FloatingPagesOverlay({ enabled }: FloatingPagesOverlayProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = detectWebGLCapabilities();
    if (!supported) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(window.innerWidth, window.innerHeight, false);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const scene = new THREE.Scene();

    // Procedural studio environment for warm natural paper sheen
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const fovDeg = 44;
    const cameraZ = 11.5;
    const camera = new THREE.PerspectiveCamera(
      fovDeg,
      window.innerWidth / Math.max(window.innerHeight, 1),
      0.1,
      50
    );
    camera.position.set(0, 0, cameraZ);

    // Warm archival lighting tuned so aged parchment keeps rich tonal depth
    const hemi = new THREE.HemisphereLight(0xf2e4c8, 0x6f5438, 1.02);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf6e2be, 1.05);
    keyLight.position.set(6, 9, 9);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc2955d, 0.45);
    rimLight.position.set(-7, -5, 5);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = [0, 1, 2, 3, 4, 5].map((i) =>
      createParchmentPageTexture(i, maxAniso, i % 2 === 1)
    );

    const materials: THREE.Material[] = [];
    const sheets: FloatingSheet[] = [];

    // 10 light & airy parchment sheets distributed across the ENTIRE viewport
    // (left, center, right, top, bottom, and staggered depth planes)
    const sheetSpecs = [
      // Foreground-mid airy drift across full screen
      { xNorm: -0.78, yNorm: -0.52, z: -0.8, scale: 0.92, tex: 0, opacity: 0.45, wind: 1.22 },
      { xNorm: -0.26, yNorm: 0.48, z: -1.4, scale: 0.88, tex: 1, opacity: 0.38, wind: 1.15 },
      { xNorm: 0.34, yNorm: -0.24, z: -1.1, scale: 0.9, tex: 2, opacity: 0.4, wind: 1.18 },
      { xNorm: 0.82, yNorm: 0.36, z: -0.9, scale: 0.96, tex: 3, opacity: 0.46, wind: 1.25 },
      // Midground sheets weaving across the center & flanks
      { xNorm: -0.58, yNorm: 0.14, z: -2.7, scale: 1.02, tex: 4, opacity: 0.44, wind: 1.02 },
      { xNorm: 0.04, yNorm: -0.68, z: -2.4, scale: 0.95, tex: 5, opacity: 0.38, wind: 1.06 },
      { xNorm: 0.58, yNorm: 0.72, z: -2.9, scale: 1.0, tex: 0, opacity: 0.44, wind: 0.98 },
      // Deeper parallax sheets for rich 3D layered depth
      { xNorm: -0.14, yNorm: -0.05, z: -4.2, scale: 1.08, tex: 2, opacity: 0.36, wind: 0.84 },
      { xNorm: -0.84, yNorm: 0.74, z: -4.6, scale: 1.12, tex: 3, opacity: 0.42, wind: 0.82 },
      { xNorm: 0.76, yNorm: -0.72, z: -4.4, scale: 1.06, tex: 1, opacity: 0.42, wind: 0.85 },
    ];

    const getHalfBoundsAtZ = (z: number) => {
      const dist = Math.max(cameraZ - z, 1);
      const halfH = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5)) * dist;
      const halfW = halfH * camera.aspect;
      return { halfW, halfH };
    };

    sheetSpecs.forEach((spec, idx) => {
      const geo = new THREE.PlaneGeometry(1.16 * spec.scale, 1.58 * spec.scale, 10, 8);
      const basePositions = new Float32Array((geo.attributes.position.array as Float32Array).slice());

      const mat = new THREE.MeshStandardMaterial({
        map: textures[spec.tex % textures.length],
        color: new THREE.Color(idx % 2 === 0 ? 0xd8be96 : 0xccb085),
        roughness: 0.9,
        metalness: 0.02,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: spec.opacity,
        depthWrite: false,
      });
      materials.push(mat);

      const { halfW, halfH } = getHalfBoundsAtZ(spec.z);
      const startX = spec.xNorm * halfW;
      const startY = spec.yNorm * halfH;

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(startX, startY, spec.z);
      mesh.rotation.set(
        0.25 + ((idx * 0.67) % 1.4),
        (idx * 1.13) % (Math.PI * 2),
        (idx * 0.43) % 1.2 - 0.6
      );
      scene.add(mesh);

      sheets.push({
        mesh,
        geometry: geo,
        basePositions,
        posX: startX,
        posY: startY,
        baseZ: spec.z,
        // Calm, dreamy slow float when still
        idleDriftX: (idx % 2 === 0 ? 1 : -0.6) * (0.045 + (idx % 3) * 0.018),
        idleDriftY: 0.1 + (idx % 4) * 0.026,
        // Directional diagonal breeze response when scrolling
        windScaleX: (0.48 + (idx % 3) * 0.11) * spec.wind,
        windScaleY: (1.05 + (idx % 4) * 0.14) * spec.wind,
        swayAmpX: 0.22 + (idx % 3) * 0.1,
        swayFreq: 0.26 + (idx % 4) * 0.07,
        rotSpeedX: (idx % 2 === 0 ? 1 : -1) * (0.065 + (idx % 4) * 0.022),
        rotSpeedY: (idx % 3 === 0 ? -1 : 1) * (0.095 + (idx % 3) * 0.028),
        rotSpeedZ: (idx % 2 === 1 ? 1 : -1) * (0.045 + (idx % 3) * 0.018),
        phase: idx * 1.41,
        flutterAmp: 0.075 + (idx % 3) * 0.022,
      });
    });

    // Scroll-coupled wind state (mutable refs in closure, zero React re-renders)
    let lastScrollY = window.scrollY;
    let lastScrollEventTime = 0;
    let windImpulse = 0;
    let windVelocity = 0;
    let lastTouchY: number | null = null;

    // Gentle cursor parallax
    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;

    const addWindImpulse = (signedDelta: number) => {
      windImpulse = THREE.MathUtils.clamp(windImpulse + signedDelta, -14, 14);
    };

    const handleScroll = () => {
      const currentY = window.scrollY;
      const dy = currentY - lastScrollY;
      lastScrollY = currentY;
      lastScrollEventTime = performance.now();
      if (Math.abs(dy) > 0.2) {
        addWindImpulse(THREE.MathUtils.clamp(dy * 0.048, -6.5, 6.5));
      }
    };

    // Wheel fallback ensures scrolling gestures at the top/bottom of a page still stir wind
    const handleWheel = (e: WheelEvent) => {
      if (performance.now() - lastScrollEventTime > 45 && Math.abs(e.deltaY) > 1) {
        addWindImpulse(THREE.MathUtils.clamp(e.deltaY * 0.022, -4.0, 4.0));
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        lastTouchY = e.touches[0].clientY;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0 && lastTouchY !== null) {
        const currentTouchY = e.touches[0].clientY;
        const dy = lastTouchY - currentTouchY; // dragging up = scrolling down (+)
        lastTouchY = currentTouchY;
        if (performance.now() - lastScrollEventTime > 45 && Math.abs(dy) > 1) {
          addWindImpulse(THREE.MathUtils.clamp(dy * 0.04, -4.5, 4.5));
        }
      }
    };

    const handleTouchEnd = () => {
      lastTouchY = null;
    };

    const handleMouseMove = (e: MouseEvent) => {
      targetMouseX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      targetMouseY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    };

    const handleResize = () => {
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelScheduledFrame(frameHandle);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('resize', handleResize);
    canvas.addEventListener('webglcontextlost', handleContextLost);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const frameHandle: FrameHandle = { rafId: 0, timeoutId: 0, cancelled: false };
    let lastTime = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (frameHandle.cancelled) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;

      if (!document.hidden) {
        // Smooth exponential wind acceleration & natural aerodynamic decay back to calm float
        windVelocity = THREE.MathUtils.damp(windVelocity, windImpulse, 8.0, dt);
        windImpulse = THREE.MathUtils.damp(windImpulse, 0, 4.8, dt);

        const windMag = Math.abs(windVelocity);
        const gust = Math.min(windMag, 12);

        elapsed += dt * (1 + gust * 0.45);

        smoothMouseX = THREE.MathUtils.damp(smoothMouseX, targetMouseX, 2.8, dt);
        smoothMouseY = THREE.MathUtils.damp(smoothMouseY, targetMouseY, 2.8, dt);

        camera.position.x = smoothMouseX * 0.45;
        camera.position.y = -smoothMouseY * 0.28;
        camera.lookAt(0, 0, -2.5);

        for (let s = 0; s < sheets.length; s++) {
          const item = sheets[s];
          const { halfW, halfH } = getHalfBoundsAtZ(item.baseZ);
          const margin = 1.65;
          const wrapX = halfW + margin;
          const wrapY = halfH + margin;

          // Scroll down (+windVelocity) sweeps upward & diagonally right;
          // Scroll up (-windVelocity) sweeps downward & diagonally left;
          // Still (windVelocity ≈ 0) floats slowly and lazily.
          item.posY += dt * (item.idleDriftY + windVelocity * item.windScaleY);
          item.posX += dt * (item.idleDriftX + windVelocity * item.windScaleX);

          // Seamless toroidal edge wrapping across all four viewport edges
          if (item.posY > wrapY) item.posY = -wrapY;
          else if (item.posY < -wrapY) item.posY = wrapY;

          if (item.posX > wrapX) item.posX = -wrapX;
          else if (item.posX < -wrapX) item.posX = wrapX;

          const swayX = Math.sin(elapsed * item.swayFreq + item.phase) * item.swayAmpX;
          item.mesh.position.x = item.posX + swayX;
          item.mesh.position.y = item.posY;

          // Tumble smoothly faster when caught in scroll wind
          const spinBoost = 1 + gust * 0.95;
          item.mesh.rotation.x += dt * item.rotSpeedX * spinBoost + dt * windVelocity * 0.14;
          item.mesh.rotation.y += dt * item.rotSpeedY * spinBoost + dt * windVelocity * 0.1;
          item.mesh.rotation.z += dt * item.rotSpeedZ * (1 + gust * 0.55);

          // In-place zero-GC organic paper curl wave amplified by wind gusts
          const posAttr = item.geometry.attributes.position as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          const base = item.basePositions;
          const t = elapsed * 1.18 + item.phase;
          const amp = item.flutterAmp * (1 + gust * 0.26);
          const bow = THREE.MathUtils.clamp(windVelocity * 0.028, -0.22, 0.22);

          for (let i = 0; i < posAttr.count; i++) {
            const idx = i * 3;
            const bx = base[idx];
            const by = base[idx + 1];
            const billow = (bx * bx + by * by) * bow * 0.35;
            arr[idx + 2] =
              Math.sin(bx * 2.1 + t) * amp +
              Math.cos(by * 1.65 - t * 0.85) * (amp * 0.65) +
              billow;
          }
          posAttr.needsUpdate = true;
        }

        renderer.render(scene, camera);
      }

      scheduleNextFrame(renderer, isSoftwareGl, tick, frameHandle);
    };

    tick();

    return () => {
      cancelScheduledFrame(frameHandle);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);

      sheets.forEach((s) => s.geometry.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();

      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-20 overflow-hidden"
    />
  );
}
