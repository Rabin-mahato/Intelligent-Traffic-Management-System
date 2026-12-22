import {
  DIRECTIONS,
  MAX_GREEN_SECONDS,
  YELLOW_SECONDS,
  ALL_RED_SECONDS,
  EMERGENCY_GREEN_SECONDS,
  calculateGreenDuration,
} from '../data/mockTrafficData.js';

export const VEHICLE_GAP = 36;
export const MAX_VEHICLES_PER_DIRECTION = 24;

const ROAD_PATHS = {
  north: { startX: 425, startY: -40, dx: 0, dy: 1, stopProgress: 224, exitProgress: 800 },
  east: { startX: 1040, startY: 285, dx: -1, dy: 0, stopProgress: 372, exitProgress: 1080 },
  south: { startX: 575, startY: 760, dx: 0, dy: -1, stopProgress: 224, exitProgress: 800 },
  west: { startX: -40, startY: 435, dx: 1, dy: 0, stopProgress: 372, exitProgress: 1080 },
};

const VEHICLE_RADII = {
  car: 4.2,
  motorcycle: 3.2,
  bus: 5.8,
  truck: 5.3,
  ambulance: 5.4,
  firebrigade: 5.8,
};

const INITIAL_TYPES = {
  north: ['car', 'motorcycle', 'car', 'bus', 'car'],
  east: ['truck', 'car', 'motorcycle', 'car', 'car'],
  south: ['car', 'bus', 'car', 'motorcycle', 'car'],
  west: ['motorcycle', 'car', 'truck', 'car', 'car'],
};

const SPAWN_OFFSETS = { north: 2.2, east: 4.6, south: 1.1, west: 3.4 };
const EMERGENCY_APPROACH_DISTANCE = 145;
const MAX_SPEED = 44;
const ACCELERATION = 30;
const BRAKING = 38;
const SAFE_GAP = VEHICLE_GAP;

function createVehicle(id, direction, type, progress) {
  return { id, direction, type, progress, speed: 0 };
}

function getVehicle(state, vehicleId) {
  for (const direction of DIRECTIONS) {
    const vehicle = state.vehicles[direction].find((item) => item.id === vehicleId);
    if (vehicle) return vehicle;
  }
  return null;
}

function nextRandom(seed) {
  let value = seed || 0x6d2b79f5;
  value ^= value << 13;
  value ^= value >>> 17;
  value ^= value << 5;
  value >>>= 0;
  return { seed: value, value: value / 0x100000000 };
}

function randomVehicleType(state) {
  let random = nextRandom(state.randomSeed);
  state.randomSeed = random.seed;
  if (random.value < 0.015) {
    random = nextRandom(state.randomSeed);
    state.randomSeed = random.seed;
    return random.value < 0.5 ? 'ambulance' : 'firebrigade';
  }

  const types = ['car', 'car', 'car', 'car', 'motorcycle', 'car', 'bus', 'truck', 'motorcycle'];
  random = nextRandom(state.randomSeed);
  state.randomSeed = random.seed;
  return types[Math.floor(random.value * types.length)];
}

function spawnVehicle(state, direction, type) {
  const lane = state.vehicles[direction];
  const tailProgress = lane.reduce(
    (minimum, vehicle) => Math.min(minimum, vehicle.progress),
    0
  );
  const vehicle = createVehicle(
    state.nextVehicleId,
    direction,
    type || randomVehicleType(state),
    tailProgress - SAFE_GAP
  );

  state.nextVehicleId += 1;
  state.vehicles[direction] = [...lane, vehicle];
  return vehicle;
}

function createInitialState() {
  let nextVehicleId = 1;
  const vehicles = {};
  DIRECTIONS.forEach((direction) => {
    const path = ROAD_PATHS[direction];
    vehicles[direction] = INITIAL_TYPES[direction].map((type, index) =>
      createVehicle(
        nextVehicleId++,
        direction,
        type,
        path.stopProgress - 24 - index * SAFE_GAP
      )
    );
  });

  const initialCount = vehicles.north.length;
  const initialDensity = densityForCount(initialCount);
  return {
    vehicles,
    phase: {
      key: 'north',
      signal: 'green',
      seconds: calculateGreenDuration(initialCount, initialDensity),
      allRedSeconds: 0,
    },
    mode: 'auto',
    activeEmergencyId: null,
    emergencyQueue: [],
    manualTarget: null,
    phaseClock: 0,
    spawnTimers: { ...SPAWN_OFFSETS },
    randomSeed: 0x45d9f3b,
    nextVehicleId,
  };
}

export function densityForCount(count) {
  return Math.min(100, Math.round((count / 14) * 100));
}

export function vehiclePosition(direction, progress) {
  const path = ROAD_PATHS[direction];
  return {
    x: path.startX + path.dx * progress,
    y: path.startY + path.dy * progress,
  };
}

