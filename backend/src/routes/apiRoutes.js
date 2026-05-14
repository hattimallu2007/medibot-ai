import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import * as ai from '../controllers/aiController.js';
import * as sos from '../controllers/sosController.js';
import * as hospitals from '../controllers/hospitalController.js';
import * as history from '../controllers/historyController.js';
import * as meds from '../controllers/medicineController.js';
import * as pdf from '../controllers/pdfController.js';
import { aiLimiter } from '../middleware/rateLimit.js';

const r = Router();

r.post('/ai/triage', requireAuth, aiLimiter, ai.triage);
r.post('/ai/chat', requireAuth, aiLimiter, ai.chat);
r.post('/sos/dispatch', requireAuth, sos.dispatchSos);
r.get('/hospitals', requireAuth, hospitals.hospitals);
r.get('/history', requireAuth, history.history);
r.get('/medicines', requireAuth, meds.medicines);
r.post('/medicines', requireAuth, meds.createMedicine);
r.patch('/medicines/:id', requireAuth, meds.patchMedicine);
r.post('/pdf/incident', requireAuth, pdf.incidentPdf);

export default r;
