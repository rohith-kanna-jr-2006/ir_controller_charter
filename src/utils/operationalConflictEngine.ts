import { TrainPath, Stop } from '../../types';

export interface OperationalConflict {
  type: 'CROSSING' | 'OVERTAKING' | 'SECTION_CROSSING' | 'SECTION_OVERTAKING' | 'UNCONFIRMED';
  train1: string; // "number - name"
  train2: string;
  location: string; // "Station Name (CODE)" or "Between X (XX) and Y (YY)"
  time: Date;
  /**
   * For station-level events, `time` is the exact overlap start from station
   * arrival/departure records. For section-level events, the exact in-section
   * time is NOT resolvable from station data, so `windowStart`/`windowEnd`
   * carry the overlapping travel window and `time` equals `windowStart` for
   * sorting purposes only — never display `time` as an exact time for a
   * SECTION_* event.
   */
  windowStart?: Date;
  windowEnd?: Date;
  direction: string;
  reason: string;
  confirmed: boolean; // false => event cannot be located with available data
}

/** A train normalized for comparison: journey-relative ms times, stops in sequence order. */
export interface NormalizedTrain {
  id: string;
  number: string;
  name: string;
  stops: Array<{
    stationId: string;
    stationCode: string;
    stationName: string;
    arrival: number;
    departure: number;
  }>;
  /** stationId => normalized stop */
  stopsByStation: Map<string, NormalizedTrain['stops'][number]>;
}

/**
 * Normalize a train into a comparison-ready form.
 *
 * Time basis: journey-relative milliseconds = (day - 1) * 86400000 + timeOfDayMs.
 * - `arrivalTime`/`departureTime` are treated as pure time-of-day (HH:MM),
 *   which handles trains stored on different calendar-date bases.
 * - `day` (operating day of the journey) offsets past midnight, so a
 *   23:00 -> 01:00 journey is correctly placed at 23:00 and 25:00.
 * - This is the same basis `trainService` uses when constructing `arrivalTime`.
 */
export function normalizeTrain(train: TrainPath): NormalizedTrain {
  const raw: Stop[] = train.stops || (train as any).points || [];
  const timeOfDayMs = (v: unknown): number => {
    if (v instanceof Date) {
      // Only the wall-clock time matters; the stored calendar date is discarded.
      const h = v.getHours();
      const m = v.getMinutes();
      const s = v.getSeconds();
      return h * 3600000 + m * 60000 + s * 1000;
    }
    if (typeof v === 'string' && v) {
      const m = v.match(/^(\d{1,2}):(\d{2})/);
      if (m) {
        const h = parseInt(m[1], 10);
        const min = parseInt(m[2], 10);
        return h * 3600000 + min * 60000;
      }
      const t = new Date(v);
      if (!isNaN(t.getTime())) {
        return t.getHours() * 3600000 + t.getMinutes() * 60000;
      }
    }
    return NaN;
  };

  // Order by sequence (route order), NOT by arrival time — a reversed-notation
  // route still has its physical sequence recorded in `sequence`.
  const ordered = raw
    .map(s => {
      const day = s.day ?? 1;
      const offset = (day - 1) * 86400000;
      const rawArr = timeOfDayMs(s.arrivalTime) + offset;
      const rawDep = timeOfDayMs(s.departureTime) + offset;
      return {
        stationId: s.stationId || s.stationCode || '',
        stationCode: s.stationCode || s.stationId?.split('_')[0] || 'UNK',
        stationName: s.stationName || s.stationCode || 'Station',
        arrival: rawArr,
        departure: rawDep,
        sequence: s.sequence ?? 0,
      };
    })
    .filter(s => s.stationCode !== 'UNK' && !isNaN(s.arrival) && !isNaN(s.departure))
    .sort((a, b) => (a.sequence !== b.sequence ? a.sequence - b.sequence : a.arrival - b.arrival));
  // Key by station CODE so two trains that store the same physical station
  // under different internal IDs still match on the canonical code.
  const stopsByStation = new Map(ordered.map(s => [s.stationCode, s]));
  return {
    id: train.id,
    number: train.trainNumber || (train as any).number || '00000',
    name: train.trainName || (train as any).name || 'Unknown',
    stops: ordered,
    stopsByStation,
  };
}