export function vehicleRadius(type) {
  return VEHICLE_RADII[type] || VEHICLE_RADII.car;
}

function makeGreenPhase(direction, state, emergency = false) {
  const count = state.vehicles[direction].length;
  return {
    key: direction,
    signal: 'green',
    seconds: emergency
      ? EMERGENCY_GREEN_SECONDS
      : calculateGreenDuration(count, densityForCount(count)),
    allRedSeconds: 0,
  };
}

function activateEmergency(state, request) {
  return {
    ...state,
    phase: makeGreenPhase(request.direction, state, true),
    activeEmergencyId: request.id,
    mode: 'auto',
    manualTarget: null,
    phaseClock: 0,
  };
}

function advanceOneSecond(state) {
  const { phase } = state;
  if (phase.signal === 'green') {
    if (state.activeEmergencyId !== null) {
      return phase.seconds > 0
        ? { ...state, phase: { ...phase, seconds: phase.seconds - 1 } }
        : state;
    }

    if (phase.seconds > 0) {
      return { ...state, phase: { ...phase, seconds: phase.seconds - 1 } };
    }
    return {
      ...state,
      phase: { key: phase.key, signal: 'yellow', seconds: YELLOW_SECONDS, allRedSeconds: 0 },
    };
  }

  if (phase.signal === 'yellow') {
    if (phase.seconds > 0) {
      return { ...state, phase: { ...phase, seconds: phase.seconds - 1 } };
    }
    return {
      ...state,
      phase: { key: phase.key, signal: 'red', seconds: 0, allRedSeconds: ALL_RED_SECONDS },
    };
  }

  if (phase.allRedSeconds > 0) {
    return {
      ...state,
      phase: { ...phase, allRedSeconds: phase.allRedSeconds - 1 },
    };
  }

  const emergencyRequest = state.emergencyQueue[0];
  if (emergencyRequest) return activateEmergency(state, emergencyRequest);
  if (state.manualTarget) {
    return {
      ...state,
      phase: makeGreenPhase(state.manualTarget, state),
      manualTarget: null,
    };
  }
  if (state.mode !== 'auto') return state;

  const nextDirection = DIRECTIONS[(DIRECTIONS.indexOf(phase.key) + 1) % DIRECTIONS.length];
  return { ...state, phase: makeGreenPhase(nextDirection, state) };
}

function moveToward(current, target, amount) {
  if (current < target) return Math.min(target, current + amount);
  return Math.max(target, current - amount);
}

function advanceVehicles(state, dt) {
  const vehicles = {};
  for (const direction of DIRECTIONS) {
    const path = ROAD_PATHS[direction];
    const canEnterIntersection =
      state.phase.key === direction &&
      state.phase.signal === 'green' &&
      state.phase.allRedSeconds === 0;
    const ordered = [...state.vehicles[direction]].sort((a, b) => b.progress - a.progress);
    const moved = [];
    let leader = null;

    for (const vehicle of ordered) {
      const alreadyClearing = vehicle.progress > path.stopProgress;
      const mayProceed = canEnterIntersection || alreadyClearing;
      const distanceToStop = Math.max(0, path.stopProgress - vehicle.progress);
      const targetSpeed = mayProceed
        ? MAX_SPEED
        : Math.min(MAX_SPEED, Math.sqrt(2 * BRAKING * distanceToStop));
      const acceleration = targetSpeed < vehicle.speed ? BRAKING : ACCELERATION;
      let speed = moveToward(vehicle.speed, targetSpeed, acceleration * dt);
      let progress = vehicle.progress + ((vehicle.speed + speed) / 2) * dt;
      if (!mayProceed) progress = Math.min(progress, path.stopProgress);

      if (leader) {
        const maximumProgress = leader.progress - SAFE_GAP;
        if (progress > maximumProgress) {
          progress = maximumProgress;
          speed = Math.min(speed, leader.speed);
        }
      }

      const nextVehicle = { ...vehicle, progress, speed };
      if (progress <= path.exitProgress) moved.push(nextVehicle);
      leader = nextVehicle;
    }
    vehicles[direction] = moved;
  }
  return vehicles;
}

