const express = require('express');
const router = express.Router();
const User = require('../models/User');

// Update user profile (phone, vehicle number, etc)
router.put('/:id', async (req, res) => {
  try {
    // Prevent role escalation hack
    if(req.body.role) delete req.body.role; 
    
    const updatedUser = await User.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updatedUser);
  } catch (err) { res.status(400).json({ error: err.message }); }
});

// Get specific user data
router.get('/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    res.json(user);
  } catch (err) { res.status(404).json({ error: 'User not found' }); }
});

module.exports = router;