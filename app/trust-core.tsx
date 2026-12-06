import { memo } from "react";

// Project the front of a rippled latitude mesh onto the glass surface.
function filament(latitude: number) {
  const points: string[] = [];
  for (let i = 0; i <= 84; i++) {
    const longitude = (i / 84 - 0.5) * Math.PI;
    const bend =
      latitude +
      Math.sin(longitude * 3.2 + latitude * 2.8) * 0.16 * Math.cos(latitude);
    const x = 116 * Math.cos(bend) * Math.sin(longitude);
    const y = 116 * Math.sin(bend);
    const depth = 116 * Math.cos(bend) * Math.cos(longitude);
    const tilt = -0.24;
    const vertical = y * Math.cos(tilt) - depth * Math.sin(tilt);
    points.push(`${i ? "L" : "M"}${x.toFixed(2)} ${vertical.toFixed(2)}`);
  }
  return points.join(" ");
}

const mesh = Array.from({ length: 96 }, (_, i) =>
  filament(-1.55 + (i * 3.1) / 95),
);

export const TrustCore = memo(function TrustCore() {
  return (
    <svg className="core-art" viewBox="0 0 660 310" aria-hidden="true">
      <defs>
        <radialGradient id="halo">
          <stop stopColor="var(--core)" stopOpacity=".22" />
          <stop offset=".58" stopColor="var(--core)" stopOpacity=".13" />
          <stop offset="1" stopColor="var(--core)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="globe" cx=".38" cy=".25" r=".83">
          <stop stopColor="var(--ice)" stopOpacity=".66" />
          <stop offset=".16" stopColor="var(--core)" stopOpacity=".76" />
          <stop offset=".51" stopColor="#172c62" />
          <stop offset=".78" stopColor="#131e35" />
          <stop offset=".92" stopColor="var(--core)" stopOpacity=".9" />
          <stop offset="1" stopColor="var(--ice)" />
        </radialGradient>
        <linearGradient
          id="silk"
          x1="0"
          y1="0"
          x2="1"
          y2=".75"
          gradientUnits="objectBoundingBox"
        >
          <stop stopColor="var(--ice)" />
          <stop offset=".19" stopColor="var(--core)" />
          <stop offset=".36" stopColor="#bbecff" />
          <stop offset=".54" stopColor="var(--core)" />
          <stop offset=".79" stopColor="#a4a6f5" />
          <stop offset="1" stopColor="#f8bd77" />
        </linearGradient>
        <linearGradient id="orbit">
          <stop stopColor="#9aa9e4" />
          <stop offset=".2" stopColor="var(--ice)" />
          <stop offset=".52" stopColor="#b8b1b1" />
          <stop offset=".79" stopColor="#ffc474" />
          <stop offset="1" stopColor="#b78553" />
        </linearGradient>
        <filter id="soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <clipPath id="ball">
          <circle r="115.8" />
        </clipPath>
      </defs>
      <g transform="translate(330 155) scale(1.07)">
        <ellipse className="aura-halo" rx="231" ry="160" fill="url(#halo)" />
        <g fill="none" stroke="#8194bd" opacity=".3">
          <circle r="140" strokeWidth=".5" strokeDasharray="1 5" />
          <path d="M-255 0h36m438 0h36M0-153v9m0 289v9" strokeWidth=".8" />
        </g>
        <g className="orb-motion">
          <g transform="rotate(-17)" fill="none">
            <ellipse rx="214" ry="52" stroke="url(#orbit)" strokeWidth="1.1" />
            <ellipse
              rx="221"
              ry="56"
              stroke="#b7a285"
              strokeWidth=".6"
              opacity=".44"
            />
          </g>
          <ellipse
            rx="173"
            ry="39"
            transform="rotate(23)"
            stroke="var(--core)"
            strokeWidth=".8"
            fill="none"
            opacity=".7"
          />
          <circle
            r="119"
            fill="none"
            stroke="var(--core)"
            opacity=".6"
            strokeWidth="2.5"
            filter="url(#soft)"
          />
          <circle r="116" fill="url(#globe)" />
          <g clipPath="url(#ball)">
            <g transform="rotate(-25)" fill="none" stroke="url(#silk)">
              {mesh.map((d, i) => (
                <path
                  key={i}
                  d={d}
                  strokeWidth={i % 6 === 0 ? 1.05 : 0.62}
                  opacity={(
                    0.44 +
                    0.4 * Math.pow(Math.sin(i * 0.08), 2)
                  ).toFixed(4)}
                />
              ))}
            </g>
            <ellipse
              cx="-29"
              cy="-76"
              rx="62"
              ry="11"
              transform="rotate(-29 -29 -76)"
              fill="var(--ice)"
              opacity=".18"
              filter="url(#soft)"
            />
          </g>
          <circle r="116" fill="none" stroke="url(#silk)" strokeWidth="1.4" />
          <g transform="rotate(-17)" fill="none">
            <path
              d="M-214 0a214 52 0 0 0 428 0"
              stroke="url(#orbit)"
              strokeWidth="3"
              filter="url(#soft)"
              opacity=".68"
            />
            <path
              d="M-214 0a214 52 0 0 0 428 0"
              stroke="url(#orbit)"
              strokeWidth="1.6"
            />
            <path
              d="M-221 0a221 56 0 0 0 442 0"
              stroke="url(#orbit)"
              strokeWidth=".6"
              opacity=".75"
            />
            <g transform="scale(1 .243)">
              <g className="orbit-runner">
                <ellipse cx="-214" cy="0" rx="2.6" ry="10.7" fill="#c3f6ff" />
              </g>
            </g>
            <circle cx="194" cy="22" r="3.7" fill="#ffcd8d" />
            <circle cx="194" cy="22" r="7" fill="#ffb256" filter="url(#soft)" />
          </g>
          <path
            transform="rotate(23)"
            d="M-173 0a173 39 0 0 0 346 0"
            stroke="var(--ice)"
            strokeWidth=".85"
            opacity=".65"
            fill="none"
          />
        </g>
      </g>
    </svg>
  );
});
