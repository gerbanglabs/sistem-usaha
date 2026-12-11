'use client';

import { useEffect, useRef, useState } from 'react';

type Detektor = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetektorCtor = new (o?: { formats?: string[] }) => Detektor;

/** Scan barcode dengan kamera belakang. Memakai BarcodeDetector bawaan browser (Chrome Android, Edge, Safari baru). */
export default function ScanKamera({ onKode, onTutup }: { onKode: (kode: string) => void; onTutup: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [pesan, setPesan] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    (async () => {
      const Ctor = (window as unknown as { BarcodeDetector?: DetektorCtor }).BarcodeDetector;
      if (!Ctor || !navigator.mediaDevices?.getUserMedia) {
        setPesan('Browser ini belum mendukung scan kamera. Pakai Chrome di Android, atau ketik barcode secara manual.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      } catch {
        setPesan('Kamera tidak bisa dibuka. Izinkan akses kamera di pengaturan browser, lalu coba lagi.');
        return;
      }
      if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
      const v = video.current;
      if (!v) return;
      v.srcObject = stream;
      await v.play().catch(() => undefined);
      const det = new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] });
      let sibuk = false;
      timer = setInterval(async () => {
        if (sibuk || stop) return;
        sibuk = true;
        try {
          const hasil = await det.detect(v);
          const kode = hasil[0]?.rawValue?.trim();
          if (kode && !stop) { stop = true; onKode(kode); }
        } catch { /* frame belum siap */ }
        sibuk = false;
      }, 300);
    })();
    return () => {
      stop = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onKode]);

  return (
    <div role="dialog" aria-label="Scan barcode" className="fixed inset-0 z-[70] flex flex-col bg-black/90 p-4">
      <p className="text-center text-[15px] font-bold text-white">Arahkan kamera ke barcode</p>
      <div className="relative mx-auto mt-3 w-full max-w-[420px] flex-1">
        <video ref={video} muted playsInline className="h-full max-h-[60vh] w-full rounded-2xl bg-black object-cover" />
        <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-merah/80" />
      </div>
      {pesan && <p role="alert" className="mx-auto mt-3 max-w-[420px] rounded-xl bg-kuning-muda px-4 py-3 text-[14px] font-semibold text-[#6B4E00]">{pesan}</p>}
      <button type="button" onClick={onTutup} className="mx-auto mt-4 h-12 w-full max-w-[420px] rounded-xl bg-white text-[15px] font-bold">Tutup</button>
    </div>
  );
}
