const mongoose = require('mongoose');

const bidSchema = new mongoose.Schema(
  {
    gig: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Gig',
      required: [true, 'Gig reference is required'],
      index: true,
    },
    freelancer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Freelancer reference is required'],
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Bid amount is required'],
      min: [0.01, 'Bid amount must be greater than 0'],
    },
    deliveryDays: {
      type: Number,
      required: [true, 'Delivery days is required'],
      min: [1, 'Delivery days must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'Delivery days must be an integer',
      },
    },
    proposal: {
      type: String,
      required: [true, 'Proposal is required'],
      trim: true,
      minlength: [10, 'Proposal must be at least 10 characters long'],
      maxlength: [3000, 'Proposal must be at most 3000 characters long'],
    },
    status: {
      type: String,
      default: 'pending',
      enum: {
        values: ['pending', 'accepted', 'rejected', 'withdrawn'],
        message: 'Status must be pending, accepted, rejected, or withdrawn',
      },
      index: true,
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

// Prevent duplicate bids from the same freelancer on the same gig.
bidSchema.index({ gig: 1, freelancer: 1 }, { unique: true });

module.exports = mongoose.model('Bid', bidSchema);
