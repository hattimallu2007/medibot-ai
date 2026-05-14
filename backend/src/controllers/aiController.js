import { appendChat, recentChats, addHistoryEntry, findUserById } from '../database/db.js';
import { runAgentPipeline, offlineEnvelope } from '../services/aiService.js';
import { sendTelegramMessage } from '../services/telegramService.js';
import { sendMail } from '../services/emailService.js';
import { escapeHtml } from '../utils/htmlEscape.js';
import { config } from '../config/index.js';

function buildRag(user) {
  const profile = user?.profile || {};
  const hist = recentChats(user.id, 20)
    .map((c) => `${c.role}: ${c.content}`)
    .join('\n');
  return [
    `Allergies: ${(profile.allergies || []).join(', ')}`,
    `Medications: ${(profile.medications || []).join(', ')}`,
    `Conditions: ${(profile.conditions || []).join(', ')}`,
    `Blood group: ${profile.bloodGroup || ''}`,
    `Notes: ${profile.notes || ''}`,
    `Recent chat:\n${hist}`,
  ].join('\n');
}

export async function triage(req, res) {
  try {
    const { message, lat, lng, language: bodyLang } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message required' });
    const user = findUserById(req.user.sub);
    if (!user) return res.status(401).json({ error: 'User not found — sign in again' });
    const language = bodyLang || user?.settings?.language || 'en';
    const rag = buildRag(user);

    let envelope;
    try {
      const hasKey = Boolean(config.openrouter.key || config.groq.key || config.hf.key);
      if (!hasKey) envelope = offlineEnvelope(message, language);
      else envelope = await runAgentPipeline({ userText: message, ragContext: rag, language });
    } catch {
      envelope = offlineEnvelope(message, language);
    }

    appendChat(user.id, 'assistant', JSON.stringify(envelope), { kind: 'triage' });

    let telegramStatus = 'queued';
    let emailStatus = 'queued';
    if (envelope.emergency_triggered) {
      const text =
        envelope.telegram_alert ||
        `AEGIS EMERGENCY\nUser: ${user.email}\nRisk: ${envelope.risk_level}\nSummary: ${envelope.medical_summary}\nGPS: ${lat},${lng}`;
      const tgChat = user.settings?.telegramChatId || config.telegram.chatId;
      const mailTo = user.settings?.alertEmail || user.email;
      const [tg, em] = await Promise.all([
        sendTelegramMessage(text, tgChat),
        sendMail({
          to: mailTo,
          subject: `AEGIS EMERGENCY — ${envelope.risk_level}`,
          html: `<pre>${escapeHtml(text)}</pre>`,
          text,
        }),
      ]);
      telegramStatus = tg.ok ? 'sent' : tg.status === 'skipped' ? 'skipped' : 'failed';
      emailStatus = em.ok ? 'sent' : em.status === 'skipped' ? 'skipped' : 'failed';
    } else {
      telegramStatus = 'skipped';
      emailStatus = 'skipped';
    }

    const history = addHistoryEntry(user.id, {
      title: envelope.intent || 'AI triage',
      risk: envelope.risk_level,
      telegramStatus,
      emailStatus,
      summary: envelope.medical_summary,
      payload: envelope,
      location: lat && lng ? { lat, lng } : null,
    });

    res.json({ envelope, alerts: { telegramStatus, emailStatus }, historyId: history.id });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

export async function chat(req, res) {
  try {
    const { message, language: bodyLang } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message required' });
    const user = findUserById(req.user.sub);
    if (!user) return res.status(401).json({ error: 'User not found — sign in again' });
    const language = bodyLang || user?.settings?.language || 'en';
    const rag = buildRag(user);
    appendChat(user.id, 'user', message, { kind: 'chat' });
    let envelope;
    try {
      const hasKey = Boolean(config.openrouter.key || config.groq.key || config.hf.key);
      if (!hasKey) envelope = offlineEnvelope(message, language);
      else envelope = await runAgentPipeline({ userText: message, ragContext: rag, language });
    } catch {
      envelope = offlineEnvelope(message, language);
    }
    appendChat(user.id, 'assistant', envelope.suggested_response, { kind: 'chat', envelope });
    res.json({ reply: envelope.suggested_response, envelope });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
