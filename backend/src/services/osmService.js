import axios from 'axios';
import { config } from '../config/index.js';

const UA = { headers: { 'User-Agent': config.osmUserAgent } };

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export async function reverseGeocode(lat, lon) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`;
  try {
    const { data } = await axios.get(url, { ...UA, timeout: 12000 });
    return data?.display_name || '';
  } catch {
    return '';
  }
}

export async function fetchHospitalsOverpass(lat, lon, radiusM = 8000) {
  const query = `
    [out:json][timeout:25];
    (
      node["amenity"="hospital"](around:${radiusM},${lat},${lon});
      way["amenity"="hospital"](around:${radiusM},${lat},${lon});
      relation["amenity"="hospital"](around:${radiusM},${lat},${lon});
      node["amenity"="clinic"](around:${radiusM},${lat},${lon});
      way["amenity"="clinic"](around:${radiusM},${lat},${lon});
      node["healthcare"="hospital"](around:${radiusM},${lat},${lon});
      way["healthcare"="hospital"](around:${radiusM},${lat},${lon});
    );
    out center tags;
  `.trim();
  const url = 'https://overpass-api.de/api/interpreter';
  try {
    const { data } = await axios.post(url, `data=${encodeURIComponent(query)}`, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': config.osmUserAgent },
      timeout: 28000,
    });
    const elements = data?.elements || [];
    const rows = [];
    for (const el of elements) {
      const tags = el.tags || {};
      const name = tags.name || tags['name:en'] || 'Unknown facility';
      const type = tags.amenity || tags.healthcare || 'hospital';
      let plat = el.lat;
      let plon = el.lon;
      if (el.center) {
        plat = el.center.lat;
        plon = el.center.lon;
      }
      if (typeof plat !== 'number' || typeof plon !== 'number') continue;
      const distanceKm = haversineKm(lat, lon, plat, plon);
      rows.push({
        id: `${el.type}-${el.id}`,
        name,
        type,
        lat: plat,
        lon: plon,
        distanceKm,
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${plat},${plon}`,
        osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      });
    }
    rows.sort((a, b) => a.distanceKm - b.distanceKm);
    const dedup = [];
    const seen = new Set();
    for (const r of rows) {
      const key = `${r.name}-${r.lat.toFixed(4)}-${r.lon.toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      dedup.push(r);
    }
    return dedup.slice(0, 40);
  } catch (e) {
    return { error: e.message || 'Overpass failed' };
  }
}
