// Cartoon Gusii Warriors player sprinting with a rugby ball (pure SVG, animated with CSS in index.css)
export default function Runner() {
  const leg = (cls, delay) => (
    <g className={`r-leg ${cls}`} style={{ transformOrigin: '52px 56px', animationDelay: delay }}>
      <line x1="52" y1="56" x2="52" y2="67" stroke="#0F1A12" strokeWidth="11" strokeLinecap="round" />
      <g className="r-shin" style={{ transformOrigin: '52px 67px', animationDelay: delay }}>
        <line x1="52" y1="67" x2="52" y2="82" stroke="#8D5524" strokeWidth="6" strokeLinecap="round" />
        <line x1="52" y1="74" x2="52" y2="82" stroke="#0A4A22" strokeWidth="7" strokeLinecap="round" />
        <ellipse cx="56" cy="85" rx="8" ry="3.8" fill="#111" />
      </g>
    </g>
  );

  return (
    <svg
      width="120"
      height="96"
      viewBox="0 0 110 96"
      role="img"
      aria-label="Cartoon rugby player running with the ball"
      style={{ overflow: 'visible' }}
    >
      <ellipse className="r-shadow" cx="52" cy="92" rx="22" ry="3.5" fill="#000" opacity=".25" />

      <g className="r-speed" stroke="#fff" strokeWidth="3" strokeLinecap="round">
        <line x1="2" y1="38" x2="22" y2="38" />
        <line x1="-6" y1="52" x2="16" y2="52" />
        <line x1="6" y1="66" x2="22" y2="66" />
      </g>

      <g className="r-body">
        <g transform="rotate(10 52 56)">
          {/* back arm, swinging */}
          <g className="r-arm" style={{ transformOrigin: '52px 36px' }}>
            <line x1="52" y1="36" x2="52" y2="50" stroke="#F58220" strokeWidth="8" strokeLinecap="round" />
            <line x1="52" y1="50" x2="52" y2="60" stroke="#8D5524" strokeWidth="6" strokeLinecap="round" />
          </g>

          {leg('r-leg-b', '-0.3s')}

          {/* jersey */}
          <line x1="52" y1="30" x2="52" y2="58" stroke="#F58220" strokeWidth="17" strokeLinecap="round" />
          <line x1="44" y1="42" x2="60" y2="42" stroke="#0A4A22" strokeWidth="3.5" />
          <line x1="44" y1="50" x2="60" y2="50" stroke="#0A4A22" strokeWidth="3.5" />

          {leg('r-leg-a', '0s')}

          {/* head */}
          <circle cx="56" cy="16" r="10.5" fill="#8D5524" />
          <path d="M45.5 14 a10.5 10.5 0 0 1 21 -2 Q56 6 45.5 14Z" fill="#1a1a1a" />
          <circle cx="60.5" cy="16" r="2" fill="#fff" />
          <circle cx="61.2" cy="16" r="1" fill="#111" />
          <path d="M57 21.5 q4 3.5 8 0" stroke="#3b1d0a" strokeWidth="1.8" fill="none" strokeLinecap="round" />

          {/* rugby ball tucked under the front arm */}
          <g transform="rotate(25 62 47)">
            <ellipse cx="62" cy="47" rx="12" ry="7.5" fill="#B5602B" stroke="#5a2d0c" strokeWidth="1.5" />
            <line x1="56" y1="47" x2="68" y2="47" stroke="#fff" strokeWidth="1.6" />
            <line x1="59" y1="44.5" x2="59" y2="49.5" stroke="#fff" strokeWidth="1.2" />
            <line x1="62" y1="44" x2="62" y2="50" stroke="#fff" strokeWidth="1.2" />
            <line x1="65" y1="44.5" x2="65" y2="49.5" stroke="#fff" strokeWidth="1.2" />
          </g>

          {/* front arm and hand holding the ball */}
          <line x1="52" y1="36" x2="61" y2="46" stroke="#F58220" strokeWidth="8" strokeLinecap="round" />
          <circle cx="64" cy="50" r="3.6" fill="#8D5524" />
        </g>
      </g>
    </svg>
  );
}