import { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, ShieldAlert, XCircle } from 'lucide-react';
import { sanitizeAdImageUrl } from '../../lib/ad-creative';
import type { AdInvoice, Advertisement, AdvertiserAccount } from '../../types/news';

interface AmsAdvertisersTabProps {
  ads: Advertisement[];
  advertisers: AdvertiserAccount[];
  invoices: AdInvoice[];
  canApprove: boolean;
  canBilling: boolean;
  authHeaders: () => Record<string, string>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function AmsAdvertisersTab({
  ads,
  advertisers,
  invoices,
  canApprove,
  canBilling,
  authHeaders,
  onRefresh,
  onToast,
}: AmsAdvertisersTabProps) {
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingAds = ads.filter(
    (ad) => ad.approvalStatus === 'pending' || ad.campaignStatus === 'pending_approval'
  );

  const handleApproval = async (adId: string, decision: 'approve' | 'reject') => {
    setBusyId(adId);
    try {
      const res = await fetch(`/api/v1/admin/ads/${adId}/approval`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          decision,
          activate: decision === 'approve',
          reason: decision === 'reject' ? rejectReasons[adId] || 'Did not meet editorial standards.' : undefined,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(payload.error || 'Could not update approval status.');
        return;
      }
      onToast(decision === 'approve' ? 'Campaign approved and activated.' : 'Campaign rejected.');
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvertiserStatus = async (advId: string, status: AdvertiserAccount['status']) => {
    const res = await fetch(`/api/v1/admin/ams/advertisers/${advId}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onToast(`Advertiser status updated to ${status}.`);
      await onRefresh();
    }
  };

  const handleInvoiceStatus = async (invoiceId: string, status: AdInvoice['status']) => {
    const res = await fetch(`/api/v1/admin/ams/invoices/${invoiceId}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onToast(`Invoice marked as ${status}.`);
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* 1. Mandatory Approval Queue */}
      <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800">
        <div className="px-4 py-3 bg-amber-50/70 dark:bg-amber-950/30 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <h3 className="font-bold text-neutral-950 dark:text-white inline-flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-amber-600" aria-hidden="true" />
            <span>Pending Campaign Approval Queue ({pendingAds.length})</span>
          </h3>
          <span className="text-[11px] text-neutral-500">
            All direct advertiser submissions require review before live delivery
          </span>
        </div>

        {pendingAds.length === 0 ? (
          <p className="p-6 text-neutral-500 text-center">
            No pending campaigns awaiting approval right now.
          </p>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {pendingAds.map((ad) => {
              const thumb = sanitizeAdImageUrl(ad.desktopImageUrl || ad.imageUrl);
              return (
                <div key={ad.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {thumb && (
                      <img
                        src={thumb}
                        alt={ad.imageAlt || ad.name}
                        referrerPolicy="no-referrer"
                        className="w-24 h-14 object-cover border border-neutral-200 dark:border-neutral-700 shrink-0"
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <p className="font-semibold text-sm text-neutral-950 dark:text-white">
                        {ad.name} <span className="font-data text-xs text-neutral-500">({ad.placement})</span>
                      </p>
                      <p className="text-neutral-600 dark:text-neutral-300">
                        Advertiser: <strong>{ad.advertiserName || 'Direct'}</strong> · Budget:{' '}
                        <span className="font-data">₹{(ad.budgetInr || 0).toLocaleString()}</span> · Model:{' '}
                        <span className="font-data uppercase">{ad.pricingModel || 'flat_rate'}</span>
                      </p>
                      <p className="font-data text-[11px] text-neutral-500 truncate">
                        Headline: {ad.headlineEn} · Destination: {ad.targetUrl}
                      </p>
                    </div>
                  </div>

                  {canApprove && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <input
                        aria-label={`Rejection reason for ${ad.name}`}
                        value={rejectReasons[ad.id] || ''}
                        onChange={(e) =>
                          setRejectReasons((p) => ({ ...p, [ad.id]: e.target.value }))
                        }
                        placeholder="Optional rejection reason..."
                        className="h-8 px-2.5 w-48 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                      />
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => handleApproval(ad.id, 'approve')}
                        className="h-8 px-3 inline-flex items-center gap-1 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Approve & Activate</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === ad.id}
                        onClick={() => handleApproval(ad.id, 'reject')}
                        className="h-8 px-3 inline-flex items-center gap-1 bg-red-700 hover:bg-red-800 text-white font-semibold disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Registered Direct Advertisers */}
      <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 font-bold text-neutral-950 dark:text-white">
          Registered Direct Advertisers ({advertisers.length})
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-neutral-50 dark:bg-[#161C29] border-b border-neutral-200 dark:border-neutral-800">
              <th className="px-4 py-2.5 font-semibold">Company</th>
              <th className="px-4 py-2.5 font-semibold">Contact</th>
              <th className="px-4 py-2.5 font-semibold">GSTIN</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {advertisers.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-neutral-500">
                  No direct advertisers registered yet. Companies can register at /advertise.
                </td>
              </tr>
            ) : (
              advertisers.map((adv) => (
                <tr key={adv.id}>
                  <td className="px-4 py-2.5 font-semibold">{adv.companyName}</td>
                  <td className="px-4 py-2.5">
                    {adv.contactName} · <span className="font-data text-neutral-500">{adv.email}</span>
                  </td>
                  <td className="px-4 py-2.5 font-data">{adv.gstNumber || '—'}</td>
                  <td className="px-4 py-2.5">
                    <select
                      aria-label={`Account status for ${adv.companyName}`}
                      disabled={!canApprove}
                      value={adv.status}
                      onChange={(e) =>
                        handleAdvertiserStatus(adv.id, e.target.value as AdvertiserAccount['status'])
                      }
                      className="h-8 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    >
                      <option value="active">ACTIVE</option>
                      <option value="pending">PENDING</option>
                      <option value="suspended">SUSPENDED</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* 3. GST Invoices & Billing Ledger */}
      <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 font-bold text-neutral-950 dark:text-white flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 rgb-accent-text" aria-hidden="true" />
          <span>Direct Campaign Invoices & GST Billing ({invoices.length})</span>
        </div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-neutral-50 dark:bg-[#161C29] border-b border-neutral-200 dark:border-neutral-800">
              <th className="px-4 py-2.5 font-semibold">Invoice #</th>
              <th className="px-4 py-2.5 font-semibold">Advertiser</th>
              <th className="px-4 py-2.5 font-semibold">Campaign</th>
              <th className="px-3 py-2.5 font-semibold text-right">Subtotal</th>
              <th className="px-3 py-2.5 font-semibold text-right">GST (18%)</th>
              <th className="px-3 py-2.5 font-semibold text-right">Total ₹</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-neutral-500">
                  No invoices created yet. Submitting a direct campaign generates an itemized GST invoice automatically.
                </td>
              </tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-4 py-2.5 font-data font-semibold">{inv.invoiceNumber}</td>
                  <td className="px-4 py-2.5">{inv.advertiserName}</td>
                  <td className="px-4 py-2.5">{inv.campaignName}</td>
                  <td className="px-3 py-2.5 text-right font-data tabular-nums">
                    ₹{(inv.subtotalInr ?? 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-right font-data tabular-nums">
                    ₹{(inv.gstInr ?? 0).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-right font-data font-bold tabular-nums">
                    ₹{(inv.totalInr ?? 0).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5">
                    <select
                      aria-label={`Invoice status for ${inv.invoiceNumber}`}
                      disabled={!canBilling}
                      value={inv.status}
                      onChange={(e) => handleInvoiceStatus(inv.id, e.target.value as AdInvoice['status'])}
                      className="h-8 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    >
                      <option value="draft">DRAFT</option>
                      <option value="issued">ISSUED</option>
                      <option value="paid">PAID</option>
                      <option value="void">VOID</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
