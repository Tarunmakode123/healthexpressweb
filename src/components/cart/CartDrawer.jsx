import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  ShoppingBag, X, Plus, Minus, Trash2, ArrowRight, ShieldCheck, 
  CheckCircle2, Sparkles, CreditCard, AlertCircle, RefreshCw, Truck, Tag, Coins,
  Calendar, Clock, MapPin, ExternalLink
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { 
  createCheckoutOrderServer,
  verifyAndConfirmPayment, 
  loadRazorpaySDK
} from '../../services/paymentService';
import AuthModal from '../common/AuthModal';
import { fetchSavedAddresses, savePatientAddress, fetchFamilyMembers } from '../../services/savedProfilesService';
import { applyAddressToCheckoutForm, applyFamilyMemberToCheckoutForm } from '../../utils/savedProfilesHelpers';
import { checkPincodeServiceability, fetchSlotAvailability } from '../../services/serviceabilityService';
import { computeSlotAvailability, formatSlotOptionLabel } from '../../utils/serviceabilityHelpers';

export default function CartDrawer() {
  const { 
    cartItems, 
    isCartOpen, 
    closeCart, 
    removeFromCart, 
    updateQuantity, 
    clearCart, 
    subtotal, 
    originalSubtotal, 
    totalSavings, 
    itemCount,
    appliedPromo,
    promoDiscount,
    promoLoading,
    promoError,
    availablePromos,
    applyPromoCode,
    removePromoCode,
    walletBalance,
    walletSettings,
    coinsRequested,
    coinDiscount,
    coinsError,
    isCoinsApplied,
    applyCoins,
    removeCoins,
    finalPayable 
  } = useCart();

  const { user, session, isLoggedIn } = useAuth();
  const navigate = useNavigate();

  const [promoInput, setPromoInput] = useState('');
  const [checkoutStep, setCheckoutStep] = useState('cart'); // 'cart' | 'checkout' | 'success'
  const [paymentMethodChoice, setPaymentMethodChoice] = useState('cod'); // 'cod' | 'online'
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  
  // Dynamic Date Options for Sample Collection (Next 4 days)
  const collectionDateOptions = useMemo(() => {
    const list = [];
    const now = new Date();
    for (let i = 0; i < 4; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);
      const isoDate = d.toISOString().split('T')[0];
      const dayName = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' });
      const formattedDate = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      list.push({
        iso: isoDate,
        label: `${dayName} (${formattedDate})`
      });
    }
    return list;
  }, []);

  const collectionSlotOptions = useMemo(() => [
    '06:30 AM - 07:30 AM (Early Fasting)',
    '07:30 AM - 08:30 AM (Fasting Preferred)',
    '08:30 AM - 09:30 AM',
    '09:30 AM - 10:30 AM',
    '10:30 AM - 12:00 PM',
    '12:00 PM - 02:00 PM',
    '04:00 PM - 06:00 PM (Evening Collection)'
  ], []);

  // Checkout Form State
  const [patientData, setPatientData] = useState({
    name: '',
    phone: '',
    email: '',
    flatBuilding: '',
    streetArea: '',
    landmark: '',
    pincode: '',
    scheduledDate: '',
    scheduledSlot: '07:30 AM - 08:30 AM (Fasting Preferred)'
  });

  // Set default scheduledDate to tomorrow (or today if morning)
  useEffect(() => {
    if (collectionDateOptions.length > 0 && !patientData.scheduledDate) {
      // If current hour < 17 (before 5pm), allow today as default; otherwise tomorrow
      const nowHour = new Date().getHours();
      const defaultDate = nowHour < 17 ? collectionDateOptions[0].iso : collectionDateOptions[1].iso;
      setPatientData(prev => ({ ...prev, scheduledDate: defaultDate }));
    }
  }, [collectionDateOptions]);

  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [savedMembers, setSavedMembers] = useState([]);
  const [pincodeStatus, setPincodeStatus] = useState(null);
  const [slotAvailabilityMap, setSlotAvailabilityMap] = useState({ max_bookings_per_slot: 12, booked_counts: {} });

  useEffect(() => {
    const cleanPin = String(patientData.pincode || '').trim();
    if (cleanPin.length !== 6) {
      setPincodeStatus(null);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const res = await checkPincodeServiceability(cleanPin);
      if (active) setPincodeStatus(res);
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [patientData.pincode]);

  useEffect(() => {
    if (checkoutStep !== 'checkout' || !patientData.scheduledDate) return;
    let active = true;
    fetchSlotAvailability(patientData.scheduledDate).then((res) => {
      if (active && res) setSlotAvailabilityMap(res);
    });
    return () => { active = false; };
  }, [checkoutStep, patientData.scheduledDate]);

  const computedSlots = useMemo(
    () => computeSlotAvailability(
      collectionSlotOptions,
      slotAvailabilityMap?.booked_counts || {},
      slotAvailabilityMap?.max_bookings_per_slot || 12
    ),
    [collectionSlotOptions, slotAvailabilityMap]
  );

  useEffect(() => {
    const uid = session?.user?.id || user?.id;
    if (!uid || checkoutStep !== 'checkout') return;
    let active = true;
    Promise.all([
      fetchSavedAddresses(uid).catch(() => ({ addresses: [] })),
      fetchFamilyMembers(uid).catch(() => ({ members: [] }))
    ]).then(([addrRes, memRes]) => {
      if (!active) return;
      const addrs = addrRes?.addresses || [];
      const mems = memRes?.members || [];
      setSavedAddresses(addrs);
      setSavedMembers(mems);

      const mostRecentAddr = [...addrs].sort(
        (a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime()
      )[0] || addrs.find((a) => a.is_default) || addrs[0];
      if (mostRecentAddr) {
        setPatientData((prev) => (!prev.flatBuilding ? applyAddressToCheckoutForm(prev, mostRecentAddr) : prev));
      }
    });
    return () => { active = false; };
  }, [checkoutStep, session?.user?.id, user?.id]);

  const handleProceedToCheckout = () => {
    if (session?.user || (isLoggedIn && user)) {
      setCheckoutStep('checkout');
    } else {
      setIsAuthModalOpen(true);
    }
  };

  const handleAuthModalSuccess = () => {
    setIsAuthModalOpen(false);
    setCheckoutStep('checkout');
  };

  // Sync patient name/phone from auth when logged in, and clear on logout / guest state
  useEffect(() => {
    if (user || session?.user) {
      setPatientData((prev) => ({
        ...prev,
        name: prev.name || user?.name || '',
        phone: prev.phone || user?.phone || '',
        email: prev.email || user?.email || ''
      }));
    } else {
      setSavedAddresses([]);
      setSavedMembers([]);
      setCheckoutStep('cart');
      setPatientData((prev) => ({
        ...prev,
        name: '',
        phone: '',
        email: '',
        flatBuilding: '',
        streetArea: '',
        landmark: '',
        pincode: ''
      }));
    }
  }, [user, session?.user]);

  if (!isCartOpen) return null;

  const handleApplyPromo = async (e) => {
    if (e) e.preventDefault();
    if (!promoInput.trim()) return;

    const res = await applyPromoCode(promoInput.trim());
    if (res.success) {
      setPromoInput('');
    }
  };

  const handleApplyAvailableOffer = async (code) => {
    setPromoInput(code);
    await applyPromoCode(code);
    setPromoInput('');
  };

  const handleCheckoutOrder = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage(null);

    if (cartItems.length === 0) {
      setErrorMessage('Your basket is empty.');
      return;
    }

    if (!patientData.name.trim()) {
      setErrorMessage('Please enter the patient full name.');
      return;
    }

    if (!patientData.phone.trim()) {
      setErrorMessage('Please enter a valid phone number.');
      return;
    }

    if (!patientData.flatBuilding.trim() && !patientData.streetArea.trim()) {
      setErrorMessage('Please enter your house/flat number or area address.');
      return;
    }

    if (!patientData.pincode.trim()) {
      setErrorMessage('Please enter your 6-digit Bengaluru pincode.');
      return;
    }

    if (pincodeStatus && pincodeStatus.serviceable === false) {
      setErrorMessage(pincodeStatus.reason || 'Home collection is not available for this pincode.');
      return;
    }

    const chosenSlotInfo = computedSlots.find((s) => s.slot === patientData.scheduledSlot);
    if (chosenSlotInfo?.isFull) {
      setErrorMessage('Selected collection slot is full. Please choose another available time slot.');
      return;
    }

    const fullDeliveryAddress = [
      patientData.flatBuilding?.trim(),
      patientData.streetArea?.trim(),
      patientData.landmark?.trim() ? `Landmark: ${patientData.landmark.trim()}` : null,
      patientData.pincode?.trim() ? `Pincode: ${patientData.pincode.trim()}` : null,
      'Bengaluru, Karnataka'
    ].filter(Boolean).join(', ');

    setIsProcessingPayment(true);

    import('../../utils/analytics.js').then(({ logAnalyticsEvent }) => {
      logAnalyticsEvent('CHECKOUT_STARTED', {
        metadata: { item_count: cartItems.length, subtotal: subtotal, finalPayable: finalPayable, promoCode: appliedPromo?.code || null }
      });
    }).catch(() => {});

    const coinsToUse = isCoinsApplied ? coinsRequested : 0;

    try {
      const checkoutRes = await createCheckoutOrderServer({
        session,
        paymentMethod: paymentMethodChoice === 'cod' ? 'COD' : 'ONLINE',
        customerName: patientData.name,
        customerPhone: patientData.phone,
        customerEmail: patientData.email,
        deliveryAddress: fullDeliveryAddress,
        landmark: patientData.landmark?.trim() || null,
        pincode: patientData.pincode?.trim() || null,
        scheduledDate: patientData.scheduledDate || null,
        scheduledSlot: patientData.scheduledSlot || null,
        items: cartItems,
        promoCode: appliedPromo?.code || null,
        coinsToUse
      });

      if (!checkoutRes.success || !checkoutRes.order) {
        setErrorMessage(checkoutRes.error || 'Could not create your order.');
        setIsProcessingPayment(false);
        return;
      }

      // Auto-save newly entered checkout address for logged-in user so it appears under My Addresses & next checkout
      const activeUid = session?.user?.id || user?.id;
      const enteredFlat = patientData.flatBuilding?.trim();
      const enteredStreet = patientData.streetArea?.trim();
      const enteredPin = patientData.pincode?.trim();
      if (activeUid && enteredFlat && enteredStreet && enteredPin) {
        const alreadySaved = savedAddresses.some(
          (a) =>
            String(a.flat_building || '').trim().toLowerCase() === enteredFlat.toLowerCase() &&
            String(a.pincode || '').trim() === enteredPin
        );
        if (!alreadySaved) {
          savePatientAddress(activeUid, {
            label: savedAddresses.length === 0 ? 'Home' : 'Other',
            flat_building: enteredFlat,
            street_area: enteredStreet,
            landmark: patientData.landmark?.trim() || '',
            pincode: enteredPin,
            city: pincodeStatus?.city || 'Bengaluru',
            is_default: savedAddresses.length === 0
          }).catch(() => {});
        }
      }

      const orderRes = checkoutRes.order;
      if (paymentMethodChoice === 'cod') {
        setConfirmedOrder(orderRes);
        clearCart();
        setIsProcessingPayment(false);
        setCheckoutStep('success');
        return;
      }

      if (!checkoutRes.key_id || !orderRes.razorpay_order_id?.startsWith('order_')) {
        setErrorMessage('Secure Razorpay order details are missing. Please contact support.');
        setIsProcessingPayment(false);
        return;
      }

      const sdkLoaded = await loadRazorpaySDK();
      if (!sdkLoaded) {
        setErrorMessage('Could not load Razorpay SDK. Please check your internet connection.');
        setIsProcessingPayment(false);
        return;
      }

      let isPaymentHandled = false;

      const options = {
        key: checkoutRes.key_id,
        amount: Math.round(orderRes.total_amount * 100),
        currency: orderRes.currency || 'INR',
        name: 'Health Express',
        description: `Order ${orderRes.order_code} (${orderRes.items.length} items)`,
        image: '/logo.png',
        order_id: orderRes.razorpay_order_id,
        handler: async function (response) {
          isPaymentHandled = true;
          setErrorMessage(null);

          const verifyRes = await verifyAndConfirmPayment({
            session,
            orderId: orderRes.order_id,
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature
          });

          if (verifyRes.success) {
            setErrorMessage(null);
            setConfirmedOrder({
              ...orderRes,
              payment_status: 'PAID',
              order_status: 'CONFIRMED',
              payment_method: 'ONLINE',
              razorpay_payment_id: response.razorpay_payment_id,
              payment_mode: 'LIVE'
            });
            clearCart();
            setCheckoutStep('success');

            import('../../utils/analytics.js').then(({ logAnalyticsEvent }) => {
              logAnalyticsEvent('PAYMENT_SUCCESS', {
                metadata: { order_code: orderRes.order_code, total_amount: orderRes.total_amount, payment_mode: 'LIVE' }
              });
              logAnalyticsEvent('ORDER_CREATED', {
                metadata: { order_code: orderRes.order_code, total_amount: orderRes.total_amount }
              });
            }).catch(() => {});
          } else {
            setErrorMessage(verifyRes.error || 'Payment verification failed on server. Contact support if money was deducted.');
          }
          setIsProcessingPayment(false);
        },
        prefill: {
          name: patientData.name,
          email: patientData.email || '',
          contact: patientData.phone
        },
        theme: { color: '#7e22ce' },
        modal: {
          ondismiss: function () {
            setIsProcessingPayment(false);
            if (!isPaymentHandled) {
              setErrorMessage('Payment process was cancelled by user. No money was charged.');
            }
          }
        }
      };

      const razorpayInstance = new window.Razorpay(options);
      razorpayInstance.on('payment.failed', function (resp) {
        isPaymentHandled = true;
        setErrorMessage(`Payment Failed: ${resp.error.description || 'Transaction declined.'}`);
        setIsProcessingPayment(false);
      });
      razorpayInstance.open();

    } catch (err) {
      console.error('Checkout error:', err);
      setErrorMessage(`Checkout error: ${err.message || 'An unexpected error occurred.'}`);
      setIsProcessingPayment(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[99999] overflow-hidden pointer-events-auto">
        <div 
          onClick={closeCart}
          className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-300" 
        />

        <div className="fixed inset-y-0 right-0 max-w-full flex pl-0 sm:pl-10">
          <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col justify-between border-l border-purple-100">
            
            {/* Header Bar */}
            <div className="py-3.5 px-5 bg-gradient-to-r from-purple-900 to-slate-900 text-white flex items-center justify-between shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-purple-700/80 border border-purple-500/50 flex items-center justify-center text-white relative">
                  <ShoppingBag className="w-4 h-4" />
                  {itemCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center justify-center border-2 border-slate-900">
                      {itemCount}
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white leading-tight">Your Health Basket</h3>
                  <p className="text-[11px] text-purple-200 font-medium">
                    {itemCount === 0 ? 'Basket is empty' : `${itemCount} service${itemCount > 1 ? 's' : ''} selected`}
                  </p>
                </div>
              </div>

              <button
                onClick={closeCart}
                className="w-8 h-8 rounded-full bg-slate-800/80 hover:bg-purple-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              
              {errorMessage && (
                <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-2xl flex items-start gap-2 text-rose-900 text-xs font-semibold animate-in fade-in duration-200">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="flex-1">{errorMessage}</div>
                  <button onClick={() => setErrorMessage(null)} className="text-rose-400 hover:text-rose-700">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {checkoutStep === 'success' ? (
                /* ORDER SUCCESS RECEIPT SCREEN */
                <div className="bg-white border border-emerald-200 rounded-3xl p-6 text-center space-y-4 my-auto shadow-xl text-left">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  
                  <div className="text-center space-y-1">
                    <h4 className="text-xl font-extrabold text-slate-900">
                      {confirmedOrder?.payment_method === 'COD' ? 'Order Confirmed (Cash on Delivery)' : 'Payment & Order Confirmed!'}
                    </h4>
                    <p className="text-xs text-slate-500 font-medium">
                      Order Code: <strong className="text-purple-900 font-black">{confirmedOrder?.order_code || 'HEX-ORD-CONFIRMED'}</strong>
                    </p>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs space-y-2.5">
                    <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                      <span className="text-slate-500 font-semibold">Payment Method:</span>
                      <span className="font-extrabold text-purple-950 uppercase">
                        {confirmedOrder?.payment_method === 'COD' ? 'Cash on Delivery (COD)' : 'Online Payment (Razorpay)'}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 font-semibold">Payment Status:</span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        confirmedOrder?.payment_status === 'PAID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {confirmedOrder?.payment_status === 'PAID' ? 'PAID & CONFIRMED' : 'PENDING (PAY ON COLLECTION)'}
                      </span>
                    </div>

                    {(confirmedOrder?.scheduled_date || patientData.scheduledDate) && (
                      <div className="flex justify-between text-purple-950 font-bold">
                        <span className="text-slate-500 font-semibold">Sample Slot:</span>
                        <span>
                          {confirmedOrder?.scheduled_date || patientData.scheduledDate} • {confirmedOrder?.scheduled_slot || patientData.scheduledSlot}
                        </span>
                      </div>
                    )}

                    {(confirmedOrder?.delivery_address) && (
                      <div className="flex flex-col gap-0.5 text-slate-700">
                        <span className="text-slate-500 font-semibold text-[11px]">Collection Address:</span>
                        <span className="font-medium text-slate-800 text-[11px] leading-tight">
                          {confirmedOrder.delivery_address}
                        </span>
                      </div>
                    )}

                    {confirmedOrder?.promo_code && (
                      <div className="flex justify-between text-emerald-700 font-bold">
                        <span>Promo Code Applied:</span>
                        <span>{confirmedOrder.promo_code} (-₹{confirmedOrder.promo_discount})</span>
                      </div>
                    )}

                    {confirmedOrder?.coins_used > 0 && (
                      <div className="flex justify-between text-amber-700 font-bold">
                        <span>Health Coins Used:</span>
                        <span>🪙 {confirmedOrder.coins_used} (-₹{confirmedOrder.coin_discount})</span>
                      </div>
                    )}

                    <div className="flex justify-between text-slate-700 font-semibold">
                      <span>Customer Name:</span>
                      <span className="font-bold">{confirmedOrder?.customer_name || patientData.name}</span>
                    </div>

                    <div className="flex justify-between text-slate-700 font-semibold">
                      <span>Phone:</span>
                      <span className="font-bold">{confirmedOrder?.customer_phone || patientData.phone}</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      onClick={() => {
                        const code = confirmedOrder?.order_code;
                        closeCart();
                        setCheckoutStep('cart');
                        if (code) {
                          navigate(`/track/${code}`);
                        } else {
                          navigate('/track');
                        }
                      }}
                      className="w-full py-3.5 bg-gradient-to-r from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 text-white font-black text-xs rounded-2xl shadow-lg shadow-purple-900/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Track Order & Phlebotomist Status</span>
                      <ExternalLink className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() => {
                        setCheckoutStep('cart');
                        closeCart();
                      }}
                      className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                    >
                      Done & Return to Site
                    </button>
                  </div>
                </div>
              ) : checkoutStep === 'checkout' ? (
                /* Checkout Form Step */
                <form onSubmit={handleCheckoutOrder} className="space-y-5 text-left">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <span className="text-xs font-extrabold text-purple-900 uppercase tracking-wider">
                      STEP 2 OF 2 • PATIENT & PAYMENT DETAILS
                    </span>
                    <button 
                      type="button"
                      onClick={() => setCheckoutStep('cart')}
                      className="text-xs text-purple-700 font-bold hover:underline"
                    >
                      ← Back to Basket
                    </button>
                  </div>

                  {savedMembers.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-bold text-purple-900">Quick Select Family Member:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {savedMembers.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setPatientData((prev) => applyFamilyMemberToCheckoutForm(prev, m))}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                              patientData.name === m.full_name
                                ? 'bg-purple-700 text-white border-purple-800'
                                : 'bg-white text-purple-900 border-purple-200 hover:border-purple-400'
                            }`}
                          >
                            {m.full_name} ({m.relation})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Patient Full Name *</label>
                    <input
                      type="text"
                      required
                      value={patientData.name}
                      onChange={(e) => setPatientData({ ...patientData, name: e.target.value })}
                      placeholder="e.g., Rajesh Sharma"
                      className="w-full px-4 py-3 rounded-xl border border-purple-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Phone / WhatsApp Number *</label>
                    <input
                      type="tel"
                      required
                      value={patientData.phone}
                      onChange={(e) => setPatientData({ ...patientData, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full px-4 py-3 rounded-xl border border-purple-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Email Address (Optional)</label>
                    <input
                      type="email"
                      value={patientData.email}
                      onChange={(e) => setPatientData({ ...patientData, email: e.target.value })}
                      placeholder="rajesh@example.com"
                      className="w-full px-4 py-3 rounded-xl border border-purple-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white"
                    />
                  </div>

                  {/* SAMPLE COLLECTION APPOINTMENT (DATE & SLOT) */}
                  <div className="space-y-3 p-3.5 bg-purple-50/70 border border-purple-200/80 rounded-2xl">
                    <div className="flex items-center gap-2 text-purple-950 font-bold text-xs">
                      <Calendar className="w-4 h-4 text-purple-700" />
                      <span>Select Preferred Sample Collection Slot *</span>
                    </div>

                    {/* Date Selector Pills */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {collectionDateOptions.map((opt) => (
                        <button
                          key={opt.iso}
                          type="button"
                          onClick={() => setPatientData({ ...patientData, scheduledDate: opt.iso })}
                          className={`py-2 px-2.5 rounded-xl text-center border text-[11px] font-bold transition-all cursor-pointer ${
                            patientData.scheduledDate === opt.iso
                              ? 'bg-purple-700 text-white border-purple-800 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-purple-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {/* Slot Picker Dropdown */}
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 mb-1">
                        <Clock className="w-3.5 h-3.5 text-purple-600" />
                        <span>Available Morning & Day Time Slots:</span>
                      </div>
                      <select
                        value={patientData.scheduledSlot}
                        onChange={(e) => setPatientData({ ...patientData, scheduledSlot: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl border border-purple-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white text-slate-800"
                      >
                        {computedSlots.map((slotInfo) => (
                          <option key={slotInfo.slot} value={slotInfo.slot} disabled={slotInfo.isFull}>
                            {formatSlotOptionLabel(slotInfo)}
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-purple-900/80 font-medium mt-1">
                        * Phlebotomist arrives at your doorstep equipped with sterile vacutainers.
                      </p>
                    </div>
                  </div>

                  {/* STRUCTURED COLLECTION ADDRESS */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <MapPin className="w-4 h-4 text-purple-700" />
                      <span>Home Collection Address (Bengaluru) *</span>
                    </div>

                    {savedAddresses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {savedAddresses.map((addr) => (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => setPatientData((prev) => applyAddressToCheckoutForm(prev, addr))}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                              patientData.flatBuilding === addr.flat_building && patientData.pincode === addr.pincode
                                ? 'bg-purple-700 text-white border-purple-800'
                                : 'bg-white text-purple-900 border-purple-200 hover:border-purple-400'
                            }`}
                          >
                            {addr.label}: {addr.pincode}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setPatientData((prev) => ({
                              ...prev,
                              flatBuilding: '',
                              streetArea: '',
                              landmark: '',
                              pincode: ''
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border border-dashed border-purple-300 bg-purple-50 text-purple-800 hover:bg-purple-100 transition-colors cursor-pointer"
                        >
                          + Enter New Address
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Flat / House / Building *</label>
                        <input
                          type="text"
                          required
                          value={patientData.flatBuilding}
                          onChange={(e) => setPatientData({ ...patientData, flatBuilding: e.target.value })}
                          placeholder="Flat 304, Green Heights"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Street / Area / Locality *</label>
                        <input
                          type="text"
                          required
                          value={patientData.streetArea}
                          onChange={(e) => setPatientData({ ...patientData, streetArea: e.target.value })}
                          placeholder="12th Main, Indiranagar"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Landmark (Optional)</label>
                        <input
                          type="text"
                          value={patientData.landmark}
                          onChange={(e) => setPatientData({ ...patientData, landmark: e.target.value })}
                          placeholder="Near Apollo Pharmacy"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pincode *</label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={patientData.pincode}
                          onChange={(e) => setPatientData({ ...patientData, pincode: e.target.value })}
                          placeholder="560038"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-purple-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white"
                        />
                        {pincodeStatus && (
                          <p className={`text-[10px] font-bold mt-1 ${
                            pincodeStatus.serviceable ? 'text-emerald-700' : 'text-rose-600'
                          }`}>
                            {pincodeStatus.serviceable
                              ? `✓ Serviceable: ${pincodeStatus.area_name || pincodeStatus.city || 'Bengaluru'}`
                              : pincodeStatus.reason}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* CHOOSE PAYMENT METHOD */}
                  <div className="space-y-1.5 pt-1">
                    <label className="block text-xs font-bold text-slate-800">Choose Payment Method *</label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div
                        onClick={() => setPaymentMethodChoice('cod')}
                        className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 ${
                          paymentMethodChoice === 'cod'
                            ? 'bg-purple-50/90 border-purple-600 ring-2 ring-purple-600/30 text-purple-950 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-purple-200 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold flex items-center gap-1.5">
                            <Truck className="w-4 h-4 text-purple-700" />
                            <span>Cash on Delivery</span>
                          </span>
                          <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${paymentMethodChoice === 'cod' ? 'border-purple-700 bg-purple-700' : 'border-slate-300'}`}>
                            {paymentMethodChoice === 'cod' && <span className="w-1.5 h-1.5 rounded-full bg-white"></span>}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium leading-tight">Pay Cash / UPI to Phlebotomist at collection</p>
                      </div>

                      <div
                        onClick={() => setPaymentMethodChoice('online')}
                        className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex flex-col justify-between gap-1.5 ${
                          paymentMethodChoice === 'online'
                            ? 'bg-purple-50/90 border-purple-600 ring-2 ring-purple-600/30 text-purple-950 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-purple-200 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold flex items-center gap-1.5">
                            <CreditCard className="w-4 h-4 text-purple-700" />
                            <span>Pay Online</span>
                          </span>
                          <span className={`w-4 h-4 rounded-full border flex items-center justify-center ${paymentMethodChoice === 'online' ? 'border-purple-700 bg-purple-700' : 'border-slate-300'}`}>
                            {paymentMethodChoice === 'online' && <span className="w-1.5 h-1.5 rounded-full bg-white"></span>}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium leading-tight">Instant UPI, Cards & NetBanking (Razorpay)</p>
                      </div>
                    </div>
                  </div>

                  {/* Summary Mini Box */}
                  <div className="bg-purple-50/80 p-4 rounded-2xl border border-purple-100 text-xs space-y-2">
                    <div className="flex justify-between font-bold text-slate-700">
                      <span>Selected Services ({itemCount})</span>
                      <span>₹{subtotal}</span>
                    </div>

                    {appliedPromo && promoDiscount > 0 && (
                      <div className="flex justify-between text-purple-900 font-extrabold">
                        <span>Promo Code ({appliedPromo.code})</span>
                        <span>-₹{typeof promoDiscount === 'number' ? promoDiscount : (promoDiscount?.discountAmount || 0)}</span>
                      </div>
                    )}

                    {isCoinsApplied && coinDiscount > 0 && (
                      <div className="flex justify-between text-amber-800 font-extrabold">
                        <span>Health Coins ({coinsRequested} Coins)</span>
                        <span>-₹{coinDiscount}</span>
                      </div>
                    )}

                    {totalSavings > 0 && (
                      <div className="flex justify-between text-emerald-700 font-bold text-[11px]">
                        <span>Catalog Savings</span>
                        <span>-₹{totalSavings}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-slate-600 text-[11px]">
                      <span>Home Sample Collection</span>
                      <span className="font-bold text-emerald-600">FREE</span>
                    </div>

                    <div className="pt-2 border-t border-purple-200 flex justify-between items-baseline font-black text-slate-900 text-sm">
                      <span>Final Payable Amount</span>
                      <span className="text-purple-950 text-base">₹{finalPayable}</span>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200/80 text-[11px] text-amber-950 leading-relaxed flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold">Before confirming:</span> Please verify fasting, prescription, medicine/supplement, pregnancy, and implant/contrast requirements.{' '}
                        <Link
                          to="/important-information-before-booking"
                          onClick={closeCart}
                          className="font-bold text-purple-800 underline hover:text-purple-950"
                        >
                          Read Important Information Before Booking →
                        </Link>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isProcessingPayment}
                      className="w-full py-4 rounded-2xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-purple-900/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isProcessingPayment ? (
                        <span className="flex items-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          Processing Order...
                        </span>
                      ) : paymentMethodChoice === 'cod' ? (
                        <span className="flex items-center gap-2">
                          <Truck className="w-4 h-4" />
                          <span>Place Cash on Delivery Order (₹{finalPayable})</span>
                        </span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <CreditCard className="w-4 h-4" />
                          <span>Pay Online via Razorpay (₹{finalPayable})</span>
                        </span>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                /* Cart Items List */
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                    <span>SELECTED SERVICES ({cartItems.length})</span>
                    <button 
                      onClick={clearCart} 
                      className="text-rose-600 hover:underline flex items-center gap-1 text-[11px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Basket</span>
                    </button>
                  </div>

                  {/* Cart Items Cards */}
                  <div className="space-y-2">
                    {cartItems.map((item) => (
                      <div 
                        key={item.id}
                        className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-2xs hover:border-purple-200 transition-all space-y-2 text-left"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div>
                            <span className="text-[10px] font-black uppercase text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-100">
                              {item.category}
                            </span>
                            <h4 className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 leading-snug">{item.name}</h4>
                            {item.provider_name && (
                              <p className="text-[11px] font-medium text-purple-700 mt-0.5">
                                Partner: {item.provider_name}
                              </p>
                            )}
                          </div>
                          <button
                            onClick={() => removeFromCart(item.id)}
                            className="text-slate-400 hover:text-rose-600 p-1 transition-colors shrink-0"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-slate-900">₹{item.price * item.quantity}</span>
                            {item.originalPrice > item.price && (
                              <span className="text-[11px] text-slate-400 line-through">₹{item.originalPrice * item.quantity}</span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                            <button
                              onClick={() => updateQuantity(item.id, -1)}
                              className="w-5 h-5 rounded bg-white text-slate-700 font-bold flex items-center justify-center hover:bg-purple-100 transition-colors"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-xs font-black px-1">{item.quantity}</span>
                            <button
                              onClick={() => updateQuantity(item.id, 1)}
                              className="w-5 h-5 rounded bg-white text-slate-700 font-bold flex items-center justify-center hover:bg-purple-100 transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 🪙 HEALTH EXPRESS COINS SECTION */}
                  {walletSettings?.redemption_enabled !== false && (
                    <div className="bg-amber-50/60 rounded-2xl p-3 border border-amber-200/80 space-y-2 text-left">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5 uppercase tracking-wider">
                          <Coins className="w-4 h-4 text-amber-600" />
                          <span>Health Express Coins</span>
                        </span>
                        {isCoinsApplied && (
                          <span className="text-[10px] font-black text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-full border border-amber-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-amber-700" />
                            <span>APPLIED</span>
                          </span>
                        )}
                      </div>

                      {isCoinsApplied ? (
                        <div className="bg-white p-2.5 rounded-xl border border-amber-200 shadow-2xs flex items-center justify-between gap-2.5">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-black text-xs text-amber-950 uppercase tracking-wide">
                                🪙 {coinsRequested} Coins Used
                              </span>
                              <span className="text-[10px] font-extrabold bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded-full">
                                -₹{coinDiscount} OFF
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-500 font-medium">Health Coins discount deducted from basket total.</p>
                          </div>
                          <button
                            onClick={removeCoins}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 text-xs font-extrabold transition-colors shrink-0"
                          >
                            Remove
                          </button>
                        </div>
                      ) : !user ? (
                        <div className="bg-white p-2.5 rounded-xl border border-amber-100/90 shadow-2xs flex items-center justify-between gap-2">
                          <div className="space-y-0.5">
                            <p className="text-xs font-bold text-slate-900">
                              Sign in to use Health Coins
                            </p>
                            <p className="text-[10px] text-slate-500 font-medium">
                              Earn and redeem Health Coins on every test booking.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-white p-2.5 rounded-xl border border-amber-100/90 shadow-2xs flex items-center justify-between gap-2.5">
                          <div className="space-y-0.5">
                            <p className="text-xs font-bold text-slate-900 flex items-center gap-1">
                              <span>You have</span>
                              <strong className="text-amber-700 font-extrabold">{walletBalance.toLocaleString()} Coins</strong>
                              <span className="text-slate-400 font-normal text-[10px]">
                                (≈ ₹{Math.floor(walletBalance / (walletSettings?.coins_per_rupee || 10))})
                              </span>
                            </p>
                            <p className="text-[10px] text-slate-500 font-medium">
                              Max usable: {walletSettings?.maximum_coins_per_order || 500} Coins (₹{Math.floor((walletSettings?.maximum_coins_per_order || 500) / (walletSettings?.coins_per_rupee || 10))})
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => applyCoins()}
                            disabled={walletBalance < (walletSettings?.minimum_coins_to_redeem || 100)}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-slate-950 font-black text-xs transition-colors shrink-0 shadow-xs cursor-pointer"
                          >
                            Use Coins
                          </button>
                        </div>
                      )}

                      {coinsError && (
                        <div className="text-rose-600 text-[11px] font-semibold flex items-center gap-1 pt-0.5 animate-in fade-in">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{coinsError}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 🏷️ PROMO CODE / OFFERS SECTION */}
                  <div className="bg-purple-50/60 rounded-2xl p-3 border border-purple-100/90 space-y-2 text-left">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-purple-950 flex items-center gap-1.5 uppercase tracking-wider">
                        <Tag className="w-4 h-4 text-purple-700" />
                        <span>Have a Promo Code?</span>
                      </span>
                      {appliedPromo && (
                        <span className="text-[10px] font-black text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                          <span>APPLIED</span>
                        </span>
                      )}
                    </div>

                    {appliedPromo ? (
                      <div className="bg-white p-2.5 rounded-xl border border-purple-200 shadow-2xs flex items-center justify-between gap-2.5">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-xs text-purple-950 uppercase tracking-wide">
                              ✓ {appliedPromo.code}
                            </span>
                            <span className="text-[10px] font-extrabold bg-purple-100 text-purple-900 px-1.5 py-0.5 rounded-full">
                              -₹{typeof promoDiscount === 'number' ? promoDiscount : (promoDiscount?.discountAmount || 0)} OFF
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 font-medium">Promo code successfully applied to basket.</p>
                        </div>
                        <button
                          onClick={removePromoCode}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 text-xs font-extrabold transition-colors shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleApplyPromo} className="flex gap-2">
                        <input
                          type="text"
                          value={promoInput}
                          onChange={(e) => {
                            setPromoInput(e.target.value.toUpperCase());
                          }}
                          placeholder="Enter promo code (e.g. HEALTH50)"
                          className="flex-1 px-3 py-2 rounded-xl border border-purple-200 text-xs font-extrabold uppercase focus:outline-none focus:ring-2 focus:ring-purple-600 bg-white placeholder:normal-case placeholder:font-medium"
                        />
                        <button
                          type="submit"
                          disabled={promoLoading || !promoInput.trim()}
                          className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition-colors flex items-center justify-center cursor-pointer shrink-0"
                        >
                          {promoLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'Apply'}
                        </button>
                      </form>
                    )}

                    {promoError && (
                      <div className="text-rose-600 text-[11px] font-semibold flex items-center gap-1 pt-0.5 animate-in fade-in">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{typeof promoError === 'string' ? promoError : (promoError?.message || String(promoError))}</span>
                      </div>
                    )}

                    {!appliedPromo && availablePromos && availablePromos.length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-purple-100/80">
                        <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Available Offers:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {availablePromos.map((offer) => (
                            <button
                              key={offer.id || offer.code}
                              onClick={() => handleApplyAvailableOffer(offer.code)}
                              className="text-left px-2.5 py-1 rounded-lg bg-white hover:bg-purple-100/70 border border-purple-200 text-purple-950 font-bold text-[10px] flex items-center justify-between gap-1.5 shadow-2xs transition-all cursor-pointer group"
                            >
                              <span className="flex items-center gap-1">
                                <Sparkles className="w-3 h-3 text-purple-700 shrink-0" />
                                <strong>{offer.code}</strong>
                                <span className="text-slate-500 font-medium">({offer.discount_type === 'flat' ? `₹${offer.discount_value} OFF` : `${offer.discount_value}% OFF`})</span>
                              </span>
                              <span className="text-[9px] text-purple-700 underline font-extrabold group-hover:text-purple-900">Apply</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                </div>
              )}

            </div>

            {/* Drawer Footer Summary */}
            {cartItems.length > 0 && checkoutStep === 'cart' && (
              <div className="p-4 bg-slate-50 border-t border-slate-200/80 space-y-3 text-left">
                
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600 font-semibold">
                    <span>Total MRP</span>
                    <span>₹{originalSubtotal}</span>
                  </div>
                  {totalSavings > 0 && (
                    <div className="flex justify-between text-emerald-700 font-extrabold">
                      <span>Catalog Discount Savings</span>
                      <span>-₹{totalSavings}</span>
                    </div>
                  )}
                  {appliedPromo && promoDiscount > 0 && (
                    <div className="flex justify-between text-purple-900 font-black">
                      <span>Promo Discount ({appliedPromo.code})</span>
                      <span>-₹{typeof promoDiscount === 'number' ? promoDiscount : (promoDiscount?.discountAmount || 0)}</span>
                    </div>
                  )}
                  {isCoinsApplied && coinDiscount > 0 && (
                    <div className="flex justify-between text-amber-800 font-extrabold">
                      <span>Health Coins Discount ({coinsRequested} Coins)</span>
                      <span>-₹{coinDiscount}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600 font-semibold">
                    <span>Home Sample Collection Fee</span>
                    <span className="text-emerald-700 font-bold uppercase">FREE</span>
                  </div>

                  <div className="pt-1.5 border-t border-slate-200 flex justify-between items-baseline">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900">Total Amount Payable</span>
                    <span className="text-xl sm:text-2xl font-black text-purple-900">₹{finalPayable}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <button
                    onClick={handleProceedToCheckout}
                    className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs sm:text-sm shadow-md shadow-purple-700/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Proceed to Checkout</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold text-slate-500 pt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-purple-700" />
                  <span>NABL Partner Lab Verification • Zero Setup Fees</span>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={handleAuthModalSuccess}
        title="Login to Continue"
        subtitle="Please login to continue with your healthcare booking."
      />
    </>
  );
}
