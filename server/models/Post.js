// server/models/Post.js
import mongoose from 'mongoose';
const PostSchema = new mongoose.Schema({
  title: { type: String, required: true },
  slug: { type: String, required: true, unique: true, index: true },
  summary: String,
  content: String,        // markdown or html
  tags: [String],
  coverImageUrl: String,
  published: { type: Boolean, default: false, index: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
export default mongoose.model('Post', PostSchema);