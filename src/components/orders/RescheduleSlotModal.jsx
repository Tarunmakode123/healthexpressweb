import React, { useState, useMemo } from 'react';
import { X, Calendar, Clock, RefreshCw, CheckCircle2 } from 'lucide-react';
import {
  COLLECTION_SLOT_OPTIONS,
  getUpcomingCollectionDates,
  formatIsoDateLocal,
  isValidFutureOrTodayIsoDate
} from '../../utils/rescheduleHelpers';
import { rescheduleOrderSlot } from '../../services/rescheduleService';

export default function RescheduleSlotModal({ order, onClose, onSuccess }) {
  const dateOptions = useMemo(() => getUpcomingCollectionDates(7), []);
  const todayIso = useMemo(() => formatIsoDateLocal(new Date()), []);

  const [selectedDate, setSelectedDate] = useState(
    order?.scheduled_date && isValidFutureOrTodayIsoDate(order.scheduled_date, todayIso)
      ? order.scheduled_date
      : dateOptions[0]?.iso || todayIso
  );
  const [selectedSlot, setSelectedSlot] = useState(
    order?.scheduled_slot && COLLECTION_SLOT_OPTIONS.includes(order.scheduled_slot)
      ? order.scheduled_slot
      : COLLECTION_SLOT_OPTIONS[1]
  );
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!order) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isValidFutureOrTodayIsoDate(selectedDate, todayIso)) {
      setErrorMsg('Please pick today or a future date.');
      return;
    }

    setIsSubmitting(true);
    const result = await rescheduleOrderSlot({
      orderId: order.id,
      newDate: selectedDate,
      newSlot: selectedSlot,
      reason
    });
    setIsSubmitting(false);

    if (!result.success) {
      setErrorMsg(result.error || 'Could not reschedule slot. Please try again.');
      return;
    }

    if (onSuccess) onSuccess(result);
  };

  return (
    <div className="fixed inset-0 z-[100000] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden text-left animate-in zoom-in-95 duration-200">
        <div className="px-6 py-4 bg-gradient-to-r from-purple-950 to-purple-900 text-white flex items-center justify-between">
          <div>
            <h3 className="text-base font-black tracking-tight">Reschedule Collection Slot</h3>
            <p className="text-[11px] text-purple-200 font-semibold">
              Order #{order.order_code || order.id?.slice(0, 8)}
              {order.scheduled_date ? ` • Current: ${order.scheduled_date}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-purple-700" />
              <span>Select New Date</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2.5">
              {dateOptions.slice(0, 4).map((opt) => (
                <button
                  key={opt.iso}
                  type="button"
                  onClick={() => setSelectedDate(opt.iso)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                    selectedDate === opt.iso
                      ? 'bg-purple-700 text-white border-purple-800 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-purple-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <input
              type="date"
              min={todayIso}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-slate-50 focus:bg-white focus:border-purple-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-purple-700" />
              <span>Select New Time Slot</span>
            </label>
            <select
              value={selectedSlot}
              onChange={(e) => setSelectedSlot(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-slate-50 focus:bg-white focus:border-purple-600 focus:outline-none"
            >
              {COLLECTION_SLOT_OPTIONS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Note (Optional)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Prefer morning fasting slot tomorrow"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:bg-white focus:border-purple-600 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{isSubmitting ? 'Updating Slot...' : 'Confirm New Slot'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
