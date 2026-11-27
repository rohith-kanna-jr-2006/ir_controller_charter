import mongoose, { Schema, Document } from 'mongoose';

export type ShiftWindow = '00-08' | '08-16' | '16-24';
export type BlockType = 'SINGLE' | 'DOUBLE' | 'LOOP';
export type BlockDirection = 'UP' | 'DOWN';
export type BlockStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface ILineBlock extends Document {
  section: string;
  blockType: BlockType;
  startKm: number;
  endKm: number;
  direction: BlockDirection;
  status: BlockStatus;
  shift: ShiftWindow;
  createdAt: Date;
  updatedAt: Date;
}

const LineBlockSchema = new Schema<ILineBlock>(
  {
    section: { type: String, required: true },
    blockType: { type: String, enum: ['SINGLE', 'DOUBLE', 'LOOP'], required: true },
    startKm: { type: Number, required: true, min: 0 },
    endKm: { type: Number, required: true, min: 0 },
    direction: { type: String, enum: ['UP', 'DOWN'], required: true },
    status: { type: String, enum: ['ACTIVE', 'COMPLETED', 'CANCELLED'], required: true, default: 'ACTIVE' },
    shift: { type: String, enum: ['00-08', '08-16', '16-24'], required: true },
  },
  { timestamps: true }
);

LineBlockSchema.index({ section: 1, shift: 1 });

export default mongoose.model<ILineBlock>('LineBlock', LineBlockSchema);
