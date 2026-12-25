import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2, Plus, Pencil, Trash2, RefreshCw, CheckCircle2, AlertTriangle,
  Search, X, Save, Layers3, Home, MapPin, Clock, Power
} from 'lucide-react';
import {
  fetchAdminManagedProviders,
  createAdminProvider,
  updateAdminProvider,
  toggleAdminProviderStatus,
  deleteAdminProvider,
  fetchAdminProviderOfferings,
  upsertAdminProviderOffering,
  deleteAdminProviderOffering,
  fetchAdminProviderLocations,
  upsertAdminProviderLocation,
  deleteAdminProviderLocation,
  searchMasterServicesForAdmin
} from '../../services/adminService';

const EMPTY_LOCATION_FORM = {
  id: null,
  branch_name: '',
  address: '',
  city: 'Bengaluru',
  pincode: '',
  latitude: '',
  longitude: '',
  is_primary: false,
  active: true
};

const EMPTY_PROVIDER_FORM = {
  id: null,
  name: '',
  accreditation: 'NABL Accredited',
  cities: '',
  description: '',
  home_collection_supported: true,
  centre_visit_supported: true,
  active: true,
  branch_name: '',
  branch_address: '',
  branch_city: 'Bengaluru',
  branch_pincode: ''
};

const EMPTY_OFFERING_FORM = {
  service_id: '',
  service_name: '',
  provider_test_code: '',
  mrp: '',
  selling_price: '',
  b2b_price: '',
  turnaround_time: '24 Hours',
  home_collection_available: true,
  centre_visit_required: false,
  notes: '',
  active: true
};

