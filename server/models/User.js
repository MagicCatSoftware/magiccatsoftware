// server/models/User.js
import mongoose from 'mongoose';
const { Schema } = mongoose;

const UserSchema = new Schema({
  email: { type: String, lowercase: true, trim: true, index: { unique: true, sparse: true } },
  name: { type: String, trim: true },
  avatarUrl: String,

  provider: String,
  providerId: String,

  role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
  siteOwner: { type: Boolean, default: false, index: true },

  stripeCustomerId: String,
}, { timestamps: true });

export default mongoose.model('User', UserSchema);




