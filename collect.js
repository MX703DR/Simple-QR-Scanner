"use strict";

// Serialized by scripting.executeScript. Do not read forms, cookies or page text.
function collectImages() {
  const sources = new Set(), seen = new Set();
  let bytes = 0, skipped = 0;
  function add(src) {
    if (!src || sources.has(src)) return;
    if (!/^(https?:\/\/|data:image\/|file:\/\/)/i.test(src) ||
        bytes + src.length > 16000000) { skipped++; return; }
    bytes += src.length;
    sources.add(src);
  }
  const loaded = new Set(performance.getEntriesByType("resource").map(e => e.name));
  function visit(root) {
    for (const node of root.querySelectorAll("*")) {
      if (node.shadowRoot) visit(node.shadowRoot);
      try {
        if (node instanceof HTMLImageElement && node.complete && node.naturalWidth) {
          const src = node.currentSrc || node.src;
          if (!seen.has(src) && Math.min(node.naturalWidth, node.naturalHeight) >= 21) {
            seen.add(src);
            const small = node.naturalWidth * node.naturalHeight <= 1200000;
            if (src.startsWith("blob:") ||
                (small && bytes < 12000000 && new URL(src).origin === location.origin)) {
              const canvas = document.createElement("canvas");
              const scale = Math.min(1, 2560 / Math.max(node.naturalWidth, node.naturalHeight));
              canvas.width = Math.max(1, Math.round(node.naturalWidth * scale));
              canvas.height = Math.max(1, Math.round(node.naturalHeight * scale));
              try {
                canvas.getContext("2d").drawImage(node, 0, 0, canvas.width, canvas.height);
                const data = canvas.toDataURL();
                add(data.length + bytes <= 16000000 ? data : src);
              } catch { add(src); }
              finally { canvas.width = canvas.height = 0; }
            } else add(src);
          }
        } else if (node instanceof HTMLCanvasElement && node.width && node.height) {
          if (node.width * node.height <= 12000000) add(node.toDataURL());
          else skipped++;
        } else if (node instanceof SVGSVGElement && !node.ownerSVGElement) {
          const rect = node.getBoundingClientRect();
          if (Math.min(rect.width, rect.height) >= 21) {
            const copy = node.cloneNode(true);
            copy.setAttribute("width", String(rect.width));
            copy.setAttribute("height", String(rect.height));
            add("data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(copy)));
          }
        }
        const background = getComputedStyle(node).backgroundImage;
        if (background.includes("url(")) {
          for (const [, url] of background.matchAll(/url\("([^"]+)"\)/g)) {
            if (loaded.has(url) || url.startsWith("data:image/")) add(url);
          }
        }
      } catch { skipped++; }
    }
  }
  visit(document);
  return {sources: [...sources], skipped};
}
