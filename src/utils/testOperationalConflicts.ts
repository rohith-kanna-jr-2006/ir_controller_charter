import { detectOperationalConflicts, OperationalConflict } from './operationalConflictEngine';
import { TrainPath } from '../../types';

console.log("=== RUNNING RIGOROUS OPERATIONAL CONFLICT TESTS ===\n");

// Helper: create time-of-day Date objects on a common base date (1970-01-01)
const createTime = (hour: number, min: number): Date => new Date(1970, 0, 1, hour, min);

const createTestTrain = (
  number: string,
  name: string,
  stops: Array<{ code: string, name: string, arrH: number, arrM: number, depH: number, depM: number, seq: number }>
): TrainPath => ({
  id: `T-${number}`,
  trainNumber: number,
  trainName: name,
  type: 'EXPRESS',
  priority: 'P2',
  daysOfService: [0, 1, 2, 3, 4, 5, 6],
  stops: stops.map((s) => ({
    stationCode: s.code,
    stationName: s.name,
    stationId: `${s.code}_SEC`,
    arrival: `${String(s.arrH).padStart(2, '0')}:${String(s.arrM).padStart(2, '0')}`,
    departure: `${String(s.depH).padStart(2, '0')}:${String(s.depM).padStart(2, '0')}`,
    day: 1,
    sequence: s.seq,
    arrivalTime: createTime(s.arrH, s.arrM),
    departureTime: createTime(s.depH, s.depM),
  }))
});

let passCount = 0;
let failCount = 0;

function assert(testName: string, condition: boolean, details?: string) {
  if (condition) {
    console.log(`✓ ${testName}: PASS`);
    passCount++;
  } else {
    console.log(`✗ ${testName}: FAIL${details ? ` — ${details}` : ''}`);
    failCount++;
  }
}

function findEvent(events: OperationalConflict[], type: string, locationSubstring?: string, trainNumber?: string): OperationalConflict | undefined {
  return events.find(e => {
    const typeMatch = e.type === type || e.type.includes(type.replace('_', ' '));
    const locMatch = locationSubstring ? e.location.includes(locationSubstring) : true;
    const trainMatch = trainNumber ? (e.train1.includes(trainNumber) || e.train2.includes(trainNumber)) : true;
    return typeMatch && locMatch && trainMatch;
  });
}

// ============================================================================
// TEST 1: Valid crossing at Station A (Erode = ED)
// Opposite directions, overlapping at ED.
// ============================================================================
console.log("--- TEST 1: Valid Crossing at Station A (Erode) ---");
const t1_a = createTestTrain('12673', 'Cheran Express', [
  { code: 'ED', name: 'Erode', arrH: 8, arrM: 0, depH: 8, depM: 20, seq: 1 },
  { code: 'TUP', name: 'Tiruppur', arrH: 9, arrM: 0, depH: 9, depM: 5, seq: 2 }
]);
const t1_b = createTestTrain('12674', 'Cheran Return', [
  { code: 'TUP', name: 'Tiruppur', arrH: 8, arrM: 50, depH: 8, depM: 55, seq: 1 },
  { code: 'ED', name: 'Erode', arrH: 8, arrM: 10, depH: 8, depM: 30, seq: 2 } // Overlaps ED 8:10-8:20
]);
const res1 = detectOperationalConflicts([t1_a, t1_b]);
const ev1 = findEvent(res1, 'CROSSING', 'Erode');
assert("Test 1a: CROSSING detected at Erode", !!ev1, ev1 ? undefined : `Found: ${JSON.stringify(res1.map(e=>e.type))}`);
assert("Test 1b: Correct trains involved", ev1?.train1.includes('12673') && ev1?.train2.includes('12674'));
assert("Test 1c: Event is confirmed", ev1?.confirmed === true);

