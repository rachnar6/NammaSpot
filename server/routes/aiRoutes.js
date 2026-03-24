const express = require('express');
const router = express.Router();
const Mall = require('../models/Mall'); // Make sure this path is correct!
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Initialize Gemini (It will crash if your .env key is missing!)
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

router.post('/chat', async (req, res) => {
  try {
    const { userMessage } = req.body;
    
    // Fetch live mall data to feed to the AI
    const malls = await Mall.find();
    const liveDataString = JSON.stringify(malls.map(m => ({
      name: m.name, city: m.city, available: m.availableSlots, total: m.totalSlots
    })));

    // ⚡ Using 'flash' because it is much faster for chatbots
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    
    const prompt = `
      You are the AI assistant for Nammaspot, a premium smart parking app in Tamil Nadu.
      Here is the LIVE database information for our parking malls right now: ${liveDataString}.
      Answer the user's question concisely, politely, and based ONLY on this live data. 
      Keep your answer under 3 sentences.
      User question: "${userMessage}"
    `;

    const result = await model.generateContent(prompt);
    const aiResponse = result.response.text();

    res.json({ reply: aiResponse });
  } catch (err) {
    console.error("Backend Gemini Error:", err);
    res.status(500).json({ error: 'AI Service currently unavailable.' });
  }
});

module.exports = router;