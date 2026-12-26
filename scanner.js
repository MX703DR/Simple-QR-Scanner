"use strict";
// Static import is required when Chromium restarts the classic service worker.
importScripts("jsQR.js");

const BYTE_LIMIT = 16 * 1024 * 1024;
async function readImage(src) {
  if (typeof src !== "string" || src.length > 24000000 ||
      !/^(?:https?:\/\/|file:\/\/|data:image\/)/i.test(src)) return null;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 10000);
  try {
    const response = await fetch(src, {
      credentials: "omit", referrerPolicy: "no-referrer", signal: abort.signal
    });
    if (!response.ok || Number(response.headers.get("content-length")) > BYTE_LIMIT) return null;
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > BYTE_LIMIT) return null;
      chunks.push(value);
    }
    return new Blob(chunks, {type: response.headers.get("content-type") || ""});
  } finally {
    clearTimeout(timer);
    abort.abort();
  }
}

async function scanImage(src) {
  const blob = await readImage(src);
  if (!blob || !blob.size) return null;
  const bitmap = await createImageBitmap(blob);
  try {
    const {width, height} = bitmap;
    if (width * height > 40000000) return null;
    const edge = Math.max(width, height);
    // Try a quick pass before allocating a larger pixel buffer for small codes.
    for (const limit of [1024, 2560]) {
      const ratio = Math.min(1, limit / edge);
      const w = Math.round(width * ratio), h = Math.round(height * ratio);
      if (Math.min(w, h) < 21) {
        if (edge <= limit) break;
        continue;
      }
      const canvas = new OffscreenCanvas(w, h);
      try {
        const ctx = canvas.getContext("2d", {willReadFrequently: true});
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        const result = jsQR(ctx.getImageData(0, 0, w, h).data, w, h);
        if (result) return result.data;
      } finally {
        canvas.width = canvas.height = 0;
      }
      if (edge <= limit) break;
    }
    return null;
  } finally {
    bitmap.close();
  }
}
