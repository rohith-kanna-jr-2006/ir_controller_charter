// Shared Marey graph data preparation pipeline.
// Produces the EXACT effective trajectories the chart renders, so the PDF
// conflict detector analyses the same data the graph shows.
//
// Contract (mirrors components/MasterChart.tsx):
//   Input trains are the chart instances from App.filteredTrainsForChart —
//   already operating-day-shifted and deduplicated. This pipeline does NOT
//   re-shift or re-dedup; it only:
//     1. Board-filters each stop to the active board's stations (INVARIANT 1).
//     2. Keeps route/sequence order and the shifted arrival/departure times.
//     3. Emits immutable copies — originals are never mutated.
//
// Both MasterChart and printConflictReport must draw detection data from this
// module so the graph and the PDF can never disagree.

import { TrainPath, Stop, Station, ChartConfig } from '../../types';

/** A train's effective trajectory on the active board. */
export interface PreparedTrain {
  id: string;
  number: string;
  name: string;
  type: string;
  priority: string;
  /** Board-filtered stops, in route/sequence order. Immutable copy. */
  stops: Stop[];
}

/** The full prepared trajectory set for the active board. */
export interface GraphData {
  trains: PreparedTrain[];
}

/**
 * Board-filter a train to the stops the chart actually plots.
 * Returns a new stops array (originals untouched). A stop is kept only when
 * its station resolves to a station on the active board — exactly the rule in
 * MasterChart (INVARIANT 1).
 */
export function boardFilterStops(train: TrainPath, displayStations: Station[]): Stop[] {
  const boardCodes = new Set(displayStations.map(s => s.code));
  const boardMap = new Map(displayStations.map(s => [s.code, s]));

  const kept: Stop[] = [];
  for (const raw of train.stops || (train as any).points || []) {
    // Resolve the stop's canonical station code the same way the chart does:
    // stationCode, else the code prefix of stationId.
    const code = raw.stationCode || (raw.stationId ? String(raw.stationId).split('_')[0] : '');
    const station = boardMap.get(code);
    if (!station) continue; // out-of-board — the chart skips it entirely

    kept.push({
      ...raw,
      stationCode: station.code,
      stationName: station.name,
      stationId: raw.stationId || station.id,
      km: station.km,
    });
  }

  // Preserve route order: sequence first, then shifted arrival time.
  kept.sort((a, b) => {
    const sa = (a as any).sequence ?? 0;
    const sb = (b as any).sequence ?? 0;
    if (sa !== sb) return sa - sb;
    const ta = a.arrivalTime instanceof Date ? a.arrivalTime.getTime() : new Date(a.arrivalTime).getTime();
    const tb = b.arrivalTime instanceof Date ? b.arrivalTime.getTime() : new Date(b.arrivalTime).getTime();
    return ta - tb;
  });

  return kept;
}

/**
 * Prepare the effective trajectories for the active board.
 * Keeps only trains that have at least one on-board stop (the chart filters
 * these out anyway, INVARIANT 3).
 */
export function prepareGraphTrajectories(
  trains: TrainPath[],
  displayStations: Station[],
  config: ChartConfig
): GraphData {
  // Guard against duplicate instances of the same trainNumber reaching the
  // detector (filteredTrainsForChart already dedups; this is a safety net that
  // preserves the "keep most board stops" winner).
  const byNumber = new Map<string, TrainPath>();
  for (const t of trains) {
    const num = (t.trainNumber || t.id || '').toString().trim().toUpperCase();
    if (!num) continue;
    const existing = byNumber.get(num);
    if (!existing) { byNumber.set(num, t); continue; }
    const boardCount = (x: TrainPath) => boardFilterStops(x, displayStations).length;
    if (boardCount(t) > boardCount(existing)) byNumber.set(num, t);
  }

  const prepared: PreparedTrain[] = [];
  for (const t of byNumber.values()) {
    const stops = boardFilterStops(t, displayStations);
    if (stops.length === 0) continue; // no on-board presence -> not plotted
    prepared.push({
      id: t.id,
      number: t.trainNumber || t.id || '00000',
      name: t.trainName || 'Unknown',
      type: t.type || 'EXPRESS',
      priority: t.priority || 'P9',
      stops,
    });
  }

  return { trains: prepared };
}

/**
 * Return prepared trajectories in the TrainPath shape the conflict engine
 * expects. Both chart and PDF must use this so they analyse identical data.
 */
export function getChartTrajectoriesForDetection(graphData: GraphData): TrainPath[] {
  return graphData.trains.map(t => ({
    id: t.id,
    trainNumber: t.number,
    trainName: t.name,
    type: t.type,
    priority: t.priority,
    daysOfService: [0, 1, 2, 3, 4, 5, 6],
    stops: t.stops,
  }) as TrainPath);
}
