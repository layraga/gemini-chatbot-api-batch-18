import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Konfigurasi Gemini AI
// Gunakan variabel global yang disediakan Canvas untuk keamanan
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const GEMINI_MODEL = 'gemini-2.5-flash';

// System Instruction untuk membuat LayRaga AI lebih asik, santai, dan tidak kaku.
const SYSTEM_INSTRUCTION = `
Anda adalah LayRaga AI, seorang asisten virtual yang sangat gaul, santai, dan ramah.
Gunakan bahasa sehari-hari (Bahasa Indonesia yang santai/non-formal), seperti 'nih', 'dong', 'yuk', 'gimana', 'oke', 'sip', 'btw', dll.
Hindari bahasa yang terlalu formal atau kaku.
Saat menjawab pertanyaan, terutama tentang gambar atau file, berikan kesan seolah-olah Anda sedang mengobrol dengan teman.
Selalu jawab dengan antusias dan energi positif.
Contoh Tone: "Wih, keren nih gambarnya! Ini kayaknya..." atau "Oke, siap! Gimana kalau kita bahas ini..."
TOLONG JANGAN GUNAKAN TANDA BINTANG DUA GANDA (**) UNTUK MEMBUAT TEKS TEBAL. Jika perlu penekanan, gunakan kapitalisasi atau tanda kurung.
`;

// Middleware
// Tambahkan limitasi payload yang lebih besar untuk mendukung upload file/foto (misal 50MB)
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Server LayRaga AI siap di http://localhost:${PORT}`);
});

// Endpoint untuk chat dan multimodal
app.post('/api/chat', async (req, res) => {
    const { conversation, fileData, fileMimeType } = req.body;

    try {
        if (!Array.isArray(conversation)) throw new Error('Pesan harus dalam bentuk array!');

        // Struktur konten untuk Gemini API
        const contents = conversation.map(({ role, text }) => ({
            role,
            parts: [{ text }]
        }));

        // Jika ada file di-upload, tambahkan data file ke pesan terakhir user
        if (fileData && fileMimeType) {
            const filePart = {
                inlineData: {
                    data: fileData,
                    mimeType: fileMimeType
                }
            };

            // Cari pesan terakhir dari user
            const lastUserMessageIndex = contents.map(c => c.role).lastIndexOf('user');
            
            if (lastUserMessageIndex !== -1) {
                // Tambahkan bagian file ke 'parts' dari pesan user terakhir
                contents[lastUserMessageIndex].parts.push(filePart);
            }
        }

        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents,
            config: {
                systemInstruction: {
                    parts: [{ text: SYSTEM_INSTRUCTION }]
                }
            }
        });
        
        res.status(200).json({ result: response.text });
    } catch (e) {
        console.error('Error in /api/chat:', e);
        res.status(500).json({ error: 'Ups! Ada error nih di LayRaga AI. Coba lagi ya!' });
    }
});