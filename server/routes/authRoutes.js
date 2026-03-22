const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const User = require('../models/User');

// REGISTER
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ error: 'Email already exists' });

    const user = new User({ name, email, password });
    await user.save();
    res.status(201).json(user);
  } catch (error) { 
    res.status(500).json({ error: 'Server Error during registration' }); 
  }
});

// LOGIN
// LOGIN
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // SUPER ADMIN OVERRIDE LOGIC
    if (email === 'admin@gmail.com' && password === '1234rach') {
      let admin = await User.findOne({ email });
      if (!admin) {
        admin = await User.create({ name: 'Super Admin', email, password, role: 'Admin' });
      }
      return res.json(admin);
    }

    // STANDARD USER & GUARD LOGIN
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    
    // 🛡️ THE HYBRID PASSWORD CHECK
    let isMatch = false;
    if (user.password === password) {
        // Matches plain-text passwords (Standard Users)
        isMatch = true; 
    } else {
        // Matches heavily encrypted passwords (Guards)
        isMatch = await bcrypt.compare(password, user.password); 
    }

    if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });
    
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Server Error during login' });
  }
});

// =================================================================
// 🛡️ ADMIN ONLY: REGISTER A NEW GUARD FOR A MALL
// =================================================================
router.post('/register-guard', async (req, res) => {
    try {
        const { name, email, password, phone, mallId } = req.body;

        // 1. Check if email already exists
        const User = require('../models/User'); // Ensure User model is loaded
        const existingUser = await User.findOne({ email });
        if (existingUser) return res.status(400).json({ error: "Email already in use." });

        // 2. Hash the password securely (Make sure bcrypt is required at top: const bcrypt = require('bcryptjs');)
        const bcrypt = require('bcryptjs'); 
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // 3. Create the Guard!
        const newGuard = new User({
            name,
            email,
            password: hashedPassword,
            phone,
            role: 'Guard', // Force the role to Guard
            mallId: mallId // Attach them to the specific mall!
        });

        await newGuard.save();
        res.status(201).json({ message: "Guard account created successfully!" });

    } catch (err) {
        console.error("Guard Creation Error:", err);
        res.status(500).json({ error: "Failed to create guard account." });
    }
});

module.exports = router;