/* Shared, deterministic load-time raster preparation. No source PNG is edited. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DeadSeoulPixels = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const CONFIG = Object.freeze({ width: 640, height: 360, worldPerPixel: 2.5,
    cellWidth: 128, cellHeight: 96, rootX: 64, groundY: 80,
    studentHeight: 46, zombieHeight: 44 });
  const snap = value => Math.round(value / CONFIG.worldPerPixel) * CONFIG.worldPerPixel;

  // Box/area filter in premultiplied alpha: every contributing source texel is
  // integrated before the palette and hard silhouette are quantised once.
  // Nearest-neighbour is reserved for presenting the FINISHED logical screen.
  function resample(data, sourceWidth, rect, width, height, quantum = 8) {
    const output = new Uint8ClampedArray(width * height * 4);
    const stepX = rect.w / width, stepY = rect.h / height;
    for (let dy = 0; dy < height; dy++) {
      const y0 = rect.y + dy * stepY, y1 = Math.min(rect.y + rect.h, y0 + stepY);
      for (let dx = 0; dx < width; dx++) {
        const x0 = rect.x + dx * stepX, x1 = Math.min(rect.x + rect.w, x0 + stepX);
        let alpha = 0, red = 0, green = 0, blue = 0;
        for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++) {
          const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
          if (wy <= 0) continue;
          for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
            const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
            if (wx <= 0) continue;
            const i = (sy * sourceWidth + sx) * 4;
            const weight = wx * wy * data[i + 3] / 255;
            alpha += weight; red += data[i] * weight; green += data[i + 1] * weight; blue += data[i + 2] * weight;
          }
        }
        const target = (dy * width + dx) * 4;
        if (alpha / (stepX * stepY) < .5) continue;
        output[target] = Math.min(255, Math.round(red / alpha / quantum) * quantum);
        output[target + 1] = Math.min(255, Math.round(green / alpha / quantum) * quantum);
        output[target + 2] = Math.min(255, Math.round(blue / alpha / quantum) * quantum);
        output[target + 3] = 255;
      }
    }
    return { width, height, data: output };
  }
  function displaySize(width, height, dpr = 1) {
    const zoom = Math.max(1, Math.floor(Math.min(width * dpr / CONFIG.width, height * dpr / CONFIG.height)));
    const physicalWidth = CONFIG.width * zoom, physicalHeight = CONFIG.height * zoom;
    return { zoom, width: physicalWidth / dpr, height: physicalHeight / dpr,
      left: Math.floor((width * dpr - physicalWidth) / 2) / dpr,
      top: Math.floor((height * dpr - physicalHeight) / 2) / dpr };
  }
  return { CONFIG, snap, resample, displaySize };
});
