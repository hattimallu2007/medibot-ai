import { fetchHospitalsOverpass, reverseGeocode } from '../services/osmService.js';

/** Hospitals: OpenStreetMap / Overpass only (free, no API keys). */
export async function hospitals(req, res) {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon || req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return res.status(400).json({ error: 'lat and lon required' });
    }
    const rows = await fetchHospitalsOverpass(lat, lon);
    const label = await reverseGeocode(lat, lon);
    res.json({ label, hospitals: Array.isArray(rows) ? rows : [] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
