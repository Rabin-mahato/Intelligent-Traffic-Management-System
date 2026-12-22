import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import StatsRow from './components/StatsRow.jsx';
import RoadIntersection from './components/RoadIntersection.jsx';
import ActivityLog from './components/ActivityLog.jsx';
import { DIRECTIONS, DIRECTION_LABELS } from './data/mockTrafficData.js';
import {
  calculateWaitTimes,
  createInitialSimulationState,
  densityForCount,
  trafficSimulationReducer,
} from './simulation/trafficSimulation.js';

export default function App() {
  const [simulation, dispatch] = useReducer(
    trafficSimulationReducer,
    undefined,
    createInitialSimulationState
  );
  const [logs, setLogs] = useState([]);
  const lastSimulationRef = useRef(null);

  const addLog = useCallback((type, message) => {
    const entry = {
      id: Date.now() + Math.random(),
      time: new Date().toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      type,
      message,
    };
    setLogs((previous) => {
      const last = previous[0];
      if (last && last.type === type && last.message === message) return previous;
      return [entry, ...previous].slice(0, 200);
    });
  }, []);

  useEffect(() => {
    const timer = setInterval(() => dispatch({ type: 'TICK', dt: 0.05 }), 50);
    return () => clearInterval(timer);
  }, []);

  const activeEmergency = simulation.activeEmergencyId === null
    ? null
    : DIRECTIONS.flatMap((direction) => simulation.vehicles[direction]).find(
        (vehicle) => vehicle.id === simulation.activeEmergencyId
      ) || null;
  const queueKey = simulation.emergencyQueue.map((request) => request.id).join(',');

  useEffect(() => {
    const previous = lastSimulationRef.current;
    if (previous) {
      if (previous.phaseKey !== simulation.phase.key || previous.signal !== simulation.phase.signal) {
        const label = DIRECTION_LABELS[simulation.phase.key];
        addLog(
          'transition',
          `${label} — Signal changed to ${simulation.phase.signal.toUpperCase()}`
        );
      }
      if (previous.queueKey !== queueKey && simulation.emergencyQueue.length > 0) {
        const request = simulation.emergencyQueue[simulation.emergencyQueue.length - 1];
        addLog(
          'emergency',
          `${DIRECTION_LABELS[request.direction]} — ${request.direction === activeEmergency?.direction ? 'Emergency priority active' : 'Emergency vehicle approaching'}`
        );
      }
      if (previous.activeEmergencyId !== simulation.activeEmergencyId) {
        if (activeEmergency) {
          addLog(
            'emergency',
            `${DIRECTION_LABELS[activeEmergency.direction]} — ${activeEmergency.type === 'firebrigade' ? 'Fire brigade' : 'Ambulance'} priority active`
          );
        } else if (previous.activeEmergencyId !== null) {
          addLog('emergency', 'SYSTEM — Emergency vehicle cleared the intersection; resuming Auto mode');
        }
      }
    }

    lastSimulationRef.current = {
      phaseKey: simulation.phase.key,
      signal: simulation.phase.signal,
      queueKey,
      activeEmergencyId: simulation.activeEmergencyId,
    };
  }, [
    activeEmergency,
    addLog,
    queueKey,
    simulation.activeEmergencyId,
    simulation.emergencyQueue,
    simulation.phase.key,
    simulation.phase.signal,
  ]);

  const lanes = useMemo(() => {
    const activeDirection = activeEmergency?.direction || null;
    return Object.fromEntries(
      DIRECTIONS.map((direction) => {
        const vehicles = simulation.vehicles[direction];
        const vehicleCount = vehicles.length;
        const emergencyQueued = vehicles.some(
          (vehicle) =>
            (vehicle.type === 'ambulance' || vehicle.type === 'firebrigade') &&
            vehicle.id !== simulation.activeEmergencyId
        );
        return [
          direction,
          {
            vehicles,
            vehicleCount,
            congestion: densityForCount(vehicleCount),
            emergency: activeDirection === direction,
            emergencyQueued,
          },
        ];
      })
    );
  }, [activeEmergency, simulation.activeEmergencyId, simulation.emergencyQueue, simulation.vehicles]);

  const counts = useMemo(
    () => Object.fromEntries(DIRECTIONS.map((direction) => [direction, lanes[direction].vehicleCount])),
    [lanes]
  );
  const waitTimes = useMemo(
    () => calculateWaitTimes(simulation.phase, counts, simulation.emergencyQueue),
    [counts, simulation.emergencyQueue, simulation.phase]
  );

  const totalVehicles = DIRECTIONS.reduce((sum, direction) => sum + lanes[direction].vehicleCount, 0);
  const avgCongestion = Math.round(
    DIRECTIONS.reduce((sum, direction) => sum + lanes[direction].congestion, 0) / DIRECTIONS.length
  );
  const activeLane = simulation.phase.signal === 'green'
    ? DIRECTION_LABELS[simulation.phase.key]
    : simulation.phase.signal === 'yellow'
      ? `${DIRECTION_LABELS[simulation.phase.key]} (clearing)`
      : '—';

  let emergencyStatus = { label: 'None', critical: false };
  if (activeEmergency) {
    emergencyStatus = {
      label: `PRIORITY — ${DIRECTION_LABELS[activeEmergency.direction]}`,
      critical: true,
    };
  } else if (simulation.emergencyQueue.length > 0) {
    emergencyStatus = {
      label: `APPROACHING — ${DIRECTION_LABELS[simulation.emergencyQueue[0].direction]}`,
      critical: true,
    };
  }

  const setManualGreen = useCallback((direction) => {
    if (simulation.activeEmergencyId !== null) return;
    dispatch({ type: 'SET_GREEN', direction });
    addLog('override', `${DIRECTION_LABELS[direction]} — Manual signal change requested`);
  }, [addLog, simulation.activeEmergencyId]);

  const handleStop = useCallback((direction) => {
    if (simulation.activeEmergencyId !== null) return;
    dispatch({ type: 'STOP', direction });
    addLog('stop', `${DIRECTION_LABELS[direction]} — Manual stop requested`);
  }, [addLog, simulation.activeEmergencyId]);

  const handleExtendTime = useCallback((direction, seconds) => {
    dispatch({ type: 'EXTEND', direction, seconds });
    addLog('override', `${DIRECTION_LABELS[direction]} — Green phase extended by +${seconds}s`);
  }, [addLog]);

  const handleEmergency = useCallback((direction) => {
    const hasEmergencyVehicle = simulation.vehicles[direction].some(
      (vehicle) => vehicle.type === 'ambulance' || vehicle.type === 'firebrigade'
    );
    if (hasEmergencyVehicle) {
      dispatch({ type: 'CANCEL_EMERGENCY', direction });
      addLog('emergency', `${DIRECTION_LABELS[direction]} — Emergency cancellation requested`);
      return;
    }
    dispatch({ type: 'REQUEST_EMERGENCY', direction });
    addLog('emergency', `${DIRECTION_LABELS[direction]} — Emergency vehicle dispatched`);
  }, [addLog, simulation.vehicles]);

  return (
    <div className="app">
      <Header
        mode={simulation.mode}
        onSwitchToAuto={() => {
          dispatch({ type: 'SWITCH_AUTO' });
          addLog('mode', 'SYSTEM — Switched to Auto signal control');
        }}
        onSwitchToManual={() => {
          dispatch({ type: 'SWITCH_MANUAL' });
          addLog('mode', 'SYSTEM — Switched to Manual signal control');
        }}
      />

      <div className="container">
        <StatsRow
          totalVehicles={totalVehicles}
          avgCongestion={avgCongestion}
          activeLane={activeLane}
          emergencyStatus={emergencyStatus}
        />

        <div className="dashboard-grid">
          <section className="diagram-panel" aria-label="Intersection diagram">
            <RoadIntersection
              lanes={lanes}
              phase={simulation.phase}
              vehicles={simulation.vehicles}
              emergencyActive={Boolean(activeEmergency)}
              waitTimes={waitTimes}
              onSetGreen={setManualGreen}
              onStop={handleStop}
              onEmergency={handleEmergency}
              onExtendTime={handleExtendTime}
            />
          </section>
          <ActivityLog entries={logs} />
        </div>
      </div>
    </div>
  );
}
