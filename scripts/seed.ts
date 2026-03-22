import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { Train } from '../server/models/Train';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/indian-railways';

async function main() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('Connected to', MONGODB_URI);

    const train = new Train({
      id: `T-${Date.now()}`,
      trainNumber: '99999',
      trainName: 'Internal Test Service',
      type: 'EXPRESS',
      color: '#4f46e5',
      priority: 'P5',
      daysOfService: [1, 3, 5],
      stops: [
        {
          stationId: 'TVC',
          stationCode: 'TVC',
          stationName: 'Thiruvananthapuram',
          arrival: '10:00',
          departure: '10:10',
          day: 1,
          sequence: 1,
          arrivalTime: new Date(),
          departureTime: new Date()
        }
      ]
    });

    await train.save();
    console.log('✓ Successfully inserted seed train:', train.trainNumber);
  } catch (err) {
    console.error('✗ Seed error:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

main();
