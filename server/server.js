// 1. LOAD ENVIRONMENT VARIABLES FIRST!
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();

// 2. MIDDLEWARE (CORS must be above routes!)
app.use(cors());
app.use(express.json());

// 3. IMPORT ROUTES
const authRoutes = require('./routes/authRoutes');
const mallRoutes = require('./routes/mallRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const userRoutes = require('./routes/userRoutes');
const aiRoutes = require('./routes/aiRoutes'); // Make sure your AI file is actually named aiRoutes.js!

// 4. USE ROUTES
app.use('/api/auth', authRoutes);
app.use('/api/malls', mallRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/users', userRoutes);
app.use('/api/ai', aiRoutes);

// 5. TEST ROUTE
app.get('/', (req, res) => {
    res.send("Nammaspot Backend is Running! 🅿️");
});

// 6. DATABASE CONNECTION
mongoose.connect(process.env.MONGO_URI, {
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  family: 4
})
.then(() => console.log('✅ NammaSpot-MongoDB Connected Successfully'))
.catch(err => console.error('❌ MongoDB Connection Error:', err));

mongoose.connection.on('disconnected', () => {
  console.log('⚠️ MongoDB disconnected! Attempting to reconnect...');
});

// 7. START SERVER
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server started on port ${PORT}`);
});