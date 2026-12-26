const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    contract: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contract',
      required: [true, 'Contract reference is required'],
      index: true,
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reviewer reference is required'],
      index: true,
    },
    reviewee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reviewee reference is required'],
      index: true,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be between 1 and 5'],
      max: [5, 'Rating must be between 1 and 5'],
      validate: {
        validator: Number.isInteger,
        message: 'Rating must be an integer between 1 and 5',
      },
    },
    comment: {
      type: String,
      default: '',
      trim: true,
      maxlength: [2000, 'Comment must be at most 2000 characters long'],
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

reviewSchema.index({ contract: 1, reviewer: 1 }, { unique: true });

reviewSchema.pre('validate', function preventSelfReview() {
  if (this.reviewer && this.reviewee && this.reviewer.equals(this.reviewee)) {
    this.invalidate('reviewee', 'Users cannot review themselves');
  }
});

module.exports = mongoose.model('Review', reviewSchema);
