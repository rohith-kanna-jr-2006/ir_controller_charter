import mongoose, { Schema, Document } from 'mongoose';

export type ShiftWindow = '00-08' | '08-16' | '16-24';
export type CautionType = 'SLOW' | 'STOP' | 'ENGINEERING';

export interface ICautionOrder extends Document {
  stationCode: string;
  section: string;
  type: CautionType;
  startTime: Date;
  endTime: Date;
  reason: string;
  createdBy: string;
  shift: ShiftWindow;
  createdAt: Date;
  updatedAt: Date;
}

const CautionOrderSchema = new Schema<ICautionOrder>(
  {
    stationCode: { type: String, required: true },
    section: { type: String, required: true },
    type: { type: String, enum: ['SLOW', 'STOP', 'ENGINEERING'], required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    reason: { type: String, required: true },
    createdBy: { type: String, required: true },
    shift: { type: String, enum: ['00-08', '08-16', '16-24'], required: true },
  },
  { timestamps: true }
);

CautionOrderSchema.index({ stationCode: 1, section: 1, shift: 1 });

export default mongoose.model<ICautionOrder>('CautionOrder', CautionOrderSchema);