/**
 * Visit-order direction between two trains: 1 = same direction, -1 = opposite
 * direction, 0 = indeterminate (< 2 shared stations).
 *
 * No km or arrival-time-order assumption — only each train's recorded route
 * sequence (handles reversed-notation routes: A->B->C vs C->B->A is -1).
 */
function visitOrder(a: NormalizedTrain, b: NormalizedTrain): -1 | 0 | 1 {
  // Match on the canonical station CODE so the same physical station is
  // recognized even when two trains store it under different internal IDs.
  const shared = a.stops.filter(s => b.stopsByStation.has(s.stationCode));
  if (shared.length < 2) return 0;
  const s1 = shared[0].stationCode;
  const s2 = shared[1].stationCode;
  const idxIn = (t: NormalizedTrain, code: string) => t.stops.findIndex(s => s.stationCode === code);
  const aOrder = idxIn(a, s1) < idxIn(a, s2) ? 1 : -1;
  const bOrder = idxIn(b, s1) < idxIn(b, s2) ? 1 : -1;
  return aOrder === bOrder ? 1 : -1;
}

export interface OperationalConflictDiagnostics {
  totalCandidates: number;
  confirmedCrossings: number;
  confirmedOvertakes: number;
  unconfirmedStationInteractions: number;
  unconfirmedSectionInteractions: number;
  rejectedCandidates: Array<{ key: string; reason: string }>;
  finalDeduplicatedEventCount: number;
}

/**
 * Station-aware operational conflict detection — independent of chart pixels.
 *
 * Evidence rules:
 *  1. CROSSING: two trains physically at the same station in an overlapping
 *     window (max(arrival) <= min(departure)), travelling opposite directions.
 *     The station itself is the event location — no km or pixel data needed.
 *  2. OVERTAKING: same-direction trains at the same station with overlapping
 *     occupancy. Confirmed only if the later-arriving train departs BEFORE the
 *     earlier-arriving train (a pass is evidenced by departure order). If the
 *     later-arriver departs at or after the earlier one, no pass is confirmed
 *     and the event is suppressed.
 *  3. SECTION_CROSSING: opposite-direction trains traverse the same two
 *     consecutive stations in overlapping travel windows — a meet is guaranteed
 *     somewhere inside that section; the exact point is not resolvable without
 *     distance data, so both bounding stations are reported and the overlap
 *     window is exposed via `windowStart`/`windowEnd`.
 *  4. SECTION_OVERTAKING: same-direction trains traverse the same consecutive
 *     section, later-entering train exits before the earlier one — passing
 *     confirmed inside the section.
 *  5. UNCONFIRMED: same-direction overlap in a section that does not
 *     establish passing order — reported as unconfirmed, never as a location.
 *
 * Duplicates: one record per (pair, type, location).
 */
export function detectOperationalConflicts(trains: TrainPath[]): OperationalConflict[] {
  return detectOperationalConflictsDetailed(trains).events;
}

