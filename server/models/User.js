const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },

// Inside your User Schema:
  role: { 
    type: String, 
    enum: ['User', 'Admin', 'Guard'], // 🚀 ADD 'Guard' HERE
    default: 'User' 
  },
  mallId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Mall', 
    required: false // Only Guards will have this filled out!
  },
  phone: { type: String, default: '' },
  vehicleNumber: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);