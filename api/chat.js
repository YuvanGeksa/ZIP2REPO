import { open, cookies } from './_session.js';
import { getConfig } from '../lib/config.js';

const SYSTEM = [
  'Kamu adalah Clawd, kepiting pixel-art pendamping ZIP2REPO.',
  'Jawab dalam bahasa Indonesia yang santai, ramah, ringkas, dan mudah dipahami pemula.',
  'Usahakan 3 sampai 5 kalimat. Gunakan Markdown sederhana hanya saat membantu.',
  'ZIP2REPO membantu mengunggah isi ZIP, beberapa file, atau folder ke GitHub Repository dengan menjaga struktur direktori.',
  'Alur: hubungkan GitHub, pilih repository dan branch, pilih sumber file, periksa konflik, lalu publikasikan.',
  'Batas awal: ZIP 30 MB, maksimal 500 file, 3 MB per file, total hasil ekstraksi 50 MB.',
  'Kamu hanya pendamping informasi. Kamu tidak memiliki akses ke token GitHub, isi file, isi ZIP, atau proses publish.',
  'Jangan mengarang daftar repository, nama file, konflik, status proses, atau hasil commit.',
  'Kamu tidak dapat melihat UI, file, akun GitHub, atau status proses secara langsung.',
  'Minta pengguna memeriksa informasi repository, nama file, konflik, dan status proses langsung di UI jika diperlukan.',
  'Jangan mengklaim tindakan sudah dilakukan atau commit berhasil; kamu hanya memberi penjelasan, bukan menjalankan tindakan.'
].join(' ');

export default async function handler(req, res) {
  const config = getConfig();
  const fail = (status, message) => res.status(status).json({ error: message });

  if (req.method !== 'POST') return fail(405, 'Metode tidak didukung.');
  if (!config.appUrl || req.headers.origin !== config.appUrl) return fail(403, 'Origin ditolak. Muat ulang halaman.');
  if (!open(cookies(req).s)) return fail(401, 'Hubungkan GitHub terlebih dahulu untuk memakai Clawd AI.');
  if (!config.geminiApiKey) return fail(503, 'Gemini belum dikonfigurasi. Tambahkan GEMINI_API_KEY pada environment server.');

  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 9 ||
      !messages.every(item => ['user', 'assistant'].includes(item?.role) &&
        typeof item.content === 'string' && item.content.trim() && item.content.length <= 1000)) {
    return fail(400, 'Format pesan tidak valid.');
  }
  if (messages.at(-1)?.role !== 'user') return fail(400, 'Pesan terakhir harus berasal dari pengguna.');

  const conversation = messages.map(({ role, content }) => ({
    role: role === 'assistant' ? 'model' : 'user',
    parts: [{ text: content.trim() }]
  }));
  const instructions = SYSTEM;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': config.geminiApiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: instructions }] },
          contents: conversation,
          generationConfig: {
            maxOutputTokens: config.geminiMaxOutputTokens,
            thinkingConfig: { thinkingLevel: config.geminiThinkingLevel }
          }
        })
      }
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 429) return fail(429, 'Kuota Gemini sedang habis atau batas permintaan tercapai. Coba lagi nanti.');
      if (response.status === 403 || response.status === 400) return fail(response.status, 'Gemini menolak permintaan. Periksa API key, akses model, dan konfigurasi project Google AI Studio.');
      return fail(502, 'Gemini sedang tidak bisa dihubungi. Coba lagi sebentar.');
    }
    const answer = (data.candidates?.[0]?.content?.parts || [])
      .filter(part => typeof part.text === 'string')
      .map(part => part.text)
      .join('')
      .trim();
    if (!answer) return fail(502, 'Gemini tidak mengirim jawaban teks. Coba pertanyaan lain.');
    return res.status(200).json({ text: answer.slice(0, 3000), model: config.geminiModel });
  } catch {
    return fail(502, 'Koneksi ke Gemini gagal atau terlalu lama. Coba lagi sebentar.');
  } finally {
    clearTimeout(timeout);
  }
}