// ============================================================================
// TEST 2: Valid overtaking at Station B (Tiruppur = TUP)
// Same direction. Train A arrives later but departs earlier (passes Train B).
// ============================================================================
console.log("\n--- TEST 2: Valid Overtaking at Station B (Tiruppur) ---");
const t2_fast = createTestTrain('12675', 'Fast Express', [
  { code: 'ED', name: 'Erode', arrH: 8, arrM: 0, depH: 8, depM: 5, seq: 1 },
  { code: 'TUP', name: 'Tiruppur', arrH: 8, arrM: 40, depH: 8, depM: 45, seq: 2 } // Arrives 8:40, departs 8:45
]);
const t2_slow = createTestTrain('56321', 'Passenger', [
  { code: 'ED', name: 'Erode', arrH: 7, arrM: 30, depH: 7, depM: 40, seq: 1 },
  { code: 'TUP', name: 'Tiruppur', arrH: 8, arrM: 30, depH: 9, depM: 0, seq: 2 } // Arrives 8:30, departs 9:00
]);
const res2 = detectOperationalConflicts([t2_fast, t2_slow]);
const ev2 = findEvent(res2, 'OVERTAKING', 'Tiruppur');
assert("Test 2a: OVERTAKING detected at Tiruppur", !!ev2, ev2 ? undefined : `Found: ${JSON.stringify(res2.map(e=>e.type))}`);
assert("Test 2b: Fast train is the overtaker", ev2?.train1.includes('12675') || ev2?.train2.includes('12675'));
assert("Test 2c: Event is confirmed", ev2?.confirmed === true);

// ============================================================================
// TEST 3: Later-arriving train departs LATER → NOT overtaking
// Same direction. Train A arrives later AND departs later (no pass).
// ============================================================================
console.log("\n--- TEST 3: Later-Arriver Departs Later (NO Overtaking) ---");
const t3_first = createTestTrain('11111', 'First Train', [
  { code: 'A', name: 'Station A', arrH: 8, arrM: 0, depH: 8, depM: 10, seq: 1 },
  { code: 'B', name: 'Station B', arrH: 9, arrM: 0, depH: 9, depM: 10, seq: 2 }
]);
const t3_second = createTestTrain('22222', 'Second Train', [
  { code: 'A', name: 'Station A', arrH: 8, arrM: 5, depH: 8, depM: 20, seq: 1 }, // Arrives later, departs later
  { code: 'B', name: 'Station B', arrH: 9, arrM: 5, depH: 9, depM: 20, seq: 2 }
]);
const res3 = detectOperationalConflicts([t3_first, t3_second]);
const ev3 = findEvent(res3, 'OVERTAKING', 'Station A');
assert("Test 3: NO OVERTAKING detected (correct)", !ev3, ev3 ? `Incorrectly found: ${ev3.type}` : undefined);
// Should have no confirmed overtaking event at Station A

// ============================================================================
// TEST 4: Opposite-direction trains meeting between A and B (Section Crossing)
// ============================================================================
console.log("\n--- TEST 4: Section Crossing (Opposite Directions) ---");
const t4_fwd = createTestTrain('33333', 'Forward Train', [
  { code: 'A', name: 'Alpha', arrH: 8, arrM: 0, depH: 8, depM: 10, seq: 1 },
  { code: 'B', name: 'Beta', arrH: 9, arrM: 0, depH: 9, depM: 10, seq: 2 }
]);
const t4_rev = createTestTrain('44444', 'Reverse Train', [
  { code: 'B', name: 'Beta', arrH: 8, arrM: 30, depH: 8, depM: 40, seq: 1 },
  { code: 'A', name: 'Alpha', arrH: 9, arrM: 30, depH: 9, depM: 40, seq: 2 }
]);
const res4 = detectOperationalConflicts([t4_fwd, t4_rev]);
const ev4 = findEvent(res4, 'SECTION_CROSSING', 'Between');
assert("Test 4a: SECTION_CROSSING detected", !!ev4, ev4 ? undefined : `Found: ${JSON.stringify(res4.map(e=>e.type))}`);
assert("Test 4b: Location includes 'Between'", ev4?.location.includes('Between'));
assert("Test 4c: Event is confirmed", ev4?.confirmed === true);
assert("Test 4d: Section event exposes overlap window (windowStart<=windowEnd)", !!ev4?.windowStart && !!ev4?.windowEnd && ev4.windowStart.getTime() <= ev4.windowEnd.getTime());

