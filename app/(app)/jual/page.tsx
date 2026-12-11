import type { Metadata } from 'next';
import PageHeader from '@/components/PageHeader';
import Kasir, { type PesananTerbuka, type OpsiKasir, type TingkatKasir, type SatuanKasir, type PromoKasir, type HargaPelangganKasir } from '@/components/Kasir';
import PesananMasuk, { type PesananQr } from '@/components/PesananMasuk';
import { getContext, bisaKelola } from '@/lib/session';
import { BIZ } from '@/lib/biz';

export const metadata: Metadata = { title: 'Jual' };

export default async function JualPage() {
  const { supabase, business, role, user } = await getContext();
  const bid = business.id;
  const [prods, cats, custs, bills, opts, tiers, units, promos, cprices, qrs, saldoRes] = await Promise.all([
    supabase.from('products').select('id, name, price, stock, track_stock, unit, category_id, barcode').eq('business_id', bid).eq('active', true).eq('bahan', false).order('name'),
    supabase.from('categories').select('id, name').eq('business_id', bid).order('name'),
    supabase.from('customers').select('id, name, phone').eq('business_id', bid).order('name'),
    supabase.from('open_bills').select('id, label, items, printed, created_by, created_at').eq('business_id', bid).eq('status', 'buka').order('created_at'),
    supabase.from('product_options').select('id, product_id, name, price_delta').eq('business_id', bid).eq('active', true).order('name'),
    supabase.from('price_tiers').select('product_id, min_qty, price').eq('business_id', bid),
    supabase.from('product_units').select('id, product_id, name, factor, price').eq('business_id', bid).eq('active', true).order('name'),
    supabase.from('promos').select('id, name, kind, value, code, min_subtotal, starts_on, ends_on, jam_mulai, jam_selesai, max_uses, used_count').eq('business_id', bid).eq('active', true).order('name'),
    supabase.from('customer_prices').select('customer_id, product_id, price').eq('business_id', bid).limit(5000),
    supabase.from('self_orders').select('id, number, table_label, customer_name, note, est_total, created_at, items').eq('business_id', bid).eq('status', 'baru').order('created_at').limit(30),
    supabase.rpc('saldo_pelanggan_list', { p_business: bid }),
  ]);

  return (
    <>
      <PageHeader title="Jual" />
      <PesananMasuk rows={(qrs.data ?? []) as unknown as PesananQr[]} />
      <Kasir
        itemL={BIZ[business.type].itemL}
        products={prods.data ?? []}
        categories={cats.data ?? []}
        customers={custs.data ?? []}
        saldoPelanggan={((saldoRes.data ?? []) as { customer_id: string; saldo: number }[]).map((x) => ({ customer_id: x.customer_id, saldo: Number(x.saldo) }))}
        options={(opts.data ?? []) as unknown as OpsiKasir[]}
        tiers={(tiers.data ?? []) as unknown as TingkatKasir[]}
        units={(units.data ?? []) as unknown as SatuanKasir[]}
        hargaPelanggan={(cprices.data ?? []) as unknown as HargaPelangganKasir[]}
        promos={(promos.data ?? []) as unknown as PromoKasir[]}
        bills={(bills.data ?? []) as unknown as PesananTerbuka[]}
        businessId={bid}
        allowNegative={business.allow_negative_stock}
        taxPct={Number(business.tax_pct ?? 0)}
        servicePct={Number(business.service_pct ?? 0)}
        canManage={bisaKelola(role)}
        userId={user.id}
        timezone={business.timezone}
        dataTs={new Date().toISOString()}
      />
    </>
  );
}
