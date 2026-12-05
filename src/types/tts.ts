export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type StudioMode = 'single' | 'dialogue';
export type SingleModelMode = 'standard' | 'expressive';

export interface VoiceOption {
  id: VoiceName;
  name: string;
  character: string;
  sampleLine: string;
}

export interface StylePreset {
  id: string;
  label: string;
  prompt: string;
}

export interface DialogueSpeaker {
  name: string;
  voiceName: VoiceName;
  style: string;
}

export interface DialogueTurn {
  id: string;
  speakerIndex: 0 | 1;
  text: string;
}

export interface AudioClip {
  id: string;
  title: string;
  mode: StudioMode;
  voiceSummary: string;
  modelUsed: string;
  audioUrl: string;
  blob: Blob;
  durationSec: number;
  peaks: number[];
  createdAt: string;
}

export interface ScriptTemplate {
  id: string;
  title: string;
  category: string;
  mode: StudioMode;
  description: string;
  singleData?: {
    text: string;
    voiceName: VoiceName;
    style: string;
    modelMode: SingleModelMode;
  };
  dialogueData?: {
    speakers: [DialogueSpeaker, DialogueSpeaker];
    turns: Array<{ speakerIndex: 0 | 1; text: string }>;
  };
}

export const VOICES: VoiceOption[] = [
  {
    id: 'Kore',
    name: 'Kore',
    character: 'Jernih, seimbang, dan profesional untuk berita atau presentasi',
    sampleLine: 'Halo, saya Kore. Suara ini cocok untuk narasi berita dan panduan resmi.',
  },
  {
    id: 'Puck',
    name: 'Puck',
    character: 'Hangat, hidup, dan ekspresif untuk cerita atau podcast',
    sampleLine: 'Hai! Saya Puck. Yuk kita ubah naskah ceritamu jadi audio yang hidup.',
  },
  {
    id: 'Charon',
    name: 'Charon',
    character: 'Dalam, tenang, dan berwibawa untuk dokumenter atau buku audio',
    sampleLine: 'Selamat datang. Saya Charon, siap membawakan narasi yang tenang dan mendalam.',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    character: 'Tegas, lugas, dan bertenaga untuk pengumuman atau promosi',
    sampleLine: 'Perhatian, ini suara Fenrir. Jelas, tegas, dan penuh energi untuk pesan Anda.',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    character: 'Ringan, ramah, dan natural untuk percakapan sehari-hari',
    sampleLine: 'Halo semuanya, saya Zephyr. Mari dengarkan hasil audio yang terdengar alami.',
  },
];

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: 'none',
    label: 'Bawaan Natural',
    prompt: '',
  },
  {
    id: 'news',
    label: 'Pembawa Berita',
    prompt: 'Jelas, artikulasi rapi, tempo stabil seperti pembaca berita profesional',
  },
  {
    id: 'podcast',
    label: 'Obrolan Podcast',
    prompt: 'Santai, hangat, ekspresif seperti berbincang akrab di studio podcast',
  },
  {
    id: 'doc',
    label: 'Narator Dokumenter',
    prompt: 'Tenang, mendalam, dengan jeda dramatis yang terasa sinematik',
  },
  {
    id: 'energetic',
    label: 'Antusias & Ceria',
    prompt: 'Semangat, cerah, dan penuh energi positif',
  },
  {
    id: 'calm',
    label: 'Tenang & Relaksasi',
    prompt: 'Lembut, pelan, dan menenangkan seperti panduan meditasi',
  },
];

export const VOCAL_CUES = [
  { token: '<breath>', label: 'Tarik Napas', desc: 'Memberi jeda napas alami sebelum kalimat penting' },
  { token: '<laugh>', label: 'Tawa Ringan', desc: 'Menambahkan ekspresi tawa singkat di tengah kalimat' },
  { token: '<gasp>', label: 'Terkejut', desc: 'Efek helaan kaget atau kagum secara natural' },
  { token: '|iya|', label: 'Respon Singkat', desc: 'Sisipan respon spontan khas percakapan alami' },
  { token: '|hmm|', label: 'Berpikir', desc: 'Gumaman ringan seolah sedang mempertimbangkan sesuatu' },
];

export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    id: 'news-morning',
    title: 'Buletin Berita Pagi',
    category: 'Narasi Tunggal · Profesional',
    mode: 'single',
    description: 'Pembacaan informasi singkat dengan intonasi tegas, rapi, dan mudah dipahami.',
    singleData: {
      text: 'Selamat pagi pendengar. Hari ini cuaca di sebagian besar wilayah Nusantara diprakirakan cerah berawan hingga siang hari. Bagi Anda yang memulai aktivitas lebih awal, jangan lupa membawa air minum dan tetap berhati-hati di perjalanan.',
      voiceName: 'Kore',
      style: 'Jelas, artikulasi rapi, tempo stabil seperti pembaca berita profesional',
      modelMode: 'standard',
    },
  },
  {
    id: 'doc-nature',
    title: 'Narasi Dokumenter Nusantara',
    category: 'Narasi Tunggal · Dokumenter',
    mode: 'single',
    description: 'Gaya bercerita pelan dan imersif dengan jeda napas alami untuk video dokumenter.',
    singleData: {
      text: 'Di balik kabut pagi pegunungan, <breath> kehidupan mulai bergerak perlahan. Setiap tetes embun yang jatuh ke dedaunan menyimpan kisah tentang keseimbangan alam yang telah terjaga selama ratusan tahun.',
      voiceName: 'Charon',
      style: 'Tenang, mendalam, dengan jeda dramatis yang terasa sinematik',
      modelMode: 'expressive',
    },
  },
  {
    id: 'podcast-tech',
    title: 'Obrolan Podcast Teknologi',
    category: 'Dialog Podcast · Dua Pembicara',
    mode: 'dialogue',
    description: 'Percakapan dinamis dua host lengkap dengan respon spontan dan tawa ringan.',
    dialogueData: {
      speakers: [
        {
          name: 'Raka',
          voiceName: 'Puck',
          style: 'Antusias, ramah, pembawa acara podcast yang hangat',
        },
        {
          name: 'Sinta',
          voiceName: 'Zephyr',
          style: 'Penasaran, artikulatif, dan santai saat berdiskusi',
        },
      ],
      turns: [
        {
          speakerIndex: 0,
          text: 'Selamat datang kembali di Ruang Suara! <breath> Hari ini kita mau bahas sesuatu yang lagi sering dipakai para kreator konten.',
        },
        {
          speakerIndex: 1,
          text: '|iya| Betul banget, sekarang bikin narasi audio dari naskah tulisan sudah jauh lebih cepat, tapi tetap terdengar seperti suara manusia beneran.',
        },
        {
          speakerIndex: 0,
          text: 'Nah itu dia! <laugh> Jadi penulis artikel atau pembuat video edukasi bisa langsung punya versi audionya dalam hitungan detik.',
        },
      ],
    },
  },
  {
    id: 'cs-announcement',
    title: 'Sapaan Layanan Pelanggan',
    category: 'Narasi Tunggal · Layanan',
    mode: 'single',
    description: 'Pesan sambutan ramah dan informatif untuk sistem telepon atau gerai digital.',
    singleData: {
      text: 'Terima kasih telah menghubungi Layanan Pelanggan Kami. Saat ini seluruh tim kami sedang melayani pelanggan lain. Mohon menunggu sejenak, panggilan Anda akan segera kami hubungkan.',
      voiceName: 'Zephyr',
      style: 'Ramah, sopan, dan menenangkan dengan tempo sedang',
      modelMode: 'standard',
    },
  },
];
