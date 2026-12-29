<div align="center">

<img src="src-tauri/icons/128x128.png" width="88" height="88" alt="LullRest Logo" />

# 轻息 · LullRest

**像呼吸一样自然的科学护眼与久坐提醒工具**

*Gentle, science-based eye care & movement breaks for Windows, macOS, and Android (Phone & Tablet).*

[![Release](https://img.shields.io/github/v/release/YangMingSJTU/LullRest?style=flat-square&color=1f2329&label=Latest%20Release)](https://github.com/YangMingSJTU/LullRest/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Android-1f2329?style=flat-square)](https://github.com/YangMingSJTU/LullRest/releases/latest)
[![Stack](https://img.shields.io/badge/Tauri%20v2-Rust-1f2329?style=flat-square)](https://v2.tauri.app/)
[![License](https://img.shields.io/github/license/YangMingSJTU/LullRest?style=flat-square&color=1f2329)](LICENSE)

[**立即下载**](#立即下载最新版本) · [**核心体验**](#核心体验) · [**科学节律**](#科学健康节律) · [**智能场景**](#智能防打扰与离开检测) · [**快捷键**](#全局快捷键)

</div>

---

## 立即下载（最新版本）

| 平台 | 适用设备 | 安装包直链（始终指向最新正式版） |
| :--- | :--- | :--- |
| **Windows** | Windows 10 / 11 (x64) | [**下载安装程序 (.exe)**](https://github.com/YangMingSJTU/LullRest/releases/latest/download/LullRest-Windows-x64-setup.exe) |
| **macOS** | Apple Silicon (M1 / M2 / M3 / M4) | [**下载 DMG (arm64)**](https://github.com/YangMingSJTU/LullRest/releases/latest/download/LullRest-macOS-AppleSilicon.dmg) |
| **macOS** | Intel 芯片 Mac (x64) | [**下载 DMG (x64)**](https://github.com/YangMingSJTU/LullRest/releases/latest/download/LullRest-macOS-Intel.dmg) |
| **Android** | Android 9+ 手机 / 平板 / 折叠屏 (arm64) | [**下载 APK (arm64)**](https://github.com/YangMingSJTU/LullRest/releases/latest/download/LullRest-Android-arm64.apk) |

> 查看完整更新日志：[CHANGELOG.md](CHANGELOG.md) · 历史版本：[Releases](https://github.com/YangMingSJTU/LullRest/releases)
>
> **应用内更新（桌面端 v0.2.5 起）**：启动后会在后台检查新版本，有更新时「关于」与托盘菜单出现小红点；在「关于 → 检查更新」中一键下载（签名校验）并「安装并重启」。Windows 会先静默卸载旧版（保留配置、统计、开机自启与快捷方式）再静默安装。
>
> **Windows 静默安装**：`LullRest-Windows-x64-setup.exe /S`（仅当前用户安装，无需管理员权限）。
>
> **macOS 提示“「LullRest.app」已损坏，无法打开”**：并非文件损坏，而是开源版本未配置 Apple 商业签名与公证，系统对浏览器下载文件默认附加了隔离标记（Gatekeeper）。将 `LullRest.app` 拖入「应用程序」后，在终端执行一次以下指令即可正常打开：
> ```bash
> xattr -cr /Applications/LullRest.app
> ```
>
> **Android 首次安装提示**：直接安装 `.apk` 时如系统提示未知来源请允许安装；首次进入应用需按两步引导完成 **3 项必选权限**（通知与实时胶囊、后台防清理 / 忽略电池优化、跨应用显示悬浮暗幕），以确保后台计时稳定与跨应用暗幕正常生效。

---

长时间面对屏幕工作，往往在不知不觉中透支着视力与身体；而传统护眼工具突兀的弹窗，又常常粗暴打断心流，最终只会被随手关闭。

**轻息 · LullRest** 相信，真正能陪你长久坚持的健康提醒，应当克制、轻盈、毫不刺眼——摒弃弹窗，用**屏幕边缘柔和渐暗的灰黑暗幕**，借余光轻唤你眨眼、远眺与起身活动。

---

## 核心体验

- **双同心光学表盘，一眼读懂节律**  
  外圈 60 刻度呈现 20 分钟护眼 / 60 分钟久坐周期，内圈 1.5px 极细弧线平滑倒计时 3 分钟眨眼轻暗；搭配三段式 `20m / 40m / 60m` 节律条与轻量重置按钮，秩序清晰克制。
- **55%–100% 纯黑连续暗幕 + 隔离试看**  
  屏幕四周泛起柔和暗角，如暮色降临般向中心平滑变暗。支持 55% 到 100%（纯黑）连续滑块与实时缩略预览，并提供**隔离试看区**，试看效果不干扰真实节律与今日统计。
- **克制的「长按跳过」，跳得越多按得越久**  
  全端摒弃容易卡死用户的强锁严格模式，改为**长按跳过**（按钮内平滑填充进度条）：默认 1.5 秒，连续跳过时逐次延长到 3 秒、5 秒（封顶），完整休息一次就恢复 1.5 秒——既破除肌肉记忆顺手跳过，遇到急事也始终能干脆退散；支持随时 `+1m` 延长休息。
- **从容预告，给你一次「推迟一下」**  
  休息前 15 秒边缘暗角缓慢呼吸加深，底部浮出不抢焦点的极简灵动胶囊，可一键立即休息；手头事情没收尾时可点「推迟一下」（每轮 1 次，短休 1 分钟 / 长休 2 分钟，不计入跳过），推迟期间胶囊保留倒计时与「立即休息」。结束时伴随极柔自然提示音（可关），全模式无烦人震动。
- **手机 · 平板 · 桌面四端自适应 + 零残留通知**  
  桌面支持多显示器独立同步遮罩与托盘动态圆环；Android 支持**手机竖屏 + 平板/折叠屏自由横竖屏与分屏**，完成首次 3 项必选权限引导后默认开启**跨应用悬浮暗幕**（如后续权限被回收，首页顶部展示强提醒恢复条）；支持 **Android 16+ 灵动胶囊（Live Updates）** 与 9–15 极简倒计时降级——整个通知栏仅保留 **1 枚原地刷新**的实时胶囊，**眨眼永不发通知**，短休/长休卡片到期或返回应用即自动销毁，绝不堆叠无用通知（架构已为 iOS 预留接口，详见 [移动端跨端架构文档](docs/MOBILE_ARCHITECTURE.md)）。
- **懂分寸的智能离开与免打扰引擎**  
  桌面端结合原生锁屏直检、全屏感知、冻结与重置分层以及用眼时长回溯修正；Android 端监听亮灭屏广播自动冻结重置，跟随系统「勿扰模式」并在通话/响铃时自动退散暗幕。

---

## 科学健康节律

轻息遵循国际眼科与办公健康领域的循证标准，将三层健康节律自然融入日常工作：

| 节律 | 频率与时长 | 健康依据 |
| :--- | :--- | :--- |
| **眨眼轻暗** | 每 **3 分钟**（可开关） | 专注盯屏时眨眼频率骤降 60% 以上，易引发泪膜破裂与眼干；余光轻暗自然唤起一次完整深眨眼（仅前台或开启悬浮暗幕时视觉轻提示，不弹通知、不震动）。 |
| **护眼短休** | 每 **20 分钟** · 远眺 **20 秒** | 遵循美国眼科学会（AAO）与美国验光学会（AOA）倡导的 **20-20-20 法则**，远眺 6 米外充分放松睫状肌。 |
| **久坐长休** | 每 **60 分钟** · 活动 **5 分钟** | 遵循哥伦比亚大学医学中心（*BJSM*）办公久坐研究与人体工学标准，与第 3 次护眼自然合并，缓解久坐疲劳。 |

---

## 智能防打扰与离开检测

| 场景 | 触发条件 | 智能处理策略 |
| :--- | :--- | :--- |
| **锁屏 / 息屏** | 原生锁屏 / `SCREEN_OFF` 监听 | **0 秒立即**冻结计时；累计 **≥ 1 分钟**重置短休与眨眼，**≥ 5 分钟**清零长休轮次。 |
| **桌面无操作（亮屏）** | 持续无键鼠输入 | 满 **3 分钟**先静音冻结并自动**回溯扣减空转用眼时长**（恢复操作接续原倒计时）；满 **5 分钟**判定为自然休息并重置全周期。 |
| **全屏 / 系统勿扰** | DWM 全屏感知 / Android 系统勿扰与通话检测 | 冻结倒计时并免打扰；来电或响铃瞬间自动退散暗幕；退出全屏后给予 **30 秒**柔和缓冲。 |
| **系统休眠唤醒** | 挂钟时间跳变检测 | 休眠跨越 **≥ 1 分钟**重置短休，**≥ 5 分钟**重置长休轮次；若休眠前处于手动暂停，唤醒后保持暂停。 |

---

## 全局快捷键

桌面正式版本保持极简热键占用，仅保留以下两项（可在「设置」中自定义暂停快捷键，最多支持 3 键组合）：

| 操作 | Windows | macOS |
| :--- | :--- | :--- |
| 暂停 / 恢复计时（可自定义） | `Ctrl + Alt + P` | `Cmd + Option + P` |
| 退出当前休息（试看可单按立即退出） | 长按 `Esc`（1.5s，连续跳过递增至 3s / 5s） | 长按 `Esc`（1.5s，连续跳过递增至 3s / 5s） |

---

<details>
<summary>技术架构与从源码运行</summary>

- **跨端核心 & 原生桥接**：Tauri v2 · Rust（纯确定性 FSM + `platform/desktop` & `platform/mobile` 抽象层 + `tauri-plugin-lullrest-mobile` Kotlin/Swift 原生桥接）
- **前端界面**：React 19 · TypeScript · Tailwind CSS v4 · 单仓响应式适配（`<680px` 手机窄屏 / `≥680px` 平板与桌面宽屏）

```bash
npm install

# 桌面端开发
npm run tauri dev

# Android 端开发（需安装 Android Studio / NDK）
npx tauri android init
node scripts/configure-android.mjs
npx tauri android dev
```

</details>

## License

[MIT](LICENSE) © [YangMingSJTU](https://github.com/YangMingSJTU)