// ============================================================================
// TEST 5: Same-direction trains with NO passing event (Unconfirmed)
// ============================================================================
console.log("\n--- TEST 5: Same Direction, No Pass (UNCONFIRMED) ---");
const t5_lead = createTestTrain('55555', 'Lead Train', [
  { code: 'X', name: 'Xray', arrH: 8, arrM: 0, depH: 8, depM: 10, seq: 1 },
  { code: 'Y', name: 'Yankee', arrH: 9, arrM: 0, depH: 9, depM: 10, seq: 2 }
]);
const t5_follow = createTestTrain('66666', 'Follow Train', [
  { code: 'X', name: 'Xray', arrH: 8, arrM: 20, depH: 8, depM: 30, seq: 1 }, // Enters later
  { code: 'Y', name: 'Yankee', arrH: 9, arrM: 20, depH: 9, depM: 30, seq: 2 } // Exits later (no pass)
]);
const res5 = detectOperationalConflicts([t5_lead, t5_follow]);
const ev5_unconf = res5.find(e => e.type === 'UNCONFIRMED' && e.location.includes('Between'));
assert("Test 5a: UNCONFIRMED event detected in section", !!ev5_unconf, ev5_unconf ? undefined : `Found: ${JSON.stringify(res5.map(e=>e.type))}`);
assert("Test 5b: Event is NOT confirmed", ev5_unconf?.confirmed === false);
const ev5_overtake = findEvent(res5, 'SECTION_OVERTAKING');
assert("Test 5c: NO SECTION_OVERTAKING (correct)", !ev5_overtake, ev5_overtake ? `Incorrectly found overtake` : undefined);

// ============================================================================
// TEST 6: Different stored date bases (Normalization check)
// Both trains share the SAME operating day (day 1) but are stored with
// different calendar dates. The engine must still detect the crossing because
// comparison is journey-relative (day offset + time-of-day), not calendar.
// ============================================================================
console.log("\n--- TEST 6: Different Stored Date Bases (Normalization) ---");
const t6_early = createTestTrain('77777', 'Early Day', [
  { code: 'P', name: 'Papa', arrH: 10, arrM: 0, depH: 10, depM: 20, seq: 1 },
  { code: 'Q', name: 'Quebec', arrH: 11, arrM: 0, depH: 11, depM: 10, seq: 2 }
]);
// Same operating-day schedule, but stored on a completely different calendar
// date (June 2026). day stays 1 -> same journey-relative offset as t6_early.
const t6_late: TrainPath = {
  id: 'T-88888',
  trainNumber: '88888',
  trainName: 'Late Day',
  type: 'EXPRESS',
  priority: 'P2',
  daysOfService: [0, 1, 2, 3, 4, 5, 6],
  stops: [
    {
      stationCode: 'P', stationName: 'Papa', stationId: 'P_SEC',
      arrival: '10:05', departure: '10:15', day: 1, sequence: 1,
      // Stored on a different calendar date:
      arrivalTime: new Date(2026, 5, 2, 10, 5),
      departureTime: new Date(2026, 5, 2, 10, 15),
    },
    {
      stationCode: 'Q', stationName: 'Quebec', stationId: 'Q_SEC',
      arrival: '10:30', departure: '10:40', day: 1, sequence: 2,
      arrivalTime: new Date(2026, 5, 2, 10, 30),
      departureTime: new Date(2026, 5, 2, 10, 40),
    },
  ] as any,
};
// t6_early is opposite-direction? No: both P->Q. Make t6_late Q->P for a crossing.
const t6_lateRev: TrainPath = {
  ...t6_late,
  stops: [
    {
      stationCode: 'Q', stationName: 'Quebec', stationId: 'Q_SEC',
      arrival: '10:30', departure: '10:40', day: 1, sequence: 1,
      arrivalTime: new Date(2026, 5, 2, 10, 30),
      departureTime: new Date(2026, 5, 2, 10, 40),
    },
    {
      stationCode: 'P', stationName: 'Papa', stationId: 'P_SEC',
      arrival: '10:05', departure: '10:15', day: 1, sequence: 2,
      arrivalTime: new Date(2026, 5, 2, 10, 5),
      departureTime: new Date(2026, 5, 2, 10, 15),
    },
  ] as any,
};
const res6 = detectOperationalConflicts([t6_early, t6_lateRev]);
const ev6 = findEvent(res6, 'CROSSING', 'Papa');
assert("Test 6: CROSSING detected despite different date bases", !!ev6, ev6 ? undefined : `Found: ${JSON.stringify(res6.map(e=>e.type))}`);
assert("Test 6b: Event time reflects overlap start", ev6?.time instanceof Date && !isNaN(ev6.time.getTime()));

