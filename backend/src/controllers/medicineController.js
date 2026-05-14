import { addMedicine, listMedicines, updateMedicine } from '../database/db.js';

export function medicines(req, res) {
  res.json({ items: listMedicines(req.user.sub) });
}

export function createMedicine(req, res) {
  const row = addMedicine(req.user.sub, req.body || {});
  res.json({ item: row });
}

export function patchMedicine(req, res) {
  const row = updateMedicine(req.user.sub, req.params.id, req.body || {});
  if (!row) return res.status(404).json({ error: 'Not found' });
  res.json({ item: row });
}
