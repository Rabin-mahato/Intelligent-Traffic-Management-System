import TrafficLight from './TrafficLight.jsx';
import RoadSignal from './RoadSignal.jsx';
import { DIRECTIONS, DIRECTION_LABELS } from '../data/mockTrafficData.js';
import { vehiclePosition, vehicleRadius } from '../simulation/trafficSimulation.js';

const SIGNAL_POSITIONS = {
  north: { x: 626, y: 176 },
  east: { x: 666, y: 502 },
  south: { x: 374, y: 546 },
  west: { x: 326, y: 211 },
};

function VehicleDot({ vehicle }) {
  const { x, y } = vehiclePosition(vehicle.direction, vehicle.progress);
  const isEmergency = vehicle.type === 'ambulance' || vehicle.type === 'firebrigade';
  const label = vehicle.type === 'firebrigade'
    ? 'Fire brigade'
    : vehicle.type.charAt(0).toUpperCase() + vehicle.type.slice(1);

  return (
    <g
      className={`vehicle-dot${isEmergency ? ' vehicle-dot--emergency' : ''}`}
      transform={`translate(${x} ${y})`}
      data-vehicle-id={vehicle.id}
      data-direction={vehicle.direction}
      data-vehicle-type={vehicle.type}
      aria-label={`${label}, ${vehicle.direction} approach`}
    >
      <title>{`${label} on the ${vehicle.direction} approach`}</title>
      <circle className="vehicle-dot-halo" r={vehicleRadius(vehicle.type) + 1.5} />
      <circle className="vehicle-dot-body" r={vehicleRadius(vehicle.type)} />
    </g>
  );
}

