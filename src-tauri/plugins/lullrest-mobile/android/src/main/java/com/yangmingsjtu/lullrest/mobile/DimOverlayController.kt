package com.yangmingsjtu.lullrest.mobile

import android.animation.ValueAnimator
import android.content.Context
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RadialGradient
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.WindowInsets
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

class DimOverlayController(private val context: Context) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager

    // Full-screen veil window
    private var containerView: OverlayRootView? = null
    private var stageBackdropView: StageBackdropView? = null
    private var panelView: RestPanelLayout? = null
    private var badgeView: TextView? = null
    private var opticalDialView: OpticalDialView? = null
    private var titleView: TextView? = null
    private var subtitleView: TextView? = null
    private var hintView: TextView? = null
    private var extendBtn: TextView? = null
    private var skipBtnFrame: FrameLayout? = null
    private var skipFillView: View? = null
    private var skipLabelView: TextView? = null

    // Small touchable pre-break capsule window (preview phase only)
    private var capsuleRoot: FrameLayout? = null
    private var capsuleRingView: CapsuleRingView? = null
    private var capsuleTextView: TextView? = null
    private var capsuleBtnView: TextView? = null
    private var capsulePostponeView: TextView? = null

    private var currentArgs: SystemOverlayArgs = SystemOverlayArgs()
    private var currentlyInteractive: Boolean? = null
    private var lastBlinkSeq: Long = -1L
    private var blinkFraction: Float = 0f
    private var blinkAnimator: ValueAnimator? = null
    private var holdAnimator: ValueAnimator? = null
    private var holdFraction: Float = 0f

    // Dial geometry in overlay-root coordinates; anchors the ambient orb. Negative = unknown.
    private var dialCenterX: Float = -1f
    private var dialCenterY: Float = -1f
    private var dialSizePx: Int = 0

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
        syncCapsuleWindow(args)
    }

    // ---------------------------------------------------------------------------------------
    // Full-screen veil window
    // ---------------------------------------------------------------------------------------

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

            val panel = buildRestPanel()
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
            panelView = panel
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
                panelView?.apply {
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

    private fun buildRestPanel(): RestPanelLayout {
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

        val hint = TextView(context).apply {
            setTextColor(Color.argb(120, 200, 206, 216))
            textSize = 12f
            gravity = Gravity.CENTER
        }
        hintView = hint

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

        return RestPanelLayout(context, badge, dialView, title, subtitle, actionsRow, hint)
    }

    private fun updateVisualContent(args: SystemOverlayArgs, interactive: Boolean) {
        panelView?.visibility = if (interactive) View.VISIBLE else View.GONE
        badgeView?.text = args.badgeText
        titleView?.text = args.titleText
        subtitleView?.text = args.subtitleText
        extendBtn?.text = args.extendText
        hintView?.text = args.skipHintText

        // The shade "Skip" action only exists for real (non-trial) rests with notifications allowed.
        val wantHint = interactive && !args.trial && args.skipHintText.isNotBlank() &&
            PermissionBridge.areNotificationsGranted(context)
        panelView?.let { panel ->
            if (panel.hintWanted != wantHint) {
                panel.hintWanted = wantHint
                panel.requestLayout()
            }
        }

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
            // Escalates with consecutive skips (1.5s -> 3s -> 5s), computed by the Rust FSM.
            duration = currentArgs.skipHoldMs.coerceAtLeast(300).toLong()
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
        removeCapsuleWindow()
        val view = containerView ?: return
        containerView = null
        stageBackdropView = null
        opticalDialView = null
        panelView = null
        dialCenterX = -1f
        dialCenterY = -1f
        dialSizePx = 0
        try {
            wm.removeViewImmediate(view)
        } catch (_: Throwable) {
        }
    }

    private fun safeInsetsOf(insets: WindowInsets): Rect {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val i = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            return Rect(i.left, i.top, i.right, i.bottom)
        }
        @Suppress("DEPRECATION")
        val r = Rect(
            insets.systemWindowInsetLeft,
            insets.systemWindowInsetTop,
            insets.systemWindowInsetRight,
            insets.systemWindowInsetBottom
        )
        insets.displayCutout?.let { c ->
            r.left = max(r.left, c.safeInsetLeft)
            r.top = max(r.top, c.safeInsetTop)
            r.right = max(r.right, c.safeInsetRight)
            r.bottom = max(r.bottom, c.safeInsetBottom)
        }
        return r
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

        override fun onApplyWindowInsets(insets: WindowInsets): WindowInsets {
            val safe = safeInsetsOf(insets)
            panelView?.let { panel ->
                if (panel.safe != safe) {
                    panel.safe.set(safe)
                    panel.requestLayout()
                }
            }
            return super.onApplyWindowInsets(insets)
        }

        override fun onConfigurationChanged(newConfig: Configuration?) {
            super.onConfigurationChanged(newConfig)
            // Rotation mid-hold would leave the fill bar out of sync with the relaid-out button.
            if (holdAnimator?.isRunning == true) {
                cancelHoldToSkip()
            }
            requestApplyInsets()
        }
    }

    /**
     * Rest panel that adapts to the available area:
     * - portrait: badge / dial / title / subtitle / actions / hint stacked vertically;
     * - landscape: dial on the left, text column + actions on the right.
     * Optional rows (hint → badge → subtitle) are dropped when space is tight, and the dial
     * shrinks first, so the action buttons always stay on screen.
     */
    private inner class RestPanelLayout(
        ctx: Context,
        private val badge: View,
        private val dial: View,
        private val title: View,
        private val subtitle: View,
        private val actions: View,
        private val hint: View
    ) : ViewGroup(ctx) {
        val safe = Rect()
        var hintWanted = false

        private var landscape = false
        private var showBadge = true
        private var showSubtitle = true
        private var showHint = false
        private var dialPx = 0

        private val hPad get() = dp(24f)
        private val vPad get() = dp(16f)
        private val colGap get() = dp(40f)

        init {
            addView(badge)
            addView(dial)
            addView(title)
            addView(subtitle)
            addView(actions)
            addView(hint)
        }

        private fun availW(w: Int) = (w - safe.left - safe.right - 2 * hPad).coerceAtLeast(0)
        private fun availH(h: Int) = (h - safe.top - safe.bottom - 2 * vPad).coerceAtLeast(0)

        private fun measureText(v: View, maxW: Int) {
            v.measure(
                MeasureSpec.makeMeasureSpec(maxW.coerceAtLeast(0), MeasureSpec.AT_MOST),
                MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
            )
        }

        private fun measureTexts(maxW: Int) {
            measureText(badge, maxW)
            measureText(title, maxW)
            measureText(subtitle, maxW)
            measureText(actions, maxW)
            measureText(hint, maxW)
        }

        /** Drops the next optional row; returns false when nothing else can be dropped. */
        private fun dropOptional(): Boolean {
            when {
                showHint -> showHint = false
                showBadge -> showBadge = false
                showSubtitle -> showSubtitle = false
                else -> return false
            }
            return true
        }

        /** Title / subtitle / actions / hint stack (shared by both orientations). */
        private fun lowerStackHeight(): Int {
            var hgt = title.measuredHeight
            if (showSubtitle) hgt += dp(8f) + subtitle.measuredHeight
            hgt += dp(24f) + actions.measuredHeight
            if (showHint) hgt += dp(14f) + hint.measuredHeight
            return hgt
        }

        private fun portraitHeightWithoutDial(): Int {
            var hgt = dp(20f) + lowerStackHeight()
            if (showBadge) hgt += badge.measuredHeight + dp(20f)
            return hgt
        }

        private fun landscapeColumnHeight(): Int {
            var hgt = lowerStackHeight()
            if (showBadge) hgt += badge.measuredHeight + dp(16f)
            return hgt
        }

        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            val w = MeasureSpec.getSize(widthMeasureSpec)
            val h = MeasureSpec.getSize(heightMeasureSpec)
            val aw = availW(w)
            val ah = availH(h)
            val maxDial = dp(236f)
            val minDial = dp(112f)

            landscape = aw > ah
            showBadge = true
            showSubtitle = true
            showHint = hintWanted

            if (landscape) {
                dialPx = minOf(maxDial, ah, (aw * 0.42f).toInt()).coerceAtLeast(minDial)
                val colW = (aw - dialPx - colGap).coerceAtLeast(dp(160f))
                measureTexts(colW)
                while (landscapeColumnHeight() > ah && dropOptional()) {
                    // keep dropping optional rows until the column fits
                }
            } else {
                measureTexts(aw)
                val comfortableDial = dp(150f)
                while (ah - portraitHeightWithoutDial() < comfortableDial && dropOptional()) {
                    // keep dropping optional rows until the dial has comfortable room
                }
                dialPx = minOf(maxDial, aw, ah - portraitHeightWithoutDial()).coerceAtLeast(minDial)
            }

            dial.measure(
                MeasureSpec.makeMeasureSpec(dialPx, MeasureSpec.EXACTLY),
                MeasureSpec.makeMeasureSpec(dialPx, MeasureSpec.EXACTLY)
            )
            setMeasuredDimension(w, h)
        }

        private fun place(v: View, x: Int, y: Int) {
            v.layout(x, y, x + v.measuredWidth, y + v.measuredHeight)
        }

        private fun hide(v: View) {
            v.layout(0, 0, 0, 0)
        }

        /** Center when it fits; otherwise bottom-align so the action buttons stay visible. */
        private fun stackTop(areaTop: Int, areaH: Int, total: Int): Int {
            return if (total <= areaH) areaTop + (areaH - total) / 2 else areaTop + areaH - total
        }

        override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
            val w = r - l
            val h = b - t
            val areaL = safe.left + hPad
            val areaT = safe.top + vPad
            val aw = availW(w)
            val ah = availH(h)

            if (landscape) {
                var colContentW = max(title.measuredWidth, actions.measuredWidth)
                if (showBadge) colContentW = max(colContentW, badge.measuredWidth)
                if (showSubtitle) colContentW = max(colContentW, subtitle.measuredWidth)
                if (showHint) colContentW = max(colContentW, hint.measuredWidth)

                val blockW = dialPx + colGap + colContentW
                val startX = areaL + ((aw - blockW) / 2).coerceAtLeast(0)
                val dialTop = areaT + (ah - dialPx) / 2
                dial.layout(startX, dialTop, startX + dialPx, dialTop + dialPx)

                val textX = startX + dialPx + colGap
                var y = stackTop(areaT, ah, landscapeColumnHeight())
                if (showBadge) {
                    place(badge, textX, y)
                    y += badge.measuredHeight + dp(16f)
                } else {
                    hide(badge)
                }
                layoutLowerStack(y) { textX }
            } else {
                val cx = areaL + aw / 2
                var y = stackTop(areaT, ah, portraitHeightWithoutDial() + dialPx)
                if (showBadge) {
                    place(badge, cx - badge.measuredWidth / 2, y)
                    y += badge.measuredHeight + dp(20f)
                } else {
                    hide(badge)
                }
                dial.layout(cx - dialPx / 2, y, cx + dialPx / 2, y + dialPx)
                y += dialPx + dp(20f)
                layoutLowerStack(y) { v -> cx - v.measuredWidth / 2 }
            }

            dialCenterX = (dial.left + dial.right) / 2f
            dialCenterY = (dial.top + dial.bottom) / 2f
            dialSizePx = dialPx
            stageBackdropView?.invalidate()
        }

        private inline fun layoutLowerStack(startY: Int, xOf: (View) -> Int): Int {
            var y = startY
            place(title, xOf(title), y)
            y += title.measuredHeight
            if (showSubtitle) {
                y += dp(8f)
                place(subtitle, xOf(subtitle), y)
                y += subtitle.measuredHeight
            } else {
                hide(subtitle)
            }
            y += dp(24f)
            place(actions, xOf(actions), y)
            y += actions.measuredHeight
            if (showHint) {
                y += dp(14f)
                place(hint, xOf(hint), y)
                y += hint.measuredHeight
            } else {
                hide(hint)
            }
            return y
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
                    // Anchor the glow on the dial so it follows the landscape two-column layout.
                    val anchorX = if (dialCenterX >= 0f) dialCenterX else w / 2f
                    val anchorY = if (dialCenterY >= 0f) dialCenterY else h * 0.45f

                    val alphaCenter = (opacity * 242f).toInt().coerceIn(0, 255)
                    val alphaEdge = (opacity * 255f).toInt().coerceIn(0, 255)
                    val centerCol = if (isLong) Color.argb(alphaCenter, 22, 19, 16) else Color.argb(alphaCenter, 16, 18, 24)
                    val midCol = if (isLong) Color.argb(alphaEdge, 10, 9, 8) else Color.argb(alphaEdge, 7, 8, 12)
                    val radius = (max(w, h) * 0.75f).coerceAtLeast(1f)
                    veilPaint.shader = RadialGradient(
                        anchorX,
                        anchorY,
                        radius,
                        intArrayOf(centerCol, midCol, Color.argb(alphaEdge, 0, 0, 0)),
                        floatArrayOf(0f, 0.65f, 1f),
                        Shader.TileMode.CLAMP
                    )
                    canvas.drawRect(0f, 0f, w, h, veilPaint)

                    // Subtle breathing ambient orb
                    val orbRadius = if (dialSizePx > 0) {
                        (dialSizePx * 0.9f).coerceAtLeast(dpF(110f))
                    } else {
                        dpF(210f)
                    }
                    val orbColor = if (isLong) Color.argb(24, 236, 204, 162) else Color.argb(22, 196, 212, 236)
                    orbPaint.shader = RadialGradient(
                        anchorX,
                        anchorY,
                        orbRadius,
                        intArrayOf(orbColor, Color.TRANSPARENT),
                        floatArrayOf(0f, 1f),
                        Shader.TileMode.CLAMP
                    )
                    canvas.drawCircle(anchorX, anchorY, orbRadius, orbPaint)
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
            // Scale factor relative to the original 236dp design so smaller dials stay balanced.
            val scale = (min(w, h) / dpF(236f)).coerceIn(0.45f, 1f)
            val dialR = (min(w, h) / 2f) - dpF(12f) * scale

            // Subtle outer halo ring
            ripplePaint.color = Color.argb(18, 255, 255, 255)
            canvas.drawCircle(cx, cy, dialR + dpF(8f) * scale, ripplePaint)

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
            val tickLen = dpF(10f) * scale
            tickPaint.strokeWidth = dpF(2.1f) * max(scale, 0.7f)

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
                    dpF(3.2f) * max(scale, 0.7f),
                    dotPaint
                )
            }

            val mins = (args.remainingSec.coerceAtLeast(0)) / 60
            val secs = (args.remainingSec.coerceAtLeast(0)) % 60
            val mmss = String.format("%02d:%02d", mins, secs)

            timerPaint.textSize = dpF(48f) * scale
            val timerBaseline = cy - ((timerPaint.descent() + timerPaint.ascent()) / 2f) - dpF(8f) * scale
            canvas.drawText(mmss, cx, timerBaseline, timerPaint)

            breathPaint.textSize = max(dpF(12.5f) * scale, dpF(10f))
            canvas.drawText(args.breathText, cx, timerBaseline + dpF(28f) * scale, breathPaint)
        }
    }

    // ---------------------------------------------------------------------------------------
    // Pre-break capsule window (preview phase, other apps in foreground)
    // ---------------------------------------------------------------------------------------

    private fun syncCapsuleWindow(args: SystemOverlayArgs) {
        val want = args.phaseType == "preview" && args.showCapsule && args.capsuleText.isNotBlank()
        if (!want) {
            removeCapsuleWindow()
            return
        }
        if (capsuleRoot == null) {
            attachCapsuleWindow()
        }
        capsuleTextView?.text = args.capsuleText
        capsuleBtnView?.text = args.capsuleRestNowText
        capsulePostponeView?.let { v ->
            val wantPostpone = args.capsulePostponeText.isNotBlank()
            v.text = args.capsulePostponeText
            val vis = if (wantPostpone) View.VISIBLE else View.GONE
            if (v.visibility != vis) v.visibility = vis
        }
        capsuleRingView?.invalidate()
    }

    private fun statusBarHeightPx(): Int {
        val id = context.resources.getIdentifier("status_bar_height", "dimen", "android")
        return if (id > 0) context.resources.getDimensionPixelSize(id) else dp(24f)
    }

    private fun attachCapsuleWindow() {
        val isLong = currentArgs.breakKind == "long"
        val strokePx = dpF(0.9f).toInt().coerceAtLeast(1)

        val pill = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10f), dp(6f), dp(6f), dp(6f))
            background = GradientDrawable().apply {
                cornerRadius = dpF(999f)
                setColor(Color.argb(236, 20, 22, 28))
                setStroke(strokePx, Color.argb(40, 255, 255, 255))
            }
        }

        val ring = CapsuleRingView(context, isLong)
        val text = TextView(context).apply {
            setTextColor(Color.argb(236, 242, 245, 250))
            textSize = 13f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            fontFeatureSettings = "tnum"
            setSingleLine(true)
        }
        val btn = TextView(context).apply {
            setTextColor(Color.argb(242, 246, 247, 250))
            textSize = 13f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            gravity = Gravity.CENTER
            setSingleLine(true)
            setPadding(dp(14f), 0, dp(14f), 0)
            background = GradientDrawable().apply {
                cornerRadius = dpF(999f)
                setColor(Color.argb(34, 255, 255, 255))
                setStroke(strokePx, Color.argb(46, 255, 255, 255))
            }
            setOnClickListener {
                LullRestMobilePlugin.emitEvent("previewRestNow")
            }
        }
        // One-shot "Postpone" (secondary, quieter than "Rest now"); hidden once used.
        val postponeBtn = TextView(context).apply {
            setTextColor(Color.argb(214, 232, 236, 244))
            textSize = 13f
            gravity = Gravity.CENTER
            setSingleLine(true)
            setPadding(dp(12f), 0, dp(12f), 0)
            background = GradientDrawable().apply {
                cornerRadius = dpF(999f)
                setColor(Color.argb(12, 255, 255, 255))
                setStroke(strokePx, Color.argb(36, 255, 255, 255))
            }
            this.text = currentArgs.capsulePostponeText
            visibility = if (currentArgs.capsulePostponeText.isNotBlank()) View.VISIBLE else View.GONE
            setOnClickListener {
                LullRestMobilePlugin.emitEvent("postponeBreak")
            }
        }

        pill.addView(ring, LinearLayout.LayoutParams(dp(20f), dp(20f)))
        pill.addView(
            text,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                leftMargin = dp(8f)
                rightMargin = dp(10f)
            }
        )
        pill.addView(
            postponeBtn,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(32f)).apply {
                rightMargin = dp(6f)
            }
        )
        pill.addView(btn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(32f)))

        val root = FrameLayout(context)
        root.addView(
            pill,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        )

        // Small, touchable but non-focusable window: touches outside pass through to the app below.
        val lp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = statusBarHeightPx() + dp(10f)
        }

        try {
            wm.addView(root, lp)
            capsuleRoot = root
            capsuleRingView = ring
            capsuleTextView = text
            capsuleBtnView = btn
            capsulePostponeView = postponeBtn
            root.alpha = 0f
            root.animate().alpha(1f).setDuration(240L).start()
        } catch (_: Throwable) {
            capsuleRoot = null
        }
    }

    private fun removeCapsuleWindow() {
        val view = capsuleRoot ?: return
        capsuleRoot = null
        capsuleRingView = null
        capsuleTextView = null
        capsuleBtnView = null
        capsulePostponeView = null
        try {
            wm.removeViewImmediate(view)
        } catch (_: Throwable) {
        }
    }

    private inner class CapsuleRingView(ctx: Context, private val isLong: Boolean) : View(ctx) {
        private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = dpF(2f)
            color = Color.argb(40, 255, 255, 255)
        }
        private val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = dpF(2f)
            strokeCap = Paint.Cap.ROUND
        }
        private val oval = RectF()

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val args = currentArgs
            val inset = dpF(2f)
            oval.set(inset, inset, width - inset, height - inset)
            canvas.drawOval(oval, trackPaint)
            val frac = (args.remainingSec.toFloat() / args.totalSec.coerceAtLeast(1)).coerceIn(0f, 1f)
            arcPaint.color = if (isLong) Color.rgb(230, 198, 156) else Color.rgb(238, 242, 248)
            canvas.drawArc(oval, -90f, 360f * frac, false, arcPaint)
        }
    }
}
