# Animation PNG

App en HTML, CSS y JavaScript para animar capas PNG desde el navegador. También incluye una versión de escritorio con Electron para generar un instalador de Windows.

## Ejecutar

Requiere Node.js 18 o superior, solo para el servidor local de desarrollo y las pruebas.

```bash
npm start
```

Abre [http://127.0.0.1:8080](http://127.0.0.1:8080). La versión web no requiere dependencias.

## Ejecutable de Windows

Para ejecutar la versión de escritorio:

```bash
npm install
npm run start:electron
```

Para generar el instalador `.exe`:

```bash
npm run dist:win
```

El instalador se genera en `dist/`. La primera compilación descarga las herramientas de Electron y electron-builder.

## Uso

1. Sube hasta 8 imágenes PNG de 8 MB cada una. Cada archivo se trata como una capa independiente.
2. Escribe la función `animate(time, layers)`. Recibe el tiempo en segundos y un array con los metadatos de las capas; debe devolver un array con una transformación por capa.
3. Usa **Reproducir** para ver la animación o mueve el control de tiempo para inspeccionar un frame.
4. Exporta un APNG o un ZIP con la secuencia de frames PNG.

Ejemplo:

```js
function animate(time, layers) {
  return layers.map((layer, index) => ({
    x: Math.sin(time * 2 + index) * 20,
    y: Math.cos(time * 2 + index) * 20,
    rotation: time * 20 + index * 10,
    scale: 1,
    opacity: 1
  }));
}
```

Las transformaciones admiten `x`, `y`, `rotation` en grados, `scale`, `scaleX`, `scaleY`, `opacity` entre 0 y 1 y `visible` booleano. Las capas se dibujan centradas en el lienzo y en el orden de la lista.

## Seguridad y límites

El código se ejecuta en un iframe con sandbox, sin origen común con la app y con CSP que bloquea red, imágenes y workers. Cada ejecución tiene un timeout y se reinicia el entorno si se detecta un bucle infinito. La exportación está limitada a 300 frames y el lienzo a 4096 × 4096 píxeles.

## Pruebas

```bash
npm test
```

Las pruebas cubren normalización de transformaciones, validación de ajustes, estructura APNG y headers ZIP.
