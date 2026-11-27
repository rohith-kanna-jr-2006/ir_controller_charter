import mongoose, { Schema, Document } from 'mongoose';

export interface IStop {
  stationCode: string;
  stationName: string;
  arrival: string; // HH:MM
  departure: string; // HH:MM
  day: number; // 1, 2, 3...
  sequence: number; // Order of stops
  stationId: string;
  arrivalTime: Date;
  departureTime: Date;
}

export interface ITrain extends Document {
  id: string; // Keep for internal tracking
  trainNumber: string;
  trainName: string;
  type: string; // Express / Passenger / Goods
  priority: string; // P1–P9
  direction?: 'UP' | 'DOWN';
  daysOfService: number[]; // 0–6 for Sun–Sat
  stops: IStop[];
  color?: string;
  createdAt: Date;
  updatedAt: Date;
}

const StopSchema = new Schema<IStop>(
  {
    stationCode: { type: String, required: true },
    stationName: { type: String, required: true },
    arrival: { type: String, required: true },
    departure: { type: String, required: true },
    day: { type: Number, required: true },
    sequence: { type: Number, required: true },
    stationId: { type: String, required: true },
    arrivalTime: { type: Date, required: true },
    departureTime: { type: Date, required: true },
  },
  { _id: false }
);

const TrainSchema = new Schema<ITrain>(
  {
    id: { type: String, required: true, unique: true, index: true },
    trainNumber: { type: String, required: true, unique: true, index: true },
    trainName: { type: String, required: true },
    type: { type: String, required: true },
    priority: { type: String, required: true },
    direction: { type: String, enum: ['UP', 'DOWN'] },
    daysOfService: { type: [Number], required: true },
    stops: { type: [StopSchema], required: true },
    color: { type: String },
  },
  { timestamps: true }
);

// Create indexes for common filtering and sorting patterns
TrainSchema.index({ type: 1 });
TrainSchema.index({ priority: 1 });
TrainSchema.index({ createdAt: -1 });
// Compound index for registry view sorting
TrainSchema.index({ priority: 1, trainNumber: 1 });

export const Train = mongoose.model<ITrain>('Train', TrainSchema);
