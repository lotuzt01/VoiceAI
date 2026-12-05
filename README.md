# Suara Studio (VoiceAI)

Aplikasi web untuk mengubah teks menjadi audio berkualitas studio dengan pilihan karakter suara natural, arahan gaya bicara, dan mode dialog dua pembicara.

## Fitur Utama

- **Narasi Tunggal**: Ubah artikel, berita, atau naskah menjadi audio dengan 5 pilihan karakter suara (`Kore`, `Puck`, `Charon`, `Fenrir`, `Zephyr`) dan contoh suara langsung.
- **Dialog Podcast (Dua Pembicara)**: Susun percakapan dua pembicara dengan nama, karakter suara, dan gaya bicara masing-masing.
- **Pengaturan Gaya & Penanda Ekspresi**: Atur intonasi bicara dan sisipkan penanda ekspresi seperti `<breath>`, `<laugh>`, `<gasp>`, `|iya|`, dan `|hmm|`.
- **Pemutar Gelombang Audio & Unduh WAV**: Putar hasil audio dengan visualisasi gelombang interaktif, kontrol kecepatan (`0.75x`–`1.5x`), riwayat sesi, dan unduh langsung dalam format WAV 24 kHz.

## Teknologi

- React 19, TypeScript, Vite, Tailwind CSS
- Express (`server.ts`) untuk endpoint `/api/tts/single` dan `/api/tts/dialogue`
- `@google/genai` SDK di sisi server

## Menjalankan Secara Lokal

1. **Clone repositori**

   ```bash
   git clone https://github.com/lotuzt01/VoiceAI.git
   cd VoiceAI
   ```

2. **Pasang dependensi**

   ```bash
   npm install
   ```

3. **Siapkan variabel lingkungan**

   Salin `.env.example` menjadi `.env` lalu isi `GEMINI_API_KEY`:

   ```bash
   cp .env.example .env
   ```

4. **Jalankan server pengembangan**

   ```bash
   npm run dev
   ```

   Aplikasi akan berjalan di `http://localhost:3000`.

## Build Produksi

```bash
npm run build
NODE_ENV=production npm start
```
