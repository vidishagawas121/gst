import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IUser extends Document {
  username: string;
  fullName: string;
  email?: string;
  phone?: string;
  passwordHash: string;
  roleId: Types.ObjectId;
  companyIds: Types.ObjectId[];
  defaultCompanyId?: Types.ObjectId;
  isActive: boolean;
  mustChangePassword: boolean;
  legacyRight?: string;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    companyIds: [{ type: Schema.Types.ObjectId, ref: 'Company' }],
    defaultCompanyId: { type: Schema.Types.ObjectId, ref: 'Company' },
    isActive: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: false },
    legacyRight: { type: String },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

export const User = mongoose.model<IUser>('User', UserSchema);
