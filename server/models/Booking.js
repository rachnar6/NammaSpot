const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  mallId: { type: mongoose.Schema.Types.ObjectId, ref: 'Mall', required: true },
  slotNumber: { type: String, required: true },
  startTime: { type: Date, required: true },
  endTime: { type: Date, required: true },
  status: { 
    type: String, 
    enum: ['Active', 'Cancelled', 'Checked-In', 'Completed'],
    default: 'Active' 
  },
  // 🚀 NEW: FINANCIAL & TRACKING FIELDS
  actualExitTime: { 
    type: Date 
  },
  penaltyAmount: { 
    type: Number, 
    default: 0 
  },
}, { timestamps: true });

module.exports = mongoose.model('Booking', bookingSchema);