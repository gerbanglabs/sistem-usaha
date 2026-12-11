'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Icon from './Icon';
import Seg from './Seg';
import ScanKamera from './ScanKamera';
import TiketDapur, { type BarisTiket } from './TiketDapur';
import Sheet from './Sheet';
import { useToast } from './Toast';
import { METODE, TINT } from '@/lib/biz';
import { terjemahError } from '@/lib/errors';
import { uuid } from '@/lib/uuid';
import { angka, initials, rp, tanggalWaktu, waLink } from '@/lib/format';
import { adalahGalatJaringan, tambahAntrean, type AntreanRec } from '@/lib/offline';
import { useAntrean } from '@/lib/useAntrean';
import { btnGreen, inputBigCls, inputCls, labelCls, pesanError } from '@/lib/ui';
import type { Customer, PayMethod } from '@/lib/types';

interface P {
  id: string;
  name: string;
  price: number;
  stock: number;
  track_stock: boolean;
  unit: string;
  category_id: string | null;
  barcode?: string | null;
}

const bulatkan = (n: number, k: number) => Math.ceil(n / k) * k;
type Baris = { key: string; pid: string; qty: number; note: string; opts: string[]; sid: string | null };
export type PromoKasir = { id: string; name: string; kind: 'persen' | 'nominal'; value: number; code: string | null; min_subtotal: number; starts_on: string | null; ends_on: string | null; jam_mulai: string | null; jam_selesai: string | null; max_uses: number | null; used_count: number };
export type HargaPelangganKasir = { customer_id: string; product_id: string; price: number };
export type TingkatKasir = { product_id: string; min_qty: number; price: number };
export type SatuanKasir = { id: string; product_id: string; name: string; factor: number; price: number };
export type OpsiKasir = { id: string; product_id: string; name: string; price_delta: number };
type CaraUi = PayMethod | 'campuran';
type ItemBill = { product_id: string; qty: number; note?: string; options?: string[]; unit_id?: string | null };
export type PesananTerbuka = { id: string; label: string; items: ItemBill[]; printed?: ItemBill[]; created_by: string | null; created_at: string };

