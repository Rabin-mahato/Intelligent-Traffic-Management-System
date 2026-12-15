export const DIRECTIONS = ['north', 'east', 'south', 'west'];

export const DIRECTION_LABELS = {
  north: 'NORTH',
  east: 'EAST',
  south: 'SOUTH',
  west: 'WEST',
};

// Timing constants
export const BASE_GREEN_SECONDS = 15;
export const MAX_GREEN_SECONDS = 60;
export const YELLOW_SECONDS = 4;
export const ALL_RED_SECONDS = 1;
export const EMERGENCY_GREEN_SECONDS = 30;

// Calculate dynamic green time from vehicle count and congestion intensity.
// Low traffic ≈ 15s, heavy traffic/high congestion scales up to 60s cap.
export function calculateGreenDuration(vehicleCount, congestion) {
  const vehicleBonus = Math.floor(vehicleCount * 0.5);   // +0.5s per vehicle
  const congestionBonus = Math.floor(congestion * 0.3);   // +0.3s per % congestion
  return Math.min(MAX_GREEN_SECONDS, Math.max(BASE_GREEN_SECONDS, 15 + vehicleBonus + congestionBonus));
}

// Format seconds into a human-readable wait time string.
export function formatWaitTime(seconds) {
  if (seconds === 0) return '0s';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

// Initial sample state for the four lanes of Junction 04.
// Only one direction may be Green or Yellow at any time; the rest are Red.
export const INITIAL_LANES = {
  north: { vehicleCount: 24, congestion: 35, signal: 'green', countdown: 37, emergency: false, waitTime: 0, greenDuration: 37 },
  east:  { vehicleCount: 12, congestion: 20, signal: 'red',   countdown: 0,  emergency: false, waitTime: 0, greenDuration: 0 },
  south: { vehicleCount: 18, congestion: 25, signal: 'red',   countdown: 0,  emergency: false, waitTime: 0, greenDuration: 0 },
  west:  { vehicleCount: 8,  congestion: 15, signal: 'red',   countdown: 0,  emergency: false, waitTime: 0, greenDuration: 0 },
};
