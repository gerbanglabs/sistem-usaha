import { rp } from './format';

type D = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** Kalimat singkat untuk satu baris jejak aktivitas. Semua nilai dari database ditampilkan sebagai teks biasa. */
export function ringkasAktivitas(action: string, d: D): { judul: string; detail: string } {
  switch (action) {
    case 'usaha_dibuat': return { judul: 'Usaha dibuat', detail: '' };
    case 'retur_sebagian': return { judul: `Retur sebagian nota ${s(d.nomor)}`, detail: `${rp(Number(d.total_lama))} → ${rp(Number(d.total_baru))} · uang kembali ${rp(Number(d.dikembalikan))} · ${s(d.alasan)}` };
    case 'stok_opname': return { judul: `Stok opname: ${s(d.diubah)} barang disesuaikan`, detail: d.catatan ? s(d.catatan) : '' };
    case 'retur_pembelian': return { judul: `Retur pembelian ${s(d.nomor)}`, detail: `${rp(Number(d.total_lama))} → ${rp(Number(d.total_baru))}${Number(d.uang_kembali) > 0 ? ` · uang kembali ${rp(Number(d.uang_kembali))}` : ''} · ${s(d.alasan)}` };
    case 'pengiriman_diatur': return { judul: 'Data pengiriman nota diubah', detail: `Ongkir ${rp(Number(d.ongkir ?? 0))}` };
    case 'langganan_pelanggan_diatur': return { judul: `Pesanan langganan diatur: ${s(d.nama)}`, detail: s(d.jadwal) };
    case 'langganan_pelanggan_dihapus': return { judul: `Pesanan langganan dihapus: ${s(d.nama)}`, detail: '' };
    case 'langganan_pelanggan_dijalankan': return { judul: `Nota dari pesanan langganan: ${s(d.nama)}`, detail: '' };
    case 'transfer_keluar': return { judul: `Stok dikirim ke ${s(d.ke)}`, detail: `${s(d.nomor)} · ${Number(d.barang ?? 0)} barang` };
    case 'transfer_masuk': return { judul: `Stok diterima dari ${s(d.dari)}`, detail: `${s(d.nomor)} · ${Number(d.barang ?? 0)} barang` };
    case 'logo_diubah': return { judul: d.hapus ? 'Logo usaha dihapus' : 'Logo usaha diubah', detail: '' };
    case 'po_dibuat': return { judul: `Pesanan ke pemasok ${s(d.nomor)} dibuat`, detail: rp(Number(d.perkiraan ?? 0)) };
    case 'po_diterima': return { judul: `Pesanan ke pemasok ${s(d.nomor)} diterima`, detail: '' };
    case 'po_dibatalkan': return { judul: `Pesanan ke pemasok ${s(d.nomor)} dibatalkan`, detail: '' };
    case 'menu_qr_diatur': return { judul: d.tautan_baru ? 'Tautan menu QR diganti' : 'Menu QR diatur', detail: d.aktif ? 'Aktif' : 'Dimatikan' };
    case 'pesanan_qr_diterima': return { judul: `Pesanan QR ${s(d.nomor)} diterima`, detail: d.meja ? `Meja ${s(d.meja)}` : '' };
    case 'pesanan_qr_ditolak': return { judul: `Pesanan QR ${s(d.nomor)} ditolak`, detail: '' };
    case 'pesanan_qr_dibersihkan': return { judul: 'Antrean pesanan QR dibersihkan', detail: `${s(d.jumlah)} pesanan` };
    case 'absensi_ditambah': return { judul: 'Absensi ditambahkan oleh admin', detail: '' };
    case 'absensi_diperbaiki': return { judul: 'Absensi diperbaiki oleh admin', detail: '' };
    case 'absensi_dihapus': return { judul: 'Absensi dihapus', detail: '' };
    case 'komisi_diatur': return { judul: 'Persen komisi diatur', detail: `${s(d.persen)}%` };
    case 'pesanan_dibuat': return { judul: `Pesanan ${s(d.nomor)} dicatat`, detail: `DP ${rp(Number(d.dp ?? 0))}` };
    case 'pesanan_dp_tambah': return { judul: `DP tambahan pesanan ${s(d.nomor)}`, detail: rp(Number(d.jumlah ?? 0)) };
    case 'pesanan_selesai': return { judul: `Pesanan ${s(d.nomor)} diselesaikan`, detail: rp(Number(d.total ?? 0)) };
    case 'pesanan_dibatalkan_dp': return { judul: `Pesanan ${s(d.nomor)} dibatalkan`, detail: d.dikembalikan ? 'DP dikembalikan' : 'DP hangus' };
    case 'pesanan_dipisah': return { judul: `Pesanan ${s(d.dari)} dipisah ke ${s(d.ke)}`, detail: '' };
    case 'pesanan_digabung': return { judul: `Pesanan ${s(d.dari)} digabung ke ${s(d.ke)}`, detail: '' };
    case 'pesanan_dibatalkan': return { judul: `Pesanan ${s(d.nama)} dibatalkan`, detail: '' };
    case 'transaksi_dibatalkan': return { judul: `Nota ${s(d.nomor)} dibatalkan`, detail: `${rp(Number(d.total))} · alasan: ${s(d.alasan)}` };
    case 'kasir_ditutup': return { judul: 'Kasir ditutup', detail: `Seharusnya ${rp(Number(d.seharusnya))}, dihitung ${rp(Number(d.dihitung))}, selisih ${rp(Number(d.selisih))}` };
    case 'saldo_topup': return { judul: `Saldo ${s(d.pelanggan)} ditambah`, detail: `${rp(Number(d.jumlah))} · lewat ${s(d.akun)}` };
    case 'saldo_pakai': return { judul: `Saldo ${s(d.pelanggan)} dipakai`, detail: `${rp(Number(d.jumlah))} · nota ${s(d.nota)}` };
    case 'saldo_tarik': return { judul: `Saldo ${s(d.pelanggan)} dikembalikan`, detail: `${rp(Number(d.jumlah))} · lewat ${s(d.akun)}` };
    case 'kas_manual': return { judul: `Uang ${s(d.jenis)} dicatat`, detail: `${rp(Number(d.jumlah))} · ${s(d.kategori)}${d.catatan ? ` · ${s(d.catatan)}` : ''}` };
    case 'stok_diatur': return { judul: `Stok ${s(d.produk)} diatur`, detail: `${Number(d.perubahan) > 0 ? '+' : ''}${s(d.perubahan)} (jadi ${s(d.stok_baru)})${d.catatan ? ` · ${s(d.catatan)}` : ''}` };
    case 'produk_diubah': {
      const h = d.harga as unknown[] | undefined, m = d.modal as unknown[] | undefined;
      const bagian: string[] = [];
      if (h && h[0] !== h[1]) bagian.push(`harga ${rp(Number(h[0]))} → ${rp(Number(h[1]))}`);
      if (m && m[0] !== m[1]) bagian.push(`modal ${rp(Number(m[0]))} → ${rp(Number(m[1]))}`);
      const a = d.aktif as unknown[] | undefined;
      if (a && a[0] !== a[1]) bagian.push(a[1] ? 'diaktifkan' : 'dinonaktifkan');
      return { judul: `Produk ${s(d.produk)} diubah`, detail: bagian.join(' · ') };
    }
    case 'undangan_dibuat': return { judul: 'Undangan dibuat', detail: `${s(d.peran)}${d.untuk ? ` untuk ${s(d.untuk)}` : ''}` };
    case 'undangan_dibatalkan': return { judul: 'Undangan dibatalkan', detail: `${s(d.peran)}${d.untuk ? ` untuk ${s(d.untuk)}` : ''}` };
    case 'anggota_bergabung': return { judul: 'Anggota bergabung', detail: `${s(d.peran)}${d.untuk ? `: ${s(d.untuk)}` : ''}` };
    case 'anggota_dikeluarkan': return { judul: 'Anggota dikeluarkan', detail: s(d.peran) };
    case 'anggota_keluar': return { judul: 'Anggota keluar sendiri', detail: s(d.peran) };
    case 'peran_diubah': return { judul: 'Peran diubah', detail: `${s(d.dari)} → ${s(d.ke)}` };
    case 'pembelian_dicatat': return { judul: `Pembelian ${s(d.nomor)} dicatat`, detail: `Total ${rp(Number(d.total))}, dibayar ${rp(Number(d.dibayar))}` };
    case 'pembelian_dibatalkan': return { judul: `Pembelian ${s(d.nomor)} dibatalkan`, detail: s(d.alasan) };
    case 'hutang_dibayar': return { judul: `Hutang ${s(d.nomor)} dibayar`, detail: rp(Number(d.jumlah)) };
    default: return { judul: action, detail: '' };
  }
}
