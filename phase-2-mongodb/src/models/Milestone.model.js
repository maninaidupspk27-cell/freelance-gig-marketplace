const mongoose = require('mongoose');

const milestoneSchema = new mongoose.Schema(
  {
    contract: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contract',
      required: [true, 'Contract reference is required'],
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
      default: '',
      trim: true,
      maxlength: [3000, 'Description must be at most 3000 characters long'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    dueDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      default: 'pending',
      enum: {
        values: ['pending', 'submitted', 'approved', 'rejected'],
        message: 'Status must be pending, submitted, approved, or rejected',
      },
      index: true,
    },
    deliverablePath: {
      type: String,
      default: null,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    approvedAt: {
      type: Date,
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

milestoneSchema.index({ contract: 1, status: 1 });

module.exports = mongoose.model('Milestone', milestoneSchema);
