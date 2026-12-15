const SIGNAL_LAMPS = [
  { color: 'red', y: -23 },
  { color: 'yellow', y: 0 },
  { color: 'green', y: 23 },
];

export default function RoadSignal({ direction, signal, x, y, onClick }) {
  const isActive = signal !== 'red';

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <g
      className={`road-signal road-signal--${signal}`}
      transform={`translate(${x} ${y})`}
      role="button"
      tabIndex={0}
      focusable="true"
      aria-label={`${direction} traffic signal: ${signal}`}
      aria-pressed={signal === 'green'}
      onClick={onClick}
      onKeyDown={handleKeyDown}
    >
      <circle className="signal-base" cx="0" cy="39" r="5" aria-hidden="true" />
      <rect className="signal-housing" x="-14" y="-38" width="28" height="76" rx="9" />
      {SIGNAL_LAMPS.map(({ color, y: lampY }) => (
        <g key={color} aria-hidden="true">
          {signal === color && (
            <circle className={`signal-glow signal-glow--${color}`} cx="0" cy={lampY} r="10" />
          )}
          <circle
            className={`signal-lens signal-lens--${color}${signal === color ? ' is-on' : ''}`}
            cx="0"
            cy={lampY}
            r="7"
          />
        </g>
      ))}
    </g>
  );
}
