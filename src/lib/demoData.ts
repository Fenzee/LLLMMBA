import type { Language } from '@/types/echo';

export interface DemoScriptStep {
  slideNumber: number;
  startSec: number;
  endSec: number;
  spokenText: string;
}

export const DEMO_LECTURE_CONTENT: Record<
  Language,
  {
    roomTitle: string;
    steps: DemoScriptStep[];
    sampleHighlightText: string;
  }
> = {
  id: {
    roomTitle: 'Algoritma Dijkstra & Pencarian Jalur Terpendek (Demo Live)',
    sampleHighlightText:
      'Relaksasi sisi memeriksa apakah jarak lewat simpul perantara u lebih pendek dibanding jarak d[v] saat ini menggunakan min-heap priority queue.',
    steps: [
      {
        slideNumber: 1,
        startSec: 0,
        endSec: 12,
        spokenText:
          'Selamat pagi semuanya, hari ini kita bahas Algoritma Dijkstra untuk mencari jalur terpendek pada graf berbobot non-negatif. Bayangkan aplikasi peta kampus mencari rute tercepat ke gedung kuliah tanpa jalan buntu.',
      },
      {
        slideNumber: 2,
        startSec: 13,
        endSec: 28,
        spokenText:
          'Perhatikan baik-baik karena konsep relaksasi sisi ini sangat penting dan sering keluar di ujian UTS! Proses relaksasi mengecek apakah jarak d[u] ditambah bobot sisi w(u,v) lebih kecil daripada jarak d[v] yang sudah tercatat, lalu kita perbarui nilainya di dalam min-heap priority queue.',
      },
      {
        slideNumber: 3,
        startSec: 29,
        endSec: 44,
        spokenText:
          'Kenapa Dijkstra gagal jika ada bobot sisi negatif? Karena pendekatan greedy langsung mengunci simpul dengan jarak terkecil saat itu dan menganggap tidak akan ada jalan pintas yang lebih murah lagi di belakang.',
      },
    ],
  },
  en: {
    roomTitle: "Dijkstra's Algorithm & Shortest Path Search (Live Demo)",
    sampleHighlightText:
      'Edge relaxation checks whether reaching neighbor v via node u yields a strictly shorter distance than d[v] using a min-heap priority queue.',
    steps: [
      {
        slideNumber: 1,
        startSec: 0,
        endSec: 12,
        spokenText:
          "Good morning everyone, today we cover Dijkstra's Algorithm for finding shortest paths in weighted graphs with non-negative edges. Think of your campus map routing you to the fastest lecture hall.",
      },
      {
        slideNumber: 2,
        startSec: 13,
        endSec: 28,
        spokenText:
          'Pay close attention because edge relaxation is very important and will be on the exam! Edge relaxation verifies whether distance d[u] plus edge weight w(u,v) is smaller than d[v], updating the min-heap priority queue.',
      },
      {
        slideNumber: 3,
        startSec: 29,
        endSec: 44,
        spokenText:
          'Why does Dijkstra fail when negative edge weights exist? Because its greedy choice locks the closest unvisited node permanently, assuming later paths can never shrink the accumulated cost.',
      },
    ],
  },
};
