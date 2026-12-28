package com.yangmingsjtu.lullrest.mobile

import app.tauri.annotation.InvokeArg
import app.tauri.plugin.Channel

@InvokeArg
class ChannelArgs {
    lateinit var channel: Channel
}

@InvokeArg
class KindArgs {
    lateinit var kind: String
}

@InvokeArg
class SystemBarsArgs {
    var isDark: Boolean = false
}

@InvokeArg
class LiveCapsuleArgs {
    var status: String = "active"
    var phaseType: String = "active"
    var breakKind: String = "short"
    var remainingSec: Int = 0
    var totalSec: Int = 1200
    var targetEpochMs: Long = 0L
    var paused: Boolean = false
    var title: String = ""
    var body: String = ""
    var shortCriticalText: String = ""
    var pauseLabel: String = "Pause"
    var resumeLabel: String = "Resume"
    var restNowLabel: String = "Rest now"
    var skipLabel: String = "Skip break"
    var postponeLabel: String = ""
    var restNowAction: Boolean = false
    var minimal: Boolean = false
}

@InvokeArg
class SystemOverlayArgs {
    var enabled: Boolean = false
    var phaseType: String = "idle"
    var breakKind: String = "short"
    var blinkSeq: Long = 0L
    var remainingSec: Int = 0
    var totalSec: Int = 20
    var elapsedSec: Int = 0
    var trial: Boolean = false
    var dimOpacity: Float = 0.88f
    var vignetteIntensity: Float = 0.86f
    var badgeText: String = ""
    var titleText: String = ""
    var subtitleText: String = ""
    var breathText: String = ""
    var extendText: String = "+1m"
    var skipHoldText: String = "Hold to skip"
    var skipHoldingText: String = "Keep holding…"
    var skipTrialText: String = "Skip"
    var skipHoldMs: Int = 1500
    var showCapsule: Boolean = true
    var capsuleText: String = ""
    var capsuleRestNowText: String = "Rest now"
    var capsulePostponeText: String = ""
    var skipHintText: String = ""
}

@InvokeArg
class BreakNotificationArgs {
    var breakKind: String = "short"
    var durationSec: Int = 20
    var title: String = ""
    var body: String = ""
    var soundEnabled: Boolean = true
    var actionSkipLabel: String = "Skip"
}

@InvokeArg
class ScheduledReminderItem {
    var triggerAtEpochMs: Long = 0L
    var kind: String = "short"
    var durationSec: Int = 20
    var title: String = ""
    var body: String = ""
    var soundEnabled: Boolean = true
}

@InvokeArg
class RemindersArgs {
    var reminders: List<ScheduledReminderItem> = emptyList()
}