// ============================================================================
// TEST 7: Midnight journey (Crosses midnight)
// ============================================================================
console.log("\n--- TEST 7: Midnight Journey ---");
// Train A: 23:00 -> 01:00 (next day)
// Train B: 23:30 -> 00:30 (opposite direction, overlaps at start station)
// Note: Current normalizeTrain strips dates, so 23:00 and 01:00 are just times.
// For a proper midnight test, we rely on sequence order.
const t7_out = createTestTrain('99999', 'Night Out', [
  { code: 'N', name: 'North', arrH: 23, arrM: 0, depH: 23, depM: 30, seq: 1 },
  { code: 'S', name: 'South', arrH: 0, arrM: 30, depH: 1, depM: 0, seq: 2 }
]);
const t7_in = createTestTrain('10101', 'Night In', [
  { code: 'S', name: 'South', arrH: 23, arrM: 0, depH: 23, depM: 30, seq: 1 },
  { code: 'N', name: 'North', arrH: 0, arrM: 30, depH: 1, depM: 0, seq: 2 }
]);
const res7 = detectOperationalConflicts([t7_out, t7_in]);
// They don't share a station at the same time in this setup (N: 23:00-23:30 vs N: 00:30-01:00)
// Let's create an overlap at South:
// t7_out at S: 00:30-01:00
// t7_in at S: 23:00-23:30 (No overlap)
// Adjust for overlap:
const t7_in_overlap = createTestTrain('10101', 'Night In', [
  { code: 'S', name: 'South', arrH: 0, arrM: 0, depH: 0, depM: 45, seq: 1 }, // Overlaps 00:30-00:45
  { code: 'N', name: 'North', arrH: 1, arrM: 0, depH: 1, depM: 30, seq: 2 }
]);
const res7_fixed = detectOperationalConflicts([t7_out, t7_in_overlap]);
const ev7 = findEvent(res7_fixed, 'CROSSING', 'South');
assert("Test 7: CROSSING detected in midnight scenario", !!ev7, ev7 ? undefined : `Found: ${JSON.stringify(res7_fixed.map(e=>e.type))}`);

