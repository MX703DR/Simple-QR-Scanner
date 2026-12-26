"use strict";
const $ = selector => document.querySelector(selector);
const version = chrome.runtime.getManifest().version;
$("#version").textContent = "v" + version;
const found = new Set();
let current;

function showResult(text) {
  if (found.has(text)) return;
  found.add(text);
  const li = document.createElement("li");
  const content = document.createElement("div");
  content.textContent = text;
  li.append(content);
  const copy = document.createElement("button");
  copy.textContent = "复制";
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(text); copy.textContent = "已复制"; }
    catch { copy.textContent = "复制失败"; }
    setTimeout(() => { copy.textContent = "复制"; }, 1600);
  };
  li.append(copy);
  const url = webLink(text);
  if (url) {
    const open = document.createElement("button");
    open.textContent = "打开";
    open.onclick = () => chrome.tabs.create({url});
    li.append(open);
  }
  $("#results").append(li);
}

async function rasterize(src) {
  if (!/^data:image\/svg\+xml/i.test(src)) return src;
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas");
  const scale = Math.min(2, 2048 / Math.max(img.width, img.height));
  canvas.width = img.width * scale;
  canvas.height = img.height * scale;
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL();
}

function finish(message) {
  current?.worker?.terminate();
  current = null;
  $("progress").hidden = true;
  $("#scan span").textContent = "重新扫描";
  $("#status").textContent = message;
}

async function scan(job) {
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  if (current !== job) return;
  if (!tab?.id || !/^(https?|file):/i.test(tab.url || ""))
    throw Error();
  const frames = await chrome.scripting.executeScript({
    target: {tabId: tab.id, allFrames: true}, func: collectImages
  });
  if (current !== job) return;
  const sources = new Set();
  let skipped = 0;
  for (const {result} of frames) {
    if (!result) { skipped++; continue; }
    for (const src of result.sources) sources.add(src);
    skipped += result.skipped;
  }
  // A viewport capture is a separate pass, never an extra page image.
  let shot = null;
  try {
    const [active] = await chrome.tabs.query({active: true, windowId: tab.windowId});
    if (current !== job) return;
    if (active?.id !== tab.id) return finish("页面已切换，请重新扫描。");
    shot = await chrome.tabs.captureVisibleTab(tab.windowId, {format:"png"});
  } catch { /* DOM sources still work without screen capture. */ }
  if (current !== job) return;
  if (!sources.size && !shot) {
    finish("没有可读取的图片，且无法扫描可见区域。");
    return;
  }

  const bar = $("progress");
  const total = sources.size;
  const worker = job.worker = new Worker("batch.js");
  const queue = sources.values();
  let completed = 0, scanningPage = false, pageFailed = !shot;
  let label = "";
  function renderStatus() {
    $("#status").textContent = label + (found.size ? " · 已找到 " + found.size + " 条" : "");
  }
  function advance(failed) {
    if (scanningPage) pageFailed = failed;
    else {
      completed++;
      if (failed) skipped++;
    }
    next();
  }
  async function next() {
    if (current !== job) return;
    const image = queue.next();
    if (!image.done) {
      label = total > 1 ? "正在扫描图片 " + (completed + 1) + "/" + total : "正在扫描图片…";
      if (total > 1) { bar.max = total; bar.value = completed; }
    } else if (shot && !scanningPage && !sources.has(shot)) {
      scanningPage = true;
      label = total ? "正在补扫可见区域…" : "正在扫描页面…";
      bar.removeAttribute("value");
    } else {
      const summary = found.size ? "发现 " + found.size + " 个二维码（已去重）" : "未发现二维码";
      finish(summary + (skipped ? " · 跳过 " + skipped + " 项" : "") +
        (pageFailed ? " · 未能扫描可见区域" : ""));
      return;
    }
    renderStatus();
    try {
      const data = scanningPage ? shot : await rasterize(image.value);
      if (current === job) worker.postMessage(data);
    } catch { if (current === job) advance(true); }
  }
  worker.onmessage = ({data}) => {
    if (current !== job) return;
    if (data.text) { showResult(data.text); renderStatus(); }
    if (data.done) advance(Boolean(data.failed));
  };
  worker.onerror = () => { if (current === job) finish("解码中断，请重试。"); };
  next();
}

