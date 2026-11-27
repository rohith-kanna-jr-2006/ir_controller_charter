import mongoose, { Schema, Document } from 'mongoose';

interface ICautionOrder extends Document {
  stationCode: string;
  section: string;
  type: 'SLOW' | 'STOP' | 'ENGINEERING';
  startTime: Date;
  endTime: Date;
  reason: string;
  createdBy: string;
  shift: '00-08' | '08-16' | '16-24';
}

const CautionOrderSchema = new Schema<ICautionOrder>({ // Schema definition will go here });

CautionOrderSchema.index({ stationCode: 1, section: 1, shift: 1 });

export default mongoose.model<ICautionOrder>('CautionOrder', CautionOrderSchema);