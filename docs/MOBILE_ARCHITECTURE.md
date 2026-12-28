# 轻息 · LullRest 跨端与移动端完整设计方案

> 覆盖 **Windows / macOS / Android（手机 · 平板 · 折叠屏）/ iOS（接口预留）** 四端同仓架构，业务与 UI 代码跨端复用率约 **85%–90%**。

---

## 一、核心产品设计（全端统一体验）

### 1. 平台优先级与定位
- **优先交付**：**Android 9+（API 28）手机 / 平板 / 折叠屏**。
- **架构预留**：**iOS / iPadOS** 完整预留 Rust 适配层、配置合并与 Swift 插件接口。
- **数据与分发**：四端保持**完全本地离线、零账号**；Android 首期通过 **GitHub Releases 直接分发 arm64 APK**，复用应用内「检查更新」跳转下载页。

### 2. 全端统一的「克制交互」升级（含桌面端同步优化）
- **移除「严格模式」**：四端设置页均移除严格模式开关（Rust 配置反序列化保留向后兼容字段，默认 `false`），彻底消除 5 分钟长休锁死焦虑。
- **统一「长按跳过」+「跳得越多，按得越久」**（替代旧版「2 秒按钮灰置防误触 + 单击跳过」）：
  - **跳过休息**：按住「跳过」按钮（按钮内同步平滑填满进度条），松手回弹取消；桌面端同时支持**长按 `Esc`**。长按时长由 Rust 状态机按**连续跳过次数**统一下发：**1.5s → 3s → 5s（封顶）**，完整休息一次、离开满 5 分钟或跨天即恢复 1.5s；按住时轻显「今日已跳过 N 次」。
  - **延长 1 分钟**：保持单击即生效。
  - **试看模式（`trial: true`）**：保持单击 / 轻按 `Esc` 立即退散，零阻力。
  - **Android 通知栏「跳过」**：保留单击，作为紧急出口。
  - **Android 系统返回手势**：休息中误滑返回不直接绕过长按确认，防止手滑误退。
- **休息前「推迟一下」（每轮 1 次）**：15s 预告期可单击推迟，短休 60 秒 / 长休 120 秒后开始，不计入跳过；推迟期间桌面胶囊 / Android 通知栏实时胶囊保留正常倒计时与「立即休息」，收尾完即可提前开始。

### 3. 移动端双层提醒与「零震动」感官设计
- **全模式无震动**：不引入震动依赖，不设震动开关；通知渠道默认静默/柔音、关闭强制震动。
- **3 分钟眨眼轻暗**：**绝不发通知、不震动**；仅在 App 前台或启用 Android 跨应用悬浮暗幕时，以**完全透传触控的边缘微暗**轻唤眨眼。
- **20 分钟短休 & 60 分钟长休（双层兼备 + 零通知堆积）**：
  - **常驻灵动胶囊 / 实时倒计时**：整个通知栏仅保留 **1 枚**原地刷新的实时胶囊槽位，不产生历史消息列表；
  - **跨应用悬浮暗幕（Android 默认启用）**：通过 `SYSTEM_ALERT_WINDOW` 渲染原生 Kotlin 自绘暗幕（零额外 WebView 开销）：
    - 眨眼 / 15s 预告：`FLAG_NOT_TOUCHABLE | FLAG_NOT_FOCUSABLE`，打字、滑动完全透传不打断；
    - 正式休息：平滑全屏渐暗，支持长按跳过（1.5s / 3s / 5s 递增）/ 单击延长 1 分钟。
  - **瞬态休息提醒卡（用完即毁）**：仅当未显示跨应用暗幕且 App 在后台时才触发提醒卡片，卡片通过 `setTimeoutAfter` 在休息时长结束后自动销毁，并在休息结束、长按跳过、切回 App 或息屏时立即显式 `cancelBreakNotification`，绝不残留无用通知。

### 4. 统一「灵动岛 / 实时胶囊」体验
- **Android 16+（API 36）**：采用原生 Live Updates（`Notification.ProgressStyle` + `setRequestPromotedOngoing(true)` + `setShortCriticalText` + `ChronometerCountDown`），自动呈现为**顶部状态栏灵动胶囊 + 锁屏实时卡片**，支持展开快捷「暂停 / 立即休息」。
- **Android 9–15**：同一条前台服务常驻通知**自动降级**为极简通知栏倒计时卡片（含快捷操作），零维护分叉。
- **国产厂商岛扩展位**：Kotlin 侧抽离 `LiveCapsuleRenderer` 可插拔接口，后续按需接入 HyperOS / ColorOS / OriginOS 私有胶囊协议时，Rust 与前端零改动。
- **iOS 预留**：同一份状态载荷直接映射到 `ActivityKit`（灵动岛紧凑/展开态 + 锁屏实时活动）。

### 5. 手机 / 平板 / 折叠屏自适应与方向策略
- **统一宽度断点自适应（单套 React 代码，零分叉页面）**：
  - **窄屏（`< 680px`，手机竖屏 / 平板分屏侧栏）**：极简顶栏（Logo + 状态胶囊 + 主题切换）+ 单列居中表盘与操作区 + 2×2 统计卡片 + **底部悬浮胶囊 Tab 栏**。
  - **宽屏（`≥ 680px`，平板横/竖屏 / 折叠屏展开 / 桌面端）**：**顶部居中胶囊 Tab 栏** + 限宽居中双栏（左表盘 / 右节律与操作）+ 4 列统计卡片。
