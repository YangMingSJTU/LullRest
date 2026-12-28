package com.yangmingsjtu.lullrest.mobile

import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import kotlin.math.abs

class LullRestForegroundService : Service() {
    companion object {
        const val ACTION_START_OR_UPDATE = "com.yangmingsjtu.lullrest.action.UPDATE_CAPSULE"
        const val ACTION_TOGGLE_PAUSE = "com.yangmingsjtu.lullrest.action.TOGGLE_PAUSE"
        const val ACTION_REST_NOW = "com.yangmingsjtu.lullrest.action.REST_NOW"
        const val ACTION_SKIP_REST = "com.yangmingsjtu.lullrest.action.SKIP_REST"
        const val ACTION_POSTPONE = "com.yangmingsjtu.lullrest.action.POSTPONE"

        private const val PERIODIC_RING_SYNC_MS = 30_000L

        @Volatile
        private var lastCapsule: LiveCapsuleArgs = LiveCapsuleArgs()
        @Volatile
        private var lastNotifiedStatus: String = ""
        @Volatile
        private var lastNotifiedPhase: String = ""
        @Volatile
        private var lastNotifiedKind: String = ""
        @Volatile
        private var lastNotifiedPaused: Boolean = false
        @Volatile
        private var lastNotifiedTitle: String = ""
        @Volatile
        private var lastNotifiedBody: String = ""
        @Volatile
        private var lastNotifiedRemaining: Int = -1
        @Volatile
        private var lastNotifiedElapsedMs: Long = 0L
        @Volatile
        private var lastNotifiedMinimal: Boolean = false
        @Volatile
        private var lastNotifiedPostponeLabel: String = ""
        @Volatile
        private var lastNotifiedRestNowAction: Boolean = false
        @Volatile
        private var running = false

        val renderer: LiveCapsuleRenderer = DefaultLiveCapsuleRenderer()

        private fun shouldRefreshNotification(args: LiveCapsuleArgs, nowMs: Long): Boolean {
            if (!running) return true
            if (args.minimal != lastNotifiedMinimal) return true
            if (args.minimal) {
                // Minimal mode is static and never re-posted, so once the user swipes it away
                // (Android 14+) it stays gone until the mode is toggled.
                return false
            }
            if (args.status != lastNotifiedStatus ||
                args.phaseType != lastNotifiedPhase ||
                args.breakKind != lastNotifiedKind ||
                args.paused != lastNotifiedPaused ||
                args.title != lastNotifiedTitle ||
                args.body != lastNotifiedBody ||
                args.postponeLabel != lastNotifiedPostponeLabel ||
                args.restNowAction != lastNotifiedRestNowAction
            ) {
                return true
            }
            val elapsedSinceLastSec = ((nowMs - lastNotifiedElapsedMs).coerceAtLeast(0L) / 1000L).toInt()
            val expectedRemaining = if (args.paused) {
                lastNotifiedRemaining
            } else {
                (lastNotifiedRemaining - elapsedSinceLastSec).coerceAtLeast(0)
            }
            if (abs(expectedRemaining - args.remainingSec) > 3) {
                return true
            }
            return (nowMs - lastNotifiedElapsedMs) >= PERIODIC_RING_SYNC_MS
        }

        private fun markNotified(args: LiveCapsuleArgs, nowMs: Long) {
            lastNotifiedStatus = args.status
            lastNotifiedPhase = args.phaseType
            lastNotifiedKind = args.breakKind
            lastNotifiedPaused = args.paused
            lastNotifiedTitle = args.title
            lastNotifiedBody = args.body
            lastNotifiedRemaining = args.remainingSec
            lastNotifiedElapsedMs = nowMs
            lastNotifiedMinimal = args.minimal
            lastNotifiedPostponeLabel = args.postponeLabel
            lastNotifiedRestNowAction = args.restNowAction
        }

        fun syncCapsule(context: Context, args: LiveCapsuleArgs) {
            lastCapsule = args
            if (!PermissionBridge.areNotificationsGranted(context)) {
                return
            }

            val nowMs = SystemClock.elapsedRealtime()
            if (!running) {
                markNotified(args, nowMs)
                val intent = Intent(context, LullRestForegroundService::class.java).apply {
                    action = ACTION_START_OR_UPDATE
                }
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        context.startForegroundService(intent)
                    } else {
                        context.startService(intent)
                    }
                } catch (_: Throwable) {
                }
            } else if (shouldRefreshNotification(args, nowMs)) {
                markNotified(args, nowMs)
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                nm?.notify(
                    DefaultLiveCapsuleRenderer.NOTIF_ID_CAPSULE,
                    renderer.buildOngoingNotification(context, args)
                )
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_TOGGLE_PAUSE -> {
                LullRestMobilePlugin.emitEvent("togglePause")
            }
            ACTION_REST_NOW -> {
                LullRestMobilePlugin.emitEvent("triggerRestNow")
            }
            ACTION_SKIP_REST -> {
                renderer.cancelBreakNotification(this)
                LullRestMobilePlugin.emitEvent("skipRest")
            }
            ACTION_POSTPONE -> {
                LullRestMobilePlugin.emitEvent("postponeBreak")
            }
            else -> {
                val notif = renderer.buildOngoingNotification(this, lastCapsule)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    startForeground(
                        DefaultLiveCapsuleRenderer.NOTIF_ID_CAPSULE,
                        notif,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                    )
                } else {
                    startForeground(DefaultLiveCapsuleRenderer.NOTIF_ID_CAPSULE, notif)
                }
                running = true
            }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        super.onDestroy()
    }
}
