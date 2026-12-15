package com.yangmingsjtu.lullrest.mobile

import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

class LullRestForegroundService : Service() {
    companion object {
        const val ACTION_START_OR_UPDATE = "com.yangmingsjtu.lullrest.action.UPDATE_CAPSULE"
        const val ACTION_TOGGLE_PAUSE = "com.yangmingsjtu.lullrest.action.TOGGLE_PAUSE"
        const val ACTION_REST_NOW = "com.yangmingsjtu.lullrest.action.REST_NOW"
        const val ACTION_SKIP_REST = "com.yangmingsjtu.lullrest.action.SKIP_REST"

        @Volatile
        private var lastCapsule: LiveCapsuleArgs = LiveCapsuleArgs()
        @Volatile
        private var running = false

        val renderer: LiveCapsuleRenderer = DefaultLiveCapsuleRenderer()

        fun syncCapsule(context: Context, args: LiveCapsuleArgs) {
            lastCapsule = args
            if (!PermissionBridge.areNotificationsGranted(context)) {
                return
            }

            if (!running) {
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
            } else {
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
