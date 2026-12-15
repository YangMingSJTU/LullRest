package com.yangmingsjtu.lullrest.mobile

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

class DimOverlayController(private val context: Context) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager

    private var containerView: OverlayRootView? = null
    private var stageBackdropView: StageBackdropView? = null
    private var centerPanel: LinearLayout? = null
    private var badgeView: TextView? = null
    private var opticalDialView: OpticalDialView? = null
    private var titleView: TextView? = null
    private var subtitleView: TextView? = null
    private var extendBtn: TextView? = null
    private var skipBtnFrame: FrameLayout? = null
    private var skipFillView: View? = null
    private var skipLabelView: TextView? = null

    private var currentArgs: SystemOverlayArgs = SystemOverlayArgs()
    private var currentlyInteractive: Boolean? = null
    private var lastBlinkSeq: Long = -1L
    private var blinkFraction: Float = 0f
    private var blinkAnimator: ValueAnimator? = null
    private var holdAnimator: ValueAnimator? = null
    private var holdFraction: Float = 0f

    fun sync(args: SystemOverlayArgs) {
        mainHandler.post {
            applySyncOnMain(args)
        }
    }

    fun dismiss() {
        mainHandler.post {
            removeViewImmediate()
        }
    }

    private fun applySyncOnMain(args: SystemOverlayArgs) {
        if (!args.enabled || args.phaseType == "idle" ||
            !PermissionBridge.isOverlayGranted(context) ||
            SystemMonitor.isInCallOrRinging(context)
        ) {
            removeViewImmediate()
            return
        }

        currentArgs = args
        val interactive = args.phaseType == "resting"

        if (containerView == null || currentlyInteractive != interactive) {
            attachOrUpdateWindow(interactive)
        }

        if (args.phaseType == "blink" && args.blinkSeq != lastBlinkSeq) {
            lastBlinkSeq = args.blinkSeq
            startBlinkAnimation()
        }

        updateVisualContent(args, interactive)
    }

    private fun buildLayoutParams(interactive: Boolean): WindowManager.LayoutParams {
        val flags = if (interactive) {
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        } else {
            WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
        }

        return WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            flags,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
            layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
    }

    private fun attachOrUpdateWindow(interactive: Boolean) {
        val lp = buildLayoutParams(interactive)
        if (containerView == null) {
            val root = OverlayRootView(context)
            val backdrop = StageBackdropView(context)
            root.addView(
                backdrop,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )

            val panel = buildCenterPanel()
            if (interactive) {
                panel.alpha = 0f
                panel.animate().alpha(1f).setDuration(320L).start()
            }
            root.addView(
                panel,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )

            containerView = root
            stageBackdropView = backdrop
            centerPanel = panel
            currentlyInteractive = interactive

            try {
                wm.addView(root, lp)
            } catch (_: Throwable) {
                containerView = null
                currentlyInteractive = null
            }
        } else {
            currentlyInteractive = interactive
            if (interactive) {
                centerPanel?.apply {
                    alpha = 0f
                    animate().alpha(1f).setDuration(320L).start()
                }
            }
            try {
                wm.updateViewLayout(containerView, lp)
            } catch (_: Throwable) {
            }
        }
    }

    private fun dp(value: Float): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            context.resources.displayMetrics
        ).toInt()
    }

    private fun dpF(value: Float): Float {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            context.resources.displayMetrics
        )
    }

    private fun buildCenterPanel(): LinearLayout {
        val panel = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(24f), dp(48f), dp(24f), dp(48f))
        }

        val badge = TextView(context).apply {
            setTextColor(Color.argb(205, 235, 238, 244))
            textSize = 13f
            letterSpacing = 0.04f
            setPadding(dp(16f), dp(7f), dp(16f), dp(7f))
            background = GradientDrawable().apply {
                cornerRadius = dpF(999f)
                setColor(Color.argb(16, 255, 255, 255))
                setStroke(dp(0.8f).coerceAtLeast(1), Color.argb(28, 255, 255, 255))
            }
        }
        badgeView = badge

        val dialView = OpticalDialView(context)
        opticalDialView = dialView

        val title = TextView(context).apply {
            setTextColor(Color.argb(242, 246, 247, 250))
            textSize = 24f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            letterSpacing = 0.015f
            gravity = Gravity.CENTER
        }
        titleView = title

        val subtitle = TextView(context).apply {
            setTextColor(Color.argb(176, 206, 212, 222))
            textSize = 14.5f
            gravity = Gravity.CENTER
        }
        subtitleView = subtitle

        val actionsRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }

        val btnHeight = dp(48f)
        val strokePx = dpF(0.9f).toInt().coerceAtLeast(1)

        val extend = TextView(context).apply {
            setTextColor(Color.argb(200, 218, 224, 234))
            textSize = 14.5f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            gravity = Gravity.CENTER
            minWidth = dp(86f)
            setPadding(dp(22f), 0, dp(22f), 0)
            background = GradientDrawable().apply {
                cornerRadius = dpF(999f)
                setColor(Color.argb(8, 255, 255, 255))
                setStroke(strokePx, Color.argb(30, 255, 255, 255))
            }
            setOnClickListener {
                LullRestMobilePlugin.emitEvent("extendRest", mapOf("extraSec" to 60))
            }
        }
        extendBtn = extend

        val skipFrame = FrameLayout(context).apply {
            minimumWidth = dp(156f)
            background = GradientDrawable().apply {
                cornerRadius = dpF(999f)
                setColor(Color.argb(22, 255, 255, 255))
                setStroke(strokePx, Color.argb(46, 255, 255, 255))
            }
            outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    outline.setRoundRect(0, 0, view.width, view.height, view.height / 2f)
                }
            }
            clipToOutline = true
        }
        val fillView = View(context).apply {
            setBackgroundColor(Color.argb(66, 255, 255, 255))
            pivotX = 0f
            scaleX = 0f
        }
        val skipLabel = TextView(context).apply {
            setTextColor(Color.argb(238, 242, 245, 250))
            textSize = 14.5f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            gravity = Gravity.CENTER
            setPadding(dp(26f), 0, dp(26f), 0)
        }
        skipFrame.addView(
            fillView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        skipFrame.addView(
            skipLabel,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
                Gravity.CENTER
            )
        )
        skipFrame.setOnTouchListener { _, event ->
            if (currentArgs.trial) {
                if (event.action == MotionEvent.ACTION_UP) {
                    LullRestMobilePlugin.emitEvent("skipRest")
                }
                true
            } else {
                when (event.action) {
                    MotionEvent.ACTION_DOWN -> {
                        startHoldToSkip()
                        true
                    }
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                        cancelHoldToSkip()
                        true
                    }
                    else -> true
                }
            }
        }
        skipBtnFrame = skipFrame
        skipFillView = fillView
        skipLabelView = skipLabel

        actionsRow.addView(extend, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, btnHeight))
        actionsRow.addView(View(context), LinearLayout.LayoutParams(dp(12f), 1))
        actionsRow.addView(skipFrame, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, btnHeight))

        panel.addView(
            badge,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(24f) }
        )
        panel.addView(
            dialView,
            LinearLayout.LayoutParams(dp(236f), dp(236f)).apply { bottomMargin = dp(22f) }
        )
        panel.addView(
            title,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(8f) }
        )
        panel.addView(
            subtitle,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(30f) }
        )
        panel.addView(actionsRow)

        return panel
    }

    private fun updateVisualContent(args: SystemOverlayArgs, interactive: Boolean) {
        centerPanel?.visibility = if (interactive) View.VISIBLE else View.GONE
        badgeView?.text = args.badgeText
        titleView?.text = args.titleText
        subtitleView?.text = args.subtitleText
        extendBtn?.text = args.extendText

        if (args.trial) {
            skipLabelView?.text = args.skipTrialText
            skipFillView?.scaleX = 0f
        } else if (holdAnimator?.isRunning != true) {
            skipLabelView?.text = args.skipHoldText
        }

        stageBackdropView?.invalidate()
        opticalDialView?.invalidate()
    }

    private fun startBlinkAnimation() {
        blinkAnimator?.cancel()
        blinkAnimator = ValueAnimator.ofFloat(0f, 1f, 0f).apply {
            duration = 1850L
            interpolator = DecelerateInterpolator()
            addUpdateListener { anim ->
                blinkFraction = anim.animatedValue as Float
                stageBackdropView?.invalidate()
            }
            start()
        }
    }

    private fun startHoldToSkip() {
        holdAnimator?.cancel()
        skipLabelView?.text = currentArgs.skipHoldingText
        holdAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 1500L
            addUpdateListener { anim ->
                holdFraction = anim.animatedValue as Float
                skipFillView?.scaleX = holdFraction
                if (holdFraction >= 1f) {
                    holdAnimator?.cancel()
                    LullRestMobilePlugin.emitEvent("skipRest")
                }
            }
            start()
        }
    }

    private fun cancelHoldToSkip() {
        holdAnimator?.cancel()
        holdAnimator = null
        holdFraction = 0f
        skipFillView?.scaleX = 0f
        skipLabelView?.text = if (currentArgs.trial) {
            currentArgs.skipTrialText
        } else {
            currentArgs.skipHoldText
        }
    }

    private fun removeViewImmediate() {
        blinkAnimator?.cancel()
        blinkAnimator = null
        holdAnimator?.cancel()
        holdAnimator = null
        blinkFraction = 0f
        holdFraction = 0f
        currentlyInteractive = null
        val view = containerView ?: return
        containerView = null
        stageBackdropView = null
        opticalDialView = null
        try {
            wm.removeViewImmediate(view)
        } catch (_: Throwable) {
        }
    }

    private inner class OverlayRootView(ctx: Context) : FrameLayout(ctx) {
        override fun dispatchKeyEvent(event: KeyEvent): Boolean {
            if (event.keyCode == KeyEvent.KEYCODE_BACK) {
                if (currentArgs.trial && event.action == KeyEvent.ACTION_UP) {
                    LullRestMobilePlugin.emitEvent("skipRest")
                }
                return true
            }
            return super.dispatchKeyEvent(event)
        }
    }

    private inner class StageBackdropView(ctx: Context) : View(ctx) {
        private val vignettePaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val veilPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val orbPaint = Paint(Paint.ANTI_ALIAS_FLAG)

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val w = width.toFloat()
            val h = height.toFloat()
            if (w <= 0f || h <= 0f) return

            val args = currentArgs
            val isLong = args.breakKind == "long"

            if (args.phaseType == "resting") {
                val opacity = args.dimOpacity.coerceIn(0.55f, 1.0f)
                if (opacity >= 0.995f) {
                    veilPaint.shader = null
                    veilPaint.color = Color.BLACK
                    canvas.drawRect(0f, 0f, w, h, veilPaint)
                } else {
                    val alphaCenter = (opacity * 242f).toInt().coerceIn(0, 255)
                    val alphaEdge = (opacity * 255f).toInt().coerceIn(0, 255)
                    val centerCol = if (isLong) Color.argb(alphaCenter, 22, 19, 16) else Color.argb(alphaCenter, 16, 18, 24)
                    val midCol = if (isLong) Color.argb(alphaEdge, 10, 9, 8) else Color.argb(alphaEdge, 7, 8, 12)
                    val radius = (min(w, h) * 0.9f).coerceAtLeast(1f)
                    veilPaint.shader = RadialGradient(
                        w / 2f,
                        h * 0.44f,
                        radius,
                        intArrayOf(centerCol, midCol, Color.argb(alphaEdge, 0, 0, 0)),
                        floatArrayOf(0f, 0.65f, 1f),
                        Shader.TileMode.CLAMP
                    )
                    canvas.drawRect(0f, 0f, w, h, veilPaint)

                    // Subtle breathing ambient orb
                    val orbRadius = dpF(210f)
                    val orbColor = if (isLong) Color.argb(24, 236, 204, 162) else Color.argb(22, 196, 212, 236)
                    orbPaint.shader = RadialGradient(
                        w / 2f,
                        h * 0.45f,
                        orbRadius,
                        intArrayOf(orbColor, Color.TRANSPARENT),
                        floatArrayOf(0f, 1f),
                        Shader.TileMode.CLAMP
                    )
                    canvas.drawCircle(w / 2f, h * 0.45f, orbRadius, orbPaint)
                }
            } else {
                val edgeAlphaFrac = when (args.phaseType) {
                    "blink" -> blinkFraction * args.vignetteIntensity
                    "preview" -> {
                        val p = 1f - (args.remainingSec.toFloat() / args.totalSec.coerceAtLeast(1))
                        ((0.34f + p * 0.56f) * (0.65f + args.vignetteIntensity * 0.45f)).coerceAtMost(0.95f)
                    }
                    else -> 0f
                }
                if (edgeAlphaFrac > 0.01f) {
                    val radius = (min(w, h) * 0.72f).coerceAtLeast(1f)
                    val peakAlpha = (edgeAlphaFrac.coerceIn(0f, 1f) * 230f).toInt()
                    vignettePaint.shader = RadialGradient(
                        w / 2f,
                        h / 2f,
                        radius,
                        intArrayOf(
                            Color.TRANSPARENT,
                            Color.argb((peakAlpha * 0.42f).toInt(), 8, 9, 12),
                            Color.argb(peakAlpha, 4, 5, 8)
                        ),
                        floatArrayOf(0.45f, 0.78f, 1.0f),
                        Shader.TileMode.CLAMP
                    )
                    canvas.drawRect(0f, 0f, w, h, vignettePaint)
                }
            }
        }
    }

    private inner class OpticalDialView(ctx: Context) : View(ctx) {
        private val ripplePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = dpF(1f)
        }
        private val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            strokeCap = Paint.Cap.ROUND
        }
        private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
        }
        private val timerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(244, 246, 248, 252)
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
            fontFeatureSettings = "tnum"
        }
        private val breathPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(145, 212, 218, 230)
            textAlign = Paint.Align.CENTER
            letterSpacing = 0.08f
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val w = width.toFloat()
            val h = height.toFloat()
            if (w <= 0f || h <= 0f) return

            val args = currentArgs
            val isLong = args.breakKind == "long"
            val cx = w / 2f
            val cy = h / 2f
            val dialR = (min(w, h) / 2f) - dpF(12f)

            // Subtle outer halo ring
            ripplePaint.color = Color.argb(18, 255, 255, 255)
            canvas.drawCircle(cx, cy, dialR + dpF(8f), ripplePaint)

            val totalTicks = 60
            val total = args.totalSec.coerceAtLeast(1)
            val frac = (args.remainingSec.toFloat() / total).coerceIn(0f, 1f)
            val activeTicks = (frac * totalTicks).toInt()

            val activeColor = if (isLong) {
                Color.argb(232, 244, 224, 194)
            } else {
                Color.argb(232, 240, 244, 250)
            }
            val trackColor = Color.argb(30, 255, 255, 255)
            val tickLen = dpF(10f)
            tickPaint.strokeWidth = dpF(2.1f)

            for (i in 0 until totalTicks) {
                val angle = Math.toRadians((i * 6.0) - 90.0)
                val cosA = cos(angle).toFloat()
                val sinA = sin(angle).toFloat()
                val rIn = dialR - tickLen
                tickPaint.color = if (i < activeTicks) activeColor else trackColor
                canvas.drawLine(
                    cx + cosA * rIn,
                    cy + sinA * rIn,
                    cx + cosA * dialR,
                    cy + sinA * dialR,
                    tickPaint
                )
            }

            if (frac > 0.005f) {
                val tipAngle = Math.toRadians((frac * 360.0) - 90.0)
                val tipR = dialR - tickLen * 0.5f
                dotPaint.color = activeColor
                canvas.drawCircle(
                    cx + cos(tipAngle).toFloat() * tipR,
                    cy + sin(tipAngle).toFloat() * tipR,
                    dpF(3.2f),
                    dotPaint
                )
            }

            val mins = (args.remainingSec.coerceAtLeast(0)) / 60
            val secs = (args.remainingSec.coerceAtLeast(0)) % 60
            val mmss = String.format("%02d:%02d", mins, secs)

            timerPaint.textSize = dpF(48f)
            val timerBaseline = cy - ((timerPaint.descent() + timerPaint.ascent()) / 2f) - dpF(8f)
            canvas.drawText(mmss, cx, timerBaseline, timerPaint)

            breathPaint.textSize = dpF(12.5f)
            canvas.drawText(args.breathText, cx, timerBaseline + dpF(28f), breathPaint)
        }
    }
}
