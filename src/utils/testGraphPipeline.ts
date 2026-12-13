// Chart vs PDF shared-pipeline regression tests.
// Verifies identical trajectories and correct conflict detection.

import { TrainPath, Station, ChartConfig } from '../../types';
import { prepareGraphTrajectories, getChartTrajectoriesForDetection } from './graphDataPipeline';
import { detectOperationalConflicts } from './operationalConflictEngine';

let pass = 0, fail = 0;
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) { console.log(`✓ ${name}`); pass++; }
  else { console.log(`✗ ${name}${detail ? ' — ' + detail : ''}`); fail++; }
}
const d = (h: number, m: number) => new Date(2026, 5, 12, h, m);

// Active board: Erode (ED) + Tiruppur (TUP)
const displayStations: Station[] = [
  { id: 'ED_SEC', code: 'ED', name: 'Erode', km: 0 },
  { id: 'TUP_SEC', code: 'TUP', name: 'Tiruppur', km: 12 },
];
const config: ChartConfig = { zone: 'TZ', division: 'DV', board: 'ED', date: '2026-06-12', shift: 'ALL_DAY', startTime: 0, duration: 24 };

// Train A: ED->TUP (forward). Has an out-of-board MAS stop that must be dropped.
const trainA: TrainPath = {
  id: 'T-12673', trainNumber: '12673', trainName: 'Cheran Express', type: 'EXPRESS', priority: 'P2', daysOfService: [0,1,2,3,4,5,6],
  stops: [
    { stationCode: 'ED', stationName: 'Erode', stationId: 'ED_SEC', arrival: '08:00', departure: '08:20', day: 1, sequence: 1, arrivalTime: d(8,0), departureTime: d(8,20) } as any,
    { stationCode: 'MAS', stationName: 'Masina', stationId: 'MAS_SEC', arrival: '08:40', departure: '08:42', day: 1, sequence: 2, arrivalTime: d(8,40), departureTime: d(8,42) } as any,
    { stationCode: 'TUP', stationName: 'Tiruppur', stationId: 'TUP_SEC', arrival: '09:00', departure: '09:05', day: 1, sequence: 3, arrivalTime: d(9,0), departureTime: d(9,5) } as any,
  ]
} as any;
// Train B: TUP->ED (reverse). Overlaps A at ED 08:10-08:20.
const trainB: TrainPath = {
  id: 'T-12674', trainNumber: '12674', trainName: 'Cheran Return', type: 'EXPRESS', priority: 'P2', daysOfService: [0,1,2,3,4,5,6],
  stops: [
    { stationCode: 'TUP', stationName: 'Tiruppur', stationId: 'TUP_SEC', arrival: '08:50', departure: '08:55', day: 1, sequence: 1, arrivalTime: d(8,50), departureTime: d(8,55) } as any,
    { stationCode: 'ED', stationName: 'Erode', stationId: 'ED_SEC', arrival: '08:10', departure: '08:30', day: 1, sequence: 2, arrivalTime: d(8,10), departureTime: d(8,30) } as any,
  ]
} as any;
// Train C: Same direction, no overlap.
const trainC: TrainPath = {
  id: 'T-70001', trainNumber: '70001', trainName: 'Quiet Local', type: 'EXPRESS', priority: 'P5', daysOfService: [0,1,2,3,4,5,6],
  stops: [
    { stationCode: 'ED', stationName: 'Erode', stationId: 'ED_SEC', arrival: '14:00', departure: '14:10', day: 1, sequence: 1, arrivalTime: d(14,0), departureTime: d(14,10) } as any,
    { stationCode: 'TUP', stationName: 'Tiruppur', stationId: 'TUP_SEC', arrival: '14:30', departure: '14:35', day: 1, sequence: 2, arrivalTime: d(14,30), departureTime: d(14,35) } as any,
  ]
} as any;
// Train OffBoard: No on-board presence — must be dropped.
const trainOffBoard: TrainPath = {
  id: 'T-99999', trainNumber: '99999', trainName: 'Off Board', type: 'EXPRESS', priority: 'P5', daysOfService: [0,1,2,3,4,5,6],
  stops: [
    { stationCode: 'XYZ', stationName: 'Nowhere', stationId: 'XYZ_SEC', arrival: '08:00', departure: '08:05', day: 1, sequence: 1, arrivalTime: d(8,0), departureTime: d(8,5) } as any,
    { stationCode: 'Q', stationName: 'Elsewhere', stationId: 'Q_SEC', arrival: '08:10', departure: '08:15', day: 1, sequence: 2, arrivalTime: d(8,10), departureTime: d(8,15) } as any,
  ]
} as any;

console.log('=== CHART VS PDF TRAJECTORY EQUALITY ===');

const inputs = [trainA, trainB, trainC, trainOffBoard];
const chartPrep = prepareGraphTrajectories(inputs, displayStations, config);
const pdfPrep = prepareGraphTrajectories(inputs, displayStations, config);

// 1. Off-board train dropped, on-board trains kept.
const numbers = chartPrep.trains.map(t => t.number).sort();
assert('off-board train dropped', !numbers.includes('99999'), `kept: ${numbers.join(',')}`);
assert('on-board trains retained', numbers.includes('12673') && numbers.includes('12674') && numbers.includes('70001'));

