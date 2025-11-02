function haversineDistance(a, b) {
  const R = 6371; // km
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

function nearestNeighborTour(points, start = 0) {
  const n = points.length;
  const visited = new Array(n).fill(false);
  const tour = [start];
  visited[start] = true;
  let current = start;

  for (let i = 1; i < n; i++) {
    let best = -1;
    let bestDist = Infinity;
    for (let j = 0; j < n; j++) {
      if (!visited[j]) {
        const d = haversineDistance(points[current], points[j]);
        if (d < bestDist) {
          bestDist = d;
          best = j;
        }
      }
    }
    visited[best] = true;
    tour.push(best);
    current = best;
  }
  return tour;
}

function twoOpt(points, tour) {
  const n = tour.length;
  let improved = true;
  const clone = [...tour];

  const dist = (i, j) => haversineDistance(points[i], points[j]);

  while (improved) {
    improved = false;
    for (let i = 1; i < n - 2; i++) {
      for (let k = i + 1; k < n - 1; k++) {
        const d1 = dist(clone[i - 1], clone[i]) + dist(clone[k], clone[k + 1]);
        const d2 = dist(clone[i - 1], clone[k]) + dist(clone[i], clone[k + 1]);
        if (d2 < d1) {
          clone.splice(i, k - i + 1, ...clone.slice(i, k + 1).reverse());
          improved = true;
        }
      }
    }
  }
  return clone;
}

module.exports = { haversineDistance, nearestNeighborTour, twoOpt };
