import { Station, Stop } from '../../types';

/**
 * Normalize a time to fall within the chart's single day window.
 * Stops with day > 1 have times shifted forward by whole days;
 * we SUBTRACT (dayOffset * 24h) so they map correctly onto the single-day X-axis,
 * BUT we RETURN the absolute elapsed ms since chartStart so that the conflict engine
 * and segment breaking preserve monotonic forward time (t_i >= t_{i-1}) across days.
 *
 * Return value: [clampedDateInChartWindow, absoluteElapsedMsSinceChartStart]
 *   - clampedDateInChartWindow: the time wrapped into [chartStart, chartStart+24h] for X-scale mapping
 *   - absoluteElapsedMsSinceChartStart: the true elapsed ms from chartStart (may exceed 24h for multi-day)
 */
export const normalizeTime = (
  d: Date,
  chartStart: Date,
  chartDayMs: number = 24 * 3600000
): [Date, number] => {
  const ms = d.getTime();
  const offset = ms - chartStart.getTime();
  // Absolute elapsed time from chart start (may be > 24h for multi-day trains)
  const absoluteElapsed = offset;  // positive or negative, but NOT folded
  // Clamp into the single chart day window for X-scale mapping
  const normalizedMs = ((offset % chartDayMs) + chartDayMs) % chartDayMs;
  const clampedDate = new Date(chartStart.getTime() + normalizedMs);
  return [clampedDate, absoluteElapsed];
};

/**
 * Maps station kilometer to Y coordinate using the Y scale domain.
 */
export const kmToY = (km: number, minKm: number, maxKm: number, innerHeight: number): number => {
  if (maxKm === minKm) return 0;
  return ((km - minKm) / (maxKm - minKm)) * innerHeight;
};

/**
 * Calculates train path segments and breaks them across day/boundary jumps.
 */
export const calculateTrainSegment = (stops: Stop[]): Array<{ start: Date; end: Date; kmStart?: number; kmEnd?: number }> => {
  const segments: Array<{ start: Date; end: Date; kmStart?: number; kmEnd?: number }> = [];
  if (!stops || stops.length < 2) return segments;

  for (let i = 0; i < stops.length - 1; i++) {
    const current = stops[i];
    const next = stops[i + 1];
    if (current.arrivalTime && next.arrivalTime) {
      segments.push({
        start: new Date(current.arrivalTime),
        end: new Date(next.arrivalTime),
        kmStart: current.km,
        kmEnd: next.km
      });
    }
  }
  return segments;
};
