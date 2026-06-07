import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client
// We check for GEMINI_API_KEY. It's safe to throw an error if not present.
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is required');
  }
  return new GoogleGenAI({ apiKey });
};

const hiddenGems: any[] = [
  {
    id: '1',
    location: 'Hazira Beach Coves',
    description: 'Away from the main crowd, a perfect shaded spot for picnic without the noise.',
    activities: 'Picnic, reading, chilling',
    approved: true
  }
];

app.post('/api/recommendations', async (req, res) => {
  try {
    const { vibe, companions, constraints, excludeList } = req.body;

    // Get current time in Surat (IST)
    const options: Intl.DateTimeFormatOptions = { 
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: 'numeric',
      hour12: true,
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    };
    const formatter = new Intl.DateTimeFormat('en-US', options);
    const currentDate = new Date();
    const suratTime = formatter.format(currentDate);
    const hour24 = parseInt(currentDate.toLocaleString('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }), 10);

    // Fetch Weather for Surat via Open-Meteo
    let weatherString = 'Unknown';
    try {
      const weatherRes = await fetch('https://api.open-meteo.com/v1/forecast?latitude=21.1702&longitude=72.8311&current_weather=true');
      const weatherData = await weatherRes.json();
      if (weatherData && weatherData.current_weather) {
        weatherString = `${weatherData.current_weather.temperature}°C`;
      }
    } catch (e) {
      console.error('Failed to fetch weather:', e);
      weatherString = hour24 >= 10 && hour24 <= 17 ? 'likely hot (30°C+)' : 'mild';
    }

    const ai = getGeminiClient();

    let exclusions = '';
    if (excludeList && excludeList.length > 0) {
      exclusions = `\nDo NOT suggest any of these again: ${excludeList.join(', ')}`;
    }

    const prompt = `You are a highly localized AI activity guide for Surat, Gujarat, India. 
The user is asking for tailored things to do right now, with the following parameters:
- Vibe: ${vibe}
- Companions: ${companions}
- User Constraints (e.g. age, mobility, transport, rules): ${constraints || 'None provided'}
- Current Time in Surat: ${suratTime}
- Current Weather in Surat: ${weatherString} ${exclusions}

Provide 5 highly specific, hand-picked activities that perfectly fit this exact time, weather, vibe, companion setup, and most importantly, respect the constraints. 
Do NOT suggest going to a place that is closed or inappropriate at the current time (e.g. Dumas seaface at 3 AM or outdoor activities at 2 PM in blazing heat).
Include a mix of popular and niche spots. Consider hills for "trashbagging"/sliding, street food areas, specific cafes, open grounds, or creative party games if at home.

Output a strictly valid JSON response in this exact array format:
[
  {
    "title": "Short Activity Name",
    "location": "Specific Spot Name, Area (e.g. VIP Road, Dumas, Adajan etc.)",
    "description": "Why this is fun, why now, and what exactly to do there. (2-3 sentences max). Address why it fits their constraints.",
    "timeAppropriate": "Why it fits the current time/weather",
    "category": "Sport | Chill | Party | Food | Adventure"
  }
]`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      }
    });

    const text = response.text;
    const recommendations = JSON.parse(text || '[]');
    
    res.json({ recommendations, weather: weatherString, time: suratTime });
  } catch (error: any) {
    console.error('Error in /api/recommendations:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
});

app.get('/api/hidden-gems', (req, res) => {
  res.json(hiddenGems);
});

app.post('/api/hidden-gems', async (req, res) => {
  try {
    const { location, description, activities } = req.body;
    const newGem = { id: Date.now().toString(), location, description, activities, approved: false };
    hiddenGems.unshift(newGem); // Add to beginning
    res.json({ success: true, gem: newGem });
  } catch (error: any) {
    console.error('Error in /api/hidden-gems:', error);
    res.status(500).json({ success: false, error: error.message || 'Internal Server Error' });
  }
});

app.patch('/api/hidden-gems/:id/approve', (req, res) => {
  const gem = hiddenGems.find(g => g.id === req.params.id);
  if (gem) {
    gem.approved = true;
    return res.json({ success: true, gem });
  }
  res.status(404).json({ success: false, error: 'Not found' });
});

app.delete('/api/hidden-gems/:id', (req, res) => {
  const idx = hiddenGems.findIndex(g => g.id === req.params.id);
  if (idx !== -1) {
    hiddenGems.splice(idx, 1);
    return res.json({ success: true });
  }
  res.status(404).json({ success: false, error: 'Not found' });
});

app.post('/api/steps', async (req, res) => {
  try {
    const { title, location, description } = req.body;
    const ai = getGeminiClient();
    const prompt = `Give a short, fun, 4-step chronological guide on how exactly to execute this activity in Surat:
    Title: ${title}
    Location: ${location}
    Description: ${description}

    Make the steps highly actionable, slightly edgy/street-smart.
    Return STRICTLY valid JSON in this exact format:
    {
      "steps": ["Step 1...", "Step 2..."]
    }`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' }
    });

    const data = JSON.parse(response.text || '{"steps": []}');
    res.json(data);
  } catch (error: any) {
    console.error('Error in /api/steps:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
});

app.post('/api/troubleshoot', async (req, res) => {
  try {
    const { title, location, description, issue } = req.body;
    const ai = getGeminiClient();
    const prompt = `The user is trying to do this activity in Surat:
    Title: ${title}
    Location: ${location}
    Description: ${description}

    User's issue/question: "${issue}"

    Provide a short, punchy, helpful response (max 2-3 sentences) solving their issue, offering an alternative near that location, or giving a backup plan. Keep the tone edgy and fun.
    Return strictly JSON: { "answer": "your answer" }`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' }
    });

    const data = JSON.parse(response.text || '{"answer": "Can\'t compute a backup plan right now."}');
    res.json(data);
  } catch (error: any) {
    console.error('Error in /api/troubleshoot:', error);
    res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
