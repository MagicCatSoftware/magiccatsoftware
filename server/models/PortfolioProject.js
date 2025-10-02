// PortfolioProject.js
import mongoose from 'mongoose';
const PortfolioSchema = new mongoose.Schema({
  title: String,
  slug: { type: String, unique: true },
  summary: String,
  images: [String],
  url: String,
  role: String,
  technologies: [String],
  published: { type: Boolean, default: true }
}, { timestamps: true });
export default mongoose.model('PortfolioProject', PortfolioSchema);