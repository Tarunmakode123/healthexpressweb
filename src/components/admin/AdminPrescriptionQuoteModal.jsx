import React, { useState, useEffect } from 'react';
import { X, Search, Plus, Trash2, ShoppingBag, Send, RefreshCw } from 'lucide-react';
import {
  searchServicesForQuote,
  createPrescriptionQuote
} from '../../services/prescriptionQuoteService';
import {
  normalizeCatalogItemForQuote,
  calculateQuoteTotal
} from '../../utils/prescriptionQuoteHelpers';

export default function AdminPrescriptionQuoteModal({ enquiry, patient, onClose, onSuccess }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [catalogResults, setCatalogResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedItems, setSelectedItems] = useState([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      const res = await searchServicesForQuote(searchTerm);
      if (active && res.success) {
        setCatalogResults(res.services || []);
      }
      if (active) setIsSearching(false);
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchTerm]);

  if (!enquiry) return null;

  const handleAddService = (svc) => {
    setSelectedItems((prev) => {
      const existing = prev.find((i) => i.id === svc.id);
      if (existing) {
        return prev.map((i) => (i.id === svc.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      const normalized = normalizeCatalogItemForQuote(svc, 1);
      return normalized ? [...prev, normalized] : prev;
    });
  };

  const handleRemoveItem = (id) => {
    setSelectedItems((prev) => prev.filter((i) => i.id !== id));
  };

  const totalAmount = calculateQuoteTotal(selectedItems);

  const handleSendQuote = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (selectedItems.length === 0) {
      setErrorMsg('Please add at least one test or package from the catalog.');
      return;
    }

    setIsSubmitting(true);
    const res = await createPrescriptionQuote({
      enquiryId: enquiry.id,
      items: selectedItems,
      notes
    });
    setIsSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Could not send quote.');
      return;
    }

    if (onSuccess) onSuccess(res);
  };

  return (
    <div className="fixed inset-0 z-[100000] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl max-w-3xl w-full overflow-hidden text-left text-slate-100">
        <div className="px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-purple-400" />
              <span>Build 1-Click Booking Quote</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Ref: {enquiry.enquiry_code} • Patient: {patient?.full_name || 'Guest'} ({patient?.phone_e164 || 'N/A'})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSendQuote} className="p-6 grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[80vh] overflow-y-auto">
          {/* Left: Search Catalog */}
          <div className="space-y-3">
            <label className="block text-[11px] font-black uppercase text-purple-300">
              1. Search Tests & Packages
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search CBC, Thyroid, Lipid..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-purple-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {isSearching ? (
                <p className="text-xs text-slate-400 py-4 text-center">Searching catalog...</p>
              ) : catalogResults.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No matching tests found.</p>
              ) : (
                catalogResults.map((svc) => {
                  const effPrice = svc.discount_price > 0 ? svc.discount_price : svc.price;
                  return (
                    <div
                      key={svc.id}
                      className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{svc.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {svc.code || svc.category} • <span className="text-emerald-400 font-bold">₹{effPrice}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAddService(svc)}
                        className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-black flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Add
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Selected Quote Items */}
          <div className="space-y-3 flex flex-col">
            <label className="block text-[11px] font-black uppercase text-purple-300">
              2. Selected Quote Items ({selectedItems.length})
            </label>

            <div className="space-y-2 max-h-48 overflow-y-auto flex-1">
              {selectedItems.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-950 border border-dashed border-slate-700 text-center text-xs text-slate-500">
                  Add tests from the left to build this patient&apos;s 1-click booking cart.
                </div>
              ) : (
                selectedItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{item.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {item.quantity} x ₹{item.discount_price} = ₹{item.discount_price * item.quantity}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Note for Patient (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Fasting 10–12 hours required for Lipid & Sugar tests."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:border-purple-500 focus:outline-none resize-none"
              />
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-bold text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400">Quote Total</div>
                <div className="text-lg font-black text-emerald-400">₹{totalAmount.toLocaleString('en-IN')}</div>
              </div>
              <button
                type="submit"
                disabled={isSubmitting || selectedItems.length === 0}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{isSubmitting ? 'Sending...' : 'Send 1-Click Booking'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
