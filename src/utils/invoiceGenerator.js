export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseOrderItems(rawItems) {
  let list = rawItems;
  if (typeof rawItems === 'string') {
    try {
      list = JSON.parse(rawItems);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];

  return list.map((it) => {
    const qty = Math.max(1, Number(it?.quantity || 1));
    const unitPrice = Number(it?.discount_price ?? it?.unit_price ?? it?.price ?? 0);
    return {
      name: String(it?.name || it?.service_name || 'Healthcare Service'),
      code: it?.code ? String(it.code) : '',
      qty,
      unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
      lineTotal: Number.isFinite(unitPrice) ? unitPrice * qty : 0
    };
  });
}

export function normalizeInvoiceData(order = {}, payment = null) {
  const orderCode = String(
    order.order_code || (order.id ? `HEX-${String(order.id).slice(0, 8).toUpperCase()}` : 'HEX-ORDER')
  );
  const items = parseOrderItems(order.items);
  const computedSubtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const totalAmount = Number(order.total_amount ?? computedSubtotal ?? 0);
  const promoDiscount = Math.max(0, Number(order.promo_discount || 0));
  const walletDiscount = Math.max(0, Number(order.wallet_discount ?? order.coin_discount ?? order.coins_discount ?? 0));
  const subtotal = computedSubtotal > 0 ? computedSubtotal : totalAmount + promoDiscount + walletDiscount;

  const paymentRow = payment || (Array.isArray(order.payments) ? order.payments[0] : null) || {};
  const paymentStatus = String(order.payment_status || paymentRow.payment_status || 'PENDING').toUpperCase();
  const paymentMode = String(order.payment_mode || paymentRow.payment_mode || (paymentStatus === 'PAID' ? 'LIVE' : 'COD')).toUpperCase();
  const paymentMethod = String(paymentRow.payment_method || (paymentMode === 'COD' ? 'Cash / UPI on Visit' : 'Online (Razorpay)')).toUpperCase();

  return {
    invoiceNumber: `INV-${orderCode}`,
    orderCode,
    issuedAt: new Date(order.created_at || Date.now()).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }),
    customerName: String(order.customer_name || 'Valued Patient'),
    customerPhone: String(order.customer_phone || 'N/A'),
    customerEmail: order.customer_email ? String(order.customer_email) : '',
    deliveryAddress: order.delivery_address ? String(order.delivery_address) : '',
    scheduledDate: order.scheduled_date ? String(order.scheduled_date) : '',
    scheduledSlot: order.scheduled_slot ? String(order.scheduled_slot) : '',
    orderStatus: String(order.order_status || 'CONFIRMED').toUpperCase(),
    paymentStatus,
    paymentMode,
    paymentMethod,
    razorpayPaymentId: paymentRow.razorpay_payment_id ? String(paymentRow.razorpay_payment_id) : '',
    razorpayOrderId: paymentRow.razorpay_order_id ? String(paymentRow.razorpay_order_id) : '',
    promoCode: order.promo_code ? String(order.promo_code) : '',
    promoDiscount,
    walletDiscount,
    subtotal,
    totalAmount,
    items
  };
}

