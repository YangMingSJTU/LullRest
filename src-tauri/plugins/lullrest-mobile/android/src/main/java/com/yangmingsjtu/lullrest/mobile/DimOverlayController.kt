package com.yangmingsjtu.lullrest.mobile

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.RectF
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
    private var stageCanvasView: StageCanvasView? = null
    private var centerPanel: LinearLayout? = null
    private var badgeView: TextView? = null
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
            val canvasView = StageCanvasView(context)
            root.addView(
                canvasView,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )

            val panel = buildCenterPanel()
            root.addView(
                panel,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )

            containerView = root
            stageCanvasView = canvasView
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

    private fun buildCenterPanel(): LinearLayout {
        val panel = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(24f), dp(32f), dp(24f), dp(32f))
        }

        val badge = TextView(context).apply {
            setTextColor(Color.argb(200, 235, 238, 244))
            textSize = 12.5f
            setPadding(dp(14f), dp(6f), dp(14f), dp(6f))
            background = GradientDrawable().apply {
                cornerRadius = dp(999f).toFloat()
                setColor(Color.argb(18, 255, 255, 255))
                setStroke(dp(1f), Color.argb(32, 255, 255, 255))
            }
        }
        badgeView = badge

        val spacerTop = View(context)
        val ringSpacerHeight = dp(248f)

        val title = TextView(context).apply {
            setTextColor(Color.argb(242, 246, 247, 250))
            textSize = 24f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            gravity = Gravity.CENTER
        }
        titleView = title

        val subtitle = TextView(context).apply {
            setTextColor(Color.argb(176, 206, 212, 222))
            textSize = 14f
            gravity = Gravity.CENTER
        }
        subtitleView = subtitle

        val actionsRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }

        val extend = TextView(context).apply {
            setTextColor(Color.argb(190, 212, 218, 228))
            textSize = 13f
            gravity = Gravity.CENTER
            setPadding(dp(20f), dp(10f), dp(20f), dp(10f))
            background = GradientDrawable().apply {
                cornerRadius = dp(999f).toFloat()
                setColor(Color.TRANSPARENT)
                setStroke(dp(1f), Color.argb(28, 255, 255, 255))
            }
            setOnClickListener {
                LullRestMobilePlugin.emitEvent("extendRest", mapOf("extraSec" to 60))
            }
        }
        extendBtn = extend

        val skipFrame = FrameLayout(context).apply {
            minimumWidth = dp(128f)
            background = GradientDrawable().apply {
                cornerRadius = dp(999f).toFloat()
                setColor(Color.argb(18, 255, 255, 255))
                setStroke(dp(1f), Color.argb(40, 255, 255, 255))
            }
            clipToOutline = true
        }
        val fillView = View(context).apply {
            setBackgroundColor(Color.argb(66, 255, 255, 255))
            pivotX = 0f
            scaleX = 0f
        }
        val skipLabel = TextView(context).apply {
            setTextColor(Color.argb(232, 240, 243, 248))
            textSize = 13f
            gravity = Gravity.CENTER
            setPadding(dp(22f), dp(10f), dp(22f), dp(10f))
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
                ViewGroup.LayoutParams.WRAP_CONTENT,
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

        val gapView = View(context)
        actionsRow.addView(extend)
        actionsRow.addView(gapView, LinearLayout.LayoutParams(dp(12f), 1))
        actionsRow.addView(skipFrame)

        panel.addView(badge)
        panel.addView(spacerTop, LinearLayout.LayoutParams(1, ringSpacerHeight))
        panel.addView(title, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(18f) })
        panel.addView(subtitle, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(8f); bottomMargin = dp(28f) })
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

        stageCanvasView?.invalidate()
    }

    private fun startBlinkAnimation() {
        blinkAnimator?.cancel()
        blinkAnimator = ValueAnimator.ofFloat(0f, 1f, 0f).apply {
            duration = 1850L
            interpolator = DecelerateInterpolator()
            addUpdateListener { anim ->
                blinkFraction = anim.animatedValue as Float
                stageCanvasView?.invalidate()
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

    private inner class StageCanvasView(ctx: Context) : View(ctx) {
        private val vignettePaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val veilPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            strokeCap = Paint.Cap.ROUND
        }
        private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(242, 246, 248, 252)
            textAlign = Paint.Align.CENTER
            typeface = Typeface.MONOSPACE
        }
        private val breathPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(145, 212, 218, 230)
            textAlign = Paint.Align.CENTER
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val w = width.toFloat()
            val h = height.toFloat()
            if (w <= 0f || h <= 0f) return

            val args = currentArgs
            val isLong = args.breakKind == "long"

            if (args.phaseType == "resting") {
                val veilAlpha = (args.dimOpacity.coerceIn(0.55f, 1.0f) * 255f).toInt()
                val veilColor = when {
                    args.dimOpacity >= 0.995f -> Color.argb(veilAlpha, 0, 0, 0)
                    isLong -> Color.argb(veilAlpha, 14, 12, 10)
                    else -> Color.argb(veilAlpha, 8, 9, 13)
                }
                veilPaint.color = veilColor
                canvas.drawRect(0f, 0f, w, h, veilPaint)

                drawOpticalDial(canvas, w / 2f, h / 2f - dp(22f), args, isLong)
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

        private fun drawOpticalDial(
            canvas: Canvas,
            cx: Float,
            cy: Float,
            args: SystemOverlayArgs,
            isLong: Boolean
        ) {
            val dialR = dp(104f).toFloat()
            val totalTicks = 60
            val total = args.totalSec.coerceAtLeast(1)
            val frac = (args.remainingSec.toFloat() / total).coerceIn(0f, 1f)
            val activeTicks = (frac * totalTicks).toInt()

            val activeColor = if (isLong) {
                Color.argb(230, 244, 224, 194)
            } else {
                Color.argb(230, 240, 244, 250)
            }
            val trackColor = Color.argb(32, 255, 255, 255)
            val tickLen = dp(10f).toFloat()
            tickPaint.strokeWidth = dp(2f).toFloat()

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

            val mins = (args.remainingSec.coerceAtLeast(0)) / 60
            val secs = (args.remainingSec.coerceAtLeast(0)) % 60
            val mmss = String.format("%02d:%02d", mins, secs)
            textPaint.textSize = dp(40f).toFloat()
            canvas.drawText(mmss, cx, cy + dp(10f), textPaint)

            breathPaint.textSize = dp(12f).toFloat()
            canvas.drawText(args.breathText, cx, cy + dp(34f), breathPaint)
        }
    }
}
