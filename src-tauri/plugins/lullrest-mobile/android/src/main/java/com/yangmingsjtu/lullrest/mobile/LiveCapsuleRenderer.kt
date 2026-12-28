package com.yangmingsjtu.lullrest.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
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
        const val CHANNEL_CAPSULE_MIN = "lullrest_status_minimal_v1"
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
            "LullRest Quiet Rhythm",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Quiet ongoing eye-care status card"
            setShowBadge(false)
            setSound(null, null)
            enableVibration(false)
            vibrationPattern = null
        }
        nm.createNotificationChannel(capsuleChannel)

        // Minimal status channel: collapsed into the silent section of the shade.
        val minimalChannel = NotificationChannel(
            CHANNEL_CAPSULE_MIN,
            "LullRest Minimal Status",
            NotificationManager.IMPORTANCE_MIN
        ).apply {
            description = "Minimal silent notification that keeps reminders running in background"
            setShowBadge(false)
            setSound(null, null)
            enableVibration(false)
            vibrationPattern = null
        }
        nm.createNotificationChannel(minimalChannel)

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

    private fun isNightMode(context: Context): Boolean {
        val mask = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        return mask == Configuration.UI_MODE_NIGHT_YES
    }

    private fun resolveAccentColor(args: LiveCapsuleArgs, isDark: Boolean): Int {
        return when {
            args.paused || args.status == "paused" ->
                if (isDark) Color.rgb(245, 185, 97) else Color.rgb(217, 138, 31)
            args.breakKind == "long" ->
                if (isDark) Color.rgb(230, 198, 156) else Color.rgb(185, 134, 72)
            else ->
                if (isDark) Color.rgb(238, 241, 246) else Color.rgb(27, 31, 39)
        }
    }

    private fun renderProgressRingBitmap(
        context: Context,
        args: LiveCapsuleArgs,
        progressFrac: Float,
        isDark: Boolean
    ): Bitmap {
        val density = context.resources.displayMetrics.density.coerceAtLeast(1f)
        val sizePx = (34f * density).toInt().coerceAtLeast(34)
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val cx = sizePx / 2f
        val cy = sizePx / 2f
        val stroke = 2.6f * density
        val radius = (sizePx / 2f) - stroke - (1.5f * density)
        val oval = RectF(cx - radius, cy - radius, cx + radius, cy + radius)

        val trackColor = if (isDark) Color.argb(26, 255, 255, 255) else Color.argb(24, 24, 28, 38)
        val accentColor = resolveAccentColor(args, isDark)
        val iconColor = if (isDark) Color.rgb(241, 243, 247) else Color.rgb(23, 26, 33)

        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = stroke
            color = trackColor
        }
        canvas.drawCircle(cx, cy, radius, trackPaint)

        val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = stroke
            strokeCap = Paint.Cap.ROUND
            color = accentColor
        }
        val sweep = 360f * progressFrac.coerceIn(0.02f, 1f)
        canvas.drawArc(oval, -90f, sweep, false, arcPaint)

        val glyphPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = iconColor
        }

        if (args.paused || args.status == "paused") {
            val w = 4.6f * density
            val h = 5.4f * density
            val left = cx - w * 0.42f
            val path = Path().apply {
                moveTo(left, cy - h)
                lineTo(left + w, cy)
                lineTo(left, cy + h)
                close()
            }
            canvas.drawPath(path, glyphPaint)
        } else {
            val barW = 2.4f * density
            val barH = 9.4f * density
            val gap = 2.5f * density
            val corner = 0.9f * density
            canvas.drawRoundRect(
                RectF(cx - gap / 2f - barW, cy - barH / 2f, cx - gap / 2f, cy + barH / 2f),
                corner,
                corner,
                glyphPaint
            )
            canvas.drawRoundRect(
                RectF(cx + gap / 2f, cy - barH / 2f, cx + gap / 2f + barW, cy + barH / 2f),
                corner,
                corner,
                glyphPaint
            )
        }

        return bitmap
    }

    private fun renderBottomBarBitmap(
        args: LiveCapsuleArgs,
        progressFrac: Float,
        isDark: Boolean
    ): Bitmap {
        val w = 240
        val h = 4
        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val trackColor = if (isDark) Color.argb(26, 255, 255, 255) else Color.argb(22, 24, 28, 38)
        val trackPaint = Paint().apply { color = trackColor }
        canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), trackPaint)

        val fillPaint = Paint().apply { color = resolveAccentColor(args, isDark) }
        val fillW = (w * progressFrac.coerceIn(0f, 1f)).coerceAtLeast(if (progressFrac > 0f) 4f else 0f)
        canvas.drawRect(0f, 0f, fillW, h.toFloat(), fillPaint)

        return bitmap
    }

    override fun buildOngoingNotification(context: Context, args: LiveCapsuleArgs): Notification {
        ensureChannels(context)
        if (args.minimal) {
            return buildMinimalNotification(context, args)
        }

        val togglePi = serviceActionIntent(context, LullRestForegroundService.ACTION_TOGGLE_PAUSE, 11)
        val isDark = isNightMode(context)
        val total = args.totalSec.coerceAtLeast(1)
        val progressFrac = ((total - args.remainingSec).toFloat() / total.toFloat()).coerceIn(0f, 1f)

        val views = RemoteViews(context.packageName, R.layout.lullrest_ongoing_notification)
        views.setImageViewBitmap(
            R.id.lullrest_ring_icon,
            renderProgressRingBitmap(context, args, progressFrac, isDark)
        )
        views.setImageViewBitmap(
            R.id.lullrest_bottom_bar,
            renderBottomBarBitmap(args, progressFrac, isDark)
        )
        views.setTextViewText(R.id.lullrest_title, args.title)
        views.setTextViewText(R.id.lullrest_hint, args.body)
        views.setOnClickPendingIntent(R.id.lullrest_notif_root, togglePi)

        val isTicking = !args.paused &&
            (args.status == "active" || args.status == "preview" || args.status == "resting") &&
            args.remainingSec > 0

        if (isTicking) {
            val baseElapsed = SystemClock.elapsedRealtime() + args.remainingSec * 1000L
            views.setViewVisibility(R.id.lullrest_chrono, View.VISIBLE)
            views.setViewVisibility(R.id.lullrest_static_time, View.GONE)
            views.setChronometer(R.id.lullrest_chrono, baseElapsed, null, true)
            views.setChronometerCountDown(R.id.lullrest_chrono, true)
        } else {
            views.setViewVisibility(R.id.lullrest_chrono, View.GONE)
            if (args.shortCriticalText.isNotBlank()) {
                views.setViewVisibility(R.id.lullrest_static_time, View.VISIBLE)
                views.setTextViewText(R.id.lullrest_static_time, args.shortCriticalText)
            } else {
                views.setViewVisibility(R.id.lullrest_static_time, View.GONE)
            }
        }

        // Quiet status bar: monochrome ring small icon only, no promoted countdown capsule.
        // Keep DecoratedCustomViewStyle without setCustomBigContentView so Android 12+ preserves
        // the custom RemoteViews in both collapsed and expanded shade states (SystemUI controls the chevron).
        return NotificationCompat.Builder(context, CHANNEL_CAPSULE)
            .setSmallIcon(R.drawable.ic_stat_lullrest)
            .setColor(Color.rgb(24, 27, 34))
            .setContentTitle(args.title)
            .setContentText(args.body)
            .setContentIntent(togglePi)
            .setStyle(NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(views)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addSkipIfResting(context, args)
            .addPreBreakActions(context, args)
            .build()
    }

    /**
     * Preview: one-shot "Postpone" + "Rest now"; postponed countdown: "Rest now" only, so the user
     * can start the break as soon as they've wrapped up.
     */
    private fun NotificationCompat.Builder.addPreBreakActions(
        context: Context,
        args: LiveCapsuleArgs
    ): NotificationCompat.Builder {
        if (args.phaseType == "resting") return this
        if (args.postponeLabel.isNotBlank()) {
            addAction(0, args.postponeLabel, serviceActionIntent(context, LullRestForegroundService.ACTION_POSTPONE, 15))
        }
        if (args.restNowAction && args.restNowLabel.isNotBlank()) {
            addAction(0, args.restNowLabel, serviceActionIntent(context, LullRestForegroundService.ACTION_REST_NOW, 16))
        }
        return this
    }

    /** Resting phase exposes a one-tap skip action as an escape hatch when the overlay is unreachable. */
    private fun NotificationCompat.Builder.addSkipIfResting(
        context: Context,
        args: LiveCapsuleArgs
    ): NotificationCompat.Builder {
        if (args.phaseType == "resting" && args.skipLabel.isNotBlank()) {
            addAction(0, args.skipLabel, serviceActionIntent(context, LullRestForegroundService.ACTION_SKIP_REST, 14))
        }
        return this
    }

    private fun buildMinimalNotification(context: Context, args: LiveCapsuleArgs): Notification {
        // Static, non-ticking, single-line notification: no custom view, no chronometer, never
        // re-posted. Collapsed into the silent section; swipe-dismissible on Android 14+.
        return NotificationCompat.Builder(context, CHANNEL_CAPSULE_MIN)
            .setSmallIcon(R.drawable.ic_stat_lullrest)
            .setColor(Color.rgb(24, 27, 34))
            .setContentTitle(args.title)
            .setContentIntent(launchMainPendingIntent(context))
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setOngoing(false)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_SECRET)
            .build()
    }

    override fun showBreakNotification(context: Context, args: BreakNotificationArgs) {
        if (!PermissionBridge.areNotificationsGranted(context)) return
        ensureChannels(context)

        val channelId = if (args.soundEnabled) CHANNEL_BREAK_SOUND else CHANNEL_BREAK_SILENT
        val skipPi = serviceActionIntent(context, LullRestForegroundService.ACTION_SKIP_REST, 13)
        val timeoutMs = args.durationSec.coerceAtLeast(5) * 1000L

        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_stat_lullrest)
            .setColor(Color.rgb(24, 27, 34))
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