export function buildOrderInvoiceHtml(order, payment = null) {
  const inv = normalizeInvoiceData(order, payment);
  const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const itemRows = inv.items.length > 0
    ? inv.items.map((item, idx) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#475569;">${idx + 1}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">
          <div style="font-weight:700;color:#0f172a;">${escapeHtml(item.name)}</div>
          ${item.code ? `<div style="font-size:11px;color:#64748b;font-family:monospace;">Code: ${escapeHtml(item.code)}</div>` : ''}
        </td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:center;">${item.qty}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;">${fmt(item.unitPrice)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:#0f172a;">${fmt(item.lineTotal)}</td>
      </tr>
    `).join('')
    : `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#475569;">1</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">Diagnostic & Healthcare Booking (${escapeHtml(inv.orderCode)})</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:center;">1</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;">${fmt(inv.totalAmount)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:#0f172a;">${fmt(inv.totalAmount)}</td>
      </tr>
    `;

  const statusBadgeBg = inv.paymentStatus === 'PAID'
    ? '#dcfce7;color:#166534;'
    : inv.paymentStatus === 'REFUNDED'
      ? '#f3e8ff;color:#6b21a8;'
      : '#fef3c7;color:#92400e;';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(inv.invoiceNumber)} - Health Express</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #f8fafc; }
    .sheet { max-width: 780px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; box-shadow: 0 4px 24px rgba(15,23,42,0.06); }
    .no-print { text-align: right; max-width: 780px; margin: 0 auto 12px; }
    .print-btn { background: #6b21a8; color: #ffffff; border: none; padding: 10px 18px; border-radius: 10px; font-weight: 700; font-size: 13px; cursor: pointer; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; box-shadow: none; padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #f1f5f9;padding-bottom:18px;margin-bottom:20px;gap:16px;">
      <div>
        <div style="font-size:22px;font-weight:900;color:#3b0764;letter-spacing:-0.02em;">HEALTH EXPRESS</div>
        <div style="font-size:12px;color:#475569;margin-top:4px;line-height:1.5;">
          No 9 VMS Tower, Thambu Chetty Palya Main Rd,<br/>
          Opposite Amma's Pastry, Bengaluru, Karnataka – 560016<br/>
          Support: support@healthexpress.in
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#64748b;letter-spacing:0.08em;">Booking Receipt / Invoice</div>
        <div style="font-size:18px;font-weight:900;color:#0f172a;margin-top:2px;">${escapeHtml(inv.invoiceNumber)}</div>
        <div style="font-size:12px;color:#475569;margin-top:4px;">Order: <strong>${escapeHtml(inv.orderCode)}</strong></div>
        <div style="font-size:12px;color:#475569;">Date: <strong>${escapeHtml(inv.issuedAt)}</strong></div>
        <div style="display:inline-block;margin-top:8px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:800;${statusBadgeBg}">
          PAYMENT ${escapeHtml(inv.paymentStatus)}
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:22px;">
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;">
        <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#64748b;letter-spacing:0.06em;margin-bottom:6px;">Billed To / Patient</div>
        <div style="font-size:14px;font-weight:800;color:#0f172a;">${escapeHtml(inv.customerName)}</div>
        <div style="font-size:12px;color:#475569;margin-top:3px;">Phone: ${escapeHtml(inv.customerPhone)}</div>
        ${inv.customerEmail ? `<div style="font-size:12px;color:#475569;">Email: ${escapeHtml(inv.customerEmail)}</div>` : ''}
        ${inv.deliveryAddress ? `<div style="font-size:12px;color:#475569;margin-top:4px;">Address: ${escapeHtml(inv.deliveryAddress)}</div>` : ''}
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;">
        <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#64748b;letter-spacing:0.06em;margin-bottom:6px;">Booking & Payment Details</div>
        <div style="font-size:12px;color:#475569;">Order Status: <strong style="color:#0f172a;">${escapeHtml(inv.orderStatus)}</strong></div>
        <div style="font-size:12px;color:#475569;margin-top:3px;">Payment Mode: <strong style="color:#0f172a;">${escapeHtml(inv.paymentMode)} (${escapeHtml(inv.paymentMethod)})</strong></div>
        ${inv.scheduledDate ? `<div style="font-size:12px;color:#475569;margin-top:3px;">Collection Slot: <strong style="color:#0f172a;">${escapeHtml(inv.scheduledDate)} ${escapeHtml(inv.scheduledSlot)}</strong></div>` : ''}
        ${inv.razorpayPaymentId ? `<div style="font-size:11px;color:#475569;margin-top:4px;font-family:monospace;">Txn ID: ${escapeHtml(inv.razorpayPaymentId)}</div>` : ''}
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
      <thead>
        <tr style="background:#f3e8ff;color:#3b0764;text-align:left;">
          <th style="padding:10px 12px;font-size:11px;text-transform:uppercase;">#</th>
          <th style="padding:10px 12px;font-size:11px;text-transform:uppercase;">Service / Diagnostic Test</th>
          <th style="padding:10px 12px;font-size:11px;text-transform:uppercase;text-align:center;">Qty</th>
          <th style="padding:10px 12px;font-size:11px;text-transform:uppercase;text-align:right;">Unit Price</th>
          <th style="padding:10px 12px;font-size:11px;text-transform:uppercase;text-align:right;">Total</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
      </tbody>
    </table>

    <div style="display:flex;justify-content:flex-end;">
      <div style="width:280px;font-size:13px;">
        <div style="display:flex;justify-content:space-between;padding:5px 0;color:#475569;">
          <span>Subtotal</span>
          <span>${fmt(inv.subtotal)}</span>
        </div>
        ${inv.promoDiscount > 0 ? `
          <div style="display:flex;justify-content:space-between;padding:5px 0;color:#15803d;">
            <span>Promo ${inv.promoCode ? `(${escapeHtml(inv.promoCode)})` : ''}</span>
            <span>-${fmt(inv.promoDiscount)}</span>
          </div>` : ''}
        ${inv.walletDiscount > 0 ? `
          <div style="display:flex;justify-content:space-between;padding:5px 0;color:#b45309;">
            <span>Health Coins Redeemed</span>
            <span>-${fmt(inv.walletDiscount)}</span>
          </div>` : ''}
        <div style="display:flex;justify-content:space-between;padding:10px 0 0;margin-top:6px;border-top:2px solid #e2e8f0;font-size:16px;font-weight:900;color:#3b0764;">
          <span>${inv.paymentStatus === 'PAID' ? 'Amount Paid' : 'Total Payable'}</span>
          <span>${fmt(inv.totalAmount)}</span>
        </div>
      </div>
    </div>

    <div style="margin-top:28px;padding-top:14px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;text-align:center;">
      This is a computer-generated Health Express booking receipt and does not require a physical signature.
    </div>
  </div>
</body>
</html>`;
}

export function openPrintableOrderInvoice(order, payment = null) {
  const html = buildOrderInvoiceHtml(order, payment);
  const inv = normalizeInvoiceData(order, payment);

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { success: false, error: 'Browser environment required.' };
  }

  const popup = window.open('', '_blank', 'width=900,height=720');
  if (popup) {
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    setTimeout(() => {
      try {
        popup.print();
      } catch {
        // User can click Print / Save as PDF button inside window
      }
    }, 250);
    return { success: true, method: 'popup', invoiceNumber: inv.invoiceNumber };
  }

  // Fallback if popup blocked: trigger downloadable HTML receipt
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${inv.invoiceNumber}.html`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { success: true, method: 'download', invoiceNumber: inv.invoiceNumber };
}
