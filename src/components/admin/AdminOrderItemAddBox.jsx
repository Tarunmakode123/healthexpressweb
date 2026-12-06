import React, { useState, useEffect } from 'react';
import { Plus, Search } from 'lucide-react';
import { searchServicesForQuote } from '../../services/prescriptionQuoteService';
import { normalizeCatalogItemForQuote } from '../../utils/prescriptionQuoteHelpers';
import { addOrderItem } from '../../services/orderAdjustmentService';

export default function AdminOrderItemAddBox({ order, onAdded, onToast }) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const t = setTimeout(async () => {
      const res = await searchServicesForQuote(query);
      if (active && res.success) setResults(res.services || []);
    }, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [isOpen, query]);

  if (!order) return null;

  return (
    <div className="pt-2">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-purple-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{isOpen ? 'Close Add-On Search' : 'Add Test / Add-On to Order'}</span>
      </button>

      {isOpen && (
        <div className="mt-2.5 p-3 rounded-xl bg-slate-900 border border-slate-700 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search test to add to this order..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
            />
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1.5">
            {results.map((svc) => {
              const effPrice = svc.discount_price > 0 ? svc.discount_price : svc.price;
              return (
                <div key={svc.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{svc.name}</div>
                    <div className="text-[10px] text-slate-400">₹{effPrice}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === svc.id}
                    onClick={async () => {
                      setBusyId(svc.id);
                      const newItem = normalizeCatalogItemForQuote(svc, 1);
                      const res = await addOrderItem({
                        orderId: order.id,
                        newItem,
                        reason: 'Doorstep / Ops add-on test'
                      });
                      setBusyId(null);
                      if (!res.success) {
                        if (onToast) onToast(res.error || 'Could not add test.', 'error');
                        return;
                      }
                      if (onToast) onToast(`Added ${svc.name} (New Total: ₹${res.new_total})`, 'success');
                      setIsOpen(false);
                      if (onAdded) onAdded(res);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black shrink-0 cursor-pointer"
                  >
                    {busyId === svc.id ? 'Adding...' : '+ Add'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