function stepSimulation(previousState, dt) {
  const elapsed = Math.min(0.25, Math.max(0, dt));
  let state = {
    ...previousState,
    vehicles: { ...previousState.vehicles },
    spawnTimers: { ...previousState.spawnTimers },
  };

  for (const direction of DIRECTIONS) {
    let remaining = state.spawnTimers[direction] - elapsed;
    if (remaining <= 0) {
      if (state.vehicles[direction].length < MAX_VEHICLES_PER_DIRECTION) {
        spawnVehicle(state, direction);
      }
      const random = nextRandom(state.randomSeed);
      state.randomSeed = random.seed;
      remaining = 5.5 + random.value * 3;
    }
    state.spawnTimers[direction] = remaining;
  }

  const queuedIds = new Set(state.emergencyQueue.map((request) => request.id));
  const requests = [...state.emergencyQueue];
  for (const direction of DIRECTIONS) {
    const stopProgress = ROAD_PATHS[direction].stopProgress;
    for (const vehicle of state.vehicles[direction]) {
      const distanceToStop = stopProgress - vehicle.progress;
      if (
        (vehicle.type === 'ambulance' || vehicle.type === 'firebrigade') &&
        distanceToStop >= 0 &&
        distanceToStop <= EMERGENCY_APPROACH_DISTANCE &&
        !queuedIds.has(vehicle.id)
      ) {
        requests.push({ id: vehicle.id, direction });
        queuedIds.add(vehicle.id);
      }
    }
  }
  requests.sort((a, b) => a.id - b.id);
  state.emergencyQueue = requests;

  let preempted = false;
  if (state.activeEmergencyId === null && state.emergencyQueue.length > 0) {
    const request = state.emergencyQueue[0];
    if (state.phase.signal === 'green' && state.phase.key === request.direction) {
      state = { ...state, activeEmergencyId: request.id, mode: 'auto', manualTarget: null };
    } else if (state.phase.signal === 'green') {
      state = {
        ...state,
        phase: { key: state.phase.key, signal: 'yellow', seconds: YELLOW_SECONDS, allRedSeconds: 0 },
        phaseClock: 0,
      };
      preempted = true;
    } else if (state.phase.signal === 'red' && state.phase.allRedSeconds === 0) {
      state = activateEmergency(state, request);
      preempted = true;
    }
  }

  if (!preempted) {
    const shouldAdvance =
      state.mode === 'auto' ||
      state.manualTarget !== null ||
      state.activeEmergencyId !== null ||
      state.emergencyQueue.length > 0;
    if (shouldAdvance) {
      let phaseClock = state.phaseClock + elapsed;
      while (phaseClock >= 1) {
        phaseClock -= 1;
        const before = state;
        state = advanceOneSecond(state);
        if (state === before) break;
      }
      state = { ...state, phaseClock };
    }
  }

  state.vehicles = advanceVehicles(state, elapsed);
  const remainingIds = new Set(
    DIRECTIONS.flatMap((direction) => state.vehicles[direction].map((vehicle) => vehicle.id))
  );
  const completedEmergency =
    state.activeEmergencyId !== null && !remainingIds.has(state.activeEmergencyId);

  if (completedEmergency) {
    const nextEmergency = state.emergencyQueue.find(
      (request) => request.id !== state.activeEmergencyId && remainingIds.has(request.id)
    );
    const queue = state.emergencyQueue.filter((request) => remainingIds.has(request.id));
    if (nextEmergency && nextEmergency.direction === state.phase.key) {
      state = { ...state, emergencyQueue: queue, activeEmergencyId: nextEmergency.id, mode: 'auto' };
    } else {
      state = {
        ...state,
        emergencyQueue: queue,
        activeEmergencyId: null,
        mode: 'auto',
        phaseClock: 0,
        phase:
          state.phase.signal === 'green'
            ? { key: state.phase.key, signal: 'yellow', seconds: YELLOW_SECONDS, allRedSeconds: 0 }
            : state.phase,
      };
    }
  } else {
    state.emergencyQueue = state.emergencyQueue.filter((request) => remainingIds.has(request.id));
  }

  return state;
}

function requestEmergency(state, direction, type) {
  if (!DIRECTIONS.includes(direction)) return state;
  if (type && type !== 'ambulance' && type !== 'firebrigade') return state;
  const existing = state.vehicles[direction].some(
    (vehicle) => vehicle.type === 'ambulance' || vehicle.type === 'firebrigade'
  );
  if (existing) return state;

  const next = {
    ...state,
    vehicles: { ...state.vehicles },
  };
  const vehicle = spawnVehicle(next, direction, type || 'ambulance');
  return next;
}

