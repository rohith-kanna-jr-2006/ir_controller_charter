import mongoose, { Schema, Document } from 'mongoose';

interface ILineBlock extends Document {
  section: string;
  blockType: 'SINGLE' | 'DOUBLE' | 'LOOP';
  startKm: number;
  endKm: number;
  direction: 'UP' | 'DOWN';
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  shift: '00-08' | '08-16' | '16-24';
}

const LineBlockSchema = new Schema<ILineBlock>({ // Schema fields will go here });

LineBlockSchema.index({ section: 1, shift: 1 });

export default mongoose.model<ILineBlock>('LineBlock', LineBlockSchema);