import {
  DEFAULT_CODE,
  getExportFrameCount,
  normalizeFrame,
  validateSettings
} from './animation.js';
import { createApng, createZip } from './png.js';
import { AnimationSandbox } from './sandbox.js';

const byId = (id) => document.getElementById(id);
const elements = {
  layerInput: byId('layer-input'),
  layerList: byId('layer-list'),
  codeEditor: byId('code-editor'),
  duration: byId('duration'),
  fps: byId('fps'),
  width: byId('width'),
  height: byId('height'),
  background: byId('background'),
  transparent: byId('transparent'),
  loop: byId('loop'),
  play: byId('play'),
  exportApng: byId('export-apng'),
  exportZip: byId('export-zip'),
  timeline: byId('timeline'),
  timeDisplay: byId('time-display'),
  status: byId('status'),
  preview: byId('preview')
};

const previewContext = elements.preview.getContext('2d');
const state = {
  layers: [],
  code: DEFAULT_CODE,
  settings: {
    duration: 4,
    fps: 30,
    width: 800,
    height: 600,
    background: '#111827',
    transparent: true
  },
  playing: false,
  currentTime: 0,
  renderVersion: 0,
  sandbox: new AnimationSandbox()
};

let nextLayerId = 1;
let codeTimer = null;

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle('error', isError);
}

function updateTimeDisplay() {
  elements.timeline.value = String(state.currentTime);
  elements.timeDisplay.textContent = `${state.currentTime.toFixed(2)} s`;
}

function readSettings() {
  const settings = validateSettings({
    duration: elements.duration.value,
    fps: elements.fps.value,
    width: elements.width.value,
    height: elements.height.value,
    background: elements.background.value,
    transparent: elements.transparent.checked
  });
  state.settings = settings;
  elements.preview.width = settings.width;
  elements.preview.height = settings.height;
  elements.timeline.max = String(settings.duration);
  if (state.currentTime > settings.duration) state.currentTime = settings.duration;
  updateTimeDisplay();
  return settings;
}

function drawFrame(context, transforms, settings) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  if (!settings.transparent) {
    context.fillStyle = settings.background;
    context.fillRect(0, 0, width, height);
  }

  transforms.forEach((transform, index) => {
    const layer = state.layers[index];
    if (!layer || !layer.visible || !transform.visible) return;

    context.save();
    context.globalAlpha = transform.opacity;
    context.translate(width / 2 + transform.x, height / 2 + transform.y);
    context.rotate(transform.rotation * Math.PI / 180);
    context.scale(transform.scaleX, transform.scaleY);
    context.drawImage(layer.bitmap, -layer.width / 2, -layer.height / 2);
    context.restore();
  });
}

function layerPayload() {
  return state.layers.map((layer) => ({
    id: layer.id,
    name: layer.name,
    width: layer.width,
    height: layer.height
  }));
}

async function computeAndDraw(time) {
  if (state.layers.length === 0) {
    drawFrame(previewContext, [], state.settings);
    return;
  }

  const version = ++state.renderVersion;
  const result = await state.sandbox.run(state.code, time, layerPayload());
  const transforms = normalizeFrame(result, state.layers.length);
  if (version === state.renderVersion) {
    drawFrame(previewContext, transforms, state.settings);
  }
}

async function renderAtTime(time) {
  if (state.layers.length === 0) {
    drawFrame(previewContext, [], state.settings);
    setStatus('Sube uno o más PNG para empezar.');
    return;
  }

  try {
    await computeAndDraw(time);
    setStatus('');
  } catch (error) {
    setStatus(error.message, true);
  }
}

function pause() {
  state.playing = false;
  elements.play.textContent = 'Reproducir';
}

