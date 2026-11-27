import { Station, Stop } from '../../types';

/**
 * Normalize a time to fall within the chart's single day window.
 * Stops with day > 1 have times shifted forward by whole days;
 * subtract (dayOffset * 24h) so they map correctly onto the single-day X-axis.
 */
export const normalizeTime = (d: Date, chartStart: Date, chartDayMs: number = 24 * 3600000): Date => {
  const ms = d.getTime();
  const offset = ms - chartStart.getTime();
  const dayShift = Math.floor(offset / chartDayMs);
  return new Date(ms - dayShift * chartDayMs);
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