// ============================================================================
// TEST 8: Missing arrival/departure data (Robustness)
// ============================================================================
console.log("\n--- TEST 8: Missing Data Handling ---");
const t8_good = createTestTrain('12121', 'Good Train', [
  { code: 'A', name: 'Alpha', arrH: 8, arrM: 0, depH: 8, depM: 10, seq: 1 },
  { code: 'B', name: 'Beta', arrH: 9, arrM: 0, depH: 9, depM: 10, seq: 2 }
]);
const t8_bad: TrainPath = {
  id: 'T-BAD',
  trainNumber: 'BAD',
  trainName: 'Bad Data',
  type: 'EXPRESS',
  priority: 'P2',
  daysOfService: [0],
  stops: [
    { stationCode: 'A', stationName: 'Alpha', stationId: 'A_SEC', arrival: '08:05', departure: '08:15', day: 1, sequence: 1, arrivalTime: NaN as any, departureTime: NaN as any },
    { stationCode: 'B', stationName: 'Beta', stationId: 'B_SEC', arrival: '09:05', departure: '09:15', day: 1, sequence: 2, arrivalTime: NaN as any, departureTime: NaN as any }
  ] as any
};
try {
  const res8 = detectOperationalConflicts([t8_good, t8_bad]);
  assert("Test 8: No crash with missing data", true);
  assert("Test 8b: Bad train filtered out (no false conflicts)", res8.length === 0, `Found unexpected: ${res8.length} events`);
} catch (e) {
  assert("Test 8: No crash with missing data", false, `Crashed: ${e}`);
}

// ============================================================================
// TEST 9: Duplicate events on different operating dates (De-duplication)
// ============================================================================
console.log("\n--- TEST 9: De-duplication ---");
// The engine de-duplicates by (train pair, type, location).
// We simulate two trains that meet at the same station.
const t9_a = createTestTrain('A1', 'Train A', [
  { code: 'Z', name: 'Zulu', arrH: 10, arrM: 0, depH: 10, depM: 20, seq: 1 }
]);
const t9_b = createTestTrain('B1', 'Train B', [
  { code: 'Z', name: 'Zulu', arrH: 10, arrM: 10, depH: 10, depM: 30, seq: 1 }
]);
// Add a second stop to make it valid (needs >= 2 stops for section logic, but station logic works with 1 shared)
// Actually, normalizeTrain filters stops with NaN, and visitOrder needs 2 shared stations.
// Let's add a second station where they DON'T overlap to avoid double counting.
const t9_a_full = createTestTrain('A1', 'Train A', [
  { code: 'Z', name: 'Zulu', arrH: 10, arrM: 0, depH: 10, depM: 20, seq: 1 },
  { code: 'Y', name: 'Yankee', arrH: 11, arrM: 0, depH: 11, depM: 10, seq: 2 }
]);
const t9_b_full = createTestTrain('B1', 'Train B', [
  { code: 'Z', name: 'Zulu', arrH: 10, arrM: 10, depH: 10, depM: 30, seq: 1 },
  { code: 'Y', name: 'Yankee', arrH: 12, arrM: 0, depH: 12, depM: 10, seq: 2 } // No overlap at Y
]);
const res9 = detectOperationalConflicts([t9_a_full, t9_b_full]);
const zuluEvents = res9.filter(e => e.location.includes('Zulu'));
assert("Test 9: Only ONE event at Zulu (de-duplicated)", zuluEvents.length === 1, `Found ${zuluEvents.length} events`);

