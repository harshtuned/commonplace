import * as THREE from 'three';

export interface WebGLCapabilitiesInfo {
  supported: boolean;
  isSoftwareGl: boolean;
}

let cachedCapabilities: WebGLCapabilitiesInfo | null = null;

export function detectWebGLCapabilities(): WebGLCapabilitiesInfo {
  if (cachedCapabilities) return cachedCapabilities;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedCapabilities = { supported: false, isSoftwareGl: true };
      return cachedCapabilities;
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    cachedCapabilities = { supported: true, isSoftwareGl };
    return cachedCapabilities;
  } catch {
    cachedCapabilities = { supported: false, isSoftwareGl: true };
    return cachedCapabilities;
  }
}

export interface FrameHandle {
  rafId: number;
  timeoutId: number;
  cancelled: boolean;
}

export function cancelScheduledFrame(handle: FrameHandle): void {
  handle.cancelled = true;
  if (handle.rafId) {
    cancelAnimationFrame(handle.rafId);
    handle.rafId = 0;
  }
  if (handle.timeoutId) {
    window.clearTimeout(handle.timeoutId);
    handle.timeoutId = 0;
  }
}

/**
 * Software-WebGL-safe frame scheduler:
 * - On hardware GPUs: uses standard requestAnimationFrame.
 * - On software WebGL (SwiftShader/llvmpipe): waits for GPU fence completion before pausing 80ms
 *   so the main thread and typing/scrolling stay responsive.
 */
export function scheduleNextFrame(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  cb: () => void,
  handle: FrameHandle
): void {
  if (handle.cancelled) return;

  if (!isSoftwareGl) {
    handle.rafId = requestAnimationFrame(() => {
      handle.rafId = 0;
      if (!handle.cancelled) cb();
    });
    return;
  }

  const gl = renderer.getContext();
  if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (handle.cancelled) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        handle.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        handle.timeoutId = window.setTimeout(() => {
          handle.timeoutId = 0;
          if (!handle.cancelled) cb();
        }, 80);
      }
    };
    handle.timeoutId = window.setTimeout(poll, 5);
  } else {
    handle.timeoutId = window.setTimeout(() => {
      handle.timeoutId = 0;
      if (!handle.cancelled) cb();
    }, 80);
  }
}

const FOLIO_HEADERS = [
  { folio: 'FOLIO XIV', heading: 'On Steady Counsel', figure: 'Marcus Aurelius · 170 CE' },
  { folio: 'FOLIO XXII', heading: 'A Turning in the Road', figure: 'Ada Lovelace · 1843' },
  { folio: 'FOLIO VIII', heading: 'Of Quiet Resolve', figure: 'Seneca · 64 CE' },
  { folio: 'FOLIO XXXI', heading: 'Notes on Doubt', figure: 'Marie Curie · 1906' },
  { folio: 'FOLIO XIX', heading: 'Letters of Precedent', figure: 'Michel de Montaigne · 1580' },
  { folio: 'FOLIO XLII', heading: 'Evening Examination', figure: 'Frederick Douglass · 1855' },
];

const SCRIPT_LINES = [
  'What weighs heaviest today is rarely the decision itself,',
  'but the unspoken fear that choosing one road closes all others.',
  'Yet history records that clarity arrives after commitment,',
  'seldom before. Keep counsel with patient observation,',
  'separate what lies within your hand from passing noise,',
  'and set down the next faithful step in plain ink.',
  'Consider who walked a narrow passage under similar skies:',
  'they did not wait for certainty; they practiced steadiness.',
  'I. Examine the assumption behind the hesitation.',
  'II. Refuse haste born merely of discomfort or pride.',
  'III. Guard the quiet hour where honest thought is possible.',
];

/**
 * Generates a high-sharpness procedural antique manuscript page CanvasTexture.
 * Uses SRGBColorSpace and renderer max anisotropy for crisp grazing angles.
 */
