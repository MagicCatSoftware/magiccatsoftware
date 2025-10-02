// server/models/Project.js
import mongoose from 'mongoose';
const { Schema } = mongoose;

const QuoteSchema = new Schema({
  amount_cents: { type: Number, required: true },   // integer cents
  currency:     { type: String, default: 'cad' },   // e.g., 'cad', 'usd'
  priceId:      { type: String, default: '' },      // Stripe Price ID (optional)
  notes:        { type: String, default: '' },
  createdBy:    { type: Schema.Types.ObjectId, ref: 'User' },
  createdAt:    { type: Date, default: () => new Date() },
}, { _id: false });

const ProjectSchema = new Schema({
  user:        { type: Schema.Types.ObjectId, ref: 'User', index: true, required: true },
  name:        { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  templateId:  { type: String, default: '' },
  status: {
    type: String,
    enum: ['draft', 'pending_quote', 'quoted', 'pending_payment', 'active', 'completed', 'canceled'],
    default: 'pending_quote',
    index: true,
  },
  quote:       { type: QuoteSchema, default: null },
}, { timestamps: true });

export default mongoose.model('Project', ProjectSchema);
