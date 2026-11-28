import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Filter, RotateCcw } from 'lucide-react';
import { formatPlacementGroup } from '../../lib/ad-placements';
import type {
  AdAnalyticsFilter,
  AdAnalyticsSummary,
  AdPlacementConfig,
  AdvertiserAccount,
  Category,
} from '../../types/news';

interface AmsOverviewTabProps {
  summary: AdAnalyticsSummary;
  filter: Required<AdAnalyticsFilter>;
  onFilterChange: (next: Required<AdAnalyticsFilter>) => void;
  onResetFilters: () => void;
  advertisers: AdvertiserAccount[];
  placements: AdPlacementConfig[];
  categories: Category[];
  loading: boolean;
}

export function AmsOverviewTab({
  summary,
  filter,
  onFilterChange,
  onResetFilters,
  advertisers,
  placements,
  categories,
  loading,
}: AmsOverviewTabProps) {
  const totals = summary?.totals || {
    totalAds: 0,
    activeCampaigns: 0,
    scheduledCampaigns: 0,
    expiredCampaigns: 0,
    pendingApprovalCampaigns: 0,
    pausedCampaigns: 0,
    totalImpressions: 0,
    totalClicks: 0,
    filteredEvents: 0,
    ctr: 0,
    estimatedRevenueInr: 0,
  };
  const byDate = summary?.byDate || [];
  const byAdvertiser = summary?.byAdvertiser || [];
  const byPlacement = summary?.byPlacement || [];

  const kpiCards = [
    {
      label: 'Total Ads',
      value: totals.totalAds.toLocaleString(),
      sub: `${totals.pausedCampaigns} paused`,
    },
    {
      label: 'Active Campaigns',
      value: totals.activeCampaigns.toLocaleString(),
      sub: `${totals.scheduledCampaigns} scheduled`,
    },
    {
      label: 'Pending Approval',
      value: totals.pendingApprovalCampaigns.toLocaleString(),
      sub: `${totals.expiredCampaigns} expired`,
    },
    {
      label: 'Verified Impressions',
      value: totals.totalImpressions.toLocaleString(),
      sub: `${totals.filteredEvents.toLocaleString()} bot/dup filtered`,
    },
    {
      label: 'Verified Clicks',
      value: totals.totalClicks.toLocaleString(),
      sub: `CTR ${totals.ctr.toFixed(2)}%`,
    },
    {
      label: 'Est. Revenue (INR)',
      value: `₹${totals.estimatedRevenueInr.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
      sub: 'Derived strictly from real events',
    },
  ];

  const topPlacementsChart = byPlacement.slice(0, 8).map((p) => ({
    name: p.label.length > 18 ? `${p.label.slice(0, 17)}…` : p.label,
    impressions: p.impressions,
    clicks: p.clicks,
  }));

  return (
    <div className="space-y-6 text-xs">
      {/* 8-Filter Analytics Control Bar */}
      <section
        aria-label="Analytics filters"
        className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-neutral-900 dark:text-white inline-flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 rgb-accent-text" aria-hidden="true" />
            <span>Live Analytics Filters (Real Recorded Events Only)</span>
          </h3>
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600 dark:text-neutral-300 hover:underline"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset All</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            aria-label="Filter by date range"
            value={filter.dateRange}
            onChange={(e) =>
              onFilterChange({
                ...filter,
                dateRange: e.target.value as Required<AdAnalyticsFilter>['dateRange'],
              })
            }
            className="h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="all">All Time</option>
          </select>

          <select
            aria-label="Filter by advertiser"
            value={filter.advertiserId}
            onChange={(e) => onFilterChange({ ...filter, advertiserId: e.target.value })}
            className="h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="all">All Advertisers</option>
            <option value="house-editorial">House / Editorial</option>
            {advertisers.map((adv) => (
              <option key={adv.id} value={adv.id}>
                {adv.companyName}
              </option>
            ))}
          </select>

          <input
            aria-label="Filter by campaign name"
            type="search"
            value={filter.campaignName}
            onChange={(e) => onFilterChange({ ...filter, campaignName: e.target.value })}
            placeholder="Filter by campaign or ad title..."
            className="h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />

          <select
            aria-label="Filter by ad placement"
            value={filter.placement}
            onChange={(e) => onFilterChange({ ...filter, placement: e.target.value })}
            className="h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="all">All 27 Placements</option>
            {placements.map((slot) => (
              <option key={slot.id} value={slot.id}>
                [{formatPlacementGroup(slot.group)}] {slot.labelEn}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by ad format"
            value={filter.format}
            onChange={(e) => onFilterChange({ ...filter, format: e.target.value })}
            className="h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="all">All Formats</option>
            <option value="banner">Banner</option>
            <option value="native">Native</option>
            <option value="video_preroll">Video Pre-Roll</option>
            <option value="video_midroll">Video Mid-Roll</option>
            <option value="sponsored_article">Sponsored Article</option>
            <option value="house">House Ad</option>
            <option value="affiliate">Affiliate</option>
          </select>

          <select
            aria-label="Filter by campaign status"
            value={filter.status}
            onChange={(e) => onFilterChange({ ...filter, status: e.target.value })}
            className="h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="scheduled">Scheduled</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="paused">Paused</option>
            <option value="expired">Expired</option>
            <option value="archived">Archived</option>
            <option value="rejected">Rejected</option>
          </select>

          <select
            aria-label="Filter by language"
            value={filter.language}
            onChange={(e) => onFilterChange({ ...filter, language: e.target.value })}
            className="h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="all">All Languages</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="en">English</option>
          </select>

          <select
            aria-label="Filter by category"
            value={filter.category}
            onChange={(e) => onFilterChange({ ...filter, category: e.target.value })}
            className="h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="all">All News Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.nameEn}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Real-Event KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-4 space-y-1"
          >
            <p className="text-[11px] font-medium text-neutral-500">{card.label}</p>
            <p className="font-data text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
              {loading ? '…' : card.value}
            </p>
            <p className="text-[10px] font-data text-neutral-500">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Responsive Performance Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-2 text-neutral-950 dark:text-white">
            <BarChart3 className="w-4 h-4 rgb-accent-text" aria-hidden="true" />
            <span>Daily Verified Impressions & Clicks</span>
          </h3>
          {byDate.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-center text-neutral-500 border border-dashed border-neutral-200 dark:border-neutral-800 p-6">
              No recorded impression or click events match the selected filters yet. Visit public portal pages to generate real viewport events.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byDate} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="impressions" name="Impressions" fill="#2563eb" />
                  <Bar dataKey="clicks" name="Clicks" fill="#b91c1c" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
          <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
            Top Placements by Delivery
          </h3>
          {topPlacementsChart.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-center text-neutral-500 border border-dashed border-neutral-200 dark:border-neutral-800 p-6">
              Placement telemetry will appear automatically as ads are viewed.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topPlacementsChart}
                  layout="vertical"
                  margin={{ top: 4, right: 12, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis dataKey="name" type="category" width={115} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="impressions" name="Impressions" fill="#0f766e" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Advertiser-wise & Placement-wise Performance Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 font-bold text-neutral-950 dark:text-white">
            Advertiser-Wise Performance
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-[#161C29] border-b border-neutral-200 dark:border-neutral-800">
                <th className="px-4 py-2.5 font-semibold">Advertiser</th>
                <th className="px-3 py-2.5 font-semibold text-right">Ads</th>
                <th className="px-3 py-2.5 font-semibold text-right">Impr</th>
                <th className="px-3 py-2.5 font-semibold text-right">Clicks</th>
                <th className="px-3 py-2.5 font-semibold text-right">CTR</th>
                <th className="px-4 py-2.5 font-semibold text-right">Est. ₹</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {byAdvertiser.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-neutral-500">
                    No advertiser data for current filters.
                  </td>
                </tr>
              ) : (
                byAdvertiser.map((row) => (
                  <tr key={row.advertiserId}>
                    <td className="px-4 py-2.5 font-semibold">{row.advertiserName}</td>
                    <td className="px-3 py-2.5 text-right font-data tabular-nums">{row.campaignsCount}</td>
                    <td className="px-3 py-2.5 text-right font-data tabular-nums">
                      {row.impressions.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right font-data tabular-nums">
                      {row.clicks.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right font-data tabular-nums">{row.ctr.toFixed(2)}%</td>
                    <td className="px-4 py-2.5 text-right font-data tabular-nums">
                      ₹{row.estimatedRevenueInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 font-bold text-neutral-950 dark:text-white">
            Placement-Wise Performance
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 dark:bg-[#161C29] border-b border-neutral-200 dark:border-neutral-800">
                <th className="px-4 py-2.5 font-semibold">Placement</th>
                <th className="px-3 py-2.5 font-semibold text-right">Impr</th>
                <th className="px-3 py-2.5 font-semibold text-right">Clicks</th>
                <th className="px-3 py-2.5 font-semibold text-right">CTR</th>
                <th className="px-4 py-2.5 font-semibold text-right">Est. ₹</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {byPlacement.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-neutral-500">
                    No placement performance recorded yet.
                  </td>
                </tr>
              ) : (
                byPlacement.map((row) => (
                  <tr key={row.placement}>
                    <td className="px-4 py-2.5 font-semibold">{row.label}</td>
                    <td className="px-3 py-2.5 text-right font-data tabular-nums">
                      {row.impressions.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right font-data tabular-nums">
                      {row.clicks.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right font-data tabular-nums">{row.ctr.toFixed(2)}%</td>
                    <td className="px-4 py-2.5 text-right font-data tabular-nums">
                      ₹{row.estimatedRevenueInr.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