// ============================================================================
// TEST 10: Same station, different IDs but same code (Canonicalization)
// Both trains call the station "M" / "Mike" but store it under DIFFERENT
// internal IDs (M_SEC vs M_ALT). The engine must still detect the crossing
// because matching is by canonical station CODE, not internal ID.
// ============================================================================
console.log("\n--- TEST 10: Station ID Canonicalization ---");
const t10_a: TrainPath = {
  id: 'T-C1', trainNumber: 'C1', trainName: 'Train C', type: 'EXPRESS', priority: 'P2',
  daysOfService: [0],
  stops: [
    { stationCode: 'M', stationName: 'Mike', stationId: 'M_SEC', arrival: '10:00', departure: '10:20', day: 1, sequence: 1,
      arrivalTime: createTime(10, 0), departureTime: createTime(10, 20) } as any,
    { stationCode: 'N', stationName: 'November', stationId: 'N_SEC', arrival: '11:00', departure: '11:10', day: 1, sequence: 2,
      arrivalTime: createTime(11, 0), departureTime: createTime(11, 10) } as any,
  ] as any,
};
const t10_b: TrainPath = {
  id: 'T-D1', trainNumber: 'D1', trainName: 'Train D', type: 'EXPRESS', priority: 'P2',
  daysOfService: [0],
  stops: [
    // Same physical station "Mike (M)" but a DIFFERENT internal ID:
    { stationCode: 'M', stationName: 'Mike', stationId: 'M_ALT', arrival: '10:05', departure: '10:30', day: 1, sequence: 1,
      arrivalTime: createTime(10, 5), departureTime: createTime(10, 30) } as any,
    { stationCode: 'N', stationName: 'November', stationId: 'N_ALT', arrival: '12:00', departure: '12:10', day: 1, sequence: 2,
      arrivalTime: createTime(12, 0), departureTime: createTime(12, 10) } as any,
  ] as any,
};
const res10 = detectOperationalConflicts([t10_a, t10_b]);
// Same-direction trains; overlap at Mike -> OVERTAKING requires later-arriver
// to depart earlier; here D1 arrives later AND departs later, so no station
// overtake — but the code-matched shared station still drives SECTION logic.
// To assert canonical CODE matching directly, use opposite directions at Mike:
const t10_bOpp: TrainPath = {
  ...t10_b,
  stops: [
    { stationCode: 'N', stationName: 'November', stationId: 'N_ALT', arrival: '10:40', departure: '10:50', day: 1, sequence: 1,
      arrivalTime: createTime(10, 40), departureTime: createTime(10, 50) } as any,
    { stationCode: 'M', stationName: 'Mike', stationId: 'M_ALT', arrival: '10:05', departure: '10:30', day: 1, sequence: 2,
      arrivalTime: createTime(10, 5), departureTime: createTime(10, 30) } as any,
  ] as any,
};
const res10Opp = detectOperationalConflicts([t10_a, t10_bOpp]);
const ev10 = findEvent(res10Opp, 'CROSSING', 'Mike');
assert("Test 10: CROSSING detected via canonicalized code (M_SEC vs M_ALT)", !!ev10, ev10 ? undefined : `Found: ${JSON.stringify(res10Opp.map(e=>e.type))}`);

// ============================================================================
// TEST 11: Section Overtaking (Same direction, pass in section)
// ============================================================================
console.log("\n--- TEST 11: Section Overtaking ---");
const t11_slow = createTestTrain('SLOW', 'Slow Train', [
  { code: 'I', name: 'India', arrH: 8, arrM: 0, depH: 8, depM: 10, seq: 1 },
  { code: 'J', name: 'Juliet', arrH: 10, arrM: 0, depH: 10, depM: 10, seq: 2 } // Takes 2 hours
]);
const t11_fast = createTestTrain('FAST', 'Fast Train', [
  { code: 'I', name: 'India', arrH: 9, arrM: 0, depH: 9, depM: 10, seq: 1 }, // Enters section later
  { code: 'J', name: 'Juliet', arrH: 9, arrM: 30, depH: 9, depM: 40, seq: 2 } // Exits section earlier (30 mins vs 2 hours)
]);
const res11 = detectOperationalConflicts([t11_slow, t11_fast]);
const ev11 = findEvent(res11, 'SECTION_OVERTAKING', 'Between');
assert("Test 11a: SECTION_OVERTAKING detected", !!ev11, ev11 ? undefined : `Found: ${JSON.stringify(res11.map(e=>e.type))}`);
assert("Test 11b: Event is confirmed", ev11?.confirmed === true);
assert("Test 11c: Section overtake exposes overlap window", !!ev11?.windowStart && !!ev11?.windowEnd && ev11.windowStart.getTime() <= ev11.windowEnd.getTime());

// ============================================================================
// SUMMARY
// ============================================================================
console.log("\n" + "=".repeat(50));
console.log(`RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
console.log("=".repeat(50));

if (failCount > 0) {
  // exitCode (not exit()) so all buffered output flushes first.
  process.exitCode = 1;
}