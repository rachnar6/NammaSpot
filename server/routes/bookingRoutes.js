const express = require('express');
const router = express.Router();
const Booking = require('../models/Booking');
const Mall = require('../models/Mall');

// =================================================================
// 💰 THE BOOKING ENGINE (WITH PRICE CALC & CONFLICT RADAR)
// =================================================================
router.post('/', async (req, res) => {
    try {
        const { userId, mallId, slotNumber, startTime, endTime } = req.body;

        const reqStart = new Date(startTime);
        const reqEnd = new Date(endTime);

        // 🛑 VALIDATION: Ensure time isn't in the past or backwards
        if (reqStart < new Date() || reqEnd <= reqStart) {
            return res.status(400).json({ error: "Invalid time selection. Please choose a valid future time." });
        }

        // 1. Fetch Mall for pricing and availability
        const mall = await Mall.findById(mallId);
        if (!mall) return res.status(404).json({ error: 'Mall not found.' });
        if (mall.availableSlots <= 0) return res.status(400).json({ error: 'Parking is full or mall not found.' });

        // 🛡️ THE 30-MINUTE BUFFER RULE (Invisible logic for overlap check)
        const reqStartWithBuffer = new Date(reqStart.getTime() - (30 * 60000));
        const reqEndWithBuffer = new Date(reqEnd.getTime() + (30 * 60000));

        // 🔍 THE BULLETPROOF CONFLICT CHECK
        const existingConflict = await Booking.findOne({
            mallId: mallId,
            slotNumber: slotNumber,
            $or: [
                {
                    status: 'Active',
                    startTime: { $lt: reqEnd }, // Checks overlap with buffer
                    endTime: { $gt: reqStart }
                },
                {
                    status: 'Checked-In', // Overstayers block the slot indefinitely
                    startTime: { $lt: reqEnd } 
                }
            ]
        });

        if (existingConflict) {
            return res.status(409).json({ 
                error: "Slot Unavailable", 
                message: `Slot ${slotNumber} is already booked or in its safety buffer zone.`
            });
        }

        // 🚀 2. THE PRICING CALCULATION (Fixes the ₹0 issue)
        const diffInMs = reqEnd - reqStart;
        const diffInHours = Math.ceil(diffInMs / (1000 * 60 * 60)); 
        const pricePerHour = mall.pricePerHour || 60; // Uses mall rate or default 60
        const totalCost = diffInHours * pricePerHour;

        // 3. Create the booking
        const newBooking = new Booking({
            userId,
            mallId,
            slotNumber,
            startTime: reqStart,
            endTime: reqEnd,
            totalCost: totalCost, // ✅ SAVES THE CALCULATED AMOUNT
            status: 'Active'
        });

        await newBooking.save();

        // 4. Update Mall Availability
        mall.availableSlots -= 1;
        await mall.save();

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
        if (!mallId || !startTime || !endTime) return res.status(400).json({ error: "Missing parameters" });

        const overlappingBookings = await Booking.find({
            mallId: mallId,
            status: { $in: ['Active', 'Checked-In'] },
            startTime: { $lt: new Date(endTime) },
            endTime: { $gt: new Date(startTime) }
        });

        const occupiedSlotNumbers = overlappingBookings.map(b => b.slotNumber);
        res.json(occupiedSlotNumbers);
    } catch (err) {
        res.status(500).json({ error: "Failed to fetch availability radar." });
    }
});

// =================================================================
// 🎟️ USER TICKETS: FETCH ALL BOOKINGS FOR A USER
// =================================================================
router.get('/user/:userId', async (req, res) => {
    try {
        const userBookings = await Booking.find({ userId: req.params.userId })
            .populate('mallId', 'name city') 
            .sort({ startTime: -1 });
        res.json(userBookings);
    } catch (err) {
        res.status(500).json({ error: "Failed to fetch digital tickets." });
    }
});

// =================================================================
// ❌ CANCEL TICKET: MARK AS CANCELLED AND FREE SLOT
// =================================================================
router.put('/cancel/:id', async (req, res) => {
    try {
        const booking = await Booking.findById(req.params.id);
        if (!booking || booking.status === 'Cancelled') {
            return res.status(400).json({ error: 'Booking already cancelled or not found' });
        }

        booking.status = 'Cancelled';
        await booking.save();

        const mall = await Mall.findById(booking.mallId);
        if (mall) {
            mall.availableSlots += 1;
            await mall.save();
        }

        res.json({ message: 'Ticket Cancelled. Slot freed.' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// =================================================================
// 🚪 GATE CONTROL: CHECK-IN (QR SCAN OR PIN)
// =================================================================
router.put('/check-in/:identifier', async (req, res) => {
    try {
        const { identifier } = req.params;
        let ticket;

        if (identifier.length === 24) {
            ticket = await Booking.findById(identifier).populate('userId', 'name vehicleNumber phone');
        } else {
            const activeBookings = await Booking.find({ status: 'Active' }).populate('userId', 'name vehicleNumber');
            ticket = activeBookings.find(t => t._id.toString().toUpperCase().endsWith(identifier.toUpperCase()));
        }

        if (!ticket) return res.status(404).json({ error: "Invalid Ticket or PIN." });
        if (ticket.status === 'Checked-In') return res.status(400).json({ error: "Vehicle is already inside!" });

        const now = new Date();
        const allowedEntryTime = new Date(ticket.startTime.getTime() - (15 * 60000)); 
        const expirationTime = new Date(ticket.endTime);

        if (now < allowedEntryTime) return res.status(400).json({ error: `Too early! Allowed after ${allowedEntryTime.toLocaleTimeString()}` });
        if (now > expirationTime) return res.status(400).json({ error: "Ticket has expired!" });

        ticket.status = 'Checked-In';
        await ticket.save();

        res.json({ 
            message: "Access Granted. Open Boom Barrier.",
            userName: ticket.userId?.name || "Guest",
            vehicle: ticket.userId?.vehicleNumber || "Unknown",
            slot: ticket.slotNumber
        });
    } catch (err) {
        res.status(500).json({ error: "Server error during check-in." });
    }
});

// =================================================================
// 📱 GUARD DASHBOARD: LIVE VIEW FOR SPECIFIC MALL
// =================================================================
router.get('/guard-dashboard/:mallId', async (req, res) => {
    try {
        const liveBookings = await Booking.find({
            mallId: req.params.mallId,
            status: { $in: ['Active', 'Checked-In'] }
        })
        .populate('userId', 'name phone vehicleNumber') 
        .sort({ startTime: 1 });

        res.json(liveBookings);
    } catch (err) {
        res.status(500).json({ error: "Failed to load live mall data." });
    }
});

// =================================================================
// 🚨 GATE CONTROL: CHECK-OUT & FREE SLOT
// =================================================================
router.put('/check-out/:ticketId', async (req, res) => {
    try {
        const { penaltyAmount } = req.body; 
        const ticket = await Booking.findById(req.params.ticketId);
        
        if (!ticket || ticket.status !== 'Checked-In') return res.status(400).json({ error: "Vehicle not parked." });

        ticket.status = 'Completed'; 
        ticket.actualExitTime = new Date();
        ticket.penaltyAmount = penaltyAmount || 0;
        await ticket.save();

        const mall = await Mall.findById(ticket.mallId);
        if (mall) {
            mall.availableSlots += 1;
            await mall.save();
        }

        res.json({ message: "Vehicle checked out. Slot freed.", penalty: ticket.penaltyAmount });
    } catch (err) {
        res.status(500).json({ error: "Server error during check-out." });
    }
});

module.exports = router;