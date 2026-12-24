import mongoose, { Model, Schema, Types } from 'mongoose';

export interface IWallet {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  initialBalance: number;
  lockVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const walletSchema = new Schema<IWallet>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    initialBalance: { type: Number, required: true, min: 0 },
    lockVersion: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);

walletSchema.index({ userId: 1, name: 1 }, { unique: true });

export const Wallet: Model<IWallet> =
  mongoose.models.Wallet || mongoose.model<IWallet>('Wallet', walletSchema);
