import * as fs from 'fs';
import { detectOperationalConflicts } from './src/utils/operationalConflictEngine';
import { TrainPath } from './types';

const createTime = (hour: number, min: number): Date => new Date(2026, 5, 1, hour, min);

const synthTrainA: TrainPath = {
  id: 'T-12673',
  trainNumber: '12673',
  trainName: 'Cheran Express',
  type: 'EXPRESS',
  priority: 'P2',
  daysOfService: [0, 1, 2, 3, 4, 5, 6],
  stops: [
    { stationCode: 'ED', stationName: 'Erode', stationId: 'ED_SEC', arrival: '08:00', departure: '08:20', day: 1, sequence: 1, arrivalTime: createTime(8, 0), departureTime: createTime(8, 20) } as any,
    { stationCode: 'TUP', stationName: 'Tiruppur', stationId: 'TUP_SEC', arrival: '09:00', departure: '09:05', day: 1, sequence: 2, arrivalTime: createTime(9, 0), departureTime: createTime(9, 5) } as any,
  ]
};

const synthTrainB: TrainPath = {
  id: 'T-12674',
  trainNumber: '12674',
  trainName: 'Cheran Return',
  type: 'EXPRESS',
  priority: 'P2',
  daysOfService: [0, 1, 2, 3, 4, 5, 6],
  stops: [
    { stationCode: 'TUP', stationName: 'Tiruppur', stationId: 'TUP_SEC', arrival: '08:50', departure: '08:55', day: 1, sequence: 1, arrivalTime: createTime(8, 50), departureTime: createTime(8, 55) } as any,
    { stationCode: 'ED', stationName: 'Erode', stationId: 'ED_SEC', arrival: '08:10', departure: '08:30', day: 1, sequence: 2, arrivalTime: createTime(8, 10), departureTime: createTime(8, 30) } as any,
  ]
};

const activeTrains = [synthTrainA, synthTrainB];
const selectedTrain = synthTrainA;
const operationalConflicts = detectOperationalConflicts(activeTrains);

const uniqueConflicts = operationalConflicts
  .filter(c =>
    c.train1.includes(selectedTrain.trainNumber) ||
    c.train2.includes(selectedTrain.trainNumber)
  )
  .map(c => {
    const isTargetFirst = c.train1.includes(selectedTrain.trainNumber);
    const otherLabel = isTargetFirst ? c.train2 : c.train1;
    const otherNumber = otherLabel.split(' - ')[0];
    const otherName = otherLabel.split(' - ').slice(1).join(' - ');
    const details = c.reason || c.type;

    return {
      otherTrain: otherNumber,
      otherName,
      type: c.type,
      details,
      time: c.time,
      location: c.location,
      windowStart: c.windowStart,
      windowEnd: c.windowEnd,
    };
  })
  .sort((a, b) => a.time.getTime() - b.time.getTime());

const numCrossings = uniqueConflicts.filter(c => c.type.includes('CROSSING')).length;
const numOvertakes = uniqueConflicts.filter(c => c.type.includes('OVERTAKE')).length;

const html = `
<!DOCTYPE html>
<html>
<head>
  <title>12673_Cheran_Express_PrintGraphReport</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; padding: 30px; color: #1a1a1a; }
    h1 { font-size: 24px; font-weight: 800; border-bottom: 3px solid #000; padding-bottom: 10px; }
    table { border-collapse: collapse; width: 100%; margin-top: 10px; }
    th, td { border: 1px solid #e2e8f0; padding: 12px; font-size: 13px; text-align: left; }
    th { background: #f1f5f9; font-weight: 800; text-transform: uppercase; font-size: 11px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 800; }
    .badge-crossing { background: #dcfce7; color: #15803d; }
  </style>
</head>
<body>
  <h1>12673 - Cheran Express</h1>

  <h2>Detected Operational Conflicts</h2>
  <div>Total: ${numCrossings} Crossings, ${numOvertakes} Overtakes</div>

  <table>
    <thead>
      <tr>
        <th>Time / Window</th>
        <th>Event Type</th>
        <th>Location</th>
        <th>Conflicting Train</th>
        <th>Operation Logic</th>
      </tr>
    </thead>
    <tbody>
      ${uniqueConflicts.map(c => {
        const isSection = c.type.startsWith('SECTION') || c.type === 'UNCONFIRMED';
        const fmtT = (d: Date) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
        const timeCell = (isSection && c.windowStart && c.windowEnd)
          ? `${fmtT(c.windowStart)} – ${fmtT(c.windowEnd)} (window)`
          : fmtT(c.time);

        return `
          <tr>
            <td>${timeCell}</td>
            <td><span class="badge badge-crossing">${c.type}</span></td>
            <td>${c.location}</td>
            <td>${c.otherTrain} - ${c.otherName}</td>
            <td>${c.details}</td>
          </tr>
        `;
      }).join('')}
    </tbody>
  </table>
</body>
</html>
`;

fs.writeFileSync('sample_conflict_report.html', html);
console.log('✓ Generated sample_conflict_report.html');
console.log(`  Unique conflicts found: ${uniqueConflicts.length}`);
uniqueConflicts.forEach(c => {
  console.log(`  - [${c.type}] ${c.location} with ${c.otherTrain} @ ${c.time.toISOString()}`);
});
