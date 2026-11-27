import mongoose from 'mongoose';

const attachmentSchema = new mongoose.Schema({
  fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
  filename: { type: String, required: true },
  contentType: { type: String, required: true },
  size: { type: Number, required: true },
  kind: { type: String, enum: ['image', 'pdf'], required: true }
}, { _id: false });

const postSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 220 },
  category: { type: String, default: 'General', maxlength: 60 },
  body: { type: String, required: true, maxlength: 20000 },
  eventDate: { type: Date, default: null },
  eventTime: { type: String, default: '' },
  venue: { type: String, default: '', maxlength: 220 },
  attachments: { type: [attachmentSchema], default: [] },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  author: { type: String, default: 'Panchayat Office' }
}, { timestamps: true });

postSchema.index({ status: 1, createdAt: -1 });
export const Post = mongoose.model('Post', postSchema);