- **方向策略**：`smallestScreenWidthDp < 600`（手机）默认锁定竖屏防误转；`≥ 600dp`（平板 / 折叠屏）自由支持横竖屏、分屏与小窗模式。

### 6. Android 智能免打扰与按需权限引导（零敏感权限）
- **息屏自动冻结与重置**（`ACTION_SCREEN_OFF` / `USER_PRESENT`）：0s 立即冻结（息屏期间停止计时省电），累计息屏 ≥1m 重置短休与眨眼，≥5m 清零长休轮次。
- **跟随系统勿扰（DND）**：读取 `NotificationManager.currentInterruptionFilter` 自动静默免打扰。
- **通话/响铃自动退散**：基于 `AudioManager` 模式判断（`MODE_RINGTONE` / `MODE_IN_CALL` / `MODE_IN_COMMUNICATION`），来电瞬间退散暗幕，无需申请 `READ_PHONE_STATE`。
- **首次启动新手引导（3 项必选权限，无跳过绕过）**：
  - Android 首次安装进入两步引导页（1. 介绍科学节律与“眨眼不发通知”设计；2. 必选授权：**通知与实时胶囊 + 后台防清理白名单 + 跨应用悬浮暗幕**）。
  - 3 项权限全部授权前，主按钮保持禁用且后台计时暂停、不启动前台常驻服务；授权全部就绪并点击「开始护眼守护」后默认开启跨应用暗幕并正式开始守护。
  - 若使用过程中有权限被系统回收，首页顶部展示对应权限的强提醒恢复条，一键直达系统设置重新开启。

---

## 二、跨端复用技术架构

```text
LullRest/
├── index.html                                    # viewport-fit=cover（全端主入口）
├── overlay.html / capsule.html / tray-menu.html  # 仅桌面端多窗口打包使用
├── vite.config.ts                                # 按 TAURI_ENV_PLATFORM 区分单/多入口打包
├── src/
│   ├── shared/                                   # 【100% 四端复用】
│   │   ├── types.ts                              # PlatformCapabilities / MobilePermissions
│   │   ├── i18n.ts                               # 四端一致文案（1.5s 长按、移动端设置、权限引导）
│   │   ├── statePresenter.ts / TickDial.tsx / tokens.css / audio.ts
│   │   ├── hooks.ts                              # usePlatformCapabilities / useHoldAction
│   │   ├── OverlayStage.tsx / overlay-stage.css  # 暗幕核心视图（桌面独立窗 & 移动内嵌同源复用）
│   │   └── CapsuleBar.tsx / capsule-bar.css      # 15s 预告胶囊（桌面独立窗 & 移动内嵌同源复用）
│   ├── main/                                     # 【统一宽度断点响应式复用 (<680px / ≥680px)】
│   │   ├── App.tsx / FocusView.tsx / SettingsView.tsx / AboutView.tsx / OnboardingView.tsx / components.tsx / index.css
│   ├── overlay/OverlayApp.tsx                    # 桌面独立遮罩薄壳
│   └── capsule/CapsuleApp.tsx                    # 桌面独立胶囊薄壳
└── src-tauri/
    ├── Cargo.toml                                # 桌面依赖条件化 + reqwest 切 rustls + opener/notification
    ├── tauri.conf.json                           # 基础公共配置
    ├── tauri.android.conf.json                   # 声明移动端 main 窗口 + Android 配置
    ├── tauri.ios.conf.json                       # 声明移动端 main 窗口 + iOS 占位配置
    ├── capabilities/
    │   ├── desktop.json                          # platforms: [windows, macOS, linux]
    │   └── mobile.json                           # platforms: [android, iOS]
    ├── src/
    │   ├── state.rs / fsm.rs / store.rs / updater.rs / debug.rs  # 【100% 共享核心】
    │   ├── scheduler.rs                          # 统一调度器，经 platform::* 分发副作用
    │   ├── lib.rs                                # 条件注册桌面/移动插件与命令
    │   └── platform/
    │       ├── mod.rs                            # 统一 PlatformCapabilities & 副作用接口
    │       ├── desktop/                          # overlay.rs / tray.rs / shortcuts.rs / system.rs
    │       └── mobile/                           # effects.rs / live_capsule.rs / lifecycle
    └── plugins/
        └── lullrest-mobile/                      # 【薄原生插件】
            ├── src/                              # Rust 插件命令与 NativeMobileEvent 通道
            ├── android/src/main/java/            # Kotlin：FGS / LiveCapsuleRenderer / DimOverlayController
            │                                     #         / SystemMonitor / PermissionBridge
            └── ios/Sources/                      # Swift 占位桩（ActivityKit / 本地通知预排程）
```

---

## 三、关键技术实现规范

1. **防空窗白屏**：桌面 `tauri.conf.json` 的 `"windows": []` 依赖 `RunEvent::Ready` 延迟建窗；移动端必须通过 `tauri.android.conf.json` / `tauri.ios.conf.json` 显式声明 `main` 窗口。
2. **Android 交叉编译 TLS**：`reqwest` 禁用 `native-tls` 并启用 `rustls`（避免 OpenSSL 交叉编译失败）。
3. **后台音频与零震动**：通知渠道绑定打包的轻柔颂钵音频（`res/raw/lullrest_chime.wav`），同时显式关闭震动；前台结束提示音继续由 Web Audio API 合成。
4. **全面屏/平板沉浸安全区**：前端使用 `100dvh` + `env(safe-area-inset-*)`；Android 悬浮暗幕 `WindowManager.LayoutParams` 配置 `LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES` 与全屏延伸标志。
