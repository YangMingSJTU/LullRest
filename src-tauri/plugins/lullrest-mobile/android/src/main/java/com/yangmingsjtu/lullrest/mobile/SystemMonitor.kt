package com.yangmingsjtu.lullrest.mobile

import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioManager
import android.os.PowerManager
import android.os.SystemClock
import app.tauri.plugin.JSObject

class SystemMonitor(
    private val context: Context,
    private val onScreenOff: () -> Unit,
    private val onScreenOn: (screenOffSec: Int) -> Unit
) {
    private var registered = false
    private var screenOffElapsedMs: Long? = null

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    if (screenOffElapsedMs == null) {
                        screenOffElapsedMs = SystemClock.elapsedRealtime()
                    }
                    onScreenOff()
                }
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    val offAt = screenOffElapsedMs ?: return
                    // Keep accumulating until interactive/unlocked if keyguard is still locked
                    if (intent.action == Intent.ACTION_SCREEN_ON && isDeviceLocked(context)) {
                        return
                    }
                    screenOffElapsedMs = null
                    val offSec = ((SystemClock.elapsedRealtime() - offAt) / 1000L)
                        .coerceAtLeast(0L)
                        .toInt()
                    onScreenOn(offSec)
                }
            }
        }
    }

    fun start() {
        if (registered) return
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        context.registerReceiver(receiver, filter)
        registered = true
    }

    fun stop() {
        if (!registered) return
        try {
            context.unregisterReceiver(receiver)
        } catch (_: Throwable) {
        }
        registered = false
    }

    fun consumeScreenOffSecIfUnlocked(): Int {
        val offAt = screenOffElapsedMs ?: return 0
        if (isDeviceLocked(context)) return 0
        screenOffElapsedMs = null
        return ((SystemClock.elapsedRealtime() - offAt) / 1000L).coerceAtLeast(0L).toInt()
    }

    companion object {
        fun isDeviceLocked(context: Context): Boolean {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            if (pm != null && !pm.isInteractive) {
                return true
            }
            val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
            return km?.isKeyguardLocked == true
        }

        fun isSystemDndActive(context: Context): Boolean {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return false
            val filter = nm.currentInterruptionFilter
            return filter != NotificationManager.INTERRUPTION_FILTER_ALL &&
                filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN
        }

        fun isInCallOrRinging(context: Context): Boolean {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
            return am.mode == AudioManager.MODE_RINGTONE ||
                am.mode == AudioManager.MODE_IN_CALL ||
                am.mode == AudioManager.MODE_IN_COMMUNICATION
        }

        fun pollSnapshot(context: Context): JSObject {
            return JSObject().apply {
                put("screenLocked", isDeviceLocked(context))
                put("systemDnd", isSystemDndActive(context))
                put("inCall", isInCallOrRinging(context))
            }
        }
    }
}
