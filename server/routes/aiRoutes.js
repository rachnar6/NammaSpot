const express = require('express');
const router = express.Router();
const Mall = require('../models/Mall');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

router.post('/chat', async (req, res) => {
  try {
    const { userMessage } = req.body;
    
    // Fetch live mall data to feed to the AI
    const malls = await Mall.find();
    const liveDataString = JSON.stringify(malls.map(m => ({
      name: m.name, city: m.city, available: m.availableSlots, total: m.totalSlots
    })));

    const model = genAI.getGenerativeModel({ model: "gemini-1.5-pro" });
    
    const prompt = `
      You are the AI assistant for SmartPark, a parking app in Tamil Nadu.
      Here is the LIVE database information for our parking malls right now: ${liveDataString}.
      Answer the user's question concisely based ONLY on this live data.
      User question: "${userMessage}"
    `;

    const result = await model.generateContent(prompt);
    const aiResponse = result.response.text();

    res.json({ reply: aiResponse });
  } catch (err) {
    res.status(500).json({ error: 'AI Service currently unavailable.' });
  }
});

module.exports = router;