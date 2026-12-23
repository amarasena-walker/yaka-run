import { RaceDistance } from '../types/game';

export const TRACK_STRAIGHT_LEN = 84.39;
export const TRACK_HALF_STRAIGHT = TRACK_STRAIGHT_LEN / 2; // 42.195
export const TRACK_INNER_RADIUS = 36.5;
export const TRACK_LANE_COUNT = 8;
export const TRACK_LANE_WIDTH = 1.22;
export const FINISH_LINE_X = TRACK_HALF_STRAIGHT; // +42.195

export interface TrackPose {
  x: number;
  z: number;
  yaw: number; // radians: rotation.y so local +Z or +X faces forward
}

/**
 * Returns lane center radius from stadium center (0,0) for 1-based lane (1..8).
 */
export function getLaneRadius(lane: number): number {
  return TRACK_INNER_RADIUS + (lane - 0.5) * TRACK_LANE_WIDTH;
}

/**
 * Returns the world (x, z, yaw) for an athlete at `progressMeters` (0..raceDistance, or >raceDistance during run-out)
 * in `lane` (1..8) for a given `raceDistance` (60 | 100 | 200).
 * Athlete local forward is +Z (Three.js default character facing +Z), so yaw = Math.atan2(dx, dz).
 */
export function getTrackPose(
  progressMeters: number,
  raceDistance: RaceDistance,
  lane: number
): TrackPose {
  const r = getLaneRadius(lane);

  if (raceDistance === 60 || raceDistance === 100) {
    const startX = FINISH_LINE_X - raceDistance;
    const x = startX + progressMeters;
    const z = r;
    // Running toward +X: dx = +1, dz = 0 -> yaw = PI/2
    return { x, z, yaw: Math.PI / 2 };
  }

  // 200m race: runs along west curve into the 84.39m home straight ending at FINISH_LINE_X
  const remainingToFinish = raceDistance - progressMeters;

  if (remainingToFinish <= TRACK_STRAIGHT_LEN) {
    // On the home straight (or past finish line)
    const x = FINISH_LINE_X - remainingToFinish;
    const z = r;
    return { x, z, yaw: Math.PI / 2 };
  }

  // On the west semicircular curve (centered at (-TRACK_HALF_STRAIGHT, 0))
  const arcDistFromStraightEntry = remainingToFinish - TRACK_STRAIGHT_LEN;
  // Angle theta = PI/2 at bottom tangent (x = -42.195, z = +r), sweeping clockwise through PI (west apex) toward 3PI/2 (top)
  // Wait: in Three.js (+X right, +Z down/home straight):
  // Let angle phi = 0 at (-HALF_STRAIGHT, +r) [home straight entry], increasing toward west apex (-HALF_STRAIGHT - r, 0) at phi = PI/2,
  // and top tangent (-HALF_STRAIGHT, -r) at phi = PI.
  const phi = arcDistFromStraightEntry / r;
  const cx = -TRACK_HALF_STRAIGHT;
  const x = cx - r * Math.sin(phi);
  const z = r * Math.cos(phi);

  // Tangent direction as phi decreases (moving toward straight entry):
  // d/d(-phi) (cx - r sin(phi), r cos(phi)) = (r cos(phi), r sin(phi))
  const dx = Math.cos(phi);
  const dz = Math.sin(phi);
  const yaw = Math.atan2(dx, dz);

  return { x, z, yaw };
}
