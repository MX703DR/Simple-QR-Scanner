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
  let visible = false;
  try {
    const [active] = await chrome.tabs.query({active: true, windowId: tab.windowId});
    if (active?.id !== tab.id) throw Error();
    const shot = await chrome.tabs.captureVisibleTab(tab.windowId, {format:"png"});
    if (current !== job) return;
    sources.add(shot);
    visible = true;
  } catch { /* DOM sources still work without screen capture. */ }
  if (current !== job) return;
  const bar = $("progress");
  bar.max = Math.max(1, sources.size);
  bar.value = 0;
  const worker = job.worker = new Worker("batch.js");
  const queue = sources.values();
  const next = async () => {
    if (current !== job) return;
    const {value, done} = queue.next();
    if (done) {
      const summary = found.size ? "找到 " + found.size + " 条不同内容" : "未识别到二维码";
      finish(summary + (skipped ? " · 跳过 " + skipped + " 项" : "") +
        (visible ? "" : " · 未能补扫可见区域"));
      return;
    }
    $("#status").textContent = "正在扫描 " + (bar.value + 1) + " / " + bar.max + " · 已找到 " + found.size + " 条";
    try {
      const data = await rasterize(value);
      if (current === job) worker.postMessage(data);
    } catch { skipped++; bar.value++; next(); }
  };
  worker.onmessage = ({data}) => {
    if (current !== job) return;
    if (data.text) showResult(data.text);
    if (data.done) { if (data.failed) skipped++; bar.value++; next(); }
  };
  worker.onerror = () => { if (current === job) finish("解码中断，请重试。"); };
  next();
}

$("#scan").onclick = () => {
  if (current) { finish("已停止 · 保留 " + found.size + " 条结果"); return; }
  found.clear();
  $("#results").replaceChildren();
  $("#scan span").textContent = "停止扫描";
  $("#status").textContent = "正在读取页面图片…";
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
$("#update").onclick = async () => {
  const notice = $("#notice");
  $("#update").disabled = true;
  notice.textContent = "正在检查 GitHub 发布版本…";
  try {
    const response = await fetch("https://api.github.com/repos/MX703DR/Simple-QR-Scanner/releases/latest", {
      credentials:"omit", referrerPolicy:"no-referrer", cache:"no-store", signal:AbortSignal.timeout(9000)
    });
    if (!response.ok) throw Error();
    const tag = (await response.json()).tag_name;
    if (!/^v\d+(\.\d+){1,3}$/.test(tag)) throw Error();
    if (newer(tag.slice(1), version)) {
      notice.textContent = "发现 " + tag + "，可前往 GitHub 发布页下载。";
      if (chrome.runtime.id === "ollgnbhdgcgkjebmdddbflmfbcfcjalk") {
        chrome.runtime.requestUpdateCheck().then(result => {
          if (result.status === "update_available")
            notice.textContent = "浏览器已检测到 v" + result.version + "，将由浏览器处理更新。";
        }).catch(() => {});
      }
    } else notice.textContent = "当前已是最新版本。";
  } catch { notice.textContent = "检查失败，请稍后再试或查看 GitHub 发布页。"; }
  finally { $("#update").disabled = false; }
};