export function trafficSimulationReducer(state, action) {
  switch (action.type) {
    case 'TICK':
      return stepSimulation(state, action.dt);
    case 'SET_GREEN': {
      if (state.activeEmergencyId !== null) return state;
      const direction = action.direction;
      if (!DIRECTIONS.includes(direction)) return state;
      const next = { ...state, mode: 'manual', manualTarget: direction };
      if (state.phase.signal === 'green' && state.phase.key === direction) {
        return { ...next, phase: makeGreenPhase(direction, state), manualTarget: null };
      }
      if (state.phase.signal === 'green') {
        return {
          ...next,
          phase: { key: state.phase.key, signal: 'yellow', seconds: YELLOW_SECONDS, allRedSeconds: 0 },
          phaseClock: 0,
        };
      }
      if (state.phase.signal === 'red' && state.phase.allRedSeconds === 0) {
        return {
          ...next,
          phase: { ...state.phase, allRedSeconds: ALL_RED_SECONDS },
          phaseClock: 0,
        };
      }
      return next;
    }
    case 'STOP': {
      const direction = action.direction;
      if (!DIRECTIONS.includes(direction) || state.activeEmergencyId !== null) return state;
      const nextDirection = DIRECTIONS[(DIRECTIONS.indexOf(direction) + 1) % DIRECTIONS.length];
      const next = { ...state, mode: 'manual' };
      if (state.phase.key !== direction || state.phase.signal === 'red') return next;
      next.manualTarget = nextDirection;
      if (state.phase.signal === 'green') {
        next.phase = { key: direction, signal: 'yellow', seconds: YELLOW_SECONDS, allRedSeconds: 0 };
        next.phaseClock = 0;
      }
      return next;
    }
    case 'EXTEND': {
      if (
        state.phase.key !== action.direction ||
        state.phase.signal !== 'green' ||
        state.activeEmergencyId !== null
      ) {
        return state;
      }
      return {
        ...state,
        mode: 'manual',
        phase: {
          ...state.phase,
          seconds: Math.min(MAX_GREEN_SECONDS, state.phase.seconds + action.seconds),
        },
      };
    }
    case 'SWITCH_AUTO':
      return { ...state, mode: 'auto', manualTarget: null };
    case 'SWITCH_MANUAL':
      return { ...state, mode: 'manual', manualTarget: null };
    case 'REQUEST_EMERGENCY':
      return requestEmergency(state, action.direction, action.vehicleType);
    case 'CANCEL_EMERGENCY': {
      if (!DIRECTIONS.includes(action.direction)) return state;
      const emergencyVehicles = state.vehicles[action.direction].filter(
        (vehicle) => vehicle.type === 'ambulance' || vehicle.type === 'firebrigade'
      );
      if (emergencyVehicles.some((vehicle) => vehicle.id === state.activeEmergencyId)) {
        const active = getVehicle(state, state.activeEmergencyId);
        if (active && active.progress > ROAD_PATHS[action.direction].stopProgress) return state;
      }

      const ids = new Set(emergencyVehicles.map((vehicle) => vehicle.id));
      const vehicles = { ...state.vehicles };
      vehicles[action.direction] = vehicles[action.direction].filter((vehicle) => !ids.has(vehicle.id));
      const emergencyQueue = state.emergencyQueue.filter((request) => !ids.has(request.id));
      const wasActive = ids.has(state.activeEmergencyId);
      return {
        ...state,
        vehicles,
        emergencyQueue,
        activeEmergencyId: wasActive ? null : state.activeEmergencyId,
        mode: wasActive ? 'auto' : state.mode,
        phaseClock: wasActive ? 0 : state.phaseClock,
        phase:
          wasActive && state.phase.signal === 'green'
            ? { key: state.phase.key, signal: 'yellow', seconds: YELLOW_SECONDS, allRedSeconds: 0 }
            : state.phase,
      };
    }
    default:
      return state;
  }
}

export function createInitialSimulationState() {
  return createInitialState();
}

export function calculateWaitTimes(phase, counts, emergencyQueue = []) {
  const waitTimes = {};
  const currentIndex = DIRECTIONS.indexOf(phase.key);
  const durations = {};
  DIRECTIONS.forEach((direction) => {
    const count = counts[direction];
    durations[direction] = calculateGreenDuration(count, densityForCount(count));
  });

  DIRECTIONS.forEach((direction) => {
    if (direction === phase.key && phase.signal !== 'red') {
      waitTimes[direction] = 0;
      return;
    }
    let wait = phase.seconds;
    let index = currentIndex;
    if (phase.signal === 'green') wait += YELLOW_SECONDS + ALL_RED_SECONDS;
    else if (phase.signal === 'yellow') wait += ALL_RED_SECONDS;
    else if (phase.allRedSeconds > 0) wait = phase.allRedSeconds;

    index = (index + 1) % DIRECTIONS.length;
    while (DIRECTIONS[index] !== direction) {
      const queuedEmergency = emergencyQueue.find((request) => request.direction === DIRECTIONS[index]);
      wait += queuedEmergency ? 0 : durations[DIRECTIONS[index]];
      wait += YELLOW_SECONDS + ALL_RED_SECONDS;
      index = (index + 1) % DIRECTIONS.length;
    }
    waitTimes[direction] = wait + Math.floor(counts[direction] * 0.3);
  });
  return waitTimes;
}

export function getRoadStopProgress(direction) {
  return ROAD_PATHS[direction].stopProgress;
}
