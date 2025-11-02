require('dotenv').config();

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { haversineDistance, nearestNeighborTour, twoOpt } = require('./utils/geo');

const app = express();
app.use(cors());
app.use(express.json());

const DATA_PATH = path.join(__dirname, 'data', 'temples.json');

// ✅ Load temple data safely
function loadData() {
  try {
    const raw = fs.readFileSync(DATA_PATH, 'utf-8');
    const json = JSON.parse(raw);
    return json.temples || [];
  } catch (error) {
    console.error('Error loading temple data:', error);
    return [];
  }
}

// ✅ Helper functions
function matchSeason(temple, season) {
  if (!season || season === 'all') return true;
  if (!temple.seasonal_tags || temple.seasonal_tags.length === 0) return true;
  return temple.seasonal_tags.includes(season) || temple.seasonal_tags.includes('all-season');
}

function festivalInRange(temple, fromDate, toDate) {
  if (!fromDate || !toDate) return false;
  const from = new Date(fromDate);
  const to = new Date(toDate);
  if (!temple.festivals) return false;

  for (let f of temple.festivals) {
    if (f.date) {
      const d = new Date(f.date);
      if (d >= from && d <= to) return true;
    }
    if (f.recurrence === 'YEARLY' && f.date) {
      const dd = new Date(f.date);
      const mm = dd.getMonth();
      const day = dd.getDate();
      for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
        const cand = new Date(y, mm, day);
        if (cand >= from && cand <= to) return true;
      }
    }
  }
  return false;
}

function scoreTemple(temple, opts = {}) {
  let score = 0;
  const seasonMatch = matchSeason(temple, opts.season) ? 1 : 0;
  score += 0.35 * seasonMatch;

  const festMatch = opts.festival
    ? festivalInRange(temple, opts.fromDate, opts.toDate)
      ? 1
      : 0
    : 0;
  score += 0.3 * festMatch;

  if (opts.userLocation) {
    const d = haversineDistance(opts.userLocation, { lat: temple.lat, lng: temple.lng });
    const proximity = Math.max(0, 1 - d / 500);
    score += 0.25 * proximity;
  }

  const pop = Math.min(1, (temple.importance || 3) / 5);
  score += 0.1 * pop;

  return score;
}

// ✅ API routes
app.get('/api/temples', (req, res) => {
  const q = (req.query.q || '').toLowerCase();
  const season = req.query.season || null;
  const festival = req.query.festival === 'true';
  const fromDate = req.query.fromDate || null;
  const toDate = req.query.toDate || null;
  const lat = parseFloat(req.query.lat || '0');
  const lng = parseFloat(req.query.lng || '0');
  const useLocation = !isNaN(lat) && !isNaN(lng) && !(lat === 0 && lng === 0);

  const temples = loadData();

  let filtered = temples.filter(t => {
    if (q && !(t.name.toLowerCase().includes(q) || (t.deity || '').toLowerCase().includes(q))) return false;
    if (season && season !== 'all' && !matchSeason(t, season)) return false;
    if (festival && !festivalInRange(t, fromDate, toDate)) return false;
    return true;
  });

  const scored = filtered.map(t => ({
    ...t,
    score: scoreTemple(t, {
      season,
      festival,
      fromDate,
      toDate,
      userLocation: useLocation ? { lat, lng } : null
    })
  }));

  scored.sort((a, b) => b.score - a.score);
  res.json({ temples: scored });
});

app.get('/api/temples/:id', (req, res) => {
  const id = parseInt(req.params.id);
  const temples = loadData();
  const t = temples.find(x => x.id === id);
  if (!t) return res.status(404).json({ error: 'Temple not found' });
  res.json({ temple: t });
});

app.post('/api/itinerary/generate', (req, res) => {
  const { templeIds = [], startLocation = null } = req.body;
  const temples = loadData();
  const selected = temples.filter(t => templeIds.includes(t.id));

  if (selected.length === 0) return res.status(400).json({ error: 'No temples selected' });

  const points = selected.map(t => ({ lat: t.lat, lng: t.lng }));
  let startIndex = 0;

  if (startLocation) {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < points.length; i++) {
      const d = haversineDistance(startLocation, points[i]);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    startIndex = bestIdx;
  }

  const tourIdx = nearestNeighborTour(points, startIndex);
  const improvedTourIdx = twoOpt(points, tourIdx);
  const orderedTemples = improvedTourIdx.map(i => selected[i]);

  const itinerary = [];
  let totalDistance = 0;

  for (let i = 0; i < orderedTemples.length; i++) {
    const cur = orderedTemples[i];
    const next = orderedTemples[i + 1];
    const segmentDistance = next
      ? haversineDistance({ lat: cur.lat, lng: cur.lng }, { lat: next.lat, lng: next.lng })
      : 0;
    totalDistance += segmentDistance;
    itinerary.push({
      temple: cur,
      nextDistanceKm: segmentDistance
    });
  }

  res.json({ itinerary, totalDistanceKm: totalDistance });
});

app.get('/', (req, res) => {
  res.send('🚀 Temple Travel Backend API is running successfully!');
});

// ✅ Export only — no app.listen() for Vercel
module.exports = app;
