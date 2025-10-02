// ClientProject.js
import mongoose from 'mongoose';
const ClientProjectSchema = new mongoose.Schema({
  title: String,
  description: String,
  clientIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  links: [{ label: String, url: String }],
  files: [String],
  status: { type: String, enum: ['new','active','on_hold','done'], default: 'new' }
}, { timestamps: true });
export default mongoose.model('ClientProject', ClientProjectSchema)