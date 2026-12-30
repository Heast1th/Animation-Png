import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CODE,
  getExportFrameCount,
  normalizeFrame,
  normalizeTransform,
  validateSettings
} from '../src/animation.js';

const settings = {
  duration: 2,
  fps: 30,
  width: 800,
  height: 600,
  background: '#111827',
  transparent: true
};

test('normalizeTransform aplica valores por defecto', () => {
  assert.deepEqual(normalizeTransform(), {
    x: 0,
    y: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    visible: true
  });
});

test('normalizeTransform combina scale con scaleX/scaleY y limita opacity', () => {
  const transform = normalizeTransform({ scale: 2, scaleX: 3, opacity: 4, visible: false });
  assert.equal(transform.scaleX, 3);
  assert.equal(transform.scaleY, 2);
  assert.equal(transform.opacity, 1);
  assert.equal(transform.visible, false);
});

test('normalizeFrame valida la cantidad de capas', () => {
  assert.throws(() => normalizeFrame({}, 1), /array/);
  assert.throws(() => normalizeFrame([], 1), /se esperaban 1/);
  assert.equal(normalizeFrame([{}], 1).length, 1);
});

test('validateSettings normaliza valores numéricos', () => {
  const valid = validateSettings({ ...settings, duration: '2', fps: '30' });
  assert.equal(valid.duration, 2);
  assert.equal(valid.fps, 30);
  assert.throws(() => validateSettings({ ...settings, fps: 0 }), /FPS/);
  assert.throws(() => validateSettings({ ...settings, width: 5000 }), /lienzo/);
});

test('getExportFrameCount limita la exportación a 300 frames', () => {
  assert.equal(getExportFrameCount(settings), 60);
  assert.throws(() => getExportFrameCount({ ...settings, duration: 60, fps: 60 }), /300 frames/);
});

test('el ejemplo incluye la función animate', () => {
  assert.match(DEFAULT_CODE, /function animate\(time, layers\)/);
});