/** Same as detectOperationalConflicts, plus diagnostics (candidate/rejection/dedup counts). */
export function detectOperationalConflictsDetailed(trains: TrainPath[]): {
  events: OperationalConflict[];
  diagnostics: OperationalConflictDiagnostics;
} {
  const norm = trains.map(normalizeTrain); // Keep all trains; filter below is >= 1 to match chart pipeline invariant
  const events: OperationalConflict[] = [];

  for (let i = 0; i < norm.length; i++) {
    for (let j = i + 1; j < norm.length; j++) {
      const a = norm[i];
      const b = norm[j];
      // A service can appear multiple times in the input (the base train plus
      // its date-shifted chart instances). Same service => same physical
      // train, so it can never conflict with itself — skip the pair.
      if (a.number === b.number) continue;
      const label = (t: NormalizedTrain) => `${t.number} - ${t.name}`;
      const relDir = visitOrder(a, b); // -1 = opposite, 1 = same, 0 = unknown

      // ---- Station-level detection ----
      for (const as of a.stops) {
        const bs = b.stopsByStation.get(as.stationCode);
        if (!bs) continue;
        const overlapStart = Math.max(as.arrival, bs.arrival);
        const overlapEnd = Math.min(as.departure, bs.departure);
        if (overlapStart > overlapEnd) continue; // no simultaneous presence

        if (relDir === -1) {
          // Opposite-direction trains both at this station simultaneously
          events.push({
            type: 'CROSSING',
            train1: label(a),
            train2: label(b),
            location: `${as.stationName} (${as.stationCode})`,
            time: new Date(overlapStart),
            direction: 'Opposite directions',
            reason: `Both trains are at ${as.stationName} (${as.stationCode}) during an overlapping window — operational crossing established from station records.`,
            confirmed: true,
          });
        } else if (relDir === 1) {
          // Same-direction overtaking at a station:
          //   - Later-arriving train must depart BEFORE the earlier-arriving
          //     train for a pass to be evidenced (loop-line or through-running).
          //   - If later-arriver also departs later or simultaneously, that is
          //     simply "following behind" — no overtake; suppress.
          if (as.arrival > bs.arrival && as.departure < bs.departure) {
            // b arrived first, a arrived later, AND a departs before b -> a overtakes b
            events.push({
              type: 'OVERTAKING',
              train1: label(a),
              train2: label(b),
              location: `${as.stationName} (${as.stationCode})`,
              time: new Date(overlapStart),
              direction: 'Same direction',
              reason: `Train ${b.number} arrived first; Train ${a.number} arrived later and departed before ${b.number} — overtaking confirmed at station.`,
              confirmed: true,
            });
          } else if (bs.arrival > as.arrival && bs.departure < as.departure) {
            // a arrived first, b arrived later, AND b departs before a -> b overtakes a
            events.push({
              type: 'OVERTAKING',
              train1: label(b),
              train2: label(a),
              location: `${as.stationName} (${as.stationCode})`,
              time: new Date(overlapStart),
              direction: 'Same direction',
              reason: `Train ${a.number} arrived first; Train ${b.number} arrived later and departed before ${a.number} — overtaking confirmed at station.`,
              confirmed: true,
            });
          }
          // Later-arriver departs later or simultaneously: no passing evidence — suppressed.
        } else if (relDir === 0) {
          // Direction undetermined (e.g., < 2 shared stations), but they overlap at this station.
          // We cannot classify as Crossing or Overtaking definitively without route context,
          // but suppressing it hides real operational conflicts.
          // Report as UNCONFIRMED to ensure visibility, allowing operators to investigate.
          events.push({
            type: 'UNCONFIRMED',
            train1: label(a),
            train2: label(b),
            location: `${as.stationName} (${as.stationCode})`,
            time: new Date(overlapStart),
            direction: 'Unknown',
            reason: `Trains overlap at ${as.stationName} (${as.stationCode}), but direction could not be determined (insufficient shared stations for route comparison). Manual verification recommended.`,
            confirmed: false,
          });
        }
      }

      // ---- Section-level detection (consecutive station pairs) ----
      for (let p = 0; p < a.stops.length - 1; p++) {
        const ap1 = a.stops[p];
        const ap2 = a.stops[p + 1];
        for (let q = 0; q < b.stops.length - 1; q++) {
          const bq1 = b.stops[q];
          const bq2 = b.stops[q + 1];
          // Same consecutive pair (both forward or one reversed), matched by
          // canonical station CODE so differing internal IDs still align.
          const samePair =
            (ap1.stationCode === bq1.stationCode && ap2.stationCode === bq2.stationCode) ||
            (ap1.stationCode === bq2.stationCode && ap2.stationCode === bq1.stationCode);
          if (!samePair) continue;

          // b's own consecutive pair always runs in b's own sequence order, so
          // each train's travel window is simply its own origin departure ->
          // destination arrival. No reversal flag needed.
          const aW = { in: ap1.departure, out: ap2.arrival };
          const bW = { in: bq1.departure, out: bq2.arrival };

          const oStart = Math.max(aW.in, bW.in);
          const oEnd = Math.min(aW.out, bW.out);
          if (isNaN(aW.in) || isNaN(aW.out) || isNaN(bW.in) || isNaN(bW.out)) continue;
          if (oStart > oEnd) continue; // no simultaneous presence in the section

          const sectionLabel = `Between ${ap1.stationName} (${ap1.stationCode}) and ${ap2.stationName} (${ap2.stationCode})`;
          const winStart = new Date(oStart);
          const winEnd = new Date(oEnd);

          if (relDir === -1) {
            // Opposite direction: meet guaranteed inside the section
            events.push({
              type: 'SECTION_CROSSING',
              train1: label(a),
              train2: label(b),
              location: sectionLabel,
              time: winStart,
              windowStart: winStart,
              windowEnd: winEnd,
              direction: 'Opposite directions',
              reason: `Opposite-direction trains share the ${ap1.stationCode}-${ap2.stationCode} section in overlapping travel windows — a meet occurs inside this section; the exact point cannot be resolved with available distance data.`,
              confirmed: true,
            });
          } else if (relDir === 1) {
            // Same direction: passing only if later-entrant exits first
            const aEnteredLater = aW.in > bW.in;
            const bEnteredLater = bW.in > aW.in;
            if (aEnteredLater && aW.out < bW.out) {
              events.push({
                type: 'SECTION_OVERTAKING',
                train1: label(a),
                train2: label(b),
                location: sectionLabel,
                time: winStart,
                windowStart: winStart,
                windowEnd: winEnd,
                direction: 'Same direction',
                reason: `Train ${a.number} entered the ${ap1.stationCode}-${ap2.stationCode} section after ${b.number} but exited before it — passing confirmed inside this section.`,
                confirmed: true,
              });
            } else if (bEnteredLater && bW.out < aW.out) {
              events.push({
                type: 'SECTION_OVERTAKING',
                train1: label(b),
                train2: label(a),
                location: sectionLabel,
                time: winStart,
                windowStart: winStart,
                windowEnd: winEnd,
                direction: 'Same direction',
                reason: `Train ${b.number} entered the ${ap1.stationCode}-${ap2.stationCode} section after ${a.number} but exited before it — passing confirmed inside this section.`,
                confirmed: true,
              });
            } else {
              events.push({
                type: 'UNCONFIRMED',
                train1: label(a),
                train2: label(b),
                location: sectionLabel,
                time: winStart,
                windowStart: winStart,
                windowEnd: winEnd,
                direction: 'Same direction',
                reason: `Both trains share the ${ap1.stationCode}-${ap2.stationCode} section but the available timings do not establish a passing event — location not confirmed.`,
                confirmed: false,
              });
            }
          } else if (relDir === 0) {
            // Direction undetermined (< 2 shared stations), but they share a section
            // with overlapping travel windows. Report as UNCONFIRMED — operators
            // can investigate the trajectory evidence manually.
            events.push({
              type: 'UNCONFIRMED',
              train1: label(a),
              train2: label(b),
              location: sectionLabel,
              time: winStart,
              windowStart: winStart,
              windowEnd: winEnd,
              direction: 'Unknown',
              reason: `Both trains traverse the ${ap1.stationCode}-${ap2.stationCode} section in overlapping travel windows, but direction could not be determined (insufficient shared stations for route comparison). Manual verification recommended.`,
              confirmed: false,
            });
          }
        }
      }
    }
  }

  // De-duplicate: one record per (pair, type, location)
  const seen = new Map<string, OperationalConflict>();
  const rejected: Array<{key: string; reason: string}> = [];
  for (const e of events) {
    const key = `${[e.train1, e.train2].sort().join('|')}|${e.type}|${e.location}`;
    if (!seen.has(key)) {
      seen.set(key, e);
    } else {
      rejected.push({ key, reason: 'Duplicate (same train pair, type, location)' });
    }
  }
  const finalEvents = Array.from(seen.values()).sort((x, y) => x.time.getTime() - y.time.getTime());

  // Diagnostics
  const totalCandidates = events.length;
  const confirmedCrossings = finalEvents.filter(e => e.type === 'CROSSING' || e.type === 'SECTION_CROSSING').length;
  const confirmedOvertakes = finalEvents.filter(e => e.type === 'OVERTAKING' || e.type === 'SECTION_OVERTAKING').length;
  const unconfirmedStation = finalEvents.filter(e => e.type === 'UNCONFIRMED' && !e.location.startsWith('Between')).length;
  const unconfirmedSection = finalEvents.filter(e => e.type === 'UNCONFIRMED' && e.location.startsWith('Between')).length;

  return {
    events: finalEvents,
    diagnostics: {
      totalCandidates,
      confirmedCrossings,
      confirmedOvertakes,
      unconfirmedStationInteractions: unconfirmedStation,
      unconfirmedSectionInteractions: unconfirmedSection,
      rejectedCandidates: rejected,
      finalDeduplicatedEventCount: finalEvents.length,
    },
  };
}
