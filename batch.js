"use strict";
importScripts("scanner.js");

// A dedicated worker keeps the popup responsive and can be terminated on cancel.
function decodeRegion(ctx, x, y, w, h) {
  for (let i = 0; i < 32; i++) {
    const code = jsQR(ctx.getImageData(x, y, w, h).data, w, h);
    if (!code) return;
    if (code.data) postMessage({text: code.data});
    // Erase just the decoded polygon so nearby codes remain detectable.
    const p = code.location;
    ctx.beginPath();
    for (const point of [p.topLeftCorner, p.topRightCorner, p.bottomRightCorner, p.bottomLeftCorner])
      ctx.lineTo(x + point.x, y + point.y);
    ctx.closePath();
    ctx.fill();
  }
}

async function decodeAll(src) {
  const blob = await readImage(src);
  if (!blob) throw Error();
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.width * bitmap.height > 40000000) throw Error();
    const ratio = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * ratio), h = Math.round(bitmap.height * ratio);
    if (Math.min(w, h) < 21) return;
    const canvas = new OffscreenCanvas(w, h);
    try {
      const ctx = canvas.getContext("2d", {willReadFrequently: true});
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      decodeRegion(ctx, 0, 0, w, h);
      // Overlapping tiles separate competing finder patterns on collages.
      if (Math.max(w, h) >= 360) {
        const dx = Math.floor(w * .43), dy = Math.floor(h * .43);
        if (w >= h * .8) for (const x of [0, dx]) decodeRegion(ctx, x, 0, w - dx, h);
        if (h >= w * .8) for (const y of [0, dy]) decodeRegion(ctx, 0, y, w, h - dy);
        if (Math.min(w, h) >= 320) {
          for (const x of [0, dx]) for (const y of [0, dy])
            decodeRegion(ctx, x, y, w - dx, h - dy);
        }
      }
    } finally { canvas.width = canvas.height = 0; }
  } finally { bitmap.close(); }
}

onmessage = async ({data}) => {
  try { await decodeAll(data); postMessage({done: true}); }
  catch { postMessage({done: true, failed: true}); }
};
