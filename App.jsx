import { useCallback, useEffect, useMemo, useState } from 'react';
import Header from './components/Header.jsx';
import StatsRow from './components/StatsRow.jsx';
import RoadIntersection from './components/RoadIntersection.jsx';
import ActivityLog from './components/ActivityLog.jsx';
import {
  DIRECTIONS,
  DIRECTION_LABELS,
  INITIAL_LANES,
  MAX_GREEN_SECONDS,
  YELLOW_SECONDS,
  ALL_RED_SECONDS,
  EMERGENCY_GREEN_SECONDS,
  calculateGreenDuration,
} from './data/mockTrafficData.js';

export default function App() {
  const [lanes, setLanes] = useState(INITIAL_LANES);
  const [phase, setPhase] = useState({
    key: 'north',
    signal: 'green',
    seconds: INITIAL_LANES.north.greenDuration,
    allRedSeconds: 0,
  });
  const [mode, setMode] = useState('auto'); // 'auto' | 'manual'
  const [emergencyKey, setEmergencyKey] = useState(null); // direction currently holding emergency priority
  const [logs, setLogs] = useState([]);
  const [lastLogKey, setLastLogKey] = useState('');
  const [now, setNow] = useState(new Date());

  const addLog = useCallback((type, message) => {
    const key = `${type}|${message}`;
    // Deduplicate: skip if identical type+message was just logged
    if (key === lastLogKey) return;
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
    setLogs((prev) => [entry, ...prev].slice(0, 200));
    setLastLogKey(key);
  }, [lastLogKey]);

  // Live clock
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const greenDurations = useMemo(() => {
    const dur = {};
    DIRECTIONS.forEach((key) => {
      dur[key] = calculateGreenDuration(lanes[key].vehicleCount, lanes[key].congestion);
    });
    return dur;
  }, [lanes]);

  const waitTimes = useMemo(() => {
    const wt = {};
    const currentIdx = DIRECTIONS.indexOf(phase.key);
    DIRECTIONS.forEach((dir) => {
      if (dir === phase.key) { wt[dir] = 0; return; }
      let wait = 0;
      let idx = currentIdx;
      if (phase.signal === 'green') {
        wait += phase.seconds; wait += YELLOW_SECONDS; wait += ALL_RED_SECONDS; idx = (idx + 1) % 4;
      } else if (phase.signal === 'yellow') {
        wait += phase.seconds; wait += ALL_RED_SECONDS; idx = (idx + 1) % 4;
      } else if (phase.allRedSeconds > 0) {
        wait += phase.allRedSeconds; idx = (idx + 1) % 4;
      }
      while (idx !== DIRECTIONS.indexOf(dir)) {
        wait += greenDurations[DIRECTIONS[idx]];
        wait += YELLOW_SECONDS; wait += ALL_RED_SECONDS; idx = (idx + 1) % 4;
      }
      wait += Math.floor(lanes[dir].vehicleCount * 0.3);
      wt[dir] = wait;
    });
    return wt;
  }, [phase, lanes, greenDurations]);

  // Automatic signal rotation: Green -> Yellow -> Red -> all-red -> next Green.
  // Safety invariant: only the phase key can be Green or Yellow; all others are Red.
  useEffect(() => {
    const timer = setInterval(() => {
      if (mode !== 'auto') return;

      setLanes((prev) => {
        const next = { ...prev };
        DIRECTIONS.forEach((key) => {
          if (Math.random() < 0.3) {
            next[key] = {
              ...next[key],
              vehicleCount: Math.max(0, next[key].vehicleCount + (Math.random() < 0.5 ? -1 : 1)),
              congestion: Math.min(100, Math.max(0, next[key].congestion + (Math.random() < 0.5 ? -2 : 2))),
            };
          }
        });
        return next;
      });

      setPhase((prev) => {
        const label = DIRECTION_LABELS[prev.key];

        if (prev.signal === 'green') {
          if (prev.seconds > 0) return { ...prev, seconds: prev.seconds - 1 };
          addLog('transition', `${label} — Green phase → Yellow (clearing)`);
          return {
            key: prev.key,
            signal: 'yellow',
            seconds: YELLOW_SECONDS,
            allRedSeconds: 0,
          };
        }

        if (prev.signal === 'yellow') {
          if (prev.seconds > 0) return { ...prev, seconds: prev.seconds - 1 };
          addLog('transition', `${label} — Yellow → Red (all-red clearance)`);
          return {
            key: prev.key,
            signal: 'red',
            seconds: 0,
            allRedSeconds: ALL_RED_SECONDS,
          };
        }

        if (prev.allRedSeconds > 0) {
          return { ...prev, allRedSeconds: prev.allRedSeconds - 1 };
        }

        const nextKey = DIRECTIONS[(DIRECTIONS.indexOf(prev.key) + 1) % DIRECTIONS.length];
        addLog('transition', `${DIRECTION_LABELS[nextKey]} — Red → Green (signal active)`);
        return {
          key: nextKey,
          signal: 'green',
          seconds: greenDurations[nextKey],
          allRedSeconds: 0,
        };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [mode, addLog, greenDurations]);

  // Manual override: setting one lane Green immediately puts all others on Red.
  const setManualGreen = useCallback(
    (key) => {
      setMode('manual');
      setEmergencyKey(null);
      addLog('override', `${DIRECTION_LABELS[key]} — Manual override: signal set to Green`);
      setPhase({
        key,
        signal: 'green',
        seconds: greenDurations[key],
        allRedSeconds: 0,
      });
    },
    [addLog, greenDurations]
  );

  // Stop: set that lane to red, clear its emergency state if active, log it.
  const handleStop = useCallback(
    (key) => {
      setMode('manual');
      setLanes((prev) => {
        const next = { ...prev };
        next[key].signal = 'red';
        next[key].countdown = 0;
        next[key].emergency = false;
        return next;
      });
      if (emergencyKey === key) {
        setEmergencyKey(null);
        addLog('emergency', `${DIRECTION_LABELS[key]} — Emergency cleared by Stop`);
      }
      addLog('stop', `${DIRECTION_LABELS[key]} — Manual stop applied (signal set to Red)`);
      if (phase.key === key && (phase.signal === 'green' || phase.signal === 'yellow')) {
        const nextKey = DIRECTIONS[(DIRECTIONS.indexOf(key) + 1) % DIRECTIONS.length];
        addLog('transition', `${DIRECTION_LABELS[nextKey]} — Red → Green (after manual stop)`);
        setPhase({
          key: nextKey,
          signal: 'green',
          seconds: greenDurations[nextKey],
          allRedSeconds: 0,
        });
      }
    },
    [emergencyKey, phase, greenDurations, addLog]
  );

  // Extend green time by +10s on the active lane.
  const handleExtendTime = useCallback(
    (key, addSeconds) => {
      setMode('manual');
      setPhase((prev) => {
        if (prev.key !== key || prev.signal !== 'green') return prev;
        const newSeconds = Math.min(MAX_GREEN_SECONDS, prev.seconds + addSeconds);
        addLog('override', `${DIRECTION_LABELS[key]} — Green phase extended by +${addSeconds}s (high traffic volume)`);
        return { ...prev, seconds: newSeconds };
      });
    },
    [addLog]
  );

  // Emergency priority: forces the chosen lane Green, all others Red, until cleared.
  // Clearing emergency automatically returns the system to Automatic mode.
  const toggleEmergency = useCallback(
    (key) => {
      if (emergencyKey === key) {
        // Clear emergency → return to Auto mode
        setLanes((prev) => {
          const next = { ...prev };
          next[key].emergency = false;
          next[key].signal = 'red';
          next[key].countdown = 0;
          return next;
        });
        setEmergencyKey(null);
        setMode('auto');
        addLog('mode', 'SYSTEM — Switched to Auto signal control');
        addLog('emergency', `${DIRECTION_LABELS[key]} — Emergency priority cleared; resuming Auto mode`);
        const nextKey = DIRECTIONS[(DIRECTIONS.indexOf(key) + 1) % DIRECTIONS.length];
        addLog('transition', `${DIRECTION_LABELS[nextKey]} — Red → Green (rotation resumed)`);
        setPhase({
          key: nextKey,
          signal: 'green',
          seconds: greenDurations[nextKey],
          allRedSeconds: 0,
        });
        return;
      }

      setLanes((prev) => {
        const next = { ...prev };
        DIRECTIONS.forEach((k) => {
          next[k].emergency = k === key;
        });
        return next;
      });
      setEmergencyKey(key);
      setMode('manual');
      addLog('mode', 'SYSTEM — Switched to Manual signal control');
      addLog('emergency', `${DIRECTION_LABELS[key]} — Emergency priority activated; conflicting lanes set to Red`);
      setPhase({
        key,
        signal: 'green',
        seconds: EMERGENCY_GREEN_SECONDS,
        allRedSeconds: 0,
      });
    },
    [emergencyKey, greenDurations, addLog]
  );

  const totalVehicles = DIRECTIONS.reduce((sum, key) => sum + lanes[key].vehicleCount, 0);
  const avgCongestion = Math.round(
    DIRECTIONS.reduce((sum, key) => sum + lanes[key].congestion, 0) / DIRECTIONS.length
  );

  let activeLane = '—';
  if (phase.signal === 'green') activeLane = DIRECTION_LABELS[phase.key];
  else if (phase.signal === 'yellow') activeLane = `${DIRECTION_LABELS[phase.key]} (clearing)`;

  const emergencyActive = emergencyKey !== null;
  const emergencyStatus = emergencyActive
    ? { label: `EMERGENCY — ${DIRECTION_LABELS[emergencyKey]}`, critical: true }
    : { label: 'None', critical: false };

  return (
    <div className="app">
      <Header
        mode={mode}
        onSwitchToAuto={() => {
          setMode('auto');
          addLog('mode', 'SYSTEM — Switched to Auto signal control');
        }}
        onSwitchToManual={() => {
          setMode('manual');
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
              phase={phase}
              greenDurations={greenDurations}
              waitTimes={waitTimes}
              onSetGreen={setManualGreen}
              onStop={handleStop}
              onEmergency={toggleEmergency}
              onExtendTime={handleExtendTime}
            />
          </section>
          <ActivityLog entries={logs} />
        </div>
      </div>
    </div>
  );
}
