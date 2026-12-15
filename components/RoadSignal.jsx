export default function RoadSignal({ direction, signal, onClick }) {
  const isRed = signal === 'red';
  const isYellow = signal === 'yellow';
  const isGreen = signal === 'green';
  const horizontal = direction === 'north' || direction === 'south';

  return (
    <div
      className={`road-signal rs-${direction}${horizontal ? ' rs-horizontal' : ' rs-vertical'}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      aria-label={`Signal for ${direction}: ${signal}`}
    >
      <div className="road-signal-housing">
        <div
          className={`road-bulb road-bulb-red ${isRed ? 'on' : 'off'}`}
          aria-label="Red light"
        />
        <div
          className={`road-bulb road-bulb-yellow ${isYellow ? 'on' : 'off'}`}
          aria-label="Yellow light"
        />
        <div
          className={`road-bulb road-bulb-green ${isGreen ? 'on' : 'off'}`}
          aria-label="Green light"
        />
      </div>
    </div>
  );
}