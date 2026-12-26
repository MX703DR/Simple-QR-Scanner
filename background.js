"use strict";
importScripts("links.js", "scanner.js");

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

// Run in the background so closing the popup cannot cancel a requested upgrade.
let applying = false;
function applyReadyUpdate(details) {
  if (!details.version || applying) return;
  applying = true;
  chrome.runtime.reload();
}

async function installUpdate() {
  if (chrome.runtime.id !== "ollgnbhdgcgkjebmdddbflmfbcfcjalk")
    return {status: "unpacked"};
  const result = await chrome.runtime.requestUpdateCheck();
  if (result.status === "update_available") applyReadyUpdate(result);
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL("popup.html") ||
      message?.type !== "INSTALL_UPDATE") return;
  installUpdate().then(respond, () => respond({status: "failed"}));
  return true;
});

// Chromium can finish staging a signed update after the popup has closed.
chrome.runtime.onUpdateAvailable.addListener(applyReadyUpdate);
