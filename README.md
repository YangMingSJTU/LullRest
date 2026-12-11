<div align="center">

<img src="src-tauri/icons/128x128.png" width="88" height="88" alt="LullRest Logo" />

# 轻息 · LullRest

**像呼吸一样自然的科学护眼与久坐提醒工具**

*Gentle, science-based eye care & movement breaks for Windows and macOS.*

[![Release](https://img.shields.io/github/v/release/YangMingSJTU/LullRest?style=flat-square&color=1f2329&label=Release)](https://github.com/YangMingSJTU/LullRest/releases)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-1f2329?style=flat-square)](https://github.com/YangMingSJTU/LullRest/releases)
[![License](https://img.shields.io/github/license/YangMingSJTU/LullRest?style=flat-square&color=1f2329)](LICENSE)

[**下载最新版本**](https://github.com/YangMingSJTU/LullRest/releases) · [**核心特色**](#核心特色) · [**科学节律**](#科学健康节律) · [**快捷键**](#全局快捷键)

</div>

---

长时间面对屏幕工作，往往在不知不觉中透支着视力与身体；而传统护眼工具突兀的弹窗，又常常粗暴打断心流，最终只会被随手关闭。

**轻息 · LullRest** 相信，真正能陪你长久坚持的健康提醒，应当克制、轻盈、毫不刺眼——摒弃弹窗，用**屏幕边缘柔和渐暗的灰黑暗幕**，借余光轻唤你眨眼、远眺与起身活动。

---

## 核心特色

- **灰黑暗幕渐入，零色偏不刺眼**  
  屏幕四周泛起柔和灰黑暗角，如暮色降临般向中心平滑变暗。无论浅色文档、深色编辑器还是专业设计画面，都保持视觉纯净、不抢焦点、鼠标穿透。
- **从容预告，不打断心流**  
  休息前 15 秒边缘暗角缓慢呼吸加深，底部浮出不抢焦点的独立小胶囊，可一键推迟 5 分钟或立即休息；进入休息后自带 2 秒防误触保护，结束时伴随极柔自然提示音（可关）。
- **多显示器独立同步**  
  所有外接屏幕各自独立、同步呈现边缘渐暗与休息引导，在任意屏幕操作均可全局同步退散。
- **懂分寸的智能防打扰**  
  全屏游戏、观影与演示期间自动静默免打扰，退出全屏后给予 30 秒缓冲再柔和衔接；离开电脑或锁屏自动暂停并重置计时，回来无需手动干预。
- **一眼看清状态，轻盈常驻**  
  系统托盘以动态进度圆环实时呈现剩余节律，右键唤出极简悬浮卡片一键暂停或恢复；支持开机静默自启、中英双语与浅/深色外观自适应，常驻后台几乎无感。

---

## 科学健康节律

轻息遵循国际眼科与办公健康领域的循证标准，将三层健康节律自然融入日常工作：

| 节律 | 频率与时长 | 健康依据 |
| :--- | :--- | :--- |
| **眨眼轻暗** | 每 **3 分钟**（可开关） | 专注盯屏时眨眼频率骤降 60% 以上，易引发泪膜破裂与眼干；余光轻暗自然唤起一次完整深眨眼。 |
| **护眼短休** | 每 **20 分钟** · 远眺 **20 秒** | 遵循美国眼科学会（AAO）与美国验光学会（AOA）倡导的 **20-20-20 法则**，远眺 6 米外充分放松睫状肌。 |
| **久坐长休** | 每 **60 分钟** · 活动 **5 分钟** | 遵循哥伦比亚大学医学中心（*BJSM*）办公久坐研究与人体工学标准，与第 3 次护眼自然合并，缓解疲劳与久坐负担。 |

---

## 下载安装

前往 [**Releases 页面**](https://github.com/YangMingSJTU/LullRest/releases) 下载对应平台安装包：

- **Windows**：`LullRest_*_x64-setup.exe` 或 `.msi`
- **macOS (Apple Silicon)**：`LullRest_*_aarch64.dmg`
- **macOS (Intel)**：`LullRest_*_x64.dmg`

> **macOS 首次打开提示**：由于开源版本未配置 Apple 商业签名，首次启动如提示“无法验证开发者”，可在「系统设置 → 隐私与安全性」中选择仍要打开，或在终端执行：
> ```bash
> xattr -cr /Applications/LullRest.app
> ```

---

## 全局快捷键

| 操作 | Windows | macOS |
| :--- | :--- | :--- |
| 眨眼暗角 | `Ctrl + Alt + Shift + 1` | `Cmd + Option + Shift + 1` |
| 立即护眼短休 | `Ctrl + Alt + Shift + 2` | `Cmd + Option + Shift + 2` |
| 立即久坐长休 | `Ctrl + Alt + Shift + 3` | `Cmd + Option + Shift + 3` |
| 触发 15 秒休息预告 | `Ctrl + Alt + Shift + 4` | `Cmd + Option + Shift + 4` |
| 推迟当前提醒（5 分钟） | `Ctrl + Alt + Shift + S` | `Cmd + Option + Shift + S` |
| 暂停 / 恢复计时 | `Ctrl + Alt + Shift + P` | `Cmd + Option + Shift + P` |
| 退出当前休息 | `Esc` | `Esc` |

---

<details>
<summary>从源码运行</summary>

```bash
npm install
npm run tauri dev
```

</details>

## License

[MIT](LICENSE) © [YangMingSJTU](https://github.com/YangMingSJTU)