async function play() {
  if (state.playing) return;
  if (state.layers.length === 0) {
    setStatus('Sube al menos un PNG para reproducir.', true);
    return;
  }

  state.playing = true;
  elements.play.textContent = 'Pausa';

  try {
    readSettings();
    let startTime = performance.now() - state.currentTime * 1000;
    while (state.playing) {
      const elapsed = (performance.now() - startTime) / 1000;
      const { duration } = state.settings;

      if (elapsed >= duration && elements.loop.checked) {
        startTime = performance.now() - (elapsed % duration) * 1000;
        state.currentTime = elapsed % duration;
      } else if (elapsed >= duration) {
        state.currentTime = duration;
        updateTimeDisplay();
        await computeAndDraw(duration);
        state.playing = false;
        break;
      } else {
        state.currentTime = elapsed;
      }

      updateTimeDisplay();
      await computeAndDraw(state.currentTime);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    state.playing = false;
    elements.play.textContent = 'Reproducir';
  }
}

function makeLayerButton(label, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

function renderLayerList() {
  elements.layerList.replaceChildren();

  state.layers.forEach((layer, index) => {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'layer-name';
    name.textContent = layer.name;
    const meta = document.createElement('span');
    meta.className = 'layer-meta';
    meta.textContent = `${layer.width} × ${layer.height} px`;
    name.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'layer-actions';
    const visibility = document.createElement('input');
    visibility.type = 'checkbox';
    visibility.checked = layer.visible;
    visibility.title = 'Visible';
    visibility.addEventListener('change', () => {
      layer.visible = visibility.checked;
      renderAtTime(state.currentTime);
    });
    actions.appendChild(visibility);
    actions.appendChild(makeLayerButton('Subir', () => {
      if (index >= state.layers.length - 1) return;
      [state.layers[index], state.layers[index + 1]] = [state.layers[index + 1], state.layers[index]];
      renderLayerList();
      renderAtTime(state.currentTime);
    }));
    actions.appendChild(makeLayerButton('Bajar', () => {
      if (index === 0) return;
      [state.layers[index - 1], state.layers[index]] = [state.layers[index], state.layers[index - 1]];
      renderLayerList();
      renderAtTime(state.currentTime);
    }));
    actions.appendChild(makeLayerButton('Quitar', () => {
      pause();
      state.layers.splice(index, 1);
      layer.bitmap.close();
      renderLayerList();
      renderAtTime(state.currentTime);
    }));

    item.append(name, actions);
    elements.layerList.appendChild(item);
  });
}

async function addLayers(fileList) {
  const files = Array.from(fileList);
  if (files.length === 0) return;
  if (state.layers.length + files.length > 8) {
    setStatus('Puedes tener un máximo de 8 capas.', true);
    return;
  }

  const errors = [];
  for (const file of files) {
    try {
      if (file.type !== 'image/png' && !file.name.toLowerCase().endsWith('.png')) {
        throw new Error('solo se admiten PNG.');
      }
      if (file.size > 8 * 1024 * 1024) {
        throw new Error('supera 8 MB.');
      }
      const bitmap = await createImageBitmap(file);
      state.layers.push({
        id: nextLayerId++,
        name: file.name,
        bitmap,
        width: bitmap.width,
        height: bitmap.height,
        visible: true
      });
    } catch (error) {
      errors.push(`${file.name}: ${error.message}`);
    }
  }

  renderLayerList();
  await renderAtTime(state.currentTime);
  if (errors.length === 0) {
    setStatus(`${state.layers.length} capa(s) cargada(s).`);
  } else {
    setStatus(errors.join(' '), true);
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('No se pudo generar el PNG del frame.'));
    }, 'image/png');
  });
}

async function renderExportFrames() {
  pause();
  if (state.layers.length === 0) {
    throw new Error('Sube al menos un PNG para exportar.');
  }

  const settings = readSettings();
  const frameCount = getExportFrameCount(settings);
  const canvas = document.createElement('canvas');
  canvas.width = settings.width;
  canvas.height = settings.height;
  const context = canvas.getContext('2d');
  const frames = [];

  for (let frame = 0; frame < frameCount; frame += 1) {
    setStatus(`Renderizando frame ${frame + 1} de ${frameCount}...`);
    const time = frame / settings.fps;
    const result = await state.sandbox.run(state.code, time, layerPayload());
    const transforms = normalizeFrame(result, state.layers.length);
    drawFrame(context, transforms, settings);
    const blob = await canvasToBlob(canvas);
    frames.push(new Uint8Array(await blob.arrayBuffer()));
  }

  return { frames, settings };
}

async function runExport(button, action) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    button.disabled = false;
  }
}

async function exportApng() {
  const { frames, settings } = await renderExportFrames();
  const apng = createApng(frames, settings.fps);
  downloadBlob(new Blob([apng], { type: 'image/apng' }), 'animation.apng');
  setStatus(`APNG exportado con ${frames.length} frames.`);
}

async function exportZip() {
  const { frames } = await renderExportFrames();
  const entries = frames.map((data, index) => ({
    name: `frame-${String(index + 1).padStart(3, '0')}.png`,
    data
  }));
  const zip = createZip(entries);
  downloadBlob(new Blob([zip], { type: 'application/zip' }), 'frames-png.zip');
  setStatus(`Secuencia PNG exportada con ${frames.length} frames.`);
}

function handleSettingsChange() {
  try {
    readSettings();
    if (!state.playing) renderAtTime(state.currentTime);
  } catch (error) {
    setStatus(error.message, true);
  }
}

function init() {
  elements.codeEditor.value = state.code;
  elements.layerInput.addEventListener('change', async () => {
    await addLayers(elements.layerInput.files);
    elements.layerInput.value = '';
  });
  elements.codeEditor.addEventListener('input', () => {
    state.code = elements.codeEditor.value;
    if (state.playing) return;
    clearTimeout(codeTimer);
    codeTimer = setTimeout(() => renderAtTime(state.currentTime), 250);
  });

  for (const input of [
    elements.duration,
    elements.fps,
    elements.width,
    elements.height,
    elements.background,
    elements.transparent
  ]) {
    input.addEventListener('change', handleSettingsChange);
  }

  elements.play.addEventListener('click', () => {
    if (state.playing) pause();
    else play();
  });
  elements.timeline.addEventListener('input', () => {
    pause();
    state.currentTime = Number(elements.timeline.value);
    updateTimeDisplay();
    renderAtTime(state.currentTime);
  });
  elements.exportApng.addEventListener('click', () => runExport(elements.exportApng, exportApng));
  elements.exportZip.addEventListener('click', () => runExport(elements.exportZip, exportZip));
  window.addEventListener('beforeunload', () => state.sandbox.destroy());

  readSettings();
  drawFrame(previewContext, [], state.settings);
}

init();
