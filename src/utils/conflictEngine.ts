import { TrainPath, Stop } from '../../types';

/**
 * Represents a detected conflict between two trains.
 */
export interface Conflict {
  train1: string; // Train Number/ID
  train2: string; // Train Number/ID
  type: 'crossing' | 'overtake';
  location: { x: number; y: number }; // Normalized coordinates (0-1 range relative to chart) or raw km/time if preferred
  time: Date;
  severity: 'warning' | 'critical'; // Critical if priority rules violated
}

/**
 * Helper: Calculate intersection point of two line segments (p1-p2 and p3-p4).
 * Returns null if no intersection within segments.
 */
function findIntersection(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  p4: { x: number; y: number }
): { x: number; y: number } | null {
  const det = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
  if (Math.abs(det) < 0.01) return null; // Parallel or nearly parallel

  const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / det;
  const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / det;

  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return {
      x: p1.x + t * (p2.x - p1.x),
      y: p1.y + t * (p2.y - p1.y),
    };
  }
  return null;
}

/**
 * Extracts numeric priority from a train string (e.g., "P1" -> 1).
 * Defaults to 9 if parsing fails.
 */
function getPriorityNum(priorityStr: string): number {
  const num = parseInt((priorityStr || 'P9').replace(/\D/g, ''), 10);
  return isNaN(num) ? 9 : num;
}

/**
 * Detects conflicts (crossings and overtakes) between a list of trains.
 * Assumes trains have pre-calculated renderPoints or stops that can be projected.
 * For pure backend validation, we project stops to (time, km) pairs.
 *
 * @param trains List of trains with stops
 * @param getCoordinates Function to map a stop to {x: timeMs, y: km}
 */
export function detectConflicts(
  trains: TrainPath[],
  getCoordinates: (stop: Stop) => { x: number; y: number }
): Conflict[] {
  const conflicts: Conflict[] = [];

  // Pre-process trains into segments
  const trainSegments: Array<{ id: string; priority: number; segments: Array<{ p1: any; p2: any }> }> = [];

  for (const train of trains) {
    const points = train.stops.map((stop) => ({
      ...getCoordinates(stop),
      time: stop.arrivalTime instanceof Date ? stop.arrivalTime : new Date(stop.arrivalTime),
      sequence: stop.sequence,
    })).sort((a, b) => {
        if (a.sequence !== b.sequence) return a.sequence - b.sequence;
        return a.x - b.x; // Fallback to time
    });

    const segments: Array<{ p1: any; p2: any }> = [];
    for (let i = 0; i < points.length - 1; i++) {
        if (points[i+1].x - points[i].x > 48 * 3600000) continue;
        segments.push({ p1: points[i], p2: points[i+1] });
    }

    trainSegments.push({
      id: train.trainNumber,
      priority: getPriorityNum(train.priority),
      segments,
    });
  }

  // Compare every pair of trains
  for (let i = 0; i < trainSegments.length; i++) {
    for (let j = i + 1; j < trainSegments.length; j++) {
      const t1 = trainSegments[i];
      const t2 = trainSegments[j];

      for (const seg1 of t1.segments) {
        for (const seg2 of t2.segments) {
          const intersect = findIntersection(seg1.p1, seg1.p2, seg2.p1, seg2.p2);

          if (intersect) {
            // Determine type: Overtake (same direction) vs Crossing (opposite)
            const dy1 = seg1.p2.y - seg1.p1.y;
            const dy2 = seg2.p2.y - seg2.p1.y;
            const isOvertake = dy1 * dy2 > 0; // Same sign slope

            const type = isOvertake ? 'overtake' : 'crossing';

            // Determine severity: Lower priority number = Higher priority
            // If a lower priority train cuts off a higher priority one, it's critical.
            // Simplified: Any conflict is at least a warning.
            // In a real system, we'd check block occupancy rules here.
            const severity: 'warning' | 'critical' = 'warning';

            conflicts.push({
              train1: t1.id,
              train2: t2.id,
              type,
              location: { x: intersect.x, y: intersect.y },
              time: new Date((seg1.p1.time.getTime() + seg1.p2.time.getTime()) / 2), // Approximate time
              severity,
            });
          }
        }
      }
    }
  }

  return conflicts;
}

/**
 * Validates if a set of trains violates block section rules given active Line Blocks.
 * Placeholder for complex block logic.
 */
export function validateBlockSections(
  trains: TrainPath[],
  blocks: any[] // Define LineBlock type properly in types.ts later
): boolean {
  // TODO: Implement block occupancy logic
  // 1. Project trains onto timeline.
  // 2. Check overlap with block time windows and station ranges.
  // 3. Return false if any high-priority train is blocked by a low-priority one without authority.
  return true; // Default pass until implemented
}