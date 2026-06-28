// Hasil ekstraksi satu elemen atau subtree: HTML bersih + CSS terkurasi.
export interface ExtractResult {
  html: string;
  css: string;
}

// Hasil ekstraksi seluruh halaman: satu dokumen HTML self-contained.
export interface PageResult {
  html: string;
}