export default function AdminServiceProvidersPanel({ onToast }) {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [migrationPending, setMigrationPending] = useState(false);

  // Provider Create/Edit Form
  const [showProviderForm, setShowProviderForm] = useState(false);
  const [providerForm, setProviderForm] = useState(EMPTY_PROVIDER_FORM);
  const [savingProvider, setSavingProvider] = useState(false);

  // Offerings & Branch Locations Manager for Selected Provider
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [providerModeFilter, setProviderModeFilter] = useState('all'); // 'all' | 'home' | 'centre'
  const [providerDetailTab, setProviderDetailTab] = useState('offerings'); // 'offerings' | 'locations'
  const [offerings, setOfferings] = useState([]);
  const [loadingOfferings, setLoadingOfferings] = useState(false);
  const [offeringSearch, setOfferingSearch] = useState('');
  const [offeringViewMode, setOfferingViewMode] = useState('linked'); // 'linked' | 'catalog'
  const [offeringModeFilter, setOfferingModeFilter] = useState('all'); // 'all' | 'home' | 'centre' | 'both'
  const [catalogServices, setCatalogServices] = useState([]);
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [loadingMoreCatalog, setLoadingMoreCatalog] = useState(false);
  const [updatingOfferingKey, setUpdatingOfferingKey] = useState(null);

  // Branch Locations
  const [locations, setLocations] = useState([]);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [locationForm, setLocationForm] = useState(EMPTY_LOCATION_FORM);
  const [savingLocation, setSavingLocation] = useState(false);

  // Assign / Edit Offering Form
  const [showOfferingModal, setShowOfferingModal] = useState(false);
  const [offeringForm, setOfferingForm] = useState(EMPTY_OFFERING_FORM);
  const [masterSearch, setMasterSearch] = useState('');
  const [masterResults, setMasterResults] = useState([]);
  const [searchingMaster, setSearchingMaster] = useState(false);
  const [savingOffering, setSavingOffering] = useState(false);

  const notify = useCallback((type, msg) => {
    if (onToast) onToast(type, msg);
  }, [onToast]);

  const loadProviders = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminManagedProviders();
    if (res.success) {
      setProviders(res.providers || []);
      setMigrationPending(false);
    } else {
      setProviders([]);
      setMigrationPending(Boolean(res.migrationPending));
      setErrorMsg(res.error || 'Failed to load service providers.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadProviders();
  }, [loadProviders]);

  const loadLocations = useCallback(async (provider) => {
    if (!provider?.id) return;
    setLoadingLocations(true);
    const res = await fetchAdminProviderLocations(provider.id);
    if (res.success) {
      setLocations(res.locations || []);
    } else {
      setLocations([]);
    }
    setLoadingLocations(false);
  }, []);

  const loadOfferings = useCallback(async (provider) => {
    if (!provider?.id) return;
    setSelectedProvider(provider);
    setLoadingOfferings(true);
    const [offRes] = await Promise.all([
      fetchAdminProviderOfferings(provider.id),
      loadLocations(provider)
    ]);
    if (offRes.success) {
      setOfferings(offRes.offerings || []);
    } else {
      notify('error', offRes.error || 'Failed to load provider tests.');
      setOfferings([]);
    }
    setLoadingOfferings(false);
  }, [notify, loadLocations]);

  const handleOpenCreateProvider = () => {
    setProviderForm(EMPTY_PROVIDER_FORM);
    setShowProviderForm(true);
  };

  const handleOpenEditProvider = (prov) => {
    setProviderForm({
      id: prov.id,
      name: prov.name || '',
      accreditation: prov.accreditation || 'NABL Accredited',
      cities: Array.isArray(prov.cities) ? prov.cities.join(', ') : '',
      description: prov.description || '',
      home_collection_supported: prov.home_collection_supported !== false,
      centre_visit_supported: prov.centre_visit_supported !== false,
      active: prov.active !== false
    });
    setShowProviderForm(true);
  };

  const handleSaveProvider = async (e) => {
    e.preventDefault();
    setSavingProvider(true);
    const isCreate = !providerForm.id;
    const res = isCreate
      ? await createAdminProvider(providerForm)
      : await updateAdminProvider(providerForm.id, providerForm);

    if (res.success && isCreate && res.provider?.id && providerForm.branch_address?.trim()) {
      const locRes = await upsertAdminProviderLocation({
        provider_id: res.provider.id,
        branch_name: providerForm.branch_name?.trim() || 'Main Branch',
        address: providerForm.branch_address.trim(),
        city: providerForm.branch_city?.trim() || 'Bengaluru',
        pincode: providerForm.branch_pincode?.trim() || '',
        is_primary: true,
        active: true
      });
      if (!locRes.success) {
        notify('error', `Provider created, but branch address failed: ${locRes.error || 'Unknown error'}`);
      }
    }
    setSavingProvider(false);

    if (res.success) {
      notify('success', providerForm.id ? 'Provider updated.' : 'Service provider created.');
      setShowProviderForm(false);
      await loadProviders();
      if (selectedProvider?.id === providerForm.id && res.provider) {
        setSelectedProvider(res.provider);
      } else if (isCreate && res.provider) {
        await loadOfferings(res.provider);
      }
    } else {
      notify('error', res.error || 'Could not save provider.');
    }
  };

  const handleToggleProvider = async (prov) => {
    const res = await toggleAdminProviderStatus(prov.id, !prov.active);
    if (res.success) {
      notify('success', `${prov.name} ${!prov.active ? 'activated' : 'deactivated'}.`);
      loadProviders();
    } else {
      notify('error', res.error || 'Status update failed.');
    }
  };

  const handleDeleteProvider = async (prov) => {
    if (!window.confirm(`Delete provider "${prov.name}" and all its provider-specific pricing? Master tests remain untouched.`)) {
      return;
    }
    const res = await deleteAdminProvider(prov.id);
    if (res.success) {
      notify('success', `Deleted provider "${prov.name}".`);
      if (selectedProvider?.id === prov.id) {
        setSelectedProvider(null);
        setOfferings([]);
      }
      loadProviders();
    } else {
      notify('error', res.error || 'Delete failed.');
    }
  };

  const handleOpenAddOffering = async () => {
    setOfferingForm({
      ...EMPTY_OFFERING_FORM,
      home_collection_available: selectedProvider?.home_collection_supported !== false,
      centre_visit_required: false
    });
    setMasterSearch('');
    setShowOfferingModal(true);
    setSearchingMaster(true);
    const res = await searchMasterServicesForAdmin('');
    setMasterResults(res.services || []);
    setSearchingMaster(false);
  };

  const handleOpenEditOffering = (off) => {
    setOfferingForm({
      service_id: off.service_id,
      service_name: off.services?.service_name || 'Service',
      provider_test_code: off.provider_test_code || '',
      mrp: off.mrp ?? '',
      selling_price: off.selling_price ?? '',
      b2b_price: off.b2b_price ?? '',
      turnaround_time: off.turnaround_time || '24 Hours',
      home_collection_available: Boolean(off.home_collection_available),
      centre_visit_required: Boolean(off.centre_visit_required),
      notes: off.notes || '',
      active: off.active !== false
    });
    setMasterResults([]);
    setShowOfferingModal(true);
  };

  const handleSearchMaster = async (term) => {
    setMasterSearch(term);
    setSearchingMaster(true);
    const res = await searchMasterServicesForAdmin(term);
    setMasterResults(res.services || []);
    setSearchingMaster(false);
  };

  const handlePickMasterService = (svc) => {
    setOfferingForm((prev) => ({
      ...prev,
      service_id: svc.id,
      service_name: svc.service_name,
      mrp: svc.mrp ?? '',
      selling_price: svc.selling_price ?? '',
      turnaround_time: svc.turnaround_time || prev.turnaround_time,
      home_collection_available: Boolean(svc.home_collection_available),
      centre_visit_required: Boolean(svc.centre_visit_required)
    }));
  };

  const handleSaveOffering = async (e) => {
    e.preventDefault();
    if (!selectedProvider?.id || !offeringForm.service_id) {
      notify('error', 'Please select a test/service first.');
      return;
    }
    setSavingOffering(true);
    const res = await upsertAdminProviderOffering({
      ...offeringForm,
      provider_id: selectedProvider.id
    });
    setSavingOffering(false);

    if (res.success) {
      notify('success', 'Provider pricing saved & lowest catalog price synced.');
      setShowOfferingModal(false);
      await Promise.all([loadOfferings(selectedProvider), loadProviders()]);
    } else {
      notify('error', res.error || 'Could not save offering.');
    }
  };

  const handleDeleteOffering = async (off) => {
    if (!window.confirm(`Remove "${off.services?.service_name || 'this test'}" from ${selectedProvider?.name}?`)) return;
    const res = await deleteAdminProviderOffering(off.id);
    if (res.success) {
      notify('success', 'Test removed from provider.');
      await Promise.all([loadOfferings(selectedProvider), loadProviders()]);
    } else {
      notify('error', res.error || 'Could not remove test.');
    }
  };

  const handleToggleProviderCapability = async (prov, field) => {
    const nextVal = !(prov[field] !== false);
    const res = await updateAdminProvider(prov.id, { ...prov, [field]: nextVal });
    if (res.success) {
      notify(
        'success',
        `${prov.name}: ${field === 'home_collection_supported' ? 'Home Collection' : 'Centre Visit'} ${nextVal ? 'enabled' : 'disabled'}.`
      );
      await loadProviders();
      if (selectedProvider?.id === prov.id && res.provider) {
        setSelectedProvider(res.provider);
      }
    } else {
      notify('error', res.error || 'Could not update provider capability.');
    }
  };

  const loadCatalogForLinking = useCallback(async (term = '') => {
    setLoadingCatalog(true);
    const res = await searchMasterServicesForAdmin(term, { limit: 100, offset: 0 });
    setCatalogServices(res.services || []);
    setCatalogHasMore(Boolean(res.hasMore));
    setLoadingCatalog(false);
  }, []);

  const handleLoadMoreCatalog = async () => {
    if (loadingMoreCatalog || !catalogHasMore) return;
    setLoadingMoreCatalog(true);
    const res = await searchMasterServicesForAdmin(offeringSearch, {
      limit: 100,
      offset: catalogServices.length
    });
    setCatalogServices((prev) => [...prev, ...(res.services || [])]);
    setCatalogHasMore(Boolean(res.hasMore));
    setLoadingMoreCatalog(false);
  };

  useEffect(() => {
    if (selectedProvider && offeringViewMode === 'catalog') {
      const t = setTimeout(() => {
        loadCatalogForLinking(offeringSearch);
      }, 220);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [selectedProvider, offeringViewMode, offeringSearch, loadCatalogForLinking]);

  const handleQuickUpdateOffering = async (off, patch, successMsg) => {
    if (!selectedProvider?.id) return;
    setUpdatingOfferingKey(off.service_id);
    const res = await upsertAdminProviderOffering({
      provider_id: selectedProvider.id,
      service_id: off.service_id,
      provider_test_code: off.provider_test_code,
      mrp: off.mrp,
      selling_price: off.selling_price,
      b2b_price: off.b2b_price,
      turnaround_time: off.turnaround_time,
      home_collection_available: patch.home_collection_available ?? off.home_collection_available,
      centre_visit_required: patch.centre_visit_required ?? off.centre_visit_required,
      notes: off.notes,
      active: patch.active ?? off.active !== false
    });
    setUpdatingOfferingKey(null);

    if (res.success && res.offering) {
      setOfferings((prev) => prev.map((item) => (item.id === off.id ? res.offering : item)));
      notify('success', successMsg || 'Updated.');
    } else {
      notify('error', res.error || 'Update failed.');
    }
  };

  const handleToggleCatalogLink = async (svc, existingOffering) => {
    if (!selectedProvider?.id) return;
    setUpdatingOfferingKey(svc.id);
    if (existingOffering) {
      const res = await deleteAdminProviderOffering(existingOffering.id);
      setUpdatingOfferingKey(null);
      if (res.success) {
        setOfferings((prev) => prev.filter((item) => item.id !== existingOffering.id));
        notify('success', `Unlinked "${svc.service_name}" from ${selectedProvider.name}.`);
        loadProviders();
      } else {
        notify('error', res.error || 'Could not unlink service.');
      }
    } else {
      const defaultHome = selectedProvider.home_collection_supported !== false && Boolean(svc.home_collection_available ?? true);
      const defaultCentre = selectedProvider.centre_visit_supported !== false && Boolean(svc.centre_visit_required);
      const res = await upsertAdminProviderOffering({
        provider_id: selectedProvider.id,
        service_id: svc.id,
        mrp: svc.mrp ?? svc.selling_price ?? 0,
        selling_price: svc.selling_price ?? svc.mrp ?? 0,
        turnaround_time: svc.turnaround_time || '24 Hours',
        home_collection_available: defaultHome || !defaultCentre,
        centre_visit_required: defaultCentre,
        active: true
      });
      setUpdatingOfferingKey(null);
      if (res.success && res.offering) {
        setOfferings((prev) => [res.offering, ...prev]);
        notify('success', `Linked "${svc.service_name}" to ${selectedProvider.name}.`);
        loadProviders();
      } else {
        notify('error', res.error || 'Could not link service.');
      }
    }
  };

  const handleOpenAddLocation = () => {
    setLocationForm({
      ...EMPTY_LOCATION_FORM,
      is_primary: locations.length === 0
    });
    setShowLocationModal(true);
  };

  const handleOpenEditLocation = (loc) => {
    setLocationForm({
      id: loc.id,
      branch_name: loc.branch_name || '',
      address: loc.address || '',
      city: loc.city || 'Bengaluru',
      pincode: loc.pincode || '',
      latitude: loc.latitude ?? '',
      longitude: loc.longitude ?? '',
      is_primary: Boolean(loc.is_primary),
      active: loc.active !== false
    });
    setShowLocationModal(true);
  };

  const handleSaveLocation = async (e) => {
    e.preventDefault();
    if (!selectedProvider?.id) return;
    setSavingLocation(true);
    const res = await upsertAdminProviderLocation({
      ...locationForm,
      provider_id: selectedProvider.id
    });
    setSavingLocation(false);
    if (res.success) {
      notify('success', locationForm.id ? 'Branch location updated.' : 'Branch location added.');
      setShowLocationModal(false);
      await loadLocations(selectedProvider);
    } else {
      notify('error', res.error || 'Could not save branch location.');
    }
  };

  const handleDeleteLocation = async (loc) => {
    if (!window.confirm(`Delete branch "${loc.branch_name || loc.address}"?`)) return;
    const res = await deleteAdminProviderLocation(loc.id);
    if (res.success) {
      notify('success', 'Branch location deleted.');
      await loadLocations(selectedProvider);
    } else {
      notify('error', res.error || 'Could not delete branch.');
    }
  };

  const filteredProviders = providers.filter((prov) => {
    if (providerModeFilter === 'home') return prov.home_collection_supported !== false;
    if (providerModeFilter === 'centre') return prov.centre_visit_supported !== false;
    return true;
  });

  const filteredOfferings = offerings.filter((off) => {
    const isHome = Boolean(off.home_collection_available);
    const isCentre = Boolean(off.centre_visit_required);
    if (offeringModeFilter === 'home' && !isHome) return false;
    if (offeringModeFilter === 'centre' && !isCentre) return false;
    if (offeringModeFilter === 'both' && !(isHome && isCentre)) return false;

    const q = offeringSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (off.services?.service_name || '').toLowerCase().includes(q) ||
      (off.services?.category_name || '').toLowerCase().includes(q) ||
      (off.provider_test_code || '').toLowerCase().includes(q)
    );
  });

  const offeringsByServiceId = new Map(offerings.map((off) => [off.service_id, off]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-purple-400" />
            <span>Service Providers & Multi-Vendor Pricing</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Add or manage diagnostic partners and assign tests with provider-specific MRP, discounted selling price, B2B cost, TAT, and home collection. Lowest active price auto-syncs to the website.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadProviders}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreateProvider}
            disabled={migrationPending}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg shadow-purple-900/30"
          >
            <Plus className="w-4 h-4" />
            <span>Add Service Provider</span>
          </button>
        </div>
      </div>

      {/* Migration Warning if SQL not yet run */}
      {errorMsg && (
        <div className={`rounded-2xl border p-4 flex items-start gap-3 ${migrationPending ? 'bg-amber-950/40 border-amber-500/40 text-amber-200' : 'bg-rose-950/40 border-rose-500/40 text-rose-200'}`}>
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold">{migrationPending ? 'SQL Migration Required' : 'Error'}</p>
            <p>{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Providers Grid + Selected Provider Offerings */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400 font-semibold mr-1">Filter Providers by Mode:</span>
            {[
              { id: 'all', label: `All (${providers.length})` },
              { id: 'home', label: 'Home Collection' },
              { id: 'centre', label: 'Centre Visit' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setProviderModeFilter(tab.id)}
                className={`px-3 py-1 rounded-lg font-bold transition-colors cursor-pointer ${
                  providerModeFilter === tab.id
                    ? 'bg-purple-600 text-white'
                    : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-400">
            Click any provider card to view, check/uncheck linked tests &amp; set Home Collection / Centre Visit.
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Providers List */}
        <div className={`${selectedProvider ? 'xl:col-span-5' : 'xl:col-span-12'} space-y-3`}>
          {loading ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
              Loading service providers...
            </div>
          ) : filteredProviders.length === 0 && !errorMsg ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400 space-y-3">
              <Building2 className="w-8 h-8 text-slate-600 mx-auto" />
              <p>No service providers match this filter. Click &ldquo;Add Service Provider&rdquo; to create your first partner.</p>
            </div>
          ) : (
            <div className={`grid gap-3 ${selectedProvider ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
              {filteredProviders.map((prov) => {
                const isSelected = selectedProvider?.id === prov.id;
                return (
                  <div
                    key={prov.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => loadOfferings(prov)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        loadOfferings(prov);
                      }
                    }}
                    className={`rounded-2xl border p-4 transition-all cursor-pointer text-left ${
                      isSelected
                        ? 'bg-purple-950/30 border-purple-500 shadow-lg shadow-purple-950/40'
                        : 'bg-slate-900 border-slate-800 hover:border-purple-500/50 hover:bg-slate-900/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-white">{prov.name}</h3>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            prov.active
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}>
                            {prov.active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-[11px] text-purple-300 font-medium mt-0.5">{prov.accreditation || 'NABL Accredited'}</p>
                      </div>
                      <span className="text-[11px] font-bold bg-slate-800 text-slate-200 px-2.5 py-1 rounded-lg border border-slate-700 shrink-0">
                        {prov.offerings_count || 0} Tests
                      </span>
                    </div>

                    {prov.description && (
                      <p className="text-[11px] text-slate-400 mt-2 line-clamp-2">{prov.description}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 mt-3 text-[10px] text-slate-400">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleProviderCapability(prov, 'home_collection_supported');
                        }}
                        title="Click to toggle Home Collection support"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                          prov.home_collection_supported !== false
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800/60 text-slate-500 border-slate-700 line-through'
                        }`}
                      >
                        <Home className="w-3 h-3" /> Home Collection
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleProviderCapability(prov, 'centre_visit_supported');
                        }}
                        title="Click to toggle Centre Visit support"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                          prov.centre_visit_supported !== false
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                            : 'bg-slate-800/60 text-slate-500 border-slate-700 line-through'
                        }`}
                      >
                        <MapPin className="w-3 h-3" /> Centre Visit
                      </button>
                      {Array.isArray(prov.cities) && prov.cities.length > 0 && (
                        <span className="text-slate-400 truncate max-w-[180px]">
                          Cities: {prov.cities.join(', ')}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          loadOfferings(prov);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Layers3 className="w-3.5 h-3.5" />
                        <span>{isSelected ? 'Viewing Linked Tests' : 'Manage Tests & Pricing'}</span>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleProvider(prov);
                          }}
                          title={prov.active ? 'Deactivate' : 'Activate'}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        >
                          <Power className={`w-3.5 h-3.5 ${prov.active ? 'text-emerald-400' : 'text-slate-500'}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEditProvider(prov);
                          }}
                          title="Edit provider"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteProvider(prov);
                          }}
                          title="Delete provider"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Provider's Assigned Tests & Branch Locations */}
        {selectedProvider && (
          <div className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white">{selectedProvider.name}</h3>
                  <span className="text-[11px] bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full border border-purple-500/30 font-semibold">
                    {offerings.length} Tests • {locations.length} Branches
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Manage assigned tests/prices and branch addresses for distance calculation.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {providerDetailTab === 'offerings' ? (
                  <button
                    type="button"
                    onClick={handleOpenAddOffering}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Assign Test / Price</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenAddLocation}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Branch Address</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedProvider(null)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 cursor-pointer"
                  title="Close panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Sub-tabs: Offerings vs Branch Locations */}
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <button
                type="button"
                onClick={() => setProviderDetailTab('offerings')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  providerDetailTab === 'offerings'
                    ? 'bg-purple-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Assigned Tests ({offerings.length})
              </button>
              <button
                type="button"
                onClick={() => setProviderDetailTab('locations')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  providerDetailTab === 'locations'
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Branch Locations ({locations.length})</span>
              </button>
            </div>

            {providerDetailTab === 'locations' ? (
              loadingLocations ? (
                <div className="py-10 text-center text-xs text-slate-400">Loading branch locations...</div>
              ) : locations.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                  No branches added for {selectedProvider.name} yet. Click &ldquo;Add Branch Address&rdquo; to enable distance calculation.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[540px] overflow-y-auto">
                  {locations.map((loc) => (
                    <div
                      key={loc.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-white">{loc.branch_name || 'Main Branch'}</span>
                          {loc.is_primary && (
                            <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-semibold border border-purple-500/30">
                              Primary
                            </span>
                          )}
                          {!loc.active && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-semibold">
                              Inactive
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-300">{loc.address}</p>
                        <div className="text-[10px] text-slate-400 flex flex-wrap gap-3">
                          <span>City: {loc.city || 'Bengaluru'}</span>
                          {loc.pincode && <span>PIN: {loc.pincode}</span>}
                          {loc.latitude != null && loc.longitude != null && (
                            <span>GPS: {loc.latitude}, {loc.longitude}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditLocation(loc)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                          title="Edit branch"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLocation(loc)}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                          title="Delete branch"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setOfferingViewMode('linked')}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                    offeringViewMode === 'linked'
                      ? 'bg-purple-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Linked Tests ({offerings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOfferingViewMode('catalog')}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-colors ${
                    offeringViewMode === 'catalog'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  + Link / Unlink from Master Catalog
                </button>
              </div>

              {offeringViewMode === 'linked' && (
                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                  {[
                    { id: 'all', label: 'All Modes' },
                    { id: 'home', label: 'Home Collection' },
                    { id: 'centre', label: 'Centre Visit' },
                    { id: 'both', label: 'Both' }
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setOfferingModeFilter(mode.id)}
                      className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                        offeringModeFilter === mode.id
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={offeringSearch}
                onChange={(e) => setOfferingSearch(e.target.value)}
                placeholder={
                  offeringViewMode === 'catalog'
                    ? 'Search any test in master catalog to check/uncheck for this provider...'
                    : 'Filter linked tests by name, category, or provider code...'
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
              />
            </div>

            {offeringViewMode === 'catalog' && (
              <div className="px-3 py-2 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-200 flex items-center justify-between gap-2">
                <span>
                  Search any test in your Master Catalog below. Click <strong>+ Link</strong> to offer it under <strong>{selectedProvider.name}</strong>, or click <strong>✓ Linked</strong> to unlink it.
                </span>
              </div>
            )}

            {offeringViewMode === 'catalog' ? (
              loadingCatalog ? (
                <div className="py-10 text-center text-xs text-slate-400">Searching master catalog...</div>
              ) : catalogServices.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                  No matching catalog tests found. Try another search term.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 sticky top-0 bg-slate-900">
                      <tr>
                        <th className="py-2.5 pr-2 w-24">Status</th>
                        <th className="py-2.5 px-2">Catalog Test / Service</th>
                        <th className="py-2.5 px-2">Price</th>
                        <th className="py-2.5 px-2">Fulfillment Mode</th>
                        <th className="py-2.5 pl-2 text-right">Edit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {catalogServices.map((svc) => {
                        const existing = offeringsByServiceId.get(svc.id);
                        const isLinked = Boolean(existing);
                        const isBusy = updatingOfferingKey === svc.id;
                        return (
                          <tr key={svc.id} className={`hover:bg-slate-800/30 ${isLinked ? 'bg-emerald-950/10' : ''}`}>
                            <td className="py-2.5 pr-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleToggleCatalogLink(svc, existing)}
                                title={isLinked ? `Click to unlink from ${selectedProvider.name}` : `Click to link to ${selectedProvider.name}`}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                                  isLinked
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/40'
                                    : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-purple-600/30 hover:border-purple-500/40'
                                }`}
                              >
                                {isBusy ? 'Saving...' : isLinked ? '✓ Linked' : '+ Link'}
                              </button>
                            </td>
                            <td className="py-2.5 px-2">
                              <div className="font-semibold text-white">{svc.service_name}</div>
                              <div className="text-[10px] text-slate-400">
                                {svc.category_name} {svc.service_code ? `• ${svc.service_code}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 whitespace-nowrap font-bold text-emerald-400">
                              ₹{Number(existing?.selling_price ?? svc.selling_price ?? 0).toLocaleString('en-IN')}
                            </td>
                            <td className="py-2.5 px-2">
                              {existing ? (
                                <div className="flex flex-wrap items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleQuickUpdateOffering(
                                        existing,
                                        { home_collection_available: !existing.home_collection_available },
                                        'Home Collection updated.'
                                      )
                                    }
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                      existing.home_collection_available
                                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                        : 'bg-slate-900 text-slate-500 border-slate-700'
                                    }`}
                                  >
                                    {existing.home_collection_available ? '✓ Home' : 'Home'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleQuickUpdateOffering(
                                        existing,
                                        { centre_visit_required: !existing.centre_visit_required },
                                        'Centre Visit updated.'
                                      )
                                    }
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                      existing.centre_visit_required
                                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                                        : 'bg-slate-900 text-slate-500 border-slate-700'
                                    }`}
                                  >
                                    {existing.centre_visit_required ? '✓ Centre' : 'Centre'}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[10px] text-slate-500">Check box to link</span>
                              )}
                            </td>
                            <td className="py-2.5 pl-2 text-right">
                              {existing && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditOffering(existing)}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                  title="Edit pricing"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {catalogHasMore && (
                    <div className="pt-3 pb-1 text-center">
                      <button
                        type="button"
                        disabled={loadingMoreCatalog}
                        onClick={handleLoadMoreCatalog}
                        className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {loadingMoreCatalog ? 'Loading more tests...' : `Load More Tests (Showing ${catalogServices.length})`}
                      </button>
                    </div>
                  )}
                </div>
              )
            ) : loadingOfferings ? (
              <div className="py-10 text-center text-xs text-slate-400">Loading assigned tests...</div>
            ) : filteredOfferings.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No linked tests match this filter for {selectedProvider.name}. Switch to &ldquo;Check / Uncheck All Tests&rdquo; or click &ldquo;Assign Test / Price&rdquo;.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 sticky top-0 bg-slate-900">
                    <tr>
                      <th className="py-2.5 pr-2 w-12">Active</th>
                      <th className="py-2.5 pr-3">Test / Service</th>
                      <th className="py-2.5 px-2">Selling / MRP</th>
                      <th className="py-2.5 px-2">B2B</th>
                      <th className="py-2.5 px-2">TAT &amp; Mode (Click to Toggle)</th>
                      <th className="py-2.5 pl-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredOfferings.map((off) => {
                      const isBusy = updatingOfferingKey === off.service_id;
                      const isActive = off.active !== false;
                      return (
                      <tr key={off.id} className={`hover:bg-slate-800/30 ${!isActive ? 'opacity-60' : ''}`}>
                        <td className="py-2.5 pr-2">
                          <input
                            type="checkbox"
                            checked={isActive}
                            disabled={isBusy}
                            onChange={() =>
                              handleQuickUpdateOffering(
                                off,
                                { active: !isActive },
                                `${off.services?.service_name || 'Test'} ${!isActive ? 'enabled' : 'paused'} for ${selectedProvider.name}.`
                              )
                            }
                            title={isActive ? 'Uncheck to pause for this provider' : 'Check to activate for this provider'}
                            className="w-4 h-4 accent-purple-500 cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-white">{off.services?.service_name || 'Unknown Service'}</div>
                          <div className="text-[10px] text-slate-400">
                            {off.services?.category_name}
                            {off.provider_test_code ? ` • Code: ${off.provider_test_code}` : ''}
                            {!isActive ? ' • Paused' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <div className="font-bold text-emerald-400">₹{Number(off.selling_price || 0).toLocaleString('en-IN')}</div>
                          {off.mrp && Number(off.mrp) > Number(off.selling_price) && (
                            <div className="text-[10px] text-slate-500 line-through">₹{Number(off.mrp).toLocaleString('en-IN')}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap text-slate-300">
                          {off.b2b_price != null ? `₹${Number(off.b2b_price).toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className="py-2.5 px-2 text-[11px] text-slate-300">
                          <div className="flex items-center gap-1 mb-1">
                            <Clock className="w-3 h-3 text-slate-500" />
                            <span>{off.turnaround_time || 'Contact for TAT'}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleQuickUpdateOffering(
                                  off,
                                  { home_collection_available: !off.home_collection_available },
                                  'Home Collection updated.'
                                )
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                off.home_collection_available
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                  : 'bg-slate-900 text-slate-500 border-slate-700'
                              }`}
                            >
                              {off.home_collection_available ? '✓ Home' : 'Home'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleQuickUpdateOffering(
                                  off,
                                  { centre_visit_required: !off.centre_visit_required },
                                  'Centre Visit updated.'
                                )
                              }
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                off.centre_visit_required
                                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                                  : 'bg-slate-900 text-slate-500 border-slate-700'
                              }`}
                            >
                              {off.centre_visit_required ? '✓ Centre' : 'Centre'}
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenEditOffering(off)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 mr-1 cursor-pointer"
                            title="Edit pricing"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteOffering(off)}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                            title="Remove from provider"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Modal: Create / Edit Service Provider */}
      {showProviderForm && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProvider}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                {providerForm.id ? 'Edit Service Provider' : 'Add New Service Provider'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProviderForm(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Provider Name *</label>
                <input
                  type="text"
                  required
                  value={providerForm.name}
                  onChange={(e) => setProviderForm({ ...providerForm, name: e.target.value })}
                  placeholder="e.g., Thyrocare Diagnostics, Redcliffe Labs"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Accreditation Badge</label>
                  <input
                    type="text"
                    value={providerForm.accreditation}
                    onChange={(e) => setProviderForm({ ...providerForm, accreditation: e.target.value })}
                    placeholder="e.g., NABL & CAP Accredited"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Cities Served (comma separated)</label>
                  <input
                    type="text"
                    value={providerForm.cities}
                    onChange={(e) => setProviderForm({ ...providerForm, cities: e.target.value })}
                    placeholder="e.g., Bengaluru, Mumbai, Delhi"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={providerForm.description}
                  onChange={(e) => setProviderForm({ ...providerForm, description: e.target.value })}
                  placeholder="Optional short description shown to admins / patients..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={providerForm.home_collection_supported}
                    onChange={(e) => setProviderForm({ ...providerForm, home_collection_supported: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Home Collection Supported</span>
                </label>
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={providerForm.centre_visit_supported}
                    onChange={(e) => setProviderForm({ ...providerForm, centre_visit_supported: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Centre Visit Supported</span>
                </label>
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={providerForm.active}
                    onChange={(e) => setProviderForm({ ...providerForm, active: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Active</span>
                </label>
              </div>

              {!providerForm.id && (
                <div className="pt-3 mt-1 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sky-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Primary Branch Address (Optional)</span>
                    </span>
                    <span className="text-[10px] text-slate-400">More branches can be added later</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={providerForm.branch_name}
                      onChange={(e) => setProviderForm({ ...providerForm, branch_name: e.target.value })}
                      placeholder="Branch Name (e.g., Main Branch)"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                    />
                    <input
                      type="text"
                      value={providerForm.branch_city}
                      onChange={(e) => setProviderForm({ ...providerForm, branch_city: e.target.value })}
                      placeholder="City (e.g., Bengaluru)"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                    />
                    <input
                      type="text"
                      maxLength={6}
                      value={providerForm.branch_pincode}
                      onChange={(e) =>
                        setProviderForm({
                          ...providerForm,
                          branch_pincode: e.target.value.replace(/\D/g, '').slice(0, 6)
                        })
                      }
                      placeholder="PIN Code (e.g., 560016)"
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={providerForm.branch_address}
                    onChange={(e) => setProviderForm({ ...providerForm, branch_address: e.target.value })}
                    placeholder="Full street address with landmark (e.g., No 9 VMS Tower, TC Palya Main Rd...)"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowProviderForm(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProvider}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingProvider ? 'Saving...' : 'Save Provider'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Assign / Edit Provider Test Offering */}
      {showOfferingModal && selectedProvider && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveOffering}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  {offeringForm.service_name ? `Pricing: ${offeringForm.service_name}` : `Assign Test to ${selectedProvider.name}`}
                </h3>
                <p className="text-[11px] text-slate-400">Provider: {selectedProvider.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowOfferingModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Master Service Picker (when adding new) */}
              {!offeringForm.service_id && (
                <div className="space-y-2">
                  <label className="block font-semibold text-slate-300">Search Master Test / Service *</label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={masterSearch}
                      onChange={(e) => handleSearchMaster(e.target.value)}
                      placeholder="Type test name (e.g., CBC, Thyroid, Lipid, MRI)..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                    />
                  </div>
                  <div className="max-h-44 overflow-y-auto border border-slate-800 rounded-xl divide-y divide-slate-800 bg-slate-950">
                    {searchingMaster ? (
                      <div className="p-3 text-slate-400 text-center">Searching catalog...</div>
                    ) : masterResults.length === 0 ? (
                      <div className="p-3 text-slate-400 text-center">No matching tests found.</div>
                    ) : (
                      masterResults.map((svc) => (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => handlePickMasterService(svc)}
                          className="w-full text-left px-3 py-2 hover:bg-purple-900/30 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div>
                            <div className="font-semibold text-slate-100">{svc.service_name}</div>
                            <div className="text-[10px] text-slate-400">{svc.category_name}</div>
                          </div>
                          <span className="text-[11px] font-bold text-emerald-400 shrink-0">
                            Current: ₹{svc.selling_price}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              {offeringForm.service_id && (
                <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl px-3 py-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{offeringForm.service_name}</span>
                  </div>
                  {masterResults.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setOfferingForm({ ...offeringForm, service_id: '', service_name: '' })}
                      className="text-[11px] text-slate-300 underline cursor-pointer"
                    >
                      Change
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={offeringForm.mrp}
                    onChange={(e) => setOfferingForm({ ...offeringForm, mrp: e.target.value })}
                    placeholder="e.g., 600"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Discounted Selling Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={offeringForm.selling_price}
                    onChange={(e) => setOfferingForm({ ...offeringForm, selling_price: e.target.value })}
                    placeholder="e.g., 299"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">B2B Cost (Admin Only ₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={offeringForm.b2b_price}
                    onChange={(e) => setOfferingForm({ ...offeringForm, b2b_price: e.target.value })}
                    placeholder="e.g., 120"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Provider Test Code</label>
                  <input
                    type="text"
                    value={offeringForm.provider_test_code}
                    onChange={(e) => setOfferingForm({ ...offeringForm, provider_test_code: e.target.value })}
                    placeholder="e.g., THY-CBC-01"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Turnaround Time (TAT)</label>
                  <input
                    type="text"
                    value={offeringForm.turnaround_time}
                    onChange={(e) => setOfferingForm({ ...offeringForm, turnaround_time: e.target.value })}
                    placeholder="e.g., 6-12 Hours"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offeringForm.home_collection_available}
                    onChange={(e) => setOfferingForm({ ...offeringForm, home_collection_available: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Home Collection Available</span>
                </label>
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offeringForm.centre_visit_required}
                    onChange={(e) => setOfferingForm({ ...offeringForm, centre_visit_required: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Centre Visit Required</span>
                </label>
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offeringForm.active}
                    onChange={(e) => setOfferingForm({ ...offeringForm, active: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Active Offering</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowOfferingModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingOffering || !offeringForm.service_id}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingOffering ? 'Saving...' : 'Save Pricing'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add / Edit Provider Branch Location */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveLocation}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                {locationForm.id ? 'Edit Branch Location' : `Add Branch for ${selectedProvider?.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Branch Name *</label>
                <input
                  type="text"
                  required
                  value={locationForm.branch_name}
                  onChange={(e) => setLocationForm({ ...locationForm, branch_name: e.target.value })}
                  placeholder="e.g., TC Palya Main Rd Branch"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Full Branch Address *</label>
                <textarea
                  rows={2}
                  required
                  value={locationForm.address}
                  onChange={(e) => setLocationForm({ ...locationForm, address: e.target.value })}
                  placeholder="Full street address with landmark, city, state, PIN..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">City</label>
                  <input
                    type="text"
                    value={locationForm.city}
                    onChange={(e) => setLocationForm({ ...locationForm, city: e.target.value })}
                    placeholder="Bengaluru"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">PIN Code</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={locationForm.pincode}
                    onChange={(e) => setLocationForm({ ...locationForm, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                    placeholder="560016"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Latitude (optional)</label>
                  <input
                    type="number"
                    step="any"
                    value={locationForm.latitude}
                    onChange={(e) => setLocationForm({ ...locationForm, latitude: e.target.value })}
                    placeholder="13.0285"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Longitude (optional)</label>
                  <input
                    type="number"
                    step="any"
                    value={locationForm.longitude}
                    onChange={(e) => setLocationForm({ ...locationForm, longitude: e.target.value })}
                    placeholder="77.6765"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={locationForm.is_primary}
                    onChange={(e) => setLocationForm({ ...locationForm, is_primary: e.target.checked })}
                    className="rounded accent-sky-500"
                  />
                  <span>Primary Branch</span>
                </label>
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={locationForm.active}
                    onChange={(e) => setLocationForm({ ...locationForm, active: e.target.checked })}
                    className="rounded accent-sky-500"
                  />
                  <span>Active Branch</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingLocation}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingLocation ? 'Saving...' : 'Save Branch'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
