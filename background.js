"use strict";
importScripts("scanner.js");

const MENU = "scan_qr_and_open";
function registerMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU, title: "扫描二维码并打开", contexts: ["image"]
    });
  });
}
// Chromium persists MV3 menus between worker wakeups.
chrome.runtime.onInstalled.addListener(registerMenu);
chrome.runtime.onStartup.addListener(registerMenu);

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

// Serialize bitmap allocation. A failed scan must not poison subsequent clicks.
let tail = Promise.resolve();
let pending = 0;
function onImageClick(info) {
  if (info.menuItemId !== MENU || !info.srcUrl || pending >= 5) return;
  const src = info.srcUrl;
  pending++;
  tail = tail.then(async () => {
    const url = webLink(await scanImage(src));
    if (url) await chrome.tabs.create({url});
  }).catch(() => {}).finally(() => { pending--; });
}
chrome.contextMenus.onClicked.addListener(onImageClick);
