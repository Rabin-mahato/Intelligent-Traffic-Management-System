import TrafficLight from './TrafficLight.jsx';
import RoadSignal from './RoadSignal.jsx';
import { DIRECTIONS, DIRECTION_LABELS } from '../data/mockTrafficData.js';

// Compact four-way road layout with curved corners, green curb strips,
// white dashed lane dividers, zebra crosswalks, junction signal heads beside
// each crossing, and floating directional control cards.
const CARD_WIDTH = 105;
const CARD_HEIGHT_APPROX = 190;

const CARD_POS = {
  north: { left: '620px', top: '10px' },
  east:  { right: '10px', top: '310px' },
  south: { left: '350px', bottom: '10px' },
  west:  { left: '10px', top: '310px' },
};

// Junction signal heads positioned beside each zebra crossing at the intersection edge.
// LEFT side from the approaching vehicle's perspective:
//   North (driving south): driver's left = East side → right edge of vertical road
//   South (driving north): driver's left = West side → left edge of vertical road
//   East (driving west):  driver's left = South side → below horizontal road
//   West (driving east):  driver's left = North side → above horizontal road
const ROAD_SIGNAL_POS = {
  north: { left: '565px', top: '240px' },   // right of vertical road, just above North crosswalk
  south: { left: '395px', top: '425px' },   // left of vertical road, just below South crosswalk
  west:  { left: '390px', top: '255px' },   // left of West crosswalk, just above horizontal road
  east:  { left: '575px', top: '415px' },   // right of East crosswalk, just below horizontal road
};

export default function RoadIntersection({
  lanes,
  phase,
  greenDurations,
  waitTimes,
  onSetGreen,
  onStop,
  onEmergency,
  onExtendTime,
}) {
  const activeKey = phase.key;
  const activeSignal = phase.signal;
  const activeSeconds = phase.seconds;
  const allRed = phase.allRedSeconds > 0;

  const lights = DIRECTIONS.map((dir) => {
    const lane = lanes[dir];
    const isActive = activeKey === dir && !allRed && activeSignal !== 'red';
    return {
      dir,
      label: DIRECTION_LABELS[dir],
      signal: isActive ? activeSignal : 'red',
      countdown: isActive ? activeSeconds : 0,
      vehicleCount: lane.vehicleCount,
      congestion: lane.congestion,
      emergency: lane.emergency,
      waitTime: waitTimes[dir] || 0,
      greenDuration: greenDurations[dir] || 0,
    };
  });

  return (
    <div className="intersection-wrap">
      <div className="terrain" aria-hidden="true" />

      {/* Asphalt road bands */}
      <div className="road road-h" aria-hidden="true" />
      <div className="road road-v" aria-hidden="true" />

      {/* Intersection center block with curved corners */}
      <div className="intersection-center" aria-hidden="true" />
      {/* Curved corner blocks at each inner corner of the center block */}
      <div className="corner corner-nw" aria-hidden="true" />
      <div className="corner corner-ne" aria-hidden="true" />
      <div className="corner corner-sw" aria-hidden="true" />
      <div className="corner corner-se" aria-hidden="true" />

      {/* Solid edge/curb lines */}
      <div className="edge-line edge-h top" aria-hidden="true" />
      <div className="edge-line edge-h bottom" aria-hidden="true" />
      <div className="edge-line edge-v left" aria-hidden="true" />
      <div className="edge-line edge-v right" aria-hidden="true" />

      {/* Double-yellow center lines (horizontal road - left and right arms only) */}
      <div className="dy-h dy-h-left" aria-hidden="true" />
      <div className="dy-h dy-h-right" aria-hidden="true" />

      {/* Double-yellow center lines (vertical road - top and bottom arms only) */}
      <div className="dy-v dy-v-top" aria-hidden="true" />
      <div className="dy-v dy-v-bottom" aria-hidden="true" />

      {/* Dashed white lane dividers (horizontal road) */}
      <div className="dw-h dw-h-left" aria-hidden="true" />
      <div className="dw-h dw-h-right" aria-hidden="true" />

      {/* Dashed white lane dividers (vertical road) */}
      <div className="dw-v dw-v-top" aria-hidden="true" />
      <div className="dw-v dw-v-bottom" aria-hidden="true" />

      {/* Zebra crosswalks across all four approaches */}
      <div className="crosswalk crosswalk-n" aria-hidden="true" />
      <div className="crosswalk crosswalk-s" aria-hidden="true" />
      <div className="crosswalk crosswalk-w" aria-hidden="true" />
      <div className="crosswalk crosswalk-e" aria-hidden="true" />

      {/* Directional labels at road edges */}
      <div className="road-label label-n" aria-hidden="true">NORTH</div>
      <div className="road-label label-s" aria-hidden="true">SOUTH</div>
      <div className="road-label label-w" aria-hidden="true">WEST</div>
      <div className="road-label label-e" aria-hidden="true">EAST</div>

      {/* Junction signal heads beside each zebra crossing */}
      {DIRECTIONS.map((dir) => (
        <RoadSignal
          key={dir}
          direction={dir}
          signal={lights.find((l) => l.dir === dir)?.signal || 'red'}
          style={ROAD_SIGNAL_POS[dir]}
          onClick={() => onSetGreen(dir)}
        />
      ))}

      {/* Directional control cards placed beside each road arm */}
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
          waitTime={light.waitTime}
          greenDuration={light.greenDuration}
          onSetGreen={onSetGreen}
          onStop={onStop}
          onEmergency={onEmergency}
          onExtendTime={onExtendTime}
          style={CARD_POS[light.dir]}
        />
      ))}
    </div>
  );
}
