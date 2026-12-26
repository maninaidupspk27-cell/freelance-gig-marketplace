const mongoose = require('mongoose');

const gigSchema = new mongoose.Schema(
  {
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Client reference is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters long'],
      maxlength: [150, 'Title must be at most 150 characters long'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters long'],
      maxlength: [5000, 'Description must be at most 5000 characters long'],
    },
    budget: {
      type: Number,
      required: [true, 'Budget is required'],
      min: [0.01, 'Budget must be greater than 0'],
    },
    deadline: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      default: 'open',
      enum: {
        values: ['open', 'in_progress', 'completed', 'cancelled'],
        message: 'Status must be open, in_progress, completed, or cancelled',
      },
      index: true,
    },
    skills: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Skill',
      },
    ],
    attachmentPath: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

gigSchema.index({ status: 1, budget: 1 });
gigSchema.index({ createdAt: -1 });
gigSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Gig', gigSchema);
