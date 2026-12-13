<div align="center">

<img src="src-tauri/icons/128x128.png" width="88" height="88" alt="LullRest Logo" />

# 轻息 · LullRest

**像呼吸一样自然的科学护眼与久坐提醒工具**

*Gentle, science-based eye care & movement breaks for Windows and macOS.*

[![Release](https://img.shields.io/github/v/release/YangMingSJTU/LullRest?style=flat-square&color=1f2329&label=Latest%20Release)](https://github.com/YangMingSJTU/LullRest/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-1f2329?style=flat-square)](https://github.com/YangMingSJTU/LullRest/releases/latest)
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

> 查看完整更新日志与历史版本：[Releases Latest](https://github.com/YangMingSJTU/LullRest/releases/latest)
>
> **macOS 提示“「LullRest.app」已损坏，无法打开”**：并非文件损坏，而是开源版本未配置 Apple 商业签名与公证，系统对浏览器下载文件默认附加了隔离标记（Gatekeeper）。将 `LullRest.app` 拖入「应用程序」后，在终端执行一次以下指令即可正常打开：
> ```bash
> xattr -cr /Applications/LullRest.app
> ```

---

长时间面对屏幕工作，往往在不知不觉中透支着视力与身体；而传统护眼工具突兀的弹窗，又常常粗暴打断心流，最终只会被随手关闭。

**轻息 · LullRest** 相信，真正能陪你长久坚持的健康提醒，应当克制、轻盈、毫不刺眼——摒弃弹窗，用**屏幕边缘柔和渐暗的灰黑暗幕**，借余光轻唤你眨眼、远眺与起身活动。

---

## 核心体验

- **双同心光学表盘，一眼读懂节律**  
  外圈 60 刻度呈现 20 分钟护眼 / 60 分钟久坐周期，内圈 1.5px 极细弧线平滑倒计时 3 分钟眨眼轻暗；搭配三段式 `20m / 40m / 60m` 节律条与轻量重置按钮，秩序清晰克制。
- **55%–100% 纯黑连续暗幕 + 隔离试看**  
  屏幕四周泛起柔和暗角，如暮色降临般向中心平滑变暗。支持 55% 到 100%（纯黑）连续滑块与实时缩略预览，并提供**隔离试看区**，试看效果不干扰真实节律与今日统计。
- **从容预告，严守科学节奏**  
  休息前 15 秒边缘暗角缓慢呼吸加深，底部浮出不抢焦点的极简灵动胶囊，可一键立即休息；进入休息后自带 2 秒防误触保护，结束时伴随极柔自然提示音（可关）。
- **多显示器独立同步 · 极简交互**  
  所有外接屏幕各自独立、同步呈现边缘渐暗与休息引导，在任意屏幕操作均可全局退散；主界面支持无边框全窗自由拖拽、双语自适应与浅/深色切换。
- **懂分寸的智能离开与免打扰引擎**  
  结合原生锁屏直检、全屏感知、冻结与重置分层以及用眼时长回溯修正，既不打断观影/演示与长阅读，也能防止今日用眼时长虚高，远离误重置困扰。
- **单实例轻盈常驻**  
  系统托盘动态进度圆环实时呈现剩余节律，Windows 右键 / macOS 左键唤出悬浮卡片一键暂停、立即休息或重置计时；支持开机静默自启（销毁隐藏 WebView 节省内存）与应用内一键检查更新。

---

## 科学健康节律

轻息遵循国际眼科与办公健康领域的循证标准，将三层健康节律自然融入日常工作：

| 节律 | 频率与时长 | 健康依据 |
| :--- | :--- | :--- |
| **眨眼轻暗** | 每 **3 分钟**（可开关） | 专注盯屏时眨眼频率骤降 60% 以上，易引发泪膜破裂与眼干；余光轻暗自然唤起一次完整深眨眼。 |
| **护眼短休** | 每 **20 分钟** · 远眺 **20 秒** | 遵循美国眼科学会（AAO）与美国验光学会（AOA）倡导的 **20-20-20 法则**，远眺 6 米外充分放松睫状肌。 |
| **久坐长休** | 每 **60 分钟** · 活动 **5 分钟** | 遵循哥伦比亚大学医学中心（*BJSM*）办公久坐研究与人体工学标准，与第 3 次护眼自然合并，缓解久坐疲劳。 |

---

## 智能防打扰与离开检测

借鉴开源社区实践，轻息将「**冻结计时**」与「**重置周期**」分层处理，在不同场景下做到准确不扰：

| 场景 | 触发条件 | 智能处理策略 |
| :--- | :--- | :--- |
| **锁屏 / 屏保** | 原生系统锁屏检测 | **0 秒立即**冻结计时；累计 **≥ 1 分钟**重置短休与眨眼，**≥ 5 分钟**清零长休轮次。 |
| **桌面无操作（亮屏）** | 持续无键鼠输入 | 满 **3 分钟**先静音冻结并自动**回溯扣减空转用眼时长**（恢复操作接续原倒计时）；满 **5 分钟**判定为自然休息并重置全周期。 |
| **全屏游戏 / 观影 / 演示** | DWM 全屏与演示态检测 | 冻结全部倒计时并免打扰，退出全屏后给予 **30 秒**柔和缓冲；不因短暂不动键鼠被误重置（仅 **15 分钟**无人操作兜底重置）。 |
| **系统休眠唤醒** | 挂钟时间跳变检测 | 休眠跨越 **≥ 1 分钟**重置短休，**≥ 5 分钟**重置长休轮次；若休眠前处于手动暂停，唤醒后保持暂停。 |

---

## 全局快捷键

正式版本保持极简热键占用，仅保留以下两项（可在「设置」中自定义暂停快捷键，最多支持 3 键组合）：

| 操作 | Windows | macOS |
| :--- | :--- | :--- |
| 暂停 / 恢复计时（可自定义） | `Ctrl + Alt + P` | `Cmd + Option + P` |
| 退出当前休息 | `Esc` | `Esc` |

---

<details>
<summary>技术架构与从源码运行</summary>

- **桌面壳层 & 后端**：Tauri v2 · Rust（纯确定性有限状态机 FSM + 统一副作用分发器 + 跨平台系统传感器）
- **前端界面**：React 19 · TypeScript · Tailwind CSS v4 · 多窗口独立轻量化入口（主窗口 / 遮罩 / 预告胶囊 / 托盘菜单）

```bash
npm install
npm run tauri dev
```

</details>

## License

[MIT](LICENSE) © [YangMingSJTU](https://github.com/YangMingSJTU)