function LaneArrow({ x, y, rotation, turn = false }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotation})`} aria-hidden="true">
      <path
        className="lane-arrow"
        d={turn ? 'M0 18V-2C0-10-5-14-13-14H-22' : 'M0 18V-14'}
        markerEnd="url(#lane-arrowhead)"
      />
    </g>
  );
}

export default function RoadIntersection({
  lanes,
  phase,
  vehicles,
  emergencyActive,
  waitTimes,
  onSetGreen,
  onStop,
  onEmergency,
  onExtendTime,
}) {
  const allRed = phase.allRedSeconds > 0;
  const lights = DIRECTIONS.map((dir) => {
    const lane = lanes[dir];
    const isActive = phase.key === dir && !allRed && phase.signal !== 'red';

    return {
      dir,
      label: DIRECTION_LABELS[dir],
      signal: isActive ? phase.signal : 'red',
      countdown: isActive ? phase.seconds : 0,
      vehicleCount: lane.vehicleCount,
      congestion: lane.congestion,
      emergency: lane.emergency,
      emergencyQueued: lane.emergencyQueued,
      waitTime: waitTimes[dir] || 0,
    };
  });

  const crosswalkBars = Array.from({ length: 6 }, (_, index) => index);

  return (
    <div className="intersection-dashboard">
      <div className="intersection-stage">
        <div className="intersection-wrap">
        <svg
          className="intersection-art"
          viewBox="0 0 1000 720"
          role="group"
          aria-label="Four-way urban intersection and traffic signals"
        >
          <defs>
            <linearGradient id="asphalt-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#303a42" />
              <stop offset="0.52" stopColor="#28323a" />
              <stop offset="1" stopColor="#333d45" />
            </linearGradient>
            <pattern id="asphalt-grain" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="4" cy="5" r="0.8" fill="#dbe4e9" opacity="0.05" />
              <circle cx="17" cy="14" r="0.6" fill="#dbe4e9" opacity="0.04" />
              <circle cx="8" cy="21" r="0.55" fill="#111a20" opacity="0.08" />
            </pattern>
            <pattern id="paver-grid" width="36" height="36" patternUnits="userSpaceOnUse">
              <path d="M36 0H0V36" fill="none" stroke="#d6dddf" strokeWidth="1" opacity="0.24" />
            </pattern>
            <marker
              id="lane-arrowhead"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path d="M0 0 8 4 0 8Z" fill="#f3f5f4" />
            </marker>
            <filter id="signal-glow" x="-80%" y="-80%" width="260%" height="260%">
              <feGaussianBlur stdDeviation="2.5" />
            </filter>
          </defs>

          <rect width="1000" height="720" fill="#e9edef" />
          <rect width="1000" height="720" fill="url(#paver-grid)" />

          <g className="sidewalks" aria-hidden="true">
            <rect x="0" y="238" width="1000" height="22" />
            <rect x="0" y="460" width="1000" height="22" />
            <rect x="378" y="0" width="22" height="720" />
            <rect x="600" y="0" width="22" height="720" />
          </g>

          <g aria-hidden="true">
            <rect x="0" y="260" width="1000" height="200" fill="url(#asphalt-gradient)" />
            <rect x="400" y="0" width="200" height="720" fill="url(#asphalt-gradient)" />
            <rect x="0" y="260" width="1000" height="200" fill="url(#asphalt-grain)" />
            <rect x="400" y="0" width="200" height="720" fill="url(#asphalt-grain)" />
          </g>

          <g className="road-curbs" aria-hidden="true">
            <path d="M0 260H400 M600 260H1000 M0 460H400 M600 460H1000 M400 0V260 M400 460V720 M600 0V260 M600 460V720" />
            <path className="road-edge-highlight" d="M0 263H400 M600 263H1000 M0 457H400 M600 457H1000 M403 0V260 M403 460V720 M597 0V260 M597 460V720" />
          </g>

          <g className="lane-centrelines" aria-hidden="true">
            <path d="M0 356H356 M644 356H1000 M0 364H356 M644 364H1000 M496 0V208 M496 512V720 M504 0V208 M504 512V720" />
          </g>

          <g className="lane-dividers" aria-hidden="true">
            <path d="M0 310H348 M652 310H1000 M0 410H348 M652 410H1000 M450 0V208 M450 512V720 M550 0V208 M550 512V720" />
          </g>

          <g className="stop-lines" aria-hidden="true">
            <path d="M400 208H600 M400 512H600 M356 260V460 M644 260V460" />
          </g>

          <g className="crosswalk-stripes" aria-hidden="true">
            {crosswalkBars.map((index) => (
              <g key={index}>
                <rect x="404" y={216 + index * 6} width="192" height="4" />
                <rect x="404" y={468 + index * 6} width="192" height="4" />
                <rect x={364 + index * 6} y="264" width="4" height="192" />
                <rect x={600 + index * 6} y="264" width="4" height="192" />
              </g>
            ))}
          </g>

          <g>
            <LaneArrow x={425} y={58} rotation={180} />
            <LaneArrow x={475} y={58} rotation={180} turn />
            <LaneArrow x={575} y={662} rotation={0} />
            <LaneArrow x={525} y={662} rotation={0} turn />
            <LaneArrow x={180} y={435} rotation={90} />
            <LaneArrow x={180} y={385} rotation={90} turn />
            <LaneArrow x={820} y={285} rotation={-90} />
            <LaneArrow x={820} y={335} rotation={-90} turn />
          </g>

          <g className="vehicles" aria-label="Live vehicle simulation">
            {DIRECTIONS.flatMap((direction) =>
              vehicles[direction].map((vehicle) => (
                <VehicleDot key={vehicle.id} vehicle={vehicle} />
              ))
            )}
          </g>

          {lights.map((light) => (
            <RoadSignal
              key={light.dir}
              direction={light.dir}
              signal={light.signal}
              x={SIGNAL_POSITIONS[light.dir].x}
              y={SIGNAL_POSITIONS[light.dir].y}
              onClick={() => onSetGreen(light.dir)}
            />
          ))}
        </svg>
        </div>

        <div className="signal-cards" aria-label="Directional signal controls">
          {lights.map((light) => (
            <TrafficLight
              key={light.dir}
              direction={light.dir}
              label={light.label}
              signal={light.signal}
              countdown={light.countdown}
              vehicleCount={light.vehicleCount}
              congestion={light.congestion}
              emergency={light.emergency}
              emergencyQueued={light.emergencyQueued}
              priorityActive={emergencyActive}
              waitTime={light.waitTime}
              onSetGreen={onSetGreen}
              onStop={onStop}
              onEmergency={onEmergency}
              onExtendTime={onExtendTime}
            />
          ))}
        </div>
      </div>

      <div className="vehicle-legend" aria-label="Vehicle dot legend">
        <span className="legend-title">VEHICLE KEY</span>
        <span className="legend-item"><i className="legend-dot legend-dot--standard" /> Cars, buses, trucks & motorcycles (size varies)</span>
        <span className="legend-item"><i className="legend-dot legend-dot--emergency" /> Ambulance & fire brigade</span>
      </div>
    </div>
  );
}
