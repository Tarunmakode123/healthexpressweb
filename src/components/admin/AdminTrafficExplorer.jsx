import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart2,
  Users,
  Calendar,
  RefreshCw,
  Clock,
  Globe,
  ShoppingBag,
  CreditCard,
  FileText,
  ShieldCheck,
  ChevronRight,
  X,
  User,
} from 'lucide-react';
import {
  fetchAdminDailyTraffic,
  fetchAdminVisitorsByDate,
  fetchAdminVisitorTimeline,
  formatTrafficDateLabel,
  computeTrafficPeak,
} from '../../services/trafficExplorerService';

function formatTimeIST(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function formatDateTimeIST(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export default function AdminTrafficExplorer() {
  const [rangeDays, setRangeDays] = useState(14);
  const [dailyTraffic, setDailyTraffic] = useState([]);
  const [selectedDate, setSelectedDate] = useState(() =>
    new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  );
  const [visitors, setVisitors] = useState([]);
  const [isLoadingChart, setIsLoadingChart] = useState(true);
  const [isLoadingVisitors, setIsLoadingVisitors] = useState(false);

  // Level 3: Selected visitor full history modal/drawer
  const [activeVisitor, setActiveVisitor] = useState(null);
  const [timelineItems, setTimelineItems] = useState([]);
  const [timelineFilter, setTimelineFilter] = useState('all');
  const [isLoadingTimeline, setIsLoadingTimeline] = useState(false);

  const loadDailyTraffic = useCallback(async () => {
    setIsLoadingChart(true);
    try {
      const rows = await fetchAdminDailyTraffic(rangeDays);
      setDailyTraffic(rows);
      if (rows.length > 0 && !rows.some((r) => r.day_date === selectedDate)) {
        setSelectedDate(rows[rows.length - 1].day_date);
      }
    } catch (err) {
      console.error('Failed to load daily traffic:', err);
    } finally {
      setIsLoadingChart(false);
    }
  }, [rangeDays, selectedDate]);

  const loadVisitorsForDate = useCallback(async (dateStr) => {
    if (!dateStr) return;
    setIsLoadingVisitors(true);
    try {
      const rows = await fetchAdminVisitorsByDate(dateStr);
      setVisitors(rows);
    } catch (err) {
      console.error('Failed to load visitors for date:', err);
      setVisitors([]);
    } finally {
      setIsLoadingVisitors(false);
    }
  }, []);

  useEffect(() => {
    loadDailyTraffic();
  }, [rangeDays]);

  useEffect(() => {
    loadVisitorsForDate(selectedDate);
  }, [selectedDate, loadVisitorsForDate]);

  const handleOpenVisitorHistory = async (visitor) => {
    setActiveVisitor(visitor);
    setTimelineFilter('all');
    setIsLoadingTimeline(true);
    try {
      const items = await fetchAdminVisitorTimeline({
        userId: visitor.user_id,
        sessionId: visitor.session_id,
      });
      setTimelineItems(items);
    } catch (err) {
      console.error('Failed to load visitor timeline:', err);
      setTimelineItems([]);
    } finally {
      setIsLoadingTimeline(false);
    }
  };

  const peakCount = computeTrafficPeak(dailyTraffic);
  const selectedDaySummary = dailyTraffic.find((d) => d.day_date === selectedDate);

  const filteredTimeline = timelineItems.filter((item) => {
    if (timelineFilter === 'all') return true;
    return item.category === timelineFilter;
  });

  return (
    <div className="space-y-6">
      {/* Level 1: Daily Traffic Graph */}
      <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-700/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-purple-700 text-white flex items-center justify-center shadow-md">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">
                Daily Visitors & Traffic Explorer
              </h2>
              <p className="text-xs text-slate-400">
                Click any date bar to inspect every visitor and their full activity history
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                  rangeDays === d
                    ? 'bg-purple-700 text-white'
                    : 'bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-700'
                }`}
              >
                {d} Days
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                loadDailyTraffic();
                loadVisitorsForDate(selectedDate);
              }}
              className="p-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title="Refresh Traffic"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingChart ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Interactive Date Bar Chart */}
        {isLoadingChart ? (
          <div className="h-44 rounded-2xl bg-slate-900/60 animate-pulse" />
        ) : (
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 overflow-x-auto">
            <div className="flex items-end gap-2 min-w-[520px] h-44 pt-6">
              {dailyTraffic.map((day) => {
                const isSelected = day.day_date === selectedDate;
                const totalHeightPct = Math.max(
                  6,
                  Math.round((Number(day.total_events || 0) / peakCount) * 100)
                );
                const visitorHeightPct = Math.max(
                  day.unique_sessions > 0 ? 10 : 4,
                  Math.round((Number(day.unique_sessions || 0) / peakCount) * 100)
                );
                return (
                  <button
                    key={day.day_date}
                    type="button"
                    onClick={() => setSelectedDate(day.day_date)}
                    className={`flex-1 min-w-[36px] flex flex-col items-center gap-1.5 group cursor-pointer focus:outline-none`}
                    title={`${day.day_date}: ${day.unique_sessions} visitors (${day.logged_in_users} logged-in) • ${day.total_events} events`}
                  >
                    <span
                      className={`text-[10px] font-extrabold ${
                        isSelected ? 'text-amber-400' : 'text-slate-400 group-hover:text-white'
                      }`}
                    >
                      {day.unique_sessions}
                    </span>

                    <div
                      className={`w-full max-w-[34px] h-28 rounded-xl p-1 flex items-end justify-center gap-0.5 transition-all ${
                        isSelected
                          ? 'bg-purple-900/50 ring-2 ring-amber-400'
                          : 'bg-slate-800/70 group-hover:bg-slate-800'
                      }`}
                    >
                      <div
                        style={{ height: `${visitorHeightPct}%` }}
                        className={`w-1/2 rounded-md transition-all ${
                          isSelected ? 'bg-amber-400' : 'bg-purple-500 group-hover:bg-purple-400'
                        }`}
                      />
                      <div
                        style={{ height: `${totalHeightPct}%` }}
                        className="w-1/2 rounded-md bg-sky-500/70"
                      />
                    </div>

                    <span
                      className={`text-[10px] font-bold whitespace-nowrap ${
                        isSelected ? 'text-white' : 'text-slate-400'
                      }`}
                    >
                      {formatTrafficDateLabel(day.day_date)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-3 border-t border-slate-800 text-[11px] text-slate-400">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-purple-500" /> Unique Visitors
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-500/70" /> Total Events / Page Views
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-purple-400" />
                <span>Jump to date:</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-white text-xs"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Level 2: Visitors on Selected Date */}
      <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-700/80 bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-400" />
              <span>Visitors on {formatTrafficDateLabel(selectedDate)} ({selectedDate})</span>
            </h3>
            <p className="text-xs text-slate-400">
              {selectedDaySummary
                ? `${selectedDaySummary.unique_sessions} unique visitor(s) • ${selectedDaySummary.logged_in_users} logged-in • ${selectedDaySummary.total_events} events`
                : `${visitors.length} visitor(s) found`}
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-700/70 max-h-[420px] overflow-y-auto">
          {isLoadingVisitors ? (
            <div className="p-6 space-y-2.5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 rounded-2xl bg-slate-900/70 animate-pulse" />
              ))}
            </div>
          ) : visitors.length === 0 ? (
            <p className="p-8 text-xs text-slate-400 text-center">
              No visitors recorded on {selectedDate}.
            </p>
          ) : (
            visitors.map((v) => (
              <button
                key={v.visitor_key}
                type="button"
                onClick={() => handleOpenVisitorHistory(v)}
                className="w-full text-left p-4 hover:bg-slate-900/50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      v.user_id
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-700 text-slate-300 border border-slate-600'
                    }`}
                  >
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-white truncate">
                        {v.full_name || (v.user_id ? 'Registered Customer' : 'Guest Visitor')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          v.user_id
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {v.user_id ? 'Logged-in' : 'Guest Session'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {v.phone ? `${v.phone} • ` : ''}
                      Session: {v.session_id}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right hidden sm:block">
                    <div className="text-xs font-extrabold text-purple-300">
                      {v.event_count} actions
                    </div>
                    <div className="text-[10px] text-slate-400 flex items-center justify-end gap-1">
                      <Clock className="w-3 h-3" />
                      {formatTimeIST(v.first_seen)} – {formatTimeIST(v.last_seen)}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-700 text-white text-xs font-extrabold">
                    <span>History</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Level 3: Full Visitor Activity History Modal */}
      {activeVisitor && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-3xl border border-slate-700 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-black text-white truncate">
                  {activeVisitor.full_name ||
                    (activeVisitor.user_id ? 'Registered Customer' : 'Guest Visitor')}{' '}
                  — Full Activity History
                </h3>
                <p className="text-xs text-slate-400 truncate">
                  {activeVisitor.phone ? `${activeVisitor.phone} • ` : ''}
                  Session: {activeVisitor.session_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveVisitor(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-3 border-b border-slate-800 bg-slate-950/50 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: `All (${timelineItems.length})` },
                { id: 'website', label: 'Pages Visited' },
                { id: 'orders', label: 'Orders' },
                { id: 'payments', label: 'Payments' },
                { id: 'prescriptions', label: 'Prescriptions' },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTimelineFilter(pill.id)}
                  className={`px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                    timelineFilter === pill.id
                      ? 'bg-purple-700 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="p-6 overflow-y-auto space-y-3 flex-1">
              {isLoadingTimeline ? (
                <div className="space-y-2.5">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-16 rounded-2xl bg-slate-800 animate-pulse" />
                  ))}
                </div>
              ) : filteredTimeline.length === 0 ? (
                <p className="text-xs text-slate-400 py-10 text-center">
                  No activity recorded in this category.
                </p>
              ) : (
                filteredTimeline.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-slate-800/80 border border-slate-700/80 flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      {item.category === 'orders' && (
                        <ShoppingBag className="w-4 h-4 text-emerald-400" />
                      )}
                      {item.category === 'payments' && (
                        <CreditCard className="w-4 h-4 text-sky-400" />
                      )}
                      {item.category === 'prescriptions' && (
                        <FileText className="w-4 h-4 text-purple-400" />
                      )}
                      {item.category === 'account' && (
                        <ShieldCheck className="w-4 h-4 text-amber-400" />
                      )}
                      {item.category === 'website' && (
                        <Globe className="w-4 h-4 text-indigo-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white">{item.title}</span>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {formatDateTimeIST(item.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">{item.description}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
