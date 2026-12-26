"use strict";
function webLink(text) {
  if (typeof text !== "string") return null;
  const value = text.trim();
  if (!/^https?:\/\/[^/\\?#\s]/i.test(value) || /[\x00-\x1f\x7f\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || !url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}
