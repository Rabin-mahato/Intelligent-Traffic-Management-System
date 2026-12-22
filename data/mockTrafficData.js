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