// 2. Board filtering removed MAS stop but kept ED->TUP.
const aPrep = chartPrep.trains.find(t => t.number === '12673')!;
const aCodes = aPrep.stops.map(s => s.stationCode).join('->');
assert('train A board-filtered to ED->TUP (MAS dropped)', aCodes === 'ED->TUP', `got ${aCodes}`);

// 3. Chart and PDF prepared trajectories are identical.
assert('chart & PDF train identities identical', chartPrep.trains.map(t=>t.number).join() === pdfPrep.trains.map(t=>t.number).join());
const trajKey = (trains: any[]) => JSON.stringify(trains.map(t => ({
  number: t.number,
  stops: t.stops.map(s => ({ code: s.stationCode, arr: s.arrivalTime.getTime() })),
})));
assert('chart & PDF station sequences + timestamps identical', trajKey(chartPrep.trains) === trajKey(pdfPrep.trains));

// 4. Originals not mutated.
assert('original train A still has 3 stops', trainA.stops!.length === 3);

console.log('\n=== CONFLICT DETECTION ON PREPARED TRAJECTORIES ===');
const chartTrajForDetect = getChartTrajectoriesForDetection(chartPrep);
const pdfTrajForDetect = getChartTrajectoriesForDetection(pdfPrep);
const cEvents = detectOperationalConflicts(chartTrajForDetect);
const pEvents = detectOperationalConflicts(pdfTrajForDetect);

// Compare event sets (type, location, train pair)
const key = (e: any) => [e.type, e.location, [e.train1, e.train2].sort().join('|')].join('#');
assert('chart & PDF produce identical conflict sets',
  cEvents.map(key).sort().join() === pEvents.map(key).sort().join(),
  `chart=${cEvents.length} pdf=${pEvents.length}`);

// Verify the crossing exists and is confirmed
const crossing = cEvents.find(e => e.type === 'CROSSING' && e.location.includes('Erode'));
assert('CROSSING detected at Erode', !!crossing);
assert('Erode crossing involves 12673 & 12674', !!crossing && crossing.train1.includes('12673') && crossing.train2.includes('12674'));
assert('Erode crossing is confirmed', crossing?.confirmed === true);

// Verify no false events from trainC or off-board train
assert('quiet train (70001) generates NO event', !cEvents.find(e => e.train1.includes('70001') || e.train2.includes('70001')));
assert('off-board train (99999) generates NO event', !cEvents.find(e => e.train1.includes('99999') || e.train2.includes('99999')));

console.log('\n=== DEDUPLICATION & CONTINUOUS OVERLAP ===');
// Train D: ED->TUP (long)
// Train E: TUP->ED (overlaps at TUP only)
const trainD: TrainPath = {
  id: 'T-12680', trainNumber: '12680', trainName: 'Multi A', type: 'EXPRESS', priority: 'P2', daysOfService: [0,1,2,3,4,5,6],
  stops: [
    { stationCode: 'ED', stationName: 'Erode', stationId: 'ED_SEC', arrival: '08:00', departure: '09:00', day: 1, sequence: 1, arrivalTime: d(8,0), departureTime: d(9,0) } as any,
    { stationCode: 'TUP', stationName: 'Tiruppur', stationId: 'TUP_SEC', arrival: '09:30', departure: '10:00', day: 1, sequence: 2, arrivalTime: d(9,30), departureTime: d(10,0) } as any,
  ]
} as any;
const trainE: TrainPath = {
  id: 'T-12681', trainNumber: '12681', trainName: 'Multi B', type: 'EXPRESS', priority: 'P2', daysOfService: [0,1,2,3,4,5,6],
  stops: [
    { stationCode: 'TUP', stationName: 'Tiruppur', stationId: 'TUP_SEC', arrival: '09:10', departure: '09:20', day: 1, sequence: 1, arrivalTime: d(9,10), departureTime: d(9,20) } as any,
    { stationCode: 'ED', stationName: 'Erode', stationId: 'ED_SEC', arrival: '09:30', departure: '09:40', day: 1, sequence: 2, arrivalTime: d(9,30), departureTime: d(9,40) } as any,
  ]
} as any;
const multiInputs = [trainD, trainE];
const multiPrep = prepareGraphTrajectories(multiInputs, displayStations, config);
const multiEvents = detectOperationalConflicts(getChartTrajectoriesForDetection(multiPrep));
const edEvents = multiEvents.filter(e => e.location.includes('Erode'));
const tupEvents = multiEvents.filter(e => e.location.includes('Tiruppur'));
assert('ED event count (1)', edEvents.length === 1);
assert('TUP event count (1)', tupEvents.length === 1);
assert('TUP event is SECTION_CROSSING (opposite directions)', tupEvents.some(e => e.type === 'SECTION_CROSSING'), `found ${tupEvents.map(e=>e.type).join(', ')}`);

// Negative test: mutate one trajectory and verify equality fails
const mutatedPrep = { ...chartPrep, trains: chartPrep.trains.map(t => ({...t, number: t.number + '_MUTATED'})) } as any;
const mutatedTraj = getChartTrajectoriesForDetection(mutatedPrep);
const mutatedEvents = detectOperationalConflicts(mutatedTraj);
assert('Negative test: mutated trajectories NOT equal', JSON.stringify(mutatedEvents.map(key)) !== JSON.stringify(cEvents.map(key)), 'mutation detected');

console.log('\n' + '='.repeat(50));
console.log(`RESULTS: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;