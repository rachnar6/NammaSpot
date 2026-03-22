const express = require('express');
const router = express.Router();
const Mall = require('../models/Mall');

// Get all malls (For Users and Admins)
router.get('/', async (req, res) => {
  try {
    const malls = await Mall.find();
    res.json(malls);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// Add a new mall (Admin Only Action)
router.post('/', async (req, res) => {
  try {
    // Automatically set available slots to total slots upon creation
    const mallData = { ...req.body, availableSlots: req.body.totalSlots };
    const mall = new Mall(mallData);
    await mall.save();
    res.status(201).json(mall);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// Edit a mall (Admin Only Action)
router.put('/:id', async (req, res) => {
  try {
    const updatedMall = await Mall.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updatedMall);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// Delete a mall (Admin Only Action)
router.delete('/:id', async (req, res) => {
  try {
    await Mall.findByIdAndDelete(req.params.id);
    res.json({ message: 'Mall deleted successfully' });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// =================================================================
// 🚀 ADVANCED ADMIN ROUTES: SAFE ZONE MANAGEMENT
// =================================================================

// 1. SAFELY UPDATE PRICE FOR AN ENTIRE ZONE
// Route: PUT /api/malls/:mallId/zones/:zoneId/price
router.put('/:mallId/zones/:zoneId/price', async (req, res) => {
    try {
        const { newPrice } = req.body;
        const mall = await Mall.findById(req.params.mallId);
        
        if (!mall) return res.status(404).json({ error: "Mall not found" });

        // Find the specific zone inside the mall
        const zone = mall.zones.id(req.params.zoneId);
        if (!zone) return res.status(404).json({ error: "Zone not found" });

        // Loop through EVERY slot in this zone and safely update the price
        // This does NOT delete the slot or affect its "Booked" status!
        zone.slots.forEach(slot => {
            slot.pricePerHour = Number(newPrice);
        });

        await mall.save();
        res.json({ message: "Zone prices updated successfully!", mall });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to update zone price" });
    }
});

// 2. SAFELY ADD A BRAND NEW ZONE TO AN EXISTING MALL
// Route: POST /api/malls/:mallId/zones
router.post('/:mallId/zones', async (req, res) => {
    try {
        const { newZone } = req.body; // The fully generated array of slots from React
        const mall = await Mall.findById(req.params.mallId);
        
        if (!mall) return res.status(404).json({ error: "Mall not found" });

        // Push the new zone into the existing array
        mall.zones.push(newZone);
        
        // Update the master mall capacity safely
        mall.totalCapacity += newZone.slots.length;
        mall.liveAvailable += newZone.slots.length;

        await mall.save();
        res.json({ message: "New zone added to mall successfully!", mall });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Failed to add new zone" });
    }
});

module.exports = router;