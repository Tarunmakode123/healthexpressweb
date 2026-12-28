import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Plus,
  Trash2,
  ShoppingBag,
  Send,
  RefreshCw,
  Sparkles,
  FileText,
  ExternalLink,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react';
import {
  searchServicesForQuote,
  createPrescriptionQuote,
  extractPrescriptionRecommendations,
  getPrescriptionPreviewUrl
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

  // Human-in-the-loop prescription extraction state
  const prescriptionFiles = Array.isArray(enquiry?.prescriptions) ? enquiry.prescriptions : [];
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const activePrescriptionFile = prescriptionFiles[selectedFileIdx] || null;
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractResult, setExtractResult] = useState(null);
  const [extractError, setExtractError] = useState('');
  const [isOpeningFile, setIsOpeningFile] = useState(false);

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

  const handleAddAllRecommended = () => {
    const recs = extractResult?.recommendations || [];
    if (recs.length === 0) return;
    setSelectedItems((prev) => {
      const next = [...prev];
      for (const rec of recs) {
        const svc = rec?.best_match;
        if (!svc || next.some((item) => item.id === svc.id)) continue;
        const normalized = normalizeCatalogItemForQuote(svc, 1);
        if (normalized) next.push(normalized);
      }
      return next;
    });
  };

  const handleRemoveItem = (id) => {
    setSelectedItems((prev) => prev.filter((i) => i.id !== id));
  };

  const handleOpenPrescriptionFile = async () => {
    if (!activePrescriptionFile?.file_path) return;
    setIsOpeningFile(true);
    const url = await getPrescriptionPreviewUrl(activePrescriptionFile.file_path);
    setIsOpeningFile(false);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      setExtractError('Could not generate preview link for this prescription file.');
    }
  };

  const handleAutoExtract = async () => {
    setExtractError('');
    setIsExtracting(true);
    const res = await extractPrescriptionRecommendations({
      enquiryId: enquiry.id,
      filePath: activePrescriptionFile?.file_path || null,
      fileType: activePrescriptionFile?.file_type || null,
      fileName: activePrescriptionFile?.file_name || null
    });
    setIsExtracting(false);

    if (!res.success) {
      setExtractError(res.error || 'Could not extract tests from this prescription.');
      return;
    }

    setExtractResult(res);
    if (res.preparation_note && !notes.trim()) {
      setNotes(res.preparation_note);
    }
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
      <div className="bg-slate-900 border border-slate-700 rounded-3xl shadow-2xl max-w-4xl w-full overflow-hidden text-left text-slate-100">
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

        <form onSubmit={handleSendQuote} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Smart Prescription Extraction Bar (Human-in-the-Loop) */}
          <div className="rounded-2xl bg-slate-950/90 border border-purple-500/30 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-purple-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white">
                    Auto-Read Prescription &amp; Recommend Tests
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {activePrescriptionFile
                      ? `Attached: ${activePrescriptionFile.file_name || 'Prescription File'} — Admin reviews & edits before sending`
                      : 'Extract tests from uploaded prescription (Admin always reviews before sending)'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {prescriptionFiles.length > 1 && (
                  <select
                    value={selectedFileIdx}
                    onChange={(e) => {
                      setSelectedFileIdx(Number(e.target.value));
                      setExtractResult(null);
                      setExtractError('');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 outline-none"
                  >
                    {prescriptionFiles.map((f, idx) => (
                      <option key={f.id || idx} value={idx}>
                        File {idx + 1}: {f.file_name || 'Prescription'}
                      </option>
                    ))}
                  </select>
                )}

                {activePrescriptionFile?.file_path && (
                  <button
                    type="button"
                    disabled={isOpeningFile}
                    onClick={handleOpenPrescriptionFile}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-purple-300" />
                    <span>{isOpeningFile ? 'Opening...' : 'View File'}</span>
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={handleAutoExtract}
                  className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isExtracting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>{isExtracting ? 'Reading Prescription...' : 'Auto-Extract Tests'}</span>
                </button>
              </div>
            </div>

            {extractError && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{extractError}</span>
              </div>
            )}

            {extractResult && (
              <div className="space-y-3 pt-2 border-t border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="font-bold text-emerald-300">
                      Recommended Matches ({extractResult.recommendations?.length || 0})
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-800 text-slate-300 border border-slate-700">
                      Confidence: {extractResult.confidence || 'medium'}
                    </span>
                  </div>

                  {(extractResult.recommendations?.length || 0) > 0 && (
                    <button
                      type="button"
                      onClick={handleAddAllRecommended}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      + Add All Recommended
                    </button>
                  )}
                </div>

                {(extractResult.recommendations?.length || 0) > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                    {extractResult.recommendations.map((rec, idx) => {
                      const best = rec.best_match;
                      const alreadyAdded = selectedItems.some((item) => item.id === best.id);
                      const effPrice = best.discount_price > 0 ? best.discount_price : best.price;
                      return (
                        <div
                          key={`${best.id}-${idx}`}
                          className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10px] text-purple-300 font-semibold truncate">
                                Rx: &ldquo;{rec.raw_text}&rdquo;
                              </div>
                              <div className="text-xs font-bold text-white truncate">{best.name}</div>
                              <div className="text-[10px] text-slate-400">
                                {best.code || best.category} •{' '}
                                <span className="text-emerald-400 font-bold">₹{effPrice}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAddService(best)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-black shrink-0 cursor-pointer ${
                                alreadyAdded
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-purple-600 hover:bg-purple-500 text-white'
                              }`}
                            >
                              {alreadyAdded ? 'Added ✓' : '+ Add'}
                            </button>
                          </div>

                          {Array.isArray(rec.alternatives) && rec.alternatives.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-800/80">
                              <span className="text-[10px] text-slate-500">Or pick:</span>
                              {rec.alternatives.slice(0, 2).map((alt) => (
                                <button
                                  key={alt.id}
                                  type="button"
                                  onClick={() => handleAddService(alt)}
                                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 truncate max-w-[160px] cursor-pointer"
                                  title={`${alt.name} (₹${alt.discount_price || alt.price})`}
                                >
                                  + {alt.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    No direct catalog test matches found — please review the prescription file and search manually below.
                  </p>
                )}

                {((extractResult.unmatched?.length || 0) > 0 || (extractResult.unclear_items?.length || 0) > 0) && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 space-y-1.5">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Needs Admin Check (click to search manually):</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(extractResult.unmatched || []).map((u, idx) => (
                        <button
                          key={`u-${idx}`}
                          type="button"
                          onClick={() => setSearchTerm(u.normalized_name || u.raw_text || '')}
                          className="px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-semibold cursor-pointer"
                        >
                          🔍 {u.raw_text || u.normalized_name}
                        </button>
                      ))}
                      {(extractResult.unclear_items || []).map((txt, idx) => (
                        <span
                          key={`c-${idx}`}
                          className="px-2 py-0.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300"
                        >
                          Unclear: {txt}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Left: Search Catalog */}
            <div className="space-y-3">
              <label className="block text-[11px] font-black uppercase text-purple-300">
                1. Search Tests &amp; Packages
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
                    Add tests from Auto-Extract or search on the left to build this patient&apos;s 1-click booking cart.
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
          </div>
        </form>
      </div>
    </div>
  );
}
