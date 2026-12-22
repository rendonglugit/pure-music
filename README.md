# Pure Music · Vinyl MVP-A（视觉待审）

项目 ZIP 解压后可直接在项目根目录运行 `python -m http.server 4173 --bind 127.0.0.1 --directory dist`，打开 http://127.0.0.1:4173/ 。请通过 HTTP 打开，preview.html 仍是原始线框。

从 Git 包恢复可用 `git clone pure-music.bundle pure-music`。进入项目目录，使用 Node 24，执行 `npm ci`、`npm run dev`，打开终端显示的地址。生产构建用 `npm run build`，产物在 dist。Pages 工作流仅支持手动触发，发布前须确认站点可见性并启用 GitHub Actions 来源。

选择或拖入多首本地音乐。播放列表里点序号选曲、点标题改名。图片按钮换背景，波形按钮关频谱。刷新清空本地素材。空格播放或暂停，左右快进退 5 秒，上下调音量，F 全屏，H 暂隐，移动鼠标恢复。R 锁定，再按 R 或长按 1.5 秒退出。请先移出输入框。

## 复测
构建后安装 FFmpeg、Python Playwright（python -m pip install playwright，python -m playwright install chromium），运行 npm test。也可通过 CHROMIUM 环境变量指定浏览器路径。测试启动临时子目录服务并现场合成素材，将截图写到 proof/。详见 [进度与变更](docs/04-status.md) 和 [视觉决策](docs/vinyl.md)。

## 外部录制验收
1. 选两首有权使用的歌曲，检查标题、封面隐私，关列表循环。选比例并全屏，等待浏览器提示消失。
2. OBS 添加窗口捕获，裁掉画布留边，关闭采集光标，设置 1920×1080 或 1080×1920、30 fps。单独选择应用或系统音频，先试录并回放确认声音。
3. 按 R 锁定，用 OBS 热键开始录制。保持窗口可见，移动鼠标，跨越换曲后停止。回放检查两曲均有声、无控件、弹窗、路径或黑帧，再按 R 解锁。系统录屏也需检查内录音轨。

---

以下为原始规划包说明。

# Pure Music · MVP 规划包

2026-12-22 · v0.1 草案 · 不含应用代码。目标：从本地音乐得到可直接录制的连续画面。

阅读顺序：[需求](docs/01-product.md) → [视觉](docs/02-visual.md) → [实现与验收](docs/03-delivery.md) → [进度](docs/04-status.md)。打开 [视觉线框](preview.html) 比较三个场景的两种状态。线框是静态构图参考，不是播放器或高保真定稿。

范围以需求编号为准；每次交付同步更新进度和验证证据。合入已有仓库时请保留原 README，按需合并索引。
