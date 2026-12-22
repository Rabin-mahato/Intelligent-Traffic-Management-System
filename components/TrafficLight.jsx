export default function TrafficLight({
  direction,
  label,
  signal,
  countdown,
  vehicleCount,
  congestion,
  emergency,
  emergencyQueued,
  priorityActive,
  waitTime,
  onSetGreen,
  onStop,
  onEmergency,
  onExtendTime,
}) {
  const isActive = signal === 'green' || signal === 'yellow';
  const remainingTime = signal === 'red' ? waitTime : countdown;
  const timerLabel = signal === 'red' ? 'Estimated wait' : 'Time remaining';
  const priorityLabel = emergency
    ? 'EMERGENCY PRIORITY'
    : emergencyQueued
      ? 'EMERGENCY APPROACHING'
      : 'Standard priority';

  return (
    <article
      className={`signal-module signal-module--${direction} signal-module--${signal}${emergency ? ' signal-module--emergency' : ''}`}
      aria-label={`${label} road information`}
    >
      <header className="signal-head">
        <div className="signal-heading">
          <span className="signal-kicker">INCOMING ROAD</span>
          <h3 className="dir-label">{label}</h3>
        </div>
        <span className="signal-state">
          <span className="signal-state-dot" aria-hidden="true" />
          {signal.toUpperCase()}
        </span>
      </header>

      <div className="signal-timer">
        <span>{timerLabel}</span>
        <strong className="tabular-nums">
          {emergency && remainingTime <= 0
            ? 'Clearing'
            : remainingTime > 0
              ? `${remainingTime}s`
              : '—'}
        </strong>
      </div>

      <div className="signal-stats">
        <div className="signal-stat">
          <span className="signal-stat-label">Vehicles</span>
          <strong className="tabular-nums">{vehicleCount}</strong>
        </div>
        <div className="signal-stat">
          <span className="signal-stat-label">Density</span>
          <strong className="tabular-nums">{congestion}%</strong>
        </div>
      </div>

      <div
        className="density-track"
        role="img"
        aria-label={`Traffic density ${congestion}%`}
      >
        <span style={{ width: `${Math.min(100, Math.max(0, congestion))}%` }} />
      </div>

      <div
        className={`priority-status${emergency ? ' priority-status--active' : emergencyQueued ? ' priority-status--queued' : ''}`}
        aria-live="polite"
      >
        <span className="priority-status-dot" aria-hidden="true" />
        <span>{priorityLabel}</span>
      </div>

      <div className="signal-actions">
        <button
          className="btn-set-green"
          onClick={() => onSetGreen(direction)}
          disabled={signal === 'green' || priorityActive}
          aria-label={`Set ${label} to green`}
        >
          Set Green
        </button>
        <button
          className="btn-stop"
          onClick={() => onStop(direction)}
          disabled={!isActive || priorityActive}
          aria-label={`Stop ${label}`}
        >
          Stop
        </button>
        <button
          className="btn-extend"
          onClick={() => onExtendTime(direction, 10)}
          disabled={signal !== 'green' || priorityActive}
          aria-label={`Add 10 seconds to ${label} green`}
        >
          +10s
        </button>
        <button
          className={`btn-emergency${emergency ? ' btn-emergency--active' : ''}`}
          onClick={() => onEmergency(direction)}
          disabled={emergency}
          aria-label={emergency
            ? `Emergency priority active on ${label}`
            : emergencyQueued
              ? `Cancel emergency request on ${label}`
              : `Dispatch emergency vehicle from ${label}`}
        >
          {emergency ? 'Priority Active' : emergencyQueued ? 'Cancel Priority' : 'Dispatch Emergency'}
        </button>
      </div>
    </article>
  );
}
