export default function TrafficLight({
  direction,
  label,
  signal,
  countdown,
  vehicleCount,
  congestion,
  emergency,
  waitTime,
  greenDuration,
  onSetGreen,
  onStop,
  onEmergency,
  onExtendTime,
  style,
}) {
  const isRed = signal === 'red';
  const isActive = signal === 'green' || signal === 'yellow';
  const showExtend = isActive && greenDuration > 0;
  const showStop = isActive;

  return (
    <div
      className={`signal-module${emergency ? ' signal-module--emergency' : ''}`}
      style={{ position: 'absolute', ...style }}
    >
      <div className="signal-head">
        <span className="dir-label">{label}</span>
        <span className={`state-badge state-${signal}`}>
          {signal.toUpperCase()}
          {countdown > 0 && <span className="countdown tabular-nums"> {countdown}s</span>}
        </span>
      </div>

      <div className="housing">
        <div className={`bulb bulb-red ${signal === 'red' ? 'on red' : 'off'}`} aria-label="Red light" />
        <div className={`bulb bulb-yellow ${signal === 'yellow' ? 'on yellow' : 'off'}`} aria-label="Yellow light" />
        <div className={`bulb bulb-green ${signal === 'green' ? 'on green' : 'off'}`} aria-label="Green light" />
      </div>

      <div className="signal-stats">
        <div className="stat">
          <span className="stat-num tabular-nums">{vehicleCount}</span>
          <span className="stat-unit">vehicles</span>
        </div>
        <div className="stat">
          <span className="stat-num tabular-nums">{congestion}</span>
          <span className="stat-unit">%</span>
        </div>
      </div>

      {!isRed && greenDuration > 0 && (
        <div className="green-duration">
          <span className="label">Green:</span>
          <span className="value tabular-nums">{greenDuration}s</span>
        </div>
      )}

      {isRed && (
        <div className="wait-time">
          <span className="label">Wait:</span>
          <span className="value tabular-nums">{waitTime > 0 ? waitTime + 's' : '0s'}</span>
        </div>
      )}

      <div className="signal-actions">
        <button
          className="btn-set-green"
          onClick={() => onSetGreen(direction)}
          disabled={signal === 'green'}
          aria-label={`Set ${label} to green`}
        >
          Set Green
        </button>
        {showStop && (
          <button
            className="btn-stop"
            onClick={() => onStop(direction)}
            aria-label={`Stop ${label}`}
          >
            Stop
          </button>
        )}
        {showExtend && (
          <button
            className="btn-extend"
            onClick={() => onExtendTime(direction, 10)}
            aria-label={`Add 10s to ${label} green`}
          >
            +10s
          </button>
        )}
        <button
          className={`btn-emergency${emergency ? ' btn-emergency--active' : ''}`}
          onClick={() => onEmergency(direction)}
          aria-label={emergency ? `Clear emergency priority on ${label}` : `Trigger emergency priority on ${label}`}
        >
          {emergency ? 'Clear Emergency' : 'Emergency Priority'}
        </button>
      </div>
    </div>
  );
}
