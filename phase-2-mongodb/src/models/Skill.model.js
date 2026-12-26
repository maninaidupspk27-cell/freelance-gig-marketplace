const mongoose = require('mongoose');

const skillSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Skill name is required'],
      trim: true,
      minlength: [1, 'Skill name cannot be empty'],
      maxlength: [60, 'Skill name must be at most 60 characters long'],
    },
    nameNormalized: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.nameNormalized;
        delete ret.__v;
        return ret;
      },
    },
  }
);

skillSchema.pre('validate', function normalizeName() {
  if (typeof this.name === 'string') {
    this.nameNormalized = this.name.trim().toLowerCase();
  }
});

module.exports = mongoose.model('Skill', skillSchema);
