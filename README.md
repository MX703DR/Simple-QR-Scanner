# Simple-QR-Scanner

右键点击图片，选择「扫描二维码并打开」。识别到有效的 HTTP 或 HTTPS 链接后，扩展会打开新标签页。其他内容、无二维码图片和读取失败都会静默跳过。

## 扫描当前页面

点击工具栏中的扩展图标，选择「扫描当前页面」。列表按二维码内容去重，可以复制文本或选择打开 HTTP/HTTPS 链接。扫描期间可以停止，关闭弹窗会结束本次扫描并清空结果。

扩展会尝试读取当前网页、可访问的子框架及开放的 Shadow DOM 中已加载的图片、Canvas、内嵌 SVG 和背景图，包括屏幕外的元素。另用可见区域截图补扫，不会自动滚动。尚未加载的区域、受限页面、无法读取的跨域内容和过小或密集的二维码可能漏检。需要时可滚动到目标位置再扫描。

「检查更新」会向 GitHub API 查询最新发布版本。发现新版后，点击「立即更新」让浏览器获取签名包。浏览器确认更新就绪后，扩展会自动重载，弹窗随之关闭。重新打开弹窗即可核对版本号。若浏览器限流或未获取到更新，可直接点击「下载 CRX」，将文件拖入扩展管理页并按提示确认。解压版提供 ZIP 下载。检查更新不会发送当前网址或扫描结果。

## 安装与更新

- **签名版**　从 [GitHub Releases](https://github.com/MX703DR/Simple-QR-Scanner/releases/latest) 下载 `Simple-QR-Scanner.crx`，在支持第三方 CRX 的浏览器中将它拖入 `chrome://extensions/`，按浏览器提示安装。签名版 ID 为 `ollgnbhdgcgkjebmdddbflmfbcfcjalk`。如果装过解压版，请先停用解压版，避免重复菜单。
- **更新**　支持自托管更新的浏览器会按自己的周期读取 [updates.xml](https://raw.githubusercontent.com/MX703DR/Simple-QR-Scanner/main/updates.xml)，获取 GitHub Releases 中由同一把密钥签名的新版本。也可以在扩展管理页使用「更新」检查。具体支持情况取决于浏览器及其策略。Windows 版 Google Chrome 对商店外安装有限制，详见 [Chrome 分发说明](https://developer.chrome.com/docs/extensions/how-to/distribute)。
- **解压版**　若浏览器不接受第三方 CRX，可下载 Release 中的 ZIP 并解压，或用 `git clone https://github.com/MX703DR/Simple-QR-Scanner.git` 获取源码。在扩展管理页通过「加载已解压的扩展程序」选择包含 manifest.json 的目录。解压版不走 CRX 更新渠道。Git 用户在仓库目录执行 `git pull --ff-only` 后重新加载扩展即可，ZIP 用户请用新版本替换文件后重新加载。

## 隐私与限制

二维码由内置的 [jsQR 1.4.0](https://github.com/cozmo/jsQR) 在本机解码，附带 [Apache 2.0 许可证](jsQR-LICENSE.txt)。无遥测，不向识别服务或 GitHub 上传图片和二维码内容。浏览器检查更新时会连接 GitHub。

扩展只在手动扫描时读取图片。scripting 用于收集当前页图像，activeTab 用于临时获取可见区域截图，截图仅在内存中用于本地识别。为支持跨站图片，声明 HTTP、HTTPS 和本地文件的主机权限。读取本地文件还需浏览器允许文件访问。重新请求原图时不发送 Cookie 和来源页地址，需要登录或防盗链的图片可能无法读取。支持 data 图片，批量扫描可尝试读取页面内的 blob 图片，右键模式不支持 blob 地址。取图限时 10 秒，最多 16 MiB，解码前过滤超过 4000 万像素的位图。

有效链接会直接打开，请只扫描可信来源的图片。扩展不评估目标网站的可信度。

## 发布维护

Windows 下使用 PowerShell 7、Python 3.10+ 和 cryptography。更新 manifest.json 版本后，在原签名账户运行 `pwsh -File tools/package.ps1`，检查生成的 updates.xml、dist 中的 CRX 和 ZIP。签名密钥由 Windows DPAPI 按当前用户保护，存放在仓库外。请妥善保管原签名环境，换钥会改变扩展 ID。

提交版本变更，将对应提交标记为 `v版本号`，把两个包作为同名 GitHub Release 的附件发布，并将更新清单同步到 main。首次建立独立分支项目时才需要单独生成签名身份，已有项目请沿用原密钥。
