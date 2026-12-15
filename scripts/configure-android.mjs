import fs from "node:fs";
import path from "node:path";
import { syncAssets } from "./sync-assets.mjs";

const androidDir = path.resolve("src-tauri/gen/android");
if (!fs.existsSync(androidDir)) {
  console.error("[configure-android] Missing src-tauri/gen/android. Run `npx tauri android init` first.");
  process.exit(1);
}

syncAssets();

// 1. Configure app/build.gradle.kts (minSdk = 28, compileSdk = 36, targetSdk = 36)
const gradlePath = path.join(androidDir, "app/build.gradle.kts");
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, "utf8");
  gradle = gradle
    .replace(/compileSdk\s*=\s*\d+/g, "compileSdk = 36")
    .replace(/minSdk\s*=\s*\d+/g, "minSdk = 28")
    .replace(/targetSdk\s*=\s*\d+/g, "targetSdk = 36");
  fs.writeFileSync(gradlePath, gradle, "utf8");
  console.log("[configure-android] Updated app/build.gradle.kts (minSdk=28, compileSdk=36, targetSdk=36)");
}

// 2. Configure app/src/main/AndroidManifest.xml
const manifestPath = path.join(androidDir, "app/src/main/AndroidManifest.xml");
if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, "utf8");

  const permissions = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_SPECIAL_USE",
    "android.permission.SYSTEM_ALERT_WINDOW",
    "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
  ];

  for (const perm of permissions) {
    if (!xml.includes(perm)) {
      xml = xml.replace(
        /<application\b/,
        `    <uses-permission android:name="${perm}" />\n    <application`,
      );
    }
  }

  if (!xml.includes("android:roundIcon=")) {
    xml = xml.replace(
      /android:icon="@mipmap\/ic_launcher"/,
      `android:icon="@mipmap/ic_launcher"\n        android:roundIcon="@mipmap/ic_launcher_round"`,
    );
  }

  if (!xml.includes("android:resizeableActivity=")) {
    xml = xml.replace(
      /<activity([^>]*android:name="\.MainActivity")/,
      `<activity$1\n            android:resizeableActivity="true"`,
    );
  }

  const desiredConfigChanges =
    "orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode";
  if (/android:configChanges="[^"]*"/.test(xml)) {
    xml = xml.replace(
      /android:configChanges="[^"]*"/,
      `android:configChanges="${desiredConfigChanges}"`,
    );
  } else {
    xml = xml.replace(
      /<activity([^>]*android:name="\.MainActivity")/,
      `<activity$1\n            android:configChanges="${desiredConfigChanges}"`,
    );
  }

  fs.writeFileSync(manifestPath, xml, "utf8");
  console.log("[configure-android] Updated AndroidManifest.xml (permissions, tablet resizeableActivity & configChanges)");
}

// 3. Configure MainActivity.kt (phone portrait lock, tablet free rotation, cutout shortEdges, edge-to-edge safe insets)
function findMainActivity(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === "MainActivity.kt") {
      return full;
    }
  }
  return null;
}

const mainActivityPath = findMainActivity(path.join(androidDir, "app/src/main/java"));
if (mainActivityPath) {
  let kt = fs.readFileSync(mainActivityPath, "utf8");
  const pkgMatch = kt.match(/^package\s+([^\r\n]+)/m);
  const pkgLine = pkgMatch ? pkgMatch[0] : "package com.yangmingsjtu.lullrest";

  const nextKt = `${pkgLine}

import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.webkit.WebView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
    private var attachedWebView: WebView? = null
    private var safeTopDp: Float = 0f
    private var safeBottomDp: Float = 0f
    private var safeLeftDp: Float = 0f
    private var safeRightDp: Float = 0f

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT

        val nightMode = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        val isDark = nightMode == Configuration.UI_MODE_NIGHT_YES
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = !isDark
        controller.isAppearanceLightNavigationBars = !isDark

        val isTablet = resources.configuration.smallestScreenWidthDp >= 600
        requestedOrientation = if (isTablet) {
            ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        } else {
            ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }

        ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content)) { v, windowInsets ->
            updateInsetsFromWindowInsets(windowInsets)
            ViewCompat.onApplyWindowInsets(v, windowInsets)
        }
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        attachedWebView = webView
        ViewCompat.setOnApplyWindowInsetsListener(webView) { _, windowInsets ->
            updateInsetsFromWindowInsets(windowInsets)
            windowInsets
        }
        ViewCompat.requestApplyInsets(window.decorView)
        webView.postDelayed({ refreshRootInsetsAndInject() }, 250L)
        webView.postDelayed({ refreshRootInsetsAndInject() }, 800L)
        webView.postDelayed({ refreshRootInsetsAndInject() }, 1600L)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        ViewCompat.requestApplyInsets(window.decorView)
        attachedWebView?.postDelayed({ refreshRootInsetsAndInject() }, 150L)
    }

    private fun refreshRootInsetsAndInject() {
        val rootInsets = ViewCompat.getRootWindowInsets(window.decorView)
        if (rootInsets != null) {
            updateInsetsFromWindowInsets(rootInsets)
        } else {
            injectSafeAreaInsets()
        }
    }

    private fun updateInsetsFromWindowInsets(windowInsets: WindowInsetsCompat) {
        val insets = windowInsets.getInsets(
            WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
        )
        val density = resources.displayMetrics.density.coerceAtLeast(1f)
        safeTopDp = insets.top / density
        safeBottomDp = insets.bottom / density
        safeLeftDp = insets.left / density
        safeRightDp = insets.right / density
        injectSafeAreaInsets()
    }

    private fun injectSafeAreaInsets() {
        val wv = attachedWebView ?: return
        val js =
            "(function(){var r=document.documentElement;if(!r)return;" +
            "r.style.setProperty('--safe-top','\${safeTopDp}px');" +
            "r.style.setProperty('--safe-bottom','\${safeBottomDp}px');" +
            "r.style.setProperty('--safe-left','\${safeLeftDp}px');" +
            "r.style.setProperty('--safe-right','\${safeRightDp}px');})();"
        wv.post {
            wv.evaluateJavascript(js, null)
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, nextKt, "utf8");
  console.log(`[configure-android] Updated ${path.relative(process.cwd(), mainActivityPath)}`);
}