export default function Kasir({
  businessId,
  itemL,
  products,
  categories,
  customers,
  saldoPelanggan = [],
  bills,
  options,
  tiers,
  units,
  promos,
  hargaPelanggan,
  allowNegative,
  taxPct,
  servicePct,
  canManage,
  userId,
  timezone,
  dataTs,
}: {
  businessId: string;
  itemL: string;
  products: P[];
  categories: { id: string; name: string }[];
  customers: Customer[];
  saldoPelanggan?: { customer_id: string; saldo: number }[];
  bills: PesananTerbuka[];
  options: OpsiKasir[];
  tiers: TingkatKasir[];
  units: SatuanKasir[];
  promos: PromoKasir[];
  hargaPelanggan: HargaPelangganKasir[];
  allowNegative: boolean;
  taxPct: number;
  servicePct: number;
  canManage: boolean;
  userId: string;
  timezone: string;
  dataTs: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const supabase = useMemo(() => createClient(), []);

  const [baris, setBaris] = useState<Baris[]>([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('semua');
  const [step, setStep] = useState<'pilih' | 'bayar'>('pilih');
  const [method, setMethod] = useState<CaraUi>('tunai');
  const [mix, setMix] = useState({ tunai: '', transfer: '', qris: '' });
  const [cash, setCash] = useState('');
  const [discount, setDiscount] = useState('');
  const [promoId, setPromoId] = useState<string | null>(null);
  const [kode, setKode] = useState('');
  const [kodePesan, setKodePesan] = useState<string | null>(null);
  const [dp, setDp] = useState('');
  const [due, setDue] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [custs, setCusts] = useState(customers);
  const [custId, setCustId] = useState('');
  const [pakaiSaldo, setPakaiSaldo] = useState(false);
  const saldoCust = Number(saldoPelanggan.find((x) => x.customer_id === custId)?.saldo ?? 0);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [scan, setScan] = useState(false);
  const [tiket, setTiket] = useState<{ billId: string; label: string; baris: BarisTiket[]; ulang: boolean } | null>(null);
  const [pisahBuka, setPisahBuka] = useState(false);
  const [pisahQty, setPisahQty] = useState<Record<number, string>>({});
  const [pisahNama, setPisahNama] = useState('');
  const [gabungKe, setGabungKe] = useState('');
  const [pilih, setPilih] = useState<P | null>(null);
  const [pilihIds, setPilihIds] = useState<string[]>([]);
  const [pilihSid, setPilihSid] = useState<string | null>(null);
  const [billId, setBillId] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [simpanBuka, setSimpanBuka] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef<{ sig: string; key: string } | null>(null);
  const [online, setOnline] = useState(true);
  const [bisaOffline, setBisaOffline] = useState(false);
  const [lokal, setLokal] = useState<AntreanRec | null>(null);
  const { daftar: antrean } = useAntrean(userId);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  // Stok yang sudah "terpakai" oleh penjualan offline yang belum terkirim
  const dipakai = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of antrean) if (r.status === 'menunggu') for (const it of r.payload.p_items) m.set(it.product_id, (m.get(it.product_id) ?? 0) + it.qty);
    return m;
  }, [antrean]);
  const tersedia = (p: P) => p.stock - (dipakai.get(p.id) ?? 0);

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const opsiById = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const opsiBarang = useMemo(() => {
    const m = new Map<string, OpsiKasir[]>();
    for (const o of options) m.set(o.product_id, [...(m.get(o.product_id) ?? []), o]);
    return m;
  }, [options]);
  const satuanById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const satuanBarang = useMemo(() => {
    const m = new Map<string, SatuanKasir[]>();
    for (const u of units) m.set(u.product_id, [...(m.get(u.product_id) ?? []), u]);
    return m;
  }, [units]);
  const tierBarang = useMemo(() => {
    const m = new Map<string, TingkatKasir[]>();
    for (const t of tiers) m.set(t.product_id, [...(m.get(t.product_id) ?? []), t].sort((a, b) => Number(b.min_qty) - Number(a.min_qty)));
    return m;
  }, [tiers]);
  // Jumlah satuan dasar per barang yang tidak dijual per satuan lain: dasar untuk harga bertingkat (sama dengan server)
  const totalDasar = (pid: string) => baris.reduce((a, b) => a + (b.pid === pid && !b.sid ? b.qty : 0), 0);
  // Harga khusus untuk pelanggan yang dipilih (sama dengan perhitungan server)
  const hargaKhusus = useMemo(() => new Map(hargaPelanggan.filter((h) => h.customer_id === custId).map((h) => [h.product_id, Number(h.price)])), [hargaPelanggan, custId]);
  const lines = baris
    .map((b) => {
      const p = byId.get(b.pid)!;
      const os = b.opts.map((id) => opsiById.get(id)).filter((o): o is OpsiKasir => !!o);
      const su = b.sid ? satuanById.get(b.sid) : undefined;
      const tdasar = totalDasar(b.pid);
      const tier = (tierBarang.get(b.pid) ?? []).find((t) => Number(t.min_qty) <= tdasar);
      const khusus = !su && custId ? hargaKhusus.get(b.pid) : undefined;
      const dasarHarga = su ? Number(su.price) : khusus !== undefined ? khusus : p ? (tier ? Number(tier.price) : p.price) : 0;
      const unit = p ? dasarHarga + os.reduce((a, o) => a + Number(o.price_delta), 0) : 0;
      const nama = p ? p.name + (su ? ` / ${su.name}` : '') + (os.length ? ` (${os.map((o) => o.name).join(', ')})` : '') : '';
      return { ...b, p, unit, nama, faktor: su ? Number(su.factor) : 1, tier: !su && khusus === undefined && !!tier, khusus: khusus !== undefined };
    })
    .filter((l) => l.p);
  const qtyOf = (pid: string) => lines.reduce((a, l) => a + (l.pid === pid ? l.qty * l.faktor : 0), 0);
  const count = lines.reduce((a, l) => a + l.qty, 0);
  const hitungItem = lines.length;
  const subtotal = lines.reduce((a, l) => a + l.unit * l.qty, 0);
  const disc = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  // Promo: syarat dicek di sini hanya untuk tampilan; server memeriksa ulang saat transaksi disimpan.
  const sekarang = useMemo(() => {
    const d = new Date();
    const tgl = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(d);
    const jam = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    return { tgl, jam };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timezone, step]);
  const promoBerlaku = (pr: PromoKasir) => {
    if (pr.starts_on && pr.starts_on > sekarang.tgl) return false;
    if (pr.ends_on && pr.ends_on < sekarang.tgl) return false;
    if (pr.jam_mulai && pr.jam_selesai) {
      const a = pr.jam_mulai.slice(0, 5), b = pr.jam_selesai.slice(0, 5);
      const ok = a <= b ? sekarang.jam >= a && sekarang.jam <= b : sekarang.jam >= a || sekarang.jam <= b;
      if (!ok) return false;
    }
    if (pr.max_uses !== null && pr.used_count >= pr.max_uses) return false;
    return subtotal >= Number(pr.min_subtotal);
  };
  const promoOtomatis = promos.filter((pr) => !pr.code && promoBerlaku(pr));
  const promoDipilih = promos.find((pr) => pr.id === promoId && promoBerlaku(pr)) ?? null;
  const promoDisc = promoDipilih
    ? Math.min(promoDipilih.kind === 'persen' ? Math.round((subtotal * Number(promoDipilih.value)) / 100) : Math.min(Number(promoDipilih.value), subtotal), subtotal - disc)
    : 0;
  function pakaiKode() {
    const k = kode.trim().toUpperCase();
    if (!k) return;
    const pr = promos.find((x) => x.code === k);
    if (!pr) { setKodePesan('Kode tidak dikenal.'); return; }
    if (!promoBerlaku(pr)) { setKodePesan(`Promo ${pr.name} belum bisa dipakai: cek jam, masa berlaku, belanja minimal, atau kuota.`); return; }
    setPromoId(pr.id); setKode(''); setKodePesan(null);
  }
  const dasar = subtotal - disc - promoDisc;
  // dibulatkan ke rupiah penuh, sama persis dengan perhitungan di database
  const service = Math.round((dasar * servicePct) / 100);
  const pajak = Math.round(((dasar + service) * taxPct) / 100);
  const total = dasar + service + pajak;
  const cashNum = Number(cash) || 0;
  const mixTunai = Math.max(0, Number(mix.tunai) || 0), mixTf = Math.max(0, Number(mix.transfer) || 0), mixQris = Math.max(0, Number(mix.qris) || 0);
  const mixSum = mixTunai + mixTf + mixQris;
  const mixKembali = Math.max(0, mixSum - total);
  const mixOk = mixSum >= total && mixKembali <= mixTunai && mixSum > 0;

  const canSubmit =
    count > 0 && !busy && (method === 'tunai' ? cashNum >= total : method === 'tempo' ? !!custId : method === 'campuran' ? mixOk : true);

  function chg(p: P, d: number, ids: string[] = [], sid: string | null = null) {
    const sudah = qtyOf(p.id);
    const fk = sid ? Number(satuanById.get(sid)?.factor ?? 1) : 1;
    if (d > 0 && p.track_stock && !allowNegative && sudah + fk > tersedia(p)) {
      toast(`Stok ${p.name} hanya ${angka(Math.max(0, tersedia(p)))}`);
      return;
    }
    setBaris((bs) => {
      if (d > 0) {
        const i = bs.findIndex((b) => b.pid === p.id && b.note === '' && b.opts.join() === ids.join() && b.sid === sid);
        if (i >= 0) return bs.map((b, j) => (j === i ? { ...b, qty: b.qty + 1 } : b));
        return [...bs, { key: uuid(), pid: p.id, qty: 1, note: '', opts: ids, sid }];
      }
      const i = bs.map((b) => b.pid).lastIndexOf(p.id);
      if (i < 0) return bs;
      return bs.flatMap((b, j) => (j !== i ? [b] : b.qty > 1 ? [{ ...b, qty: b.qty - 1 }] : []));
    });
  }
  function tambahBarang(p: P) {
    if ((opsiBarang.get(p.id)?.length ?? 0) > 0 || (satuanBarang.get(p.id)?.length ?? 0) > 0) { setPilih(p); setPilihIds([]); setPilihSid(null); return; }
    chg(p, 1);
  }
  function kodeTerbaca(kode: string) {
    setScan(false);
    const p = products.find((x) => x.barcode && x.barcode === kode);
    if (!p) { toast(`Barcode ${kode} belum terdaftar`); return; }
    if (p.track_stock && !allowNegative && tersedia(p) <= 0) { toast(`${p.name} habis`); return; }
    tambahBarang(p);
    toast(`${p.name} ditambahkan`);
  }
  function konfirmasiPilihan() {
    if (!pilih) return;
    chg(pilih, 1, [...pilihIds].sort(), pilihSid);
    setPilih(null);
    setPilihIds([]);
    setPilihSid(null);
  }
  function ubahBaris(key: string, f: (b: Baris) => Baris | null) {
    setBaris((bs) => bs.flatMap((b) => (b.key !== key ? [b] : ((r) => (r ? [r] : []))(f(b)))));
  }
  function pisah(key: string) {
    setBaris((bs) => bs.flatMap((b) => (b.key === key && b.qty > 1 ? [{ ...b, qty: b.qty - 1 }, { key: uuid(), pid: b.pid, qty: 1, note: '', opts: b.opts, sid: b.sid }] : [b])));
  }

  const quick = useMemo(() => {
    const opts = [bulatkan(total, 5000), bulatkan(total, 10000), bulatkan(total, 50000), bulatkan(total, 100000)];
    return [...new Set(opts.filter((v) => v > total))].slice(0, 3);
  }, [total]);

  async function addCustomer() {
    if (!newName.trim()) return;
    const { data, error } = await supabase
      .from('customers')
      .insert({ business_id: businessId, name: newName.trim(), phone: newPhone.trim() || null })
      .select('id, name, phone')
      .single();
    if (error || !data) {
      setError(terjemahError(error, 'Pelanggan belum tersimpan. Coba lagi.'));
      return;
    }
    setCusts((c) => [...c, data as Customer].sort((a, b) => a.name.localeCompare(b.name)));
    setCustId(data.id);
    setAdding(false);
    setNewName('');
    setNewPhone('');
    setError(null);
  }

  function buatPayload() {
    return {
      p_business: businessId,
      p_items: lines.map((l) => ({ product_id: l.p.id, qty: l.qty, ...(l.note.trim() ? { note: l.note.trim() } : {}), ...(l.opts.length ? { options: l.opts } : {}), ...(l.sid ? { unit_id: l.sid } : {}) })),
      p_method: method === 'campuran' ? ('tunai' as PayMethod) : method,
      p_paid: method === 'tunai' ? cashNum : method === 'tempo' ? Number(dp) || 0 : total,
      p_payments: method === 'campuran'
        ? ([['tunai', mixTunai], ['transfer', mixTf], ['qris', mixQris]] as const).filter(([, a]) => a > 0).map(([m, a]) => ({ method: m, amount: a }))
        : null,
      p_customer: custId || null,
      p_discount: disc,
      p_due: method === 'tempo' ? due : null,
      ...(promoDipilih && online ? { p_promo: promoDipilih.id } : {}),
    };
  }
  // Kunci yang sama dipakai selama isi transaksi tidak berubah. Jika sinyal putus setelah server
  // menerima, mengirim lagi (online maupun dari antrean offline) tidak membuat nota ganda.
  function kunci(payload: ReturnType<typeof buatPayload>) {
    const sig = JSON.stringify(payload);
    if (attempt.current?.sig !== sig) attempt.current = { sig, key: uuid() };
    return attempt.current.key;
  }

  async function simpanOffline() {
    setBusy(true);
    setError(null);
    if (method === 'tempo' && !custId) {
      setError('Pilih pelanggan untuk penjualan tempo.');
      setBusy(false);
      return;
    }
    const payload = buatPayload();
    const rec: AntreanRec = {
      id: kunci(payload),
      userId,
      businessId,
      createdAt: new Date().toISOString(),
      payload,
      ringkas: {
        total,
        kembalian: method === 'tunai' ? Math.max(0, cashNum - total) : method === 'campuran' ? mixKembali : 0,
        metode: method,
        baris: lines.map((l) => ({ nama: l.note.trim() ? `${l.nama} (${l.note.trim()})` : l.nama, qty: l.qty, harga: l.unit })),
      },
      status: 'menunggu',
      percobaan: 0,
    };
    try {
      await tambahAntrean(rec);
    } catch {
      setError('Penyimpanan di perangkat tidak tersedia, jadi transaksi belum tersimpan. Tunggu internet kembali.');
      setBusy(false);
      return;
    }
    setLokal(rec);
    setBusy(false);
  }

  async function submit() {
    if (billId) return bayarBill();
    if (!navigator.onLine) return simpanOffline();
    setBusy(true);
    setError(null);
    setBisaOffline(false);
    const payload = buatPayload();
    const { data, error } = await supabase.rpc('create_sale', { ...payload, p_id: kunci(payload) });
    if (error) {
      setError(terjemahError(error));
      setBisaOffline(adalahGalatJaringan(error));
      setBusy(false);
      return;
    }
    // Pakai saldo: nota tempo sudah jadi; sekarang dilunasi dari saldo pelanggan. Bila gagal, nota tetap sebagai piutang.
    if (method === 'tempo' && pakaiSaldo && custId && saldoCust > 0) {
      const { error: eSaldo } = await supabase.rpc('bayar_saldo', { p_sale: data });
      if (eSaldo) {
        router.push(`/struk/${data}?saldo=gagal`);
        return;
      }
    }
    router.push(`/struk/${data}`);
  }


  /* ---------- Pesanan terbuka (per meja / nama) ---------- */
  const billItems = () => lines.map((l) => ({ product_id: l.p.id, qty: l.qty, ...(l.note.trim() ? { note: l.note.trim() } : {}), ...(l.opts.length ? { options: l.opts } : {}), ...(l.sid ? { unit_id: l.sid } : {}) }));
  function muatBill(b: PesananTerbuka) {
    setBaris(b.items.map((i) => ({ key: uuid(), pid: i.product_id, qty: Number(i.qty), note: i.note ?? '', opts: [...(i.options ?? [])].sort(), sid: i.unit_id ?? null })));
    setBillId(b.id);
    setLabel(b.label);
    setError(null);
    attempt.current = null;
  }
  async function simpanBill() {
    const nama = label.trim();
    if (!nama) { setError('Isi nama meja atau pelanggan.'); return; }
    if (!navigator.onLine) { setError('Pesanan terbuka butuh internet. Selesaikan transaksi biasa, atau tunggu internet kembali.'); return; }
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('save_open_bill', { p_business: businessId, p_id: billId, p_label: nama, p_items: billItems() });
    setBusy(false);
    if (error) { setError(terjemahError(error)); return; }
    toast(`Pesanan ${nama} disimpan`);
    transaksiBaru();
    router.refresh();
  }
  // Simpan pesanan ke server tanpa menutup layar. Mengembalikan id pesanan, atau null bila gagal.
  async function simpanDulu(): Promise<string | null> {
    const nama = label.trim();
    if (!nama) { setError('Isi nama meja atau pelanggan.'); return null; }
    if (!navigator.onLine) { setError('Fitur ini butuh internet.'); return null; }
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc('save_open_bill', { p_business: businessId, p_id: billId, p_label: nama, p_items: billItems() });
    setBusy(false);
    if (error) { setError(terjemahError(error)); return null; }
    const id = String(data);
    setBillId(id);
    return id;
  }
  const kunciItem = (i: ItemBill) => `${i.product_id}|${i.unit_id ?? ''}|${[...(i.options ?? [])].sort().join(',')}|${i.note ?? ''}`;
  async function bukaTiket() {
    if (count === 0) return;
    const id = await simpanDulu();
    if (!id) return;
    const sudah = new Map<string, number>();
    for (const i of bills.find((b) => b.id === id)?.printed ?? []) sudah.set(kunciItem(i), (sudah.get(kunciItem(i)) ?? 0) + Number(i.qty));
    const kategoriNama = new Map(categories.map((c) => [c.id, c.name]));
    const dari = (semua: boolean): BarisTiket[] => billItems().flatMap((it) => {
      const p = byId.get(it.product_id);
      if (!p) return [];
      const k = kunciItem(it);
      const kurang = semua ? 0 : sudah.get(k) ?? 0;
      const qty = Math.round((Number(it.qty) - kurang) * 1000) / 1000;
      if (!semua) sudah.set(k, Math.max(0, kurang - Number(it.qty)));
      if (qty <= 0) return [];
      const os = (it.options ?? []).map((oid) => opsiById.get(oid)?.name).filter(Boolean).join(', ');
      const su = it.unit_id ? satuanById.get(it.unit_id)?.name : '';
      return [{ nama: p.name + (su ? ` / ${su}` : '') + (os ? ` (${os})` : ''), qty, note: it.note ?? '', kat: (p.category_id && kategoriNama.get(p.category_id)) || 'Lainnya' }];
    });
    let baris = dari(false);
    let ulang = false;
    if (baris.length === 0) { baris = dari(true); ulang = true; }
    setTiket({ billId: id, label: label.trim(), baris, ulang });
  }
  async function cetakTiket(viaBT = false) {
    if (!tiket) return;
    if (!viaBT) window.print();
    const { error } = await supabase.rpc('mark_kitchen_printed', { p_bill: tiket.billId });
    if (error) { setError(terjemahError(error)); return; }
    toast('Ditandai sudah dicetak');
    setTiket(null);
    router.refresh();
  }
  async function pisahkan() {
    const nama = pisahNama.trim();
    if (!nama) { setError('Isi nama pesanan baru.'); return; }
    const moves = Object.entries(pisahQty).map(([index, v]) => ({ index: Number(index), qty: Math.round(Number(String(v).replace(',', '.')) * 1000) / 1000 })).filter((m) => m.qty > 0);
    if (moves.length === 0) { setError('Isi jumlah barang yang dipisah.'); return; }
    const id = await simpanDulu();
    if (!id) return;
    setBusy(true);
    const { error } = await supabase.rpc('split_open_bill', { p_bill: id, p_moves: moves, p_label: nama, p_new_id: uuid() });
    setBusy(false);
    if (error) { setError(terjemahError(error)); return; }
    toast(`Dipisah ke pesanan ${nama}`);
    setPisahBuka(false);
    transaksiBaru();
    router.refresh();
  }
  async function gabung() {
    if (!gabungKe) return;
    const id = await simpanDulu();
    if (!id) return;
    setBusy(true);
    const { error } = await supabase.rpc('merge_open_bills', { p_from: id, p_into: gabungKe });
    setBusy(false);
    if (error) { setError(terjemahError(error)); return; }
    toast('Pesanan digabung');
    transaksiBaru();
    router.refresh();
  }
  async function batalBill() {
    if (!billId) return;
    setBusy(true);
    const { error } = await supabase.rpc('cancel_open_bill', { p_bill: billId });
    setBusy(false);
    if (error) { setError(terjemahError(error)); return; }
    toast('Pesanan dibatalkan');
    transaksiBaru();
    router.refresh();
  }
  async function bayarBill() {
    if (!billId) return;
    if (!navigator.onLine) { setError('Pesanan terbuka butuh internet untuk dibayar.'); return; }
    setBusy(true);
    setError(null);
    const { error: e1 } = await supabase.rpc('save_open_bill', { p_business: businessId, p_id: billId, p_label: label.trim() || 'Pesanan', p_items: billItems() });
    if (e1) { setError(terjemahError(e1)); setBusy(false); return; }
    const pay = buatPayload();
    const { data, error } = await supabase.rpc('pay_open_bill', {
      p_bill: billId, p_method: pay.p_method, p_paid: pay.p_paid, p_customer: pay.p_customer,
      p_discount: pay.p_discount, p_due: pay.p_due, p_id: kunci(pay), p_payments: pay.p_payments,
    });
    if (error) { setError(terjemahError(error)); setBisaOffline(false); setBusy(false); return; }
    router.push(`/struk/${data}`);
  }

  function transaksiBaru() {
    setLokal(null);
    setBaris([]);
    setMix({ tunai: '', transfer: '', qris: '' });
    setStep('pilih');
    setCash('');
    setDiscount('');
    setPromoId(null);
    setKode('');
    setKodePesan(null);
    setDp('');
    setCustId('');
    setError(null);
    setBisaOffline(false);
    attempt.current = null;
    setBillId(null);
    setLabel('');
    setSimpanBuka(false);
  }

  /* ---------- Tersimpan di perangkat (offline) ---------- */
  if (lokal) {
    const teks = `Nota ${tanggalWaktu(lokal.createdAt, timezone)}\n${lokal.ringkas.baris.map((b) => `${b.nama} x${angka(b.qty)} = ${rp(b.harga * b.qty)}`).join('\n')}\nTotal ${rp(lokal.ringkas.total)}\nTerima kasih.`;
    return (
      <div className="px-5 pb-10 pt-4">
        <div className="rounded-2xl bg-kuning-muda p-4">
          <p className="text-[17px] font-extrabold text-[#6B4E00]">Tersimpan di perangkat</p>
          <p className="mt-1 text-[14px] leading-relaxed text-[#6B4E00]">
            Belum terkirim ke server. Penjualan ini dikirim otomatis saat internet kembali. Jangan keluar dari akun sebelum terkirim.
          </p>
        </div>
        <div className="nota mt-4 px-5 pb-6 pt-4">
          <div className="space-y-2.5 text-[15px]">
            {lokal.ringkas.baris.map((b, i) => (
              <div key={i} className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{b.nama} <span className="text-redam">× {angka(b.qty)}</span></span>
                <span className="num font-bold">{rp(b.harga * b.qty)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-baseline justify-between border-t-2 border-dashed border-garis pt-4">
            <span className="text-[15px] font-bold">Total</span>
            <span className="num text-[28px] font-extrabold tracking-tight">{rp(lokal.ringkas.total)}</span>
          </div>
          {lokal.ringkas.kembalian > 0 && <p className="mt-2 text-[14px] text-redam">Kembalian <b className="num text-tinta">{rp(lokal.ringkas.kembalian)}</b></p>}
        </div>
        <a href={waLink(null, teks)} target="_blank" rel="noopener noreferrer" className="mt-4 flex h-12 items-center justify-center rounded-xl bg-daun text-[14px] font-bold text-white">Kirim rincian lewat WhatsApp</a>
        <button type="button" onClick={transaksiBaru} className={`${btnGreen} mt-3`}>Transaksi baru</button>
      </div>
    );
  }

  /* ---------- Langkah 2: bayar ---------- */
  if (step === 'bayar') {
    return (
      <div className="px-5 pb-10">
        <button type="button" onClick={() => setStep('pilih')} className="-ml-2 flex h-11 items-center gap-1 pl-1 pr-3 text-[15px] font-bold">
          <Icon name="back" />Kembali memilih
        </button>

        {billId && <p className="mt-1 rounded-xl bg-white px-4 py-2.5 text-[14px] font-semibold">Pesanan: <b>{label}</b></p>}
        <div className="nota mt-2 px-5 pb-6 pt-4">
          <div className="space-y-2.5 text-[15px]">
            {lines.map((l) => (
              <div key={l.key}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{l.nama} <span className="text-redam">× {angka(l.qty)}</span>{l.khusus && <span className="ml-1.5 rounded-full bg-biru-muda px-2 py-0.5 text-[11.5px] font-bold text-biru">Harga langganan</span>}{l.tier && <span className="ml-1.5 rounded-full bg-kuning-muda px-2 py-0.5 text-[11.5px] font-bold text-[#6B4E00]">Harga grosir</span>}</span>
                  <span className="num font-bold">{rp(l.unit * l.qty)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <input aria-label={`Jumlah ${l.nama}`} inputMode="decimal" key={`${l.key}-${l.qty}`} defaultValue={l.qty} onBlur={(e) => { const v = Math.round(Number(e.target.value.replace(',', '.')) * 1000) / 1000; if (v > 0 && v <= 1000000) ubahBaris(l.key, (b) => ({ ...b, qty: v })); else e.target.value = String(l.qty); }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} className="h-9 w-16 shrink-0 rounded-lg border border-garis bg-white px-2 text-center text-[13px] font-bold num" />
                  <input aria-label={`Catatan ${l.nama}`} value={l.note} maxLength={100} onChange={(e) => ubahBaris(l.key, (b) => ({ ...b, note: e.target.value }))} placeholder="Catatan, mis. less sugar" className="h-9 min-w-0 flex-1 rounded-lg border border-garis bg-white px-2.5 text-[13px]" />
                  {l.qty > 1 && <button type="button" onClick={() => pisah(l.key)} aria-label={`Pisahkan satu ${l.nama} untuk catatan lain`} className="h-9 shrink-0 rounded-lg bg-kertas px-2.5 text-[12.5px] font-bold">Pisah 1</button>}
                  <button type="button" onClick={() => ubahBaris(l.key, (b) => (b.qty > 1 ? { ...b, qty: b.qty - 1 } : null))} aria-label={`Kurangi ${l.nama}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-kertas"><Icon name="minus" className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
          </div>
          {(disc > 0 || promoDisc > 0 || service > 0 || pajak > 0) && (
            <div className="mt-3 space-y-1 text-[15px] text-redam">
              <div className="flex justify-between"><span>Subtotal</span><span className="num">{rp(subtotal)}</span></div>
              {disc > 0 && <div className="flex justify-between"><span>Diskon</span><span className="num">− {rp(disc)}</span></div>}
              {promoDisc > 0 && promoDipilih && <div className="flex justify-between"><span>Promo {promoDipilih.name}</span><span className="num">− {rp(promoDisc)}</span></div>}
              {service > 0 && <div className="flex justify-between"><span>Service {angka(servicePct)}%</span><span className="num">{rp(service)}</span></div>}
              {pajak > 0 && <div className="flex justify-between"><span>Pajak {angka(taxPct)}%</span><span className="num">{rp(pajak)}</span></div>}
            </div>
          )}
          <div className="mt-4 flex items-baseline justify-between border-t-2 border-dashed border-garis pt-4">
            <span className="text-[15px] font-bold">Total</span>
            <span className="num text-[30px] font-extrabold tracking-tight">{rp(total)}</span>
          </div>
        </div>

        {online && promos.length > 0 && (
          <section aria-label="Promo" className="mt-4">
            <p className={labelCls}>Promo</p>
            {promoOtomatis.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {promoOtomatis.map((pr) => (
                  <button key={pr.id} type="button" aria-pressed={promoId === pr.id} onClick={() => setPromoId(promoId === pr.id ? null : pr.id)} className={`h-10 rounded-full px-4 text-[14px] font-bold ${promoId === pr.id ? 'bg-daun text-white' : 'bg-white text-tinta'}`}>
                    {pr.name} · {pr.kind === 'persen' ? `${angka(pr.value)}%` : rp(pr.value)}
                  </button>
                ))}
              </div>
            )}
            {promoDipilih?.code && (
              <p className="mt-2 flex items-center gap-2 text-[14px] font-bold"><span className="rounded-full bg-daun px-3 py-1 text-white">{promoDipilih.name} ({promoDipilih.code})</span><button type="button" onClick={() => setPromoId(null)} className="text-merah">Lepas</button></p>
            )}
            {promos.some((pr) => pr.code) && !promoDipilih?.code && (
              <div className="mt-2 flex gap-2">
                <input aria-label="Kode voucher" value={kode} onChange={(e) => { setKode(e.target.value.toUpperCase()); setKodePesan(null); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); pakaiKode(); } }} className={`${inputCls} min-w-0 flex-1`} placeholder="Kode voucher" />
                <button type="button" onClick={pakaiKode} className="h-14 shrink-0 rounded-xl bg-white px-4 text-[14px] font-bold text-biru">Pakai</button>
              </div>
            )}
            {kodePesan && <p role="alert" className="mt-1.5 text-[13px] font-semibold text-merah">{kodePesan}</p>}
          </section>
        )}

        <label htmlFor="diskon" className={`${labelCls} mt-4`}>Diskon (opsional)</label>
        <input id="diskon" type="number" inputMode="numeric" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} className={`${inputCls} mt-1.5 num`} placeholder="Rp 0" />

        <p className={`${labelCls} mt-5`}>Cara bayar</p>
        <div className="mt-2">
          <Seg items={[...(METODE as [PayMethod, string][]).slice(0, 3), ['campuran', 'Campur'], (METODE as [PayMethod, string][])[3]] as [CaraUi, string][]} value={method} onChange={(m) => { setMethod(m); setError(null); }} />
        </div>

        {method === 'tunai' && (
          <div className="mt-4">
            <label htmlFor="cash" className={labelCls}>Uang diterima</label>
            <input id="cash" type="number" inputMode="numeric" min={0} value={cash} onChange={(e) => setCash(e.target.value)} className={`${inputBigCls} mt-1.5`} placeholder="0" autoFocus />
            <div className="mt-2 flex gap-2">
              <button type="button" onClick={() => setCash(String(total))} className="h-11 flex-1 rounded-xl bg-white text-[14px] font-bold">Uang pas</button>
              {quick.map((v) => (
                <button key={v} type="button" onClick={() => setCash(String(v))} className="num h-11 flex-1 rounded-xl bg-white text-[14px] font-bold">
                  {new Intl.NumberFormat('id-ID').format(v)}
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-baseline justify-between rounded-2xl bg-white p-4">
              <span className="text-[14px] font-semibold text-redam">Kembalian</span>
              <span className="num text-[28px] font-extrabold">{rp(Math.max(0, cashNum - total))}</span>
            </div>
          </div>
        )}

        {method === 'campuran' && (
          <div className="mt-4 rounded-2xl bg-white p-4">
            <p className="text-[14px] text-redam">Isi jumlah dari tiap cara. Kembalian hanya bisa dari bagian tunai.</p>
            {([['tunai', 'Tunai'], ['transfer', 'Transfer'], ['qris', 'QRIS']] as const).map(([k, l]) => (
              <div key={k} className="mt-3 flex items-center gap-3">
                <label htmlFor={`mix-${k}`} className="w-20 text-[14px] font-bold">{l}</label>
                <input id={`mix-${k}`} type="number" inputMode="numeric" min={0} value={mix[k]} onChange={(e) => setMix({ ...mix, [k]: e.target.value })} className={`${inputCls} num flex-1`} placeholder="Rp 0" />
              </div>
            ))}
            <div className="mt-4 flex justify-between border-t border-dashed border-garis pt-3 text-[15px]">
              <span className="font-semibold text-redam">{mixSum >= total ? 'Kembalian' : 'Kurang'}</span>
              <span className={`num font-extrabold ${mixSum >= total && mixKembali > mixTunai ? 'text-merah' : ''}`}>{rp(mixSum >= total ? mixKembali : total - mixSum)}</span>
            </div>
            {mixSum >= total && mixKembali > mixTunai && <p role="alert" className="mt-1 text-[13px] font-semibold text-merah">Kelebihan hanya bisa dikembalikan dari bagian tunai.</p>}
          </div>
        )}

        {method === 'transfer' && <p className="mt-4 text-[14px] leading-relaxed text-redam">Catat setelah uang masuk ke rekening. Transaksi langsung ditandai lunas.</p>}
        {method === 'qris' && <p className="mt-4 text-[14px] leading-relaxed text-redam">Minta pelanggan memindai kode QRIS, lalu catat setelah pembayaran berhasil.</p>}

        {method === 'tempo' && (
          <div className="mt-4">
            <p className="text-[14px] leading-relaxed text-redam">Pelanggan membayar nanti. Tagihan masuk ke daftar piutang.</p>
            <label htmlFor="cust" className={`${labelCls} mt-4`}>Pelanggan</label>
            <select id="cust" value={custId} onChange={(e) => setCustId(e.target.value)} className={`${inputCls} mt-1.5`}>
              <option value="">Pilih pelanggan</option>
              {custs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {adding ? (
              <div className="mt-3 space-y-2 rounded-2xl bg-white p-3">
                <input value={newName} onChange={(e) => setNewName(e.target.value)} className={inputCls} placeholder="Nama pelanggan" />
                <input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} inputMode="tel" className={inputCls} placeholder="Nomor WhatsApp (opsional)" />
                <div className="flex gap-2">
                  <button type="button" onClick={addCustomer} className="h-11 flex-1 rounded-xl bg-biru text-[14px] font-bold text-white">Simpan pelanggan</button>
                  <button type="button" onClick={() => setAdding(false)} className="h-11 rounded-xl bg-kertas px-4 text-[14px] font-bold">Batal</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setAdding(true)} className="mt-2 text-[14px] font-bold text-biru">+ Pelanggan baru</button>
            )}
            {saldoCust > 0 && online && !billId && (
              <label className="mt-3 flex items-start gap-3 rounded-2xl bg-daun-muda p-3 text-[14px] font-semibold text-[#14693F]">
                <input type="checkbox" checked={pakaiSaldo} onChange={(e) => setPakaiSaldo(e.target.checked)} className="mt-0.5 h-5 w-5" />
                <span>Pakai saldo pelanggan ({rp(saldoCust)}). {pakaiSaldo ? (saldoCust >= total ? 'Nota langsung lunas dari saldo.' : `Sisa ${rp(total - saldoCust)} tetap jadi piutang.`) : 'Centang untuk melunasi nota dari saldo.'}</span>
              </label>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dp" className={labelCls}>Bayar di muka</label>
                <input id="dp" type="number" inputMode="numeric" min={0} value={dp} onChange={(e) => setDp(e.target.value)} className={`${inputCls} mt-1.5 num`} placeholder="Rp 0" />
              </div>
              <div>
                <label htmlFor="due" className={labelCls}>Jatuh tempo</label>
                <input id="due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${inputCls} mt-1.5`} />
              </div>
            </div>
          </div>
        )}

        {error && <p role="alert" className={pesanError}>{error}</p>}
        {!online && <p className="mt-3 rounded-xl bg-kuning-muda px-4 py-3 text-[13.5px] font-semibold text-[#6B4E00]">Tanpa internet. Transaksi disimpan di perangkat lalu dikirim otomatis. Harga mengikuti data terakhir ({tanggalWaktu(dataTs, timezone)}).</p>}
        <button type="button" disabled={!canSubmit} onClick={submit} className={`${btnGreen} mt-6`}>
          {busy ? 'Menyimpan…' : billId ? 'Bayar pesanan' : online ? 'Selesaikan transaksi' : 'Simpan di perangkat'}
        </button>
        {bisaOffline && online && !billId && (
          <button type="button" disabled={busy} onClick={simpanOffline} className="mt-3 h-12 w-full rounded-xl bg-white text-[14px] font-bold text-biru">
            Koneksi buruk? Simpan di perangkat dulu
          </button>
        )}
      </div>
    );
  }

  /* ---------- Langkah 1: pilih barang ---------- */
  const shown = products.filter(
    (p) => (cat === 'semua' || p.category_id === cat) && p.name.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <div className="px-5 pb-28">
      <div className="flex gap-2">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Cari {itemL}</span>
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-redam"><Icon name="search" /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter') { const k = q.trim(); const p = k ? products.find((x) => x.barcode === k) : undefined; if (p) { e.preventDefault(); tambahBarang(p); setQ(''); } }
          }} className="h-12 w-full rounded-xl bg-white pl-11 pr-3 text-[15px] font-medium" placeholder={`Cari ${itemL} atau barcode`} />
        </label>
        {products.some((x) => x.barcode) && <button type="button" onClick={() => setScan(true)} aria-label="Scan barcode dengan kamera" className="h-12 shrink-0 rounded-xl bg-white px-4 text-[14px] font-bold text-biru">Scan</button>}
      </div>
      {tiket && <TiketDapur label={tiket.label} waktu={tanggalWaktu(new Date().toISOString(), timezone)} baris={tiket.baris} ulang={tiket.ulang} onCetak={() => cetakTiket(false)} onSelesaiBT={() => cetakTiket(true)} onTutup={() => setTiket(null)} />}
      <Sheet open={pisahBuka} title="Pisah pesanan" onClose={() => setPisahBuka(false)}>
        <p className="mt-1 text-[14px] text-redam">Isi jumlah yang dipindah ke pesanan baru. Sisanya tetap di pesanan ini.</p>
        <div className="mt-3 space-y-2">
          {lines.map((l, i) => (
            <div key={l.key} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 text-[14.5px] font-bold">{l.nama} <span className="font-medium text-redam">(ada {angka(l.qty)})</span></span>
              <input aria-label={`Pisah ${l.nama}`} inputMode="decimal" value={pisahQty[i] ?? ''} onChange={(e) => setPisahQty({ ...pisahQty, [i]: e.target.value })} placeholder="0" className={`${inputCls} num w-20 text-center`} />
            </div>
          ))}
        </div>
        <label htmlFor="pisah-nama" className={`${labelCls} mt-4`}>Nama pesanan baru</label>
        <input id="pisah-nama" value={pisahNama} maxLength={60} onChange={(e) => setPisahNama(e.target.value)} className={`${inputCls} mt-1.5`} placeholder="Mis. Meja 5 B" />
        {error && <p role="alert" className="mt-2 text-[13px] font-semibold text-merah">{error}</p>}
        <button type="button" disabled={busy} onClick={pisahkan} className={`${btnGreen} mt-5`}>{busy ? 'Memproses…' : 'Pisahkan pesanan'}</button>
      </Sheet>
      {scan && <ScanKamera onKode={kodeTerbaca} onTutup={() => setScan(false)} />}

      {pilih && (
        <div role="dialog" aria-label={`Pilihan untuk ${pilih.name}`} className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40" onClick={() => setPilih(null)}>
          <div className="w-full max-w-[560px] rounded-t-3xl bg-kertas p-5 pb-8" onClick={(e) => e.stopPropagation()}>
            <p className="text-[18px] font-extrabold">{pilih.name}</p>
            <p className="mt-0.5 text-[13.5px] text-redam">Pilih varian atau tambahan (boleh lebih dari satu).</p>
            {(satuanBarang.get(pilih.id)?.length ?? 0) > 0 && (
              <fieldset className="mt-3">
                <legend className="text-[13.5px] font-bold text-redam">Satuan</legend>
                <div className="mt-1.5 space-y-2">
                  {[{ id: '', name: pilih.unit, price: pilih.price }, ...(satuanBarang.get(pilih.id) ?? [])].map((u) => (
                    <label key={u.id || 'dasar'} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-white px-4 ${(pilihSid ?? '') === u.id ? 'ring-2 ring-biru' : ''}`}>
                      <input type="radio" name="satuan" checked={(pilihSid ?? '') === u.id} onChange={() => setPilihSid(u.id || null)} className="h-5 w-5" />
                      <span className="flex-1 text-[15px] font-bold">{u.name}</span>
                      <span className="num text-[14px] font-semibold text-redam">{rp(Number(u.price))}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="mt-3 space-y-2">
              {(opsiBarang.get(pilih.id) ?? []).map((o) => {
                const on = pilihIds.includes(o.id);
                return (
                  <label key={o.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-white px-4 ${on ? 'ring-2 ring-biru' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => setPilihIds((ids) => (on ? ids.filter((x) => x !== o.id) : [...ids, o.id]))} className="h-5 w-5" />
                    <span className="flex-1 text-[15px] font-bold">{o.name}</span>
                    <span className="num text-[14px] font-semibold text-redam">{Number(o.price_delta) > 0 ? `+ ${rp(Number(o.price_delta))}` : 'Gratis'}</span>
                  </label>
                );
              })}
            </div>
            <button type="button" onClick={konfirmasiPilihan} className={`${btnGreen} mt-4`}>
              Tambah · {rp((pilihSid ? Number(satuanById.get(pilihSid)?.price ?? 0) : pilih.price) + pilihIds.reduce((a, id) => a + Number(opsiById.get(id)?.price_delta ?? 0), 0))}
            </button>
          </div>
        </div>
      )}

      {bills.length > 0 && (
        <section aria-label="Pesanan terbuka" className="mt-3 rounded-2xl bg-white p-3">
          <p className="text-[13.5px] font-bold text-redam">Pesanan terbuka</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {bills.map((b) => (
              <button key={b.id} type="button" onClick={() => muatBill(b)} aria-pressed={billId === b.id} className={`h-10 rounded-full px-4 text-[14px] font-bold ${billId === b.id ? 'bg-tinta text-white' : 'bg-kertas text-tinta'}`}>
                {b.label} <span className="num font-semibold opacity-70">· {angka(b.items.reduce((a, i) => a + Number(i.qty), 0))}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!online && <p className="mt-3 text-[12.5px] font-semibold text-[#6B4E00]">Harga dan stok per {tanggalWaktu(dataTs, timezone)}</p>}

      {categories.length > 0 && (
        <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
          {[{ id: 'semua', name: 'Semua' }, ...categories].map((c) => (
            <button key={c.id} type="button" onClick={() => setCat(c.id)} aria-pressed={cat === c.id} className={`h-10 shrink-0 rounded-full px-4 text-[14px] font-bold ${cat === c.id ? 'bg-tinta text-white' : 'bg-white text-tinta'}`}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {products.length === 0 ? (
        <div className="mt-8 rounded-2xl bg-white p-6 text-center">
          <p className="text-[16px] font-bold">Belum ada {itemL}</p>
          <p className="mt-1 text-[14px] text-redam">Tambah {itemL} dulu agar bisa mulai berjualan.</p>
          {canManage && <Link href="/produk/baru" className="mt-4 inline-flex h-12 items-center rounded-xl bg-biru px-5 text-[15px] font-bold text-white">Tambah {itemL}</Link>}
        </div>
      ) : shown.length === 0 ? (
        <p className="py-10 text-center text-[15px] text-redam">Tidak ada {itemL} dengan nama itu. Coba kata lain.</p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3">
          {shown.map((p) => {
            const n = qtyOf(p.id);
            const ci = categories.findIndex((c) => c.id === p.category_id);
            const ti = TINT[(ci < 0 ? 0 : ci) % TINT.length];
            const sisa = tersedia(p);
            const habis = p.track_stock && sisa <= 0 && !allowNegative;
            const menipis = p.track_stock && sisa > 0 && sisa <= 5;
            return (
              <div key={p.id} className={`relative rounded-2xl bg-white p-3 ${n ? 'ring-2 ring-biru' : ''} ${habis ? 'opacity-50' : ''}`}>
                <button type="button" disabled={habis} onClick={() => tambahBarang(p)} aria-label={`Tambah ${p.name}`} className="block w-full text-left">
                  <span className="grid h-14 w-14 place-items-center rounded-xl text-[19px] font-extrabold" style={{ background: ti[0], color: ti[1] }}>{initials(p.name)}</span>
                  <span className="mt-2.5 block text-[15px] font-bold leading-snug">{p.name}</span>
                  <span className={`block text-[13px] font-semibold ${habis || menipis ? 'text-merah' : 'text-redam'}`}>
                    {!p.track_stock ? 'Tersedia' : habis ? 'Habis' : menipis ? `Sisa ${angka(sisa)}` : `Stok ${angka(sisa)}`}
                  </span>
                  <span className="num mt-1 block text-[16px] font-extrabold">{rp(p.price)}</span>
                </button>
                {n > 0 && (
                  <div className="absolute right-2 top-2 flex h-9 items-center rounded-full bg-biru text-white">
                    <button type="button" onClick={() => chg(p, -1)} aria-label={`Kurangi ${p.name}`} className="grid h-9 w-9 place-items-center"><Icon name="minus" className="h-4 w-4" /></button>
                    <span className="num min-w-[18px] text-center font-extrabold">{angka(n)}</span>
                    <button type="button" onClick={() => tambahBarang(p)} aria-label={`Tambah ${p.name}`} className="grid h-9 w-9 place-items-center"><Icon name="plus" className="h-4 w-4" /></button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(count > 0 || billId) && (
        <div className="fixed bottom-[88px] left-1/2 z-20 w-full max-w-[560px] -translate-x-1/2 px-4">
          {simpanBuka && (
            <div className="mb-2 rounded-2xl bg-white p-3 shadow-lg">
              <label htmlFor="labelbill" className={labelCls}>Nama meja atau pelanggan</label>
              <div className="mt-1.5 flex gap-2">
                <input id="labelbill" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} className={`${inputCls} min-w-0 flex-1`} placeholder="Mis. Meja 5" autoFocus />
                <button type="button" disabled={busy || count === 0} onClick={simpanBill} className="h-12 shrink-0 rounded-xl bg-biru px-4 text-[14px] font-bold text-white disabled:opacity-50">{busy ? 'Menyimpan…' : 'Simpan pesanan'}</button>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] font-bold">
                <button type="button" disabled={busy || count === 0} onClick={bukaTiket} className="text-biru">Cetak ke dapur</button>
                {billId && <button type="button" disabled={busy || lines.length === 0} onClick={() => { setPisahQty({}); setPisahNama(''); setPisahBuka(true); setError(null); }} className="text-biru">Pisah pesanan</button>}
                {billId && <button type="button" disabled={busy} onClick={batalBill} className="text-merah">Batalkan pesanan ini</button>}
              </div>
              {billId && bills.filter((b) => b.id !== billId).length > 0 && (
                <div className="mt-2 flex gap-2">
                  <select aria-label="Gabung ke pesanan" value={gabungKe} onChange={(e) => setGabungKe(e.target.value)} className={`${inputCls} min-w-0 flex-1`}>
                    <option value="">Gabung ke pesanan lain…</option>
                    {bills.filter((b) => b.id !== billId).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                  </select>
                  <button type="button" disabled={busy || !gabungKe} onClick={gabung} className="h-14 shrink-0 rounded-xl bg-white px-4 text-[14px] font-bold text-biru disabled:opacity-50">Gabung</button>
                </div>
              )}
              {error && <p role="alert" className="mt-2 text-[13px] font-semibold text-merah">{error}</p>}
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => { setSimpanBuka((v) => !v); setError(null); }} aria-expanded={simpanBuka} className="h-16 shrink-0 rounded-2xl bg-white px-4 text-[14px] font-extrabold text-tinta">{billId ? 'Pesanan' : 'Simpan'}</button>
            <button type="button" disabled={count === 0} onClick={() => setStep('bayar')} className="flex h-16 min-w-0 flex-1 items-center gap-3 rounded-2xl bg-biru-tua px-4 text-white disabled:opacity-50">
              <span className="num grid h-9 w-9 place-items-center rounded-xl bg-white/15 font-extrabold">{angka(count)}</span>
              <span className="flex-1 text-left">
                <span className="block text-[12.5px] font-semibold text-white/70">Total</span>
                <span className="num block text-[19px] font-extrabold leading-tight">{rp(subtotal)}</span>
              </span>
              <span className="text-[16px] font-extrabold">Bayar</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
