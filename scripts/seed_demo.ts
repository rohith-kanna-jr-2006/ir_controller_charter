
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { Train } from '../server/models/Train';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/indian-railways';

function getAbsoluteMinutes(hours: number, minutes: number, day: number = 1): number {
  return (day - 1) * 1440 + hours * 60 + minutes;
}

function createDate(hours: number, minutes: number, dayOffset: number = 0): Date {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  if (dayOffset > 0) {
    date.setDate(date.getDate() + dayOffset);
  }
  return date;
}

const TEST_TRAINS = [
  {
    id: "train-12624",
    trainNumber: "12624",
    trainName: "MGR Chennai Central Mail",
    type: "SUPERFAST",
    color: "#e11d48", 
    priority: "P3",
    daysOfService: [0, 1, 2, 3, 4, 5, 6],
    stops: [
      {
        stationId: "TVC",
        stationCode: "TVC",
        stationName: "Thiruvananthapuram Central",
        arrival: "15:00",
        departure: "15:00",
        day: 1,
        sequence: 1,
        arrivalTime: createDate(15, 0),
        departureTime: createDate(15, 0)
      },
      {
        stationId: "QLN",
        stationCode: "QLN",
        stationName: "Kollam Junction",
        arrival: "15:58",
        departure: "16:01",
        day: 1,
        sequence: 2,
        arrivalTime: createDate(15, 58),
        departureTime: createDate(16, 1)
      },
      {
        stationId: "KYJ",
        stationCode: "KYJ",
        stationName: "Kayamkulam Junction",
        arrival: "16:38",
        departure: "16:40",
        day: 1,
        sequence: 3,
        arrivalTime: createDate(16, 38),
        departureTime: createDate(16, 40)
      },
      {
        stationId: "KTYM",
        stationCode: "KTYM",
        stationName: "Kottayam",
        arrival: "17:47",
        departure: "17:50",
        day: 1,
        sequence: 4,
        arrivalTime: createDate(17, 47),
        departureTime: createDate(17, 50)
      },
      {
        stationId: "ERN",
        stationCode: "ERN",
        stationName: "Ernakulam Town",
        arrival: "19:15",
        departure: "19:20",
        day: 1,
        sequence: 5,
        arrivalTime: createDate(19, 15),
        departureTime: createDate(19, 20)
      }
    ]
  },
  {
    id: "train-12431",
    trainNumber: "12431",
    trainName: "Rajdhani Express",
    type: "RAJDHANI",
    color: "#dc2626", 
    priority: "P1",
    daysOfService: [2, 4, 5], 
    stops: [
      {
        stationId: "TVC",
        stationCode: "TVC",
        stationName: "Thiruvananthapuram Central",
        arrival: "19:15",
        departure: "19:15",
        day: 1,
        sequence: 1,
        arrivalTime: createDate(19, 15),
        departureTime: createDate(19, 15)
      },
      {
        stationId: "QLN",
        stationCode: "QLN",
        stationName: "Kollam Junction",
        arrival: "20:11",
        departure: "20:13",
        day: 1,
        sequence: 2,
        arrivalTime: createDate(20, 11),
        departureTime: createDate(20, 13)
      },
      {
        stationId: "ERS",
        stationCode: "ERS",
        stationName: "Ernakulam Junction",
        arrival: "22:50",
        departure: "22:55",
        day: 1,
        sequence: 3,
        arrivalTime: createDate(22, 50),
        departureTime: createDate(22, 55)
      },
      {
        stationId: "TCR",
        stationCode: "TCR",
        stationName: "Thrissur",
        arrival: "00:12",
        departure: "00:15",
        day: 2,
        sequence: 4,
        arrivalTime: createDate(0, 12, 1),
        departureTime: createDate(0, 15, 1)
      }
    ]
  },
  {
    id: "train-22630",
    trainNumber: "22630",
    trainName: "Intercity Express",
    type: "SUPERFAST",
    color: "#059669", 
    priority: "P4",
    daysOfService: [0, 1, 2, 3, 4, 5, 6],
    stops: [
      {
        stationId: "TEN",
        stationCode: "TEN",
        stationName: "Tirunelveli Junction",
        arrival: "06:00",
        departure: "06:00",
        day: 1,
        sequence: 1,
        arrivalTime: createDate(6, 0),
        departureTime: createDate(6, 0)
      },
      {
        stationId: "VPT",
        stationCode: "VPT",
        stationName: "Virudhunagar Junction",
        arrival: "07:28",
        departure: "07:30",
        day: 1,
        sequence: 2,
        arrivalTime: createDate(7, 28),
        departureTime: createDate(7, 30)
      },
      {
        stationId: "MDU",
        stationCode: "MDU",
        stationName: "Madurai Junction",
        arrival: "08:20",
        departure: "08:25",
        day: 1,
        sequence: 3,
        arrivalTime: createDate(8, 20),
        departureTime: createDate(8, 25)
      },
      {
        stationId: "DG",
        stationCode: "DG",
        stationName: "Dindigul Junction",
        arrival: "09:45",
        departure: "09:45",
        day: 1,
        sequence: 4,
        arrivalTime: createDate(9, 45),
        departureTime: createDate(9, 45)
      }
    ]
  }
];

async function main() {
  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(MONGODB_URI);
    console.log('✓ Successfully connected to', MONGODB_URI);

    console.log('Clearing existing test data (if any)...');
    const testNumbers = TEST_TRAINS.map(t => t.trainNumber);
    await Train.deleteMany({ trainNumber: { $in: testNumbers } });

    console.log('Inserting comprehensive test data...');
    for (const trainData of TEST_TRAINS) {
      const train = new Train(trainData);
      await train.save();
      console.log(`  + Inserted Train ${train.trainNumber}: ${train.trainName}`);
    }

    console.log('\n✓ Seeding complete! You added 3 realistic train services.');
  } catch (err) {
    console.error('✗ Seed error:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

main();