export function createParchmentPageTexture(
  variantIndex: number,
  maxAnisotropy: number,
  isBackSide = false
): THREE.CanvasTexture {
  const width = 512;
  const height = 704;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const seed = Math.abs(variantIndex) % FOLIO_HEADERS.length;
  const meta = FOLIO_HEADERS[seed];

  // Base richer aged tea-stained vellum parchment gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, isBackSide ? '#D9C298' : '#E3CFA9');
  bg.addColorStop(0.55, isBackSide ? '#C9AD7F' : '#D4BA8F');
  bg.addColorStop(1, isBackSide ? '#B49363' : '#C1A274');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Deeper antique paper fibers & foxing spots
  let rng = (seed + 1) * 19937 + (isBackSide ? 7919 : 101);
  const nextRand = () => {
    rng = (rng * 16807) % 2147483647;
    return (rng - 1) / 2147483646;
  };

  for (let i = 0; i < 460; i++) {
    const x = nextRand() * width;
    const y = nextRand() * height;
    const len = 3 + nextRand() * 14;
    const alpha = 0.045 + nextRand() * 0.065;
    ctx.strokeStyle = `rgba(92, 66, 38, ${alpha})`;
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (nextRand() - 0.5) * 4);
    ctx.stroke();
  }

  for (let i = 0; i < 20; i++) {
    const x = nextRand() * width;
    const y = nextRand() * height;
    const r = 10 + nextRand() * 34;
    const spot = ctx.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, 'rgba(110, 76, 40, 0.12)');
    spot.addColorStop(1, 'rgba(110, 76, 40, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Aged perimeter vignette & darkened paper edges
  const edgeShade = ctx.createLinearGradient(0, 0, width, 0);
  if (!isBackSide) {
    edgeShade.addColorStop(0, 'rgba(58, 38, 20, 0.34)');
    edgeShade.addColorStop(0.12, 'rgba(58, 38, 20, 0.06)');
    edgeShade.addColorStop(0.88, 'rgba(84, 58, 32, 0.05)');
    edgeShade.addColorStop(1, 'rgba(72, 48, 24, 0.28)');
  } else {
    edgeShade.addColorStop(0, 'rgba(72, 48, 24, 0.28)');
    edgeShade.addColorStop(0.12, 'rgba(84, 58, 32, 0.05)');
    edgeShade.addColorStop(0.88, 'rgba(58, 38, 20, 0.06)');
    edgeShade.addColorStop(1, 'rgba(58, 38, 20, 0.34)');
  }
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, width, height);

  const vertShade = ctx.createLinearGradient(0, 0, 0, height);
  vertShade.addColorStop(0, 'rgba(66, 44, 22, 0.22)');
  vertShade.addColorStop(0.1, 'rgba(66, 44, 22, 0)');
  vertShade.addColorStop(0.9, 'rgba(66, 44, 22, 0)');
  vertShade.addColorStop(1, 'rgba(58, 38, 18, 0.26)');
  ctx.fillStyle = vertShade;
  ctx.fillRect(0, 0, width, height);

  // Subtle dark-sepia inset editorial border
  ctx.strokeStyle = 'rgba(104, 78, 48, 0.58)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  // Header metadata + antique double printer's rule
  ctx.fillStyle = '#6A221C';
  ctx.font = '600 13px "Courier New", monospace';
  ctx.fillText(meta.folio, 48, 66);

  ctx.fillStyle = '#4E3B28';
  ctx.font = 'italic 13px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(meta.figure, width - 48, 66);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(106, 34, 28, 0.65)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(48, 78);
  ctx.lineTo(width - 48, 78);
  ctx.moveTo(48, 82);
  ctx.lineTo(width - 48, 82);
  ctx.stroke();

  // Editorial chapter title
  ctx.fillStyle = '#20160F';
  ctx.font = '600 26px Georgia, serif';
  ctx.fillText(meta.heading, 48, 122);

  // Ornamental burgundy drop-cap + fine ruled notebook lines + script body
  const startY = 166;
  const lineStep = 34;
  const lineCount = 14;

  for (let i = 0; i < lineCount; i++) {
    const y = startY + i * lineStep;
    ctx.strokeStyle = 'rgba(104, 78, 48, 0.44)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(48, y + 6);
    ctx.lineTo(width - 48, y + 6);
    ctx.stroke();
  }

  // Initial burgundy drop cap
  ctx.fillStyle = '#6A221C';
  ctx.font = '600 54px Georgia, serif';
  ctx.fillText(meta.heading.charAt(0), 48, startY + 26);

  // Handwritten/typeset prose lines resting cleanly above each rule
  ctx.fillStyle = 'rgba(32, 22, 15, 0.9)';
  ctx.font = 'italic 15px Georgia, serif';
  for (let i = 0; i < SCRIPT_LINES.length; i++) {
    const y = startY + i * lineStep;
    const xStart = i < 2 ? 96 : 52;
    const text = SCRIPT_LINES[(i + seed * 2) % SCRIPT_LINES.length];
    ctx.fillText(text, xStart, y, width - xStart - 52);
  }

  // Quiet bottom colophon fleuron
  ctx.fillStyle = 'rgba(106, 34, 28, 0.78)';
  ctx.font = '18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('❦', width / 2, height - 48);
  ctx.textAlign = 'left';

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