$("#scan").onclick = () => {
  if (current) { finish("已停止 · 保留 " + found.size + " 条结果"); return; }
  found.clear();
  $("#results").replaceChildren();
  $("#scan span").textContent = "停止扫描";
  $("#status").textContent = "正在扫描页面…";
  $("progress").removeAttribute("value");
  $("progress").hidden = false;
  const job = current = {};
  scan(job).catch(() => {
    if (current === job) finish("无法读取此页面。请在普通网页上重试，并检查网站访问权限。");
  });
};

function newer(remote, local) {
  const a = remote.split(".").map(Number), b = local.split(".").map(Number);
  for (let i = 0; i < 4; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff) return diff > 0;
  }
  return false;
}
const notice = $("#notice");
const install = $("#install");
const check = $("#update");
const releaseURL = "https://github.com/MX703DR/Simple-QR-Scanner/releases";
const signed = chrome.runtime.id === "ollgnbhdgcgkjebmdddbflmfbcfcjalk";

function offerUpdate(tag) {
  if (!/^v\d+(\.\d+){1,3}$/.test(tag)) throw Error();
  if (!newer(tag.slice(1), version)) {
    notice.textContent = "当前已是最新版本。";
    return;
  }
  $("#upgrade").hidden = false;
  install.hidden = !signed;
  install.textContent = "立即更新至 " + tag;
  const format = signed ? "crx" : "zip";
  $("#package").href = releaseURL + "/download/" + tag + "/Simple-QR-Scanner." + format;
  $("#package").textContent = "下载 " + format.toUpperCase();
  notice.textContent = signed
    ? "更新就绪后将重载扩展，当前扫描结果会清空。"
    : "发现 " + tag + "。解压版需下载 ZIP 替换文件后重新加载。";
}

check.onclick = async () => {
  check.disabled = true;
  $("#upgrade").hidden = true;
  notice.textContent = "正在检查 GitHub 发布版本…";
  try {
    const response = await fetch("https://api.github.com/repos/MX703DR/Simple-QR-Scanner/releases/latest", {
      credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store", signal:AbortSignal.timeout(9000)
    });
    if (!response.ok) throw Error("HTTP " + response.status);
    offerUpdate((await response.json()).tag_name);
  } catch (error) {
    try {
      const response = await fetch(chrome.runtime.getManifest().update_url, {
        credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store", signal:AbortSignal.timeout(8000)
      });
      if (!response.ok) throw Error("HTTP " + response.status);
      const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
      const entry = xml.querySelector('app[appid="ollgnbhdgcgkjebmdddbflmfbcfcjalk"] > updatecheck');
      const tag = "v" + entry?.getAttribute("version");
      if (entry?.getAttribute("codebase") !== releaseURL + "/download/" + tag + "/Simple-QR-Scanner.crx")
        throw Error("清单无效");
      offerUpdate(tag);
      if ($("#upgrade").hidden) notice.textContent = "更新清单暂未列出更新版本。";
    } catch (fallback) {
      const reason = e => e.name === "TimeoutError" ? "超时" :
        e.name === "TypeError" ? "连接失败" : e.message || "数据无效";
      notice.textContent = "GitHub API " + reason(error) + "，更新清单" + reason(fallback) + "。请稍后重试。";
    }
  }
  finally { check.disabled = false; }
};

install.onclick = async () => {
  install.disabled = check.disabled = true;
  notice.textContent = "正在请求浏览器获取签名更新…";
  let timer;
  try {
    const result = await Promise.race([
      chrome.runtime.sendMessage({type:"INSTALL_UPDATE"}),
      new Promise(resolve => { timer = setTimeout(() => resolve({status:"pending"}), 18000); })
    ]);
    const messages = {
      update_available: "更新包已就绪，正在重载扩展…",
      throttled: "浏览器限制了检查频率。请稍后重试，或下载 CRX 并拖到扩展管理页安装。",
      no_update: "浏览器暂未获取到新版。可直接下载 CRX，拖到扩展管理页安装。",
      pending: "浏览器仍在处理。可以关闭弹窗，稍后查看版本号。",
      unpacked: "解压版请下载 ZIP 手动更新。"
    };
    if (!Object.hasOwn(messages, result?.status)) throw Error();
    notice.textContent = messages[result.status];
  } catch {
    notice.textContent = "未收到浏览器确认。请重新打开查看版本，或下载 CRX 手动安装。";
  } finally {
    clearTimeout(timer);
    install.disabled = check.disabled = false;
  }
};
