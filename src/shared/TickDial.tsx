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
