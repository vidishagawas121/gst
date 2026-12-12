import mongoose, { Schema, Document } from 'mongoose';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'print'
  | 'export'
  | 'approve'
  | 'reports';

export interface ModulePermission {
  module: string;
  actions: PermissionAction[];
}

export interface IRole extends Document {
  name: string;
  description?: string;
  isSystem: boolean;
  permissions: ModulePermission[];
  createdAt: Date;
  updatedAt: Date;
}

const ModulePermissionSchema = new Schema<ModulePermission>(
  {
    module: { type: String, required: true },
    actions: [{ type: String, enum: ['view', 'create', 'edit', 'delete', 'print', 'export', 'approve', 'reports'] }],
  },
  { _id: false },
);

const RoleSchema = new Schema<IRole>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, trim: true },
    isSystem: { type: Boolean, default: false },
    permissions: [ModulePermissionSchema],
  },
  { timestamps: true },
);

export const Role = mongoose.model<IRole>('Role', RoleSchema);
