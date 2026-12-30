export const DEFAULT_CODE = `function animate(time, layers) {
  return layers.map((layer, index) => ({
    x: Math.sin(time * 2 + index) * 20,
    y: Math.cos(time * 2 + index) * 20,
    rotation: time * 20 + index * 10,
    scale: 1,
    opacity: 1
  }));
}`;

function finiteOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeTransform(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Cada capa debe devolver un objeto de transformación.');
  }

  const scale = finiteOr(value.scale, 1);

  return {
    x: finiteOr(value.x, 0),
    y: finiteOr(value.y, 0),
    rotation: finiteOr(value.rotation, 0),
    scaleX: finiteOr(value.scaleX, scale),
    scaleY: finiteOr(value.scaleY, scale),
    opacity: clamp(finiteOr(value.opacity, 1), 0, 1),
    visible: value.visible !== false
  };
}

export function normalizeFrame(result, layerCount) {
  if (!Array.isArray(result)) {
    throw new Error('animate() debe devolver un array con una transformación por capa.');
  }
  if (result.length !== layerCount) {
    throw new Error(`animate() devolvió ${result.length} capas; se esperaban ${layerCount}.`);
  }
  return result.map(normalizeTransform);
}

export function validateSettings(settings) {
  const duration = Number(settings.duration);
  const fps = Number(settings.fps);
  const width = Number(settings.width);
  const height = Number(settings.height);

  if (!Number.isFinite(duration) || duration < 0.1 || duration > 60) {
    throw new Error('La duración debe estar entre 0.1 y 60 segundos.');
  }
  if (!Number.isInteger(fps) || fps < 1 || fps > 60) {
    throw new Error('Los FPS deben ser un entero entre 1 y 60.');
  }
  if (!Number.isInteger(width) || width < 1 || width > 4096 ||
      !Number.isInteger(height) || height < 1 || height > 4096) {
    throw new Error('El lienzo debe medir entre 1 y 4096 píxeles por lado.');
  }

  return {
    duration,
    fps,
    width,
    height,
    background: settings.background,
    transparent: Boolean(settings.transparent)
  };
}

export function getExportFrameCount(settings) {
  const valid = validateSettings(settings);
  const frameCount = Math.round(valid.duration * valid.fps);
  if (frameCount < 1 || frameCount > 300) {
    throw new Error('La exportación está limitada a 300 frames. Reduce la duración o los FPS.');
  }
  return frameCount;
}
