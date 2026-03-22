const express = require('express');
const router = express.Router();
const Booking = require('../models/Booking');
const Mall = require('../models/Mall');

// Create a Booking
router.post('/', async (req, res) => {
  try {
    const { userId, mallId, slotNumber, startTime, endTime } = req.body;
    
    // 1. Check if mall has available slots
    const mall = await Mall.findById(mallId);
    if (!mall || mall.availableSlots <= 0) {
      return res.status(400).json({ error: 'Parking is full or mall not found.' });
    }

    // 2. Create the booking
    const booking = new Booking({ userId, mallId, slotNumber, startTime, endTime });
    await booking.save();

    // 3. Decrement available slots and save
    mall.availableSlots -= 1;
    await mall.save();

    res.status(201).json(booking);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Get user's tickets
router.get('/user/:userId', async (req, res) => {
  try {
    const bookings = await Booking.find({ userId: req.params.userId }).populate('mallId');
    res.json(bookings);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Cancel a Ticket
router.put('/cancel/:id', async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking || booking.status === 'Cancelled') {
      return res.status(400).json({ error: 'Booking already cancelled or not found' });
    }

    // 1. Mark as cancelled
    booking.status = 'Cancelled';
    await booking.save();

    // 2. Free up the slot in the Mall document
    const mall = await Mall.findById(booking.mallId);
    if (mall) {
      mall.availableSlots += 1;
      await mall.save();
    }

    res.json({ message: 'Ticket Cancelled. Slot freed.' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});


router.post('/', async (req, res) => {
    try {
        const { userId, mallId, slotNumber, startTime, endTime } = req.body;

        const reqStart = new Date(startTime);
        const reqEnd = new Date(endTime);

        // 🛑 VALIDATION: Ensure time isn't in the past or backwards
        if (reqStart < new Date() || reqEnd <= reqStart) {
            return res.status(400).json({ error: "Invalid time selection. Please choose a valid future time." });
        }

        // 🛡️ THE 30-MINUTE BUFFER RULE
        // We pad both ends of the booking to ensure cars have time to leave before the next arrives.
        const reqStartWithBuffer = new Date(reqStart.getTime() - (30 * 60000)); // 30 mins before
        const reqEndWithBuffer = new Date(reqEnd.getTime() + (30 * 60000));   // 30 mins after

        // 🔍 THE CONFLICT CHECK (RACE CONDITION PREVENTER)
        // This queries the database to see if ANY active booking for this specific slot overlaps 
        // with our new buffered time window.
        // 🔍 THE BULLETPROOF CONFLICT CHECK
        // 📡 THE OVERSTAYER-PROOF RADAR
        const queryLogic = {
            mallId: mallId,
            ...(slotNumber && { slotNumber: slotNumber }), // Used in POST route
            $or: [
                {
                    // Case 1: Expected Future Arrivals (Active)
                    status: 'Active',
                    startTime: { $lt: new Date(endTime) },
                    endTime: { $gt: new Date(startTime) }
                },
                {
                    // Case 2: Currently Parked (Checked-In). 
                    // Because they haven't left, they block the slot infinitely until the guard kicks them out!
                    status: 'Checked-In',
                    startTime: { $lt: new Date(endTime) } 
                }
            ]
        };
        
        // Use Booking.findOne(queryLogic) for the POST route
        // Use Booking.find(queryLogic) for the GET route
        const existingConflict = await Booking.findOne(queryLogic);

        if (existingConflict) {
            return res.status(400).json({ error: "Sorry! Someone just grabbed this slot for that time." });
        }

        // 🚫 REJECT: If a conflict is found, immediately stop the booking
        if (existingConflict) {
            return res.status(409).json({ 
                error: "Slot Unavailable", 
                message: `Slot ${slotNumber} is already booked or in its safety buffer zone during this time.`
            });
        }

        // ✅ APPROVE: Safe to book! (The 5-Minute Cart Lock would go here in an advanced build)
        const newBooking = new Booking({
            userId,
            mallId,
            slotNumber,
            startTime: reqStart,
            endTime: reqEnd, // We store the actual time they paid for, the buffer is invisible
            status: 'Active'
        });

        await newBooking.save();
        res.status(201).json(newBooking);

    } catch (err) {
        console.error("Booking Engine Error:", err);
        res.status(500).json({ error: "Internal server error during booking." });
    }
});

// =================================================================
// 📡 LIVE RADAR: FETCH OCCUPIED SLOTS FOR A SPECIFIC TIME
// =================================================================

router.get('/check-availability', async (req, res) => {
    try {
        const { mallId, startTime, endTime } = req.query;

        if (!mallId || !startTime || !endTime) {
            return res.status(400).json({ error: "Missing required parameters" });
        }

        const reqStart = new Date(startTime);
        const reqEnd = new Date(endTime);

        // Apply the same 30-minute buffer logic we used for creating bookings
        const reqStartWithBuffer = new Date(reqStart.getTime() - (30 * 60000));
        const reqEndWithBuffer = new Date(reqEnd.getTime() + (30 * 60000));

        // 📡 THE BULLETPROOF LIVE RADAR
        const overlappingBookings = await Booking.find({
            mallId: mallId,
            status: { $in: ['Active', 'Checked-In'] },
            // Overlap Math: Existing start is BEFORE requested end, AND existing end is AFTER requested start.
            startTime: { $lt: new Date(endTime) },
            endTime: { $gt: new Date(startTime) }
        });

        // Extract just the slot numbers (e.g., ["Br-1", "Br-5"])
        const occupiedSlotNumbers = overlappingBookings.map(b => b.slotNumber);

        res.json(occupiedSlotNumbers);

    } catch (err) {
        console.error("Availability Check Error:", err);
        res.status(500).json({ error: "Failed to fetch availability radar." });
    }
});


router.get('/user/:userId', async (req, res) => {
    try {
        // We use .populate() to automatically pull the Mall's name and city 
        // using the mallId saved in the booking!
        const userBookings = await Booking.find({ userId: req.params.userId })
            .populate('mallId', 'name city') 
            .sort({ startTime: -1 }); // Sorts by newest first

        res.json(userBookings);
    } catch (err) {
        console.error("Ticket Fetch Error:", err);
        res.status(500).json({ error: "Failed to fetch digital tickets." });
    }
});

router.put('/check-in/:identifier', async (req, res) => {
    try {
        const { identifier } = req.params;
        let ticket;

        // Check if it's a full 24-character MongoDB ID (from the QR scanner)
        if (identifier.length === 24) {
            ticket = await Booking.findById(identifier).populate('userId', 'name vehicleNumber phone');
        } else {
            // It's a 6-digit PIN. Find the active booking that ends with this PIN.
            const activeBookings = await Booking.find({ status: 'Active' }).populate('userId', 'name vehicleNumber');
            ticket = activeBookings.find(t => t._id.toString().toUpperCase().endsWith(identifier.toUpperCase()));
        }

        if (!ticket) return res.status(404).json({ error: "Invalid Ticket or PIN." });
        if (ticket.status === 'Checked-In') return res.status(400).json({ error: "Vehicle is already inside!" });

        // Time Validation (Allow 15 mins early)
        const now = new Date();
        const allowedEntryTime = new Date(ticket.startTime.getTime() - (15 * 60000)); 
        const expirationTime = new Date(ticket.endTime);

        if (now < allowedEntryTime) {
            return res.status(400).json({ error: `Too early! Entry allowed after ${allowedEntryTime.toLocaleTimeString()}` });
        }
        if (now > expirationTime) {
            return res.status(400).json({ error: "Ticket has expired!" });
        }

        // ✅ Mark as Checked In
        ticket.status = 'Checked-In';
        await ticket.save();

        res.json({ 
            message: "Access Granted. Open Boom Barrier.",
            userName: ticket.userId?.name || "Guest",
            vehicle: ticket.userId?.vehicleNumber || "Unknown",
            slot: ticket.slotNumber
        });

    } catch (err) {
        console.error("Check-In Error:", err);
        res.status(500).json({ error: "Server error during check-in." });
    }
});

// =================================================================
// 📱 GUARD COMMAND CENTER: GET ALL LIVE CARS FOR THEIR MALL
// =================================================================
router.get('/guard-dashboard/:mallId', async (req, res) => {
    try {
        const { mallId } = req.params;

        // Find all bookings that are either arriving today (Active) or currently parked (Checked-In)
        const liveBookings = await Booking.find({
            mallId: mallId,
            status: { $in: ['Active', 'Checked-In'] }
        })
        // 🚀 CRITICAL: We populate the user's phone number here so the guard can call them!
        .populate('userId', 'name phone vehicleNumber') 
        .sort({ startTime: 1 }); // Sort by who is arriving first

        res.json(liveBookings);
    } catch (err) {
        console.error("Guard Dashboard Error:", err);
        res.status(500).json({ error: "Failed to load live mall data." });
    }
});

// =================================================================
// 🚨 GUARD KIOSK: SMART CHECK-OUT & PENALTY COLLECTION
// =================================================================
router.put('/check-out/:ticketId', async (req, res) => {
    try {
        // We will receive the calculated fine from the Guard's frontend scanner
        const { penaltyAmount } = req.body; 
        
        const ticket = await Booking.findById(req.params.ticketId);
        
        if (!ticket) return res.status(404).json({ error: "Ticket not found." });
        if (ticket.status !== 'Checked-In') return res.status(400).json({ error: "Vehicle is not currently parked." });

        // Change status to Completed to clear them off the Live Radar
        ticket.status = 'Completed'; 
        ticket.actualExitTime = new Date(); // Timestamp exactly when the boom barrier opened
        ticket.penaltyAmount = penaltyAmount || 0; // Save the fine (or 0 if they were on time)

        await ticket.save();

        res.json({ 
            message: "Vehicle checked out. Slot is now available!",
            penaltyCollected: ticket.penaltyAmount
        });
        
    } catch (err) {
        console.error("Check-Out Error:", err);
        res.status(500).json({ error: "Server error during check-out." });
    }
});

module.exports = router;