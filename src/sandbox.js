const SRC_DOC = `<!doctype html>
<html>
<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; connect-src 'none'; img-src 'none'; style-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'">
</head>
<body>
<script>
window.addEventListener('message', function (event) {
  if (event.source !== window.parent) return;
  const data = event.data;
  if (!data || data.type !== 'animate') return;
  try {
    const run = new Function('time', 'layers', data.code + '\\n;return animate(time, layers);');
    const result = run(data.time, data.layers);
    window.parent.postMessage({ type: 'result', id: data.id, result: result }, '*');
  } catch (error) {
    window.parent.postMessage({
      type: 'error',
      id: data.id,
      message: String(error && error.message ? error.message : error)
    }, '*');
  }
});
<\/script>
</body>
</html>`;

export class AnimationSandbox {
  constructor(timeoutMs = 2000) {
    this.timeoutMs = timeoutMs;
    this.iframe = null;
    this.ready = null;
    this.pending = new Map();
    this.nextId = 0;
    this.queue = Promise.resolve();
    this.onMessage = this.onMessage.bind(this);
    window.addEventListener('message', this.onMessage);
  }

  run(code, time, layers) {
    const execute = () => this.execute(code, time, layers);
    const result = this.queue.then(execute, execute);
    this.queue = result.catch(() => {});
    return result;
  }

  async execute(code, time, layers) {
    await this.ensureIframe();
    const id = ++this.nextId;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.reset();
        reject(new Error('El código tardó demasiado. Revisa bucles infinitos.'));
      }, this.timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      this.iframe.contentWindow.postMessage({ type: 'animate', id, code, time, layers }, '*');
    });
  }

  ensureIframe() {
    if (this.iframe) return Promise.resolve();
    if (this.ready) return this.ready;

    this.ready = new Promise((resolve, reject) => {
      const iframe = document.createElement('iframe');
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.style.display = 'none';
      iframe.srcdoc = SRC_DOC;
      iframe.addEventListener('load', () => {
        this.iframe = iframe;
        resolve();
      }, { once: true });
      iframe.addEventListener('error', () => {
        reject(new Error('No se pudo iniciar el entorno de animación.'));
      }, { once: true });
      document.body.appendChild(iframe);
    }).finally(() => {
      this.ready = null;
    });

    return this.ready;
  }

  onMessage(event) {
    if (!this.iframe || event.source !== this.iframe.contentWindow) return;
    const data = event.data;
    if (!data || !this.pending.has(data.id)) return;

    const pending = this.pending.get(data.id);
    this.pending.delete(data.id);
    clearTimeout(pending.timer);

    if (data.type === 'result') {
      pending.resolve(data.result);
    } else {
      pending.reject(new Error(data.message || 'Error al ejecutar el código.'));
    }
  }

  reset() {
    if (this.iframe) {
      this.iframe.remove();
      this.iframe = null;
    }
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('El entorno de animación se reinició.'));
    }
    this.pending.clear();
  }

  destroy() {
    window.removeEventListener('message', this.onMessage);
    this.reset();
  }
}
