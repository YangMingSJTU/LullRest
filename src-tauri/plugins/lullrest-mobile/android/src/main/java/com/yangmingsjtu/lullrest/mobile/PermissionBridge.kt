package com.yangmingsjtu.lullrest.mobile

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import app.tauri.plugin.JSObject

object PermissionBridge {
    private const val REQ_POST_NOTIFICATIONS = 4102

    fun areNotificationsGranted(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            NotificationManagerCompat.from(context).areNotificationsEnabled()
        }
    }

    fun isOverlayGranted(context: Context): Boolean {
        return Settings.canDrawOverlays(context)
    }

    fun isBatteryOptimizationIgnored(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return true
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    fun isTablet(context: Context): Boolean {
        return context.resources.configuration.smallestScreenWidthDp >= 600
    }

    fun supportsLiveCapsule(): Boolean {
        return Build.VERSION.SDK_INT >= 36
    }

    fun snapshot(context: Context): JSObject {
        return JSObject().apply {
            put("notificationsGranted", areNotificationsGranted(context))
            put("overlayGranted", isOverlayGranted(context))
            put("batteryOptimizationIgnored", isBatteryOptimizationIgnored(context))
            put("sdkInt", Build.VERSION.SDK_INT)
            put("isTablet", isTablet(context))
            put("supportsLiveCapsule", supportsLiveCapsule())
        }
    }

    @SuppressLint("BatteryLife")
    fun request(activity: Activity, kind: String) {
        when (kind) {
            "notifications" -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    !areNotificationsGranted(activity)
                ) {
                    if (ActivityCompat.shouldShowRequestPermissionRationale(
                            activity,
                            Manifest.permission.POST_NOTIFICATIONS
                        ) || !wasRequestedBefore(activity)
                    ) {
                        markRequested(activity)
                        ActivityCompat.requestPermissions(
                            activity,
                            arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                            REQ_POST_NOTIFICATIONS
                        )
                        return
                    }
                }
                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, activity.packageName)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(intent)
            }

            "overlay" -> {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${activity.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(intent)
            }

            "battery" -> {
                val intent = Intent(
                    Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:${activity.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                try {
                    activity.startActivity(intent)
                } catch (_: Throwable) {
                    val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    activity.startActivity(fallback)
                }
            }
        }
    }

    private fun wasRequestedBefore(context: Context): Boolean {
        val prefs = context.getSharedPreferences("lullrest_perms", Context.MODE_PRIVATE)
        return prefs.getBoolean("notif_requested", false)
    }

    private fun markRequested(context: Context) {
        val prefs = context.getSharedPreferences("lullrest_perms", Context.MODE_PRIVATE)
        prefs.edit().putBoolean("notif_requested", true).apply()
    }
}
