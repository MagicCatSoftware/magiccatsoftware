import mongoose from 'mongoose';
const { Schema } = mongoose;


// ...
const LedgerEntrySchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  type: { type: String, enum: ['Income', 'Expense'], required: true },
  description: { type: String, trim: true },
  projectId: { type: String },
  projectName: { type: String },
  amount: { type: Number, required: true }, // cents
  currency: { type: String, default: 'cad' },
  date: { type: Date, default: () => new Date() },
  descriptionExtId: { type: String, index: true }, // <-- add this
}, { timestamps: true });


export default mongoose.model('LedgerEntry', LedgerEntrySchema);