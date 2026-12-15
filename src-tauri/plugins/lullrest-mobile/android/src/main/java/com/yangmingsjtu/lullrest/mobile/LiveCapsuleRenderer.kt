package com.yangmingsjtu.lullrest.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat

interface LiveCapsuleRenderer {
    fun ensureChannels(context: Context)
    fun buildOngoingNotification(context: Context, args: LiveCapsuleArgs): Notification
    fun showBreakNotification(context: Context, args: BreakNotificationArgs)
    fun cancelBreakNotification(context: Context)
}

class DefaultLiveCapsuleRenderer : LiveCapsuleRenderer {
    companion object {
        const val CHANNEL_CAPSULE = "lullrest_live_capsule_v1"
        const val CHANNEL_BREAK_SOUND = "lullrest_break_alert_sound_v1"
        const val CHANNEL_BREAK_SILENT = "lullrest_break_alert_silent_v1"

        const val NOTIF_ID_CAPSULE = 1001
        const val NOTIF_ID_BREAK = 1002
    }

    override fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

        val capsuleChannel = NotificationChannel(
            CHANNEL_CAPSULE,
            "LullRest Live Rhythm",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Ongoing gentle countdown capsule"
            setShowBadge(false)
            setSound(null, null)
            enableVibration(false)
            vibrationPattern = null
        }
        nm.createNotificationChannel(capsuleChannel)

        val chimeUri = Uri.parse(
            "${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/raw/lullrest_chime"
        )
        val audioAttrs = AudioAttributes.Builder()
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .build()

        val breakSoundChannel = NotificationChannel(
            CHANNEL_BREAK_SOUND,
            "LullRest Break Reminders",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "20-20-20 eye break and movement break reminders"
            setSound(chimeUri, audioAttrs)
            enableVibration(false)
            vibrationPattern = null
        }
        nm.createNotificationChannel(breakSoundChannel)

        val breakSilentChannel = NotificationChannel(
            CHANNEL_BREAK_SILENT,
            "LullRest Silent Reminders",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Silent eye break and movement break reminders"
            setSound(null, null)
            enableVibration(false)
            vibrationPattern = null
        }
        nm.createNotificationChannel(breakSilentChannel)
    }

    private fun launchMainPendingIntent(context: Context): PendingIntent {
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)
            ?: Intent().apply { setPackage(context.packageName) }
        intent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        return PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun serviceActionIntent(context: Context, action: String, reqCode: Int): PendingIntent {
        val intent = Intent(context, LullRestForegroundService::class.java).apply {
            this.action = action
        }
        return PendingIntent.getService(
            context,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun smallIconRes(context: Context): Int {
        val mipmap = context.applicationInfo.icon
        return if (mipmap != 0) mipmap else android.R.drawable.ic_lock_idle_alarm
    }

    override fun buildOngoingNotification(context: Context, args: LiveCapsuleArgs): Notification {
        ensureChannels(context)

        val toggleLabel = if (args.paused) args.resumeLabel else args.pauseLabel
        val togglePi = serviceActionIntent(context, LullRestForegroundService.ACTION_TOGGLE_PAUSE, 11)
        val restPi = serviceActionIntent(context, LullRestForegroundService.ACTION_REST_NOW, 12)
        val contentPi = launchMainPendingIntent(context)

        val showChronometer = !args.paused && args.status == "active" && args.remainingSec > 0
        val targetWhen = if (showChronometer) {
            System.currentTimeMillis() + args.remainingSec * 1000L
        } else {
            System.currentTimeMillis()
        }

        val builder = NotificationCompat.Builder(context, CHANNEL_CAPSULE)
            .setSmallIcon(smallIconRes(context))
            .setContentTitle(args.title)
            .setContentText(args.body)
            .setContentIntent(contentPi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(0, toggleLabel, togglePi)
            .addAction(0, args.restNowLabel, restPi)

        if (showChronometer) {
            builder.setWhen(targetWhen)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
        } else {
            builder.setUsesChronometer(false)
        }

        if (args.phaseType == "preview" || args.phaseType == "resting") {
            val total = args.totalSec.coerceAtLeast(1)
            val progress = (total - args.remainingSec).coerceIn(0, total)
            builder.setProgress(total, progress, false)
        }

        val notification = builder.build()

        // Android 16+ (API 36) Live Updates / Promoted Ongoing Capsule via safe reflection
        if (Build.VERSION.SDK_INT >= 36) {
            try {
                val nativeBuilder = Notification.Builder.recoverBuilder(context, notification)
                val setPromoted = Notification.Builder::class.java.methods
                    .firstOrNull { it.name == "setRequestPromotedOngoing" && it.parameterCount == 1 }
                setPromoted?.invoke(nativeBuilder, true)

                val setCritical = Notification.Builder::class.java.methods
                    .firstOrNull { it.name == "setShortCriticalText" && it.parameterCount == 1 }
                setCritical?.invoke(nativeBuilder, args.shortCriticalText)

                return nativeBuilder.build()
            } catch (_: Throwable) {
                // Fallback transparently to standard notification on non-LiveUpdate builds
            }
        }

        return notification
    }

    override fun showBreakNotification(context: Context, args: BreakNotificationArgs) {
        if (!PermissionBridge.areNotificationsGranted(context)) return
        ensureChannels(context)

        val channelId = if (args.soundEnabled) CHANNEL_BREAK_SOUND else CHANNEL_BREAK_SILENT
        val skipPi = serviceActionIntent(context, LullRestForegroundService.ACTION_SKIP_REST, 13)
        val timeoutMs = args.durationSec.coerceAtLeast(5) * 1000L

        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(smallIconRes(context))
            .setContentTitle(args.title)
            .setContentText(args.body)
            .setContentIntent(launchMainPendingIntent(context))
            .setAutoCancel(true)
            .setTimeoutAfter(timeoutMs)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setDefaults(0)
            .setVibrate(null)
            .addAction(0, args.actionSkipLabel, skipPi)
            .build()

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.notify(NOTIF_ID_BREAK, notification)
    }

    override fun cancelBreakNotification(context: Context) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.cancel(NOTIF_ID_BREAK)
    }
}
