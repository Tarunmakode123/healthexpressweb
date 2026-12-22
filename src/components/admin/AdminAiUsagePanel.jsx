import React, { useState, useEffect, useCallback } from 'react';
import {
  Cpu, RefreshCw, AlertTriangle, CheckCircle2, ShieldAlert,
  Coins, Zap, Database, Activity, Clock
} from 'lucide-react';
import { fetchAdminAiUsageSummary } from '../../services/adminService';

const RANGE_OPTIONS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'month', label: 'Current month' },
];

export default function AdminAiUsagePanel() {
  const [range, setRange] = useState('month');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [migrationPending, setMigrationPending] = useState(false);

  const loadSummary = useCallback(async (selectedRange = range) => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminAiUsageSummary(selectedRange);
    if (res.success) {
      setSummary(res.data);
      setMigrationPending(false);
    } else {
      setSummary(null);
      setMigrationPending(Boolean(res.migrationPending));
      setErrorMsg(res.error || 'Unable to load AI usage analytics.');
    }
    setLoading(false);
  }, [range]);

  useEffect(() => {
    loadSummary(range);
  }, [range, loadSummary]);

  const budgetStatus = summary?.budget_status || 'normal';
  const budgetPct = Number(summary?.monthly_budget_consumed_pct || 0);

  const statusBadge = {
    normal: { label: 'Healthy (< 70%)', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', icon: CheckCircle2 },
    warning: { label: 'Warning (70%+)', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40', icon: AlertTriangle },
    high: { label: 'High Alert (85%+)', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40', icon: AlertTriangle },
    reached: { label: 'Budget Reached (100%)', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40', icon: ShieldAlert },
  }[budgetStatus] || { label: 'Healthy', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', icon: CheckCircle2 };

  const StatusIcon = statusBadge.icon;

  return (
    <div className="space-y-6 text-left">
      {/* Header & Range Filters */}
      <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-purple-900/60 border border-purple-500/40 flex items-center justify-center text-purple-300">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-white">AI Usage & Cost Monitoring (HealthExpress AI)</h3>
            <p className="text-[11px] text-slate-400">
              Estimated API spend from provider token metadata (USD) — not an official provider invoice.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                range === opt.id
                  ? 'bg-purple-600 text-white shadow-md'
                  : 'bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-700'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => loadSummary(range)}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Pending Migration / Error Banner */}
      {errorMsg && (
        <div className={`p-5 rounded-3xl border space-y-2 ${
          migrationPending
            ? 'bg-amber-950/40 border-amber-700/60 text-amber-100'
            : 'bg-rose-950/40 border-rose-700/60 text-rose-100'
        }`}>
          <div className="flex items-center gap-2 text-xs font-black">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{migrationPending ? 'Database Migration Pending' : 'Usage Fetch Error'}</span>
          </div>
          <p className="text-xs opacity-90">{errorMsg}</p>
        </div>
      )}

      {/* Main Analytics Grid */}
      {summary && (
        <>
          {/* Budget Bar & Status */}
          <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Monthly AI Budget</div>
                <div className="text-xl font-black text-white mt-0.5">
                  ${Number(summary.estimated_monthly_cost_usd || 0).toFixed(4)}
                  <span className="text-xs font-bold text-slate-400 ml-1.5">
                    / ${Number(summary.monthly_budget_usd || 25).toFixed(2)} USD ({budgetPct.toFixed(1)}%)
                  </span>
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-black border inline-flex items-center gap-1.5 ${statusBadge.cls}`}>
                <StatusIcon className="w-3.5 h-3.5" />
                <span>{statusBadge.label}</span>
              </span>
            </div>

            <div className="w-full h-3 rounded-full bg-slate-900 overflow-hidden border border-slate-700">
              <div
                className={`h-full transition-all duration-500 ${
                  budgetPct >= 100
                    ? 'bg-rose-500'
                    : budgetPct >= 85
                    ? 'bg-orange-500'
                    : budgetPct >= 70
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, budgetPct))}%` }}
              />
            </div>
          </div>

          {/* Primary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-5 space-y-1">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-purple-400" />
                <span>Requests Today</span>
              </div>
              <div className="text-2xl font-black text-white">{Number(summary.requests_today || 0).toLocaleString('en-IN')}</div>
              <div className="text-[11px] text-slate-400">
                {Number(summary.requests_month || 0).toLocaleString('en-IN')} this month
              </div>
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-5 space-y-1">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5 text-emerald-400" />
                <span>Avg Cost / Conversation</span>
              </div>
              <div className="text-2xl font-black text-white">
                ${Number(summary.avg_cost_per_conversation_usd || 0).toFixed(5)}
              </div>
              <div className="text-[11px] text-slate-400">
                Range spend: ${Number(summary.range_cost_usd || 0).toFixed(4)}
              </div>
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-5 space-y-1">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-sky-400" />
                <span>FAQ Cache Hit Rate</span>
              </div>
              <div className="text-2xl font-black text-white">{Number(summary.cache_hit_rate_pct || 0).toFixed(1)}%</div>
              <div className="text-[11px] text-slate-400">
                {Number(summary.range_requests || 0).toLocaleString('en-IN')} requests in range
              </div>
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-5 space-y-1">
              <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
                <span>Blocked / Failed</span>
              </div>
              <div className="text-2xl font-black text-white">
                {Number(summary.rate_limited_requests || 0) + Number(summary.failed_requests || 0)}
              </div>
              <div className="text-[11px] text-slate-400">
                {Number(summary.rate_limited_requests || 0)} rate-limited · {Number(summary.failed_requests || 0)} failed
              </div>
            </div>
          </div>

          {/* Provider & Token Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-3">
              <div className="text-xs font-black text-white flex items-center gap-2">
                <Zap className="w-4 h-4 text-purple-400" />
                <span>Provider Breakdown</span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-900 border border-slate-700/70">
                  <div>
                    <div className="font-bold text-white">Gemini 2.5 Flash (Primary)</div>
                    <div className="text-[11px] text-slate-400">{Number(summary.gemini_requests || 0).toLocaleString('en-IN')} requests</div>
                  </div>
                  <div className="font-black text-emerald-300">${Number(summary.gemini_cost_usd || 0).toFixed(4)}</div>
                </div>
                <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-900 border border-slate-700/70">
                  <div>
                    <div className="font-bold text-white">OpenAI GPT-4o-mini (Fallback)</div>
                    <div className="text-[11px] text-slate-400">{Number(summary.openai_requests || 0).toLocaleString('en-IN')} requests</div>
                  </div>
                  <div className="font-black text-amber-300">${Number(summary.openai_cost_usd || 0).toFixed(4)}</div>
                </div>
              </div>
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-3">
              <div className="text-xs font-black text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-sky-400" />
                <span>Token Consumption (Selected Range)</span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-slate-900 border border-slate-700/70">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Input</div>
                  <div className="text-base font-black text-white mt-1">{Number(summary.input_tokens || 0).toLocaleString('en-IN')}</div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-900 border border-slate-700/70">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Output</div>
                  <div className="text-base font-black text-white mt-1">{Number(summary.output_tokens || 0).toLocaleString('en-IN')}</div>
                </div>
                <div className="p-3 rounded-2xl bg-slate-900 border border-slate-700/70">
                  <div className="text-[10px] text-slate-400 font-bold uppercase">Cached</div>
                  <div className="text-base font-black text-emerald-300 mt-1">{Number(summary.cached_tokens || 0).toLocaleString('en-IN')}</div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
