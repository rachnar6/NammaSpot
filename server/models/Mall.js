const mongoose = require('mongoose');

// 1. Individual Slot (e.g., "A-12")
const slotSchema = new mongoose.Schema({
  slotName: { type: String, required: true }, // e.g., "A-1", "B-22"
  vehicleType: { type: String, required: true }, // "Car", "Bike", "Heavy"
  isEV: { type: Boolean, default: false }, // Does it have a charger?
  status: { type: String, default: 'Available' }, // "Available", "Booked", "Maintenance"
  pricePerHour: { type: Number, required: true }
});

// 2. Zone/Floor (e.g., "Basement 1")
const zoneSchema = new mongoose.Schema({
  zoneName: { type: String, required: true }, // e.g., "Ground Floor", "Basement 1"
  slots: [slotSchema] // This zone contains an array of the specific slots above
});

// 3. The Master Mall
const mallSchema = new mongoose.Schema({
  name: { type: String, required: true },
  city: { type: String, required: true },
  zones: [zoneSchema], // The mall is now a dynamic collection of zones and slots!
  
  // We keep these for quick high-level dashboard stats, but they will now be 
  // automatically calculated by counting the slots array in the backend.
  totalCapacity: { type: Number, default: 0 },
  liveAvailable: { type: Number, default: 0 } 
}, { timestamps: true });

module.exports = mongoose.model('Mall', mallSchema);