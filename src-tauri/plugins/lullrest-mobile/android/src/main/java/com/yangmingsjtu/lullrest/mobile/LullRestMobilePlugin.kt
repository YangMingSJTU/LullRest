package com.yangmingsjtu.lullrest.mobile

import android.app.Activity
import android.os.SystemClock
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@TauriPlugin
class LullRestMobilePlugin(private val activity: Activity) : Plugin(activity) {
    private var systemMonitor: SystemMonitor? = null
    private var overlayController: DimOverlayController? = null
    private var lastPausedElapsedMs: Long? = null

    companion object {
        @Volatile
        private var eventChannel: Channel? = null

        fun emitEvent(type: String, extras: Map<String, Any?> = emptyMap()) {
            val ch = eventChannel ?: return
            val obj = JSObject().apply {
                put("type", type)
                for ((k, v) in extras) {
                    put(k, v)
                }
            }
            try {
                ch.send(obj)
            } catch (_: Throwable) {
            }
        }
    }

    override fun load(webView: WebView) {
        super.load(webView)
        overlayController = DimOverlayController(activity.applicationContext)
        systemMonitor = SystemMonitor(
            context = activity.applicationContext,
            onScreenOff = {
                overlayController?.dismiss()
                LullRestForegroundService.renderer.cancelBreakNotification(activity.applicationContext)
                emitEvent("screenOff")
            },
            onScreenOn = { screenOffSec ->
                emitEvent("screenOn", mapOf("screenOffSec" to screenOffSec))
            }
        ).also { it.start() }
    }

    override fun onPause(activity: AppCompatActivity) {
        super.onPause(activity)
        lastPausedElapsedMs = SystemClock.elapsedRealtime()
        emitEvent("appPaused")
    }

    override fun onResume(activity: AppCompatActivity) {
        super.onResume(activity)
        LullRestForegroundService.renderer.cancelBreakNotification(activity.applicationContext)
        val pausedAt = lastPausedElapsedMs
        lastPausedElapsedMs = null
        val wallElapsedSec = if (pausedAt != null) {
            ((SystemClock.elapsedRealtime() - pausedAt) / 1000L).coerceAtLeast(0L).toInt()
        } else {
            0
        }
        val screenOffSec = systemMonitor?.consumeScreenOffSecIfUnlocked() ?: 0
        emitEvent(
            "appResumed",
            mapOf(
                "wallElapsedSec" to wallElapsedSec,
                "screenOffSec" to screenOffSec
            )
        )
        emitEvent("permissionsChanged")
    }

    override fun onDestroy(activity: AppCompatActivity) {
        systemMonitor?.stop()
        overlayController?.dismiss()
        super.onDestroy(activity)
    }

    @Command
    fun registerEventChannel(invoke: Invoke) {
        val args = invoke.parseArgs(ChannelArgs::class.java)
        eventChannel = args.channel
        invoke.resolve()
    }

    @Command
    fun syncLiveCapsule(invoke: Invoke) {
        val args = invoke.parseArgs(LiveCapsuleArgs::class.java)
        LullRestForegroundService.syncCapsule(activity.applicationContext, args)
        invoke.resolve()
    }

    @Command
    fun syncSystemOverlay(invoke: Invoke) {
        val args = invoke.parseArgs(SystemOverlayArgs::class.java)
        overlayController?.sync(args)
        invoke.resolve()
    }

    @Command
    fun sendBreakNotification(invoke: Invoke) {
        val args = invoke.parseArgs(BreakNotificationArgs::class.java)
        LullRestForegroundService.renderer.showBreakNotification(activity.applicationContext, args)
        invoke.resolve()
    }

    @Command
    fun cancelBreakNotification(invoke: Invoke) {
        LullRestForegroundService.renderer.cancelBreakNotification(activity.applicationContext)
        invoke.resolve()
    }

    @Command
    fun scheduleUpcomingReminders(invoke: Invoke) {
        // Android uses the live foreground service; kept for cross-platform contract parity with iOS.
        invoke.resolve()
    }

    @Command
    fun getPermissions(invoke: Invoke) {
        activity.runOnUiThread {
            val snap = PermissionBridge.snapshot(activity.applicationContext)
            val rootInsets = ViewCompat.getRootWindowInsets(activity.window.decorView)
            if (rootInsets != null) {
                val sys = rootInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
                )
                val density = activity.resources.displayMetrics.density.coerceAtLeast(1f)
                snap.put("safeTopPx", sys.top / density)
                snap.put("safeBottomPx", sys.bottom / density)
                snap.put("safeLeftPx", sys.left / density)
                snap.put("safeRightPx", sys.right / density)
            }
            invoke.resolve(snap)
        }
    }

    @Command
    fun requestPermission(invoke: Invoke) {
        val args = invoke.parseArgs(KindArgs::class.java)
        activity.runOnUiThread {
            PermissionBridge.request(activity, args.kind)
        }
        invoke.resolve()
    }

    @Command
    fun setSystemBarsTheme(invoke: Invoke) {
        val args = invoke.parseArgs(SystemBarsArgs::class.java)
        activity.runOnUiThread {
            val controller = WindowInsetsControllerCompat(activity.window, activity.window.decorView)
            controller.isAppearanceLightStatusBars = !args.isDark
            controller.isAppearanceLightNavigationBars = !args.isDark
        }
        invoke.resolve()
    }

    @Command
    fun pollSensors(invoke: Invoke) {
        invoke.resolve(SystemMonitor.pollSnapshot(activity.applicationContext))
    }
}
