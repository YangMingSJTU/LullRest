import { useId } from "react";

interface TickDialProps {
  size: number;
  progress: number; // 0..1 fraction of lit outer ticks
  activeColor: string;
  trackColor: string;
  tickLength?: number;
  dotRadius?: number;
  // Optional inner concentric hairline ring (e.g., 3-min blink rhythm)
  showInner?: boolean;
  innerProgress?: number; // 0..1
  innerColor?: string;
  innerTrackColor?: string;
}

const TOTAL_TICKS = 60;

export function TickDial({
  size,
  progress,
  activeColor,
  trackColor,
  tickLength = 9,
  dotRadius = 2.6,
  showInner = false,
  innerProgress = 0,
  innerColor = "rgba(148, 198, 224, 0.72)",
  innerTrackColor = "rgba(255, 255, 255, 0.06)",
}: TickDialProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const litCount = Math.round(clamped * TOTAL_TICKS);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size / 2 - 5;
  const rInner = rOuter - tickLength;

  // Outer leading dot (only when single-ring mode; in dual-ring mode the leading tick shines cleanly)
  const leadAngle = (Math.max(0, litCount - 0.5) / TOTAL_TICKS) * Math.PI * 2 - Math.PI / 2;
  const dotDist = rInner - 9.5;
  const dx = cx + Math.cos(leadAngle) * dotDist;
  const dy = cy + Math.sin(leadAngle) * dotDist;

  // Inner concentric hairline ring geometry (crisp gap inside outer major ticks)
  const innerRadius = rInner - 13.5;
  const innerCirc = 2 * Math.PI * innerRadius;
  const clampedInner = Math.max(0, Math.min(1, innerProgress));
  const innerOffset = innerCirc * (1 - clampedInner);
  const innerDeg = clampedInner * 360;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
      {/* Outer 60-tick precision dial */}
      {Array.from({ length: TOTAL_TICKS }).map((_, i) => {
        const angle = (i / TOTAL_TICKS) * Math.PI * 2 - Math.PI / 2;
        const isMajor = i % 5 === 0;
        const isLead = litCount > 0 && i === litCount - 1;
        const r1 = isMajor ? rInner - 3 : rInner;
        const x1 = cx + Math.cos(angle) * r1;
        const y1 = cy + Math.sin(angle) * r1;
        const x2 = cx + Math.cos(angle) * (isLead && showInner ? rOuter + 1.2 : rOuter);
        const y2 = cy + Math.sin(angle) * (isLead && showInner ? rOuter + 1.2 : rOuter);
        const lit = i < litCount;

        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={lit ? activeColor : trackColor}
            strokeWidth={isLead && showInner ? 2.2 : isMajor ? 1.9 : 1.3}
            strokeLinecap="round"
            opacity={lit ? (isLead || isMajor ? 1 : 0.84) : 0.72}
          />
        );
      })}

      {!showInner && litCount > 0 && <circle cx={dx} cy={dy} r={dotRadius} fill={activeColor} />}

      {/* Inner ultra-fine concentric hairline ring (counts down & shrinks smoothly every second) */}
      {showInner && innerRadius > 24 && (
        <g>
          <circle
            cx={cx}
            cy={cy}
            r={innerRadius}
            fill="none"
            stroke={innerTrackColor}
            strokeWidth={1.35}
          />
          <circle
            cx={cx}
            cy={cy}
            r={innerRadius}
            fill="none"
            stroke={innerColor}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeDasharray={innerCirc}
            strokeDashoffset={innerOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
            style={{ transition: "stroke-dashoffset 0.85s linear" }}
          />
          {clampedInner > 0.015 && (
            <g
              style={{
                transformOrigin: `${cx}px ${cy}px`,
                transform: `rotate(${innerDeg}deg)`,
                transition: "transform 0.85s linear",
              }}
            >
              <circle cx={cx} cy={cy - innerRadius} r={4.5} fill={innerColor} opacity={0.22} />
              <circle cx={cx} cy={cy - innerRadius} r={2.1} fill={innerColor} />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}

interface SmoothRingProps {
  size: number;
  radius: number;
  strokeWidth: number;
  progress: number;
  activeColor: string;
  trackColor: string;
}

export function SmoothRing({
  size,
  radius,
  strokeWidth,
  progress,
  activeColor,
  trackColor,
}: SmoothRingProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const c = 2 * Math.PI * radius;
  const offset = c * (1 - clamped);
  const half = size / 2;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
      <circle
        cx={half}
        cy={half}
        r={radius}
        fill="none"
        stroke={trackColor}
        strokeWidth={strokeWidth}
      />
      <circle
        cx={half}
        cy={half}
        r={radius}
        fill="none"
        stroke={activeColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${half} ${half})`}
        style={{ transition: "stroke-dashoffset 0.7s ease" }}
      />
    </svg>
  );
}

interface EclipseDialProps {
  size: number;
  progress: number;
  activeColor: string;
  trackColor?: string;
  showBlink?: boolean;
  blinkProgress?: number;
  blinkColor?: string;
  blinkTrackColor?: string;
  frozen?: boolean;
}

const BLINK_ARC_START_DEG = 214; // bottom-left
const BLINK_ARC_SPAN_DEG = 68; // sweeps CCW to 146° (bottom-right) for left-to-right progress
const ECLIPSE_RING_MASK =
  "radial-gradient(farthest-side, transparent 77.7%, #000 78.2%, #000 81.8%, transparent 82.3%)";

function polarPt(cx: number, cy: number, r: number, degFromTop: number) {
  const rad = ((degFromTop - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcSegmentPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
  ccw = false,
): string {
  const span = ccw ? startDeg - endDeg : endDeg - startDeg;
  if (span <= 0.2) return "";
  const safeSpan = Math.min(span, 359.6);
  const p1 = polarPt(cx, cy, r, startDeg);
  const p2 = polarPt(cx, cy, r, ccw ? startDeg - safeSpan : startDeg + safeSpan);
  const large = safeSpan > 180 ? 1 : 0;
  const sweep = ccw ? 0 : 1;
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${r} ${r} 0 ${large} ${sweep} ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

/**
 * Pure Solar Eclipse dial with a silky-smooth conic-masked comet arc, recessed optical well,
 * glowing pearl orb, and curved lower blink progress arc (Concept A3).
 */
export function EclipseDial({
  size,
  progress,
  activeColor,
  trackColor = "var(--ring-track)",
  showBlink = false,
  blinkProgress = 0,
  blinkColor = "var(--dial-blink-active)",
  blinkTrackColor = "var(--dial-blink-track)",
  frozen = false,
}: EclipseDialProps) {
  const uid = `eclipse-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const clamped = Math.max(0, Math.min(1, progress));
  const sweepDeg = Math.min(359.4, clamped * 360);
  const head = polarPt(120, 120, 96, sweepDeg);

  const d35 = (sweepDeg * 0.35).toFixed(2);
  const d72 = (sweepDeg * 0.72).toFixed(2);
  const dEnd = sweepDeg.toFixed(2);
  const dCut = Math.min(360, sweepDeg + 0.6).toFixed(2);
  const cometMask = `conic-gradient(from 0deg, rgba(0, 0, 0, 0.06) 0deg, rgba(0, 0, 0, 0.22) ${d35}deg, rgba(0, 0, 0, 0.62) ${d72}deg, #000 ${dEnd}deg, transparent ${dCut}deg)`;

  const clampedBlink = Math.max(0, Math.min(1, blinkProgress));
  const blinkEndDeg = BLINK_ARC_START_DEG - BLINK_ARC_SPAN_DEG * clampedBlink;
  const blinkHead = polarPt(120, 120, 74, blinkEndDeg);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 240 240" className="block overflow-visible">
        <defs>
          <radialGradient id={`${uid}-well`} cx="50%" cy="38%" r="65%">
            <stop offset="0%" stopColor="var(--dial-well-top)" />
            <stop offset="100%" stopColor="var(--dial-well-bottom)" />
          </radialGradient>
          <filter id={`${uid}-blink-glow`} x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Recessed optical well + subtle inner hairline + 4 cardinal micro-dots */}
        <circle
          cx={120}
          cy={120}
          r={106}
          fill={`url(#${uid}-well)`}
          stroke="var(--dial-well-ring)"
          strokeWidth={1}
        />
        <circle cx={120} cy={120} r={88} fill="none" stroke="var(--dial-track-soft)" strokeWidth={0.9} />
        {[0, 90, 180, 270].map((a) => {
          const pt = polarPt(120, 120, 108, a);
          return (
            <circle
              key={a}
              cx={pt.x}
              cy={pt.y}
              r={1.1}
              fill="var(--text-tertiary)"
              opacity={0.5}
            />
          );
        })}

        {/* Outer main break track */}
        <circle cx={120} cy={120} r={96} fill="none" stroke={trackColor} strokeWidth={3.2} />

        {/* Curved lower blink smile arc (left-to-right along bottom inner rim) */}
        {showBlink && (
          <g>
            <path
              d={arcSegmentPath(
                120,
                120,
                74,
                BLINK_ARC_START_DEG,
                BLINK_ARC_START_DEG - BLINK_ARC_SPAN_DEG,
                true,
              )}
              fill="none"
              stroke={blinkTrackColor}
              strokeWidth={3.4}
              strokeLinecap="round"
            />
            {clampedBlink > 0.015 && (
              <>
                <path
                  d={arcSegmentPath(120, 120, 74, BLINK_ARC_START_DEG, blinkEndDeg, true)}
                  fill="none"
                  stroke={blinkColor}
                  strokeWidth={3.4}
                  strokeLinecap="round"
                  opacity={frozen ? 0.45 : 0.96}
                />
                <g filter={`url(#${uid}-blink-glow)`}>
                  <circle
                    cx={blinkHead.x}
                    cy={blinkHead.y}
                    r={3.4}
                    fill={blinkColor}
                    opacity={frozen ? 0.45 : 1}
                  />
                </g>
              </>
            )}
          </g>
        )}
      </svg>

      {/* Smooth zero-artifact conic-masked comet ring */}
      {clamped > 0.005 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ WebkitMaskImage: ECLIPSE_RING_MASK, maskImage: ECLIPSE_RING_MASK }}
        >
          <div
            className="h-full w-full"
            style={{
              background: activeColor,
              WebkitMaskImage: cometMask,
              maskImage: cometMask,
            }}
          />
        </div>
      )}

      {/* Glowing leading pearl orb */}
      {clamped > 0.005 && (
        <svg
          width={size}
          height={size}
          viewBox="0 0 240 240"
          className="pointer-events-none absolute inset-0 block overflow-visible"
        >
          <defs>
            <filter id={`${uid}-orb-glow`} x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="3.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <g filter={`url(#${uid}-orb-glow)`}>
            <circle cx={head.x} cy={head.y} r={8} fill={activeColor} opacity={0.22} />
            <circle cx={head.x} cy={head.y} r={4.3} fill={activeColor} />
            <circle cx={head.x} cy={head.y} r={1.7} fill="var(--dial-well-top)" opacity={0.88} />
          </g>
        </svg>
      )}
    </div>
  );
}
