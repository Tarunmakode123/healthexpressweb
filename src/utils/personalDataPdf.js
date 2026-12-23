function escapeHtml(value) {
  return String(value ?? '—')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openPrintablePersonalSummary({ title = 'Personal Information Summary', rows = [], subtitle = '' }) {
  const win = window.open('', '_blank', 'width=840,height=900');
  if (!win) {
    alert('Please allow pop-ups in your browser to download the PDF summary.');
    return;
  }

  const exportedAt = new Date().toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const tableRows = rows
    .map(
      ([label, val]) => `
        <tr>
          <td class="label">${escapeHtml(label)}</td>
          <td class="val">${escapeHtml(val || 'Not provided')}</td>
        </tr>
      `
    )
    .join('');

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)} — Health Express</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 32px; background: #fff; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #581c87; padding-bottom: 16px; margin-bottom: 24px; }
          .brand { font-size: 20px; font-weight: 900; color: #581c87; letter-spacing: -0.02em; }
          .sub { font-size: 12px; color: #64748b; margin-top: 4px; }
          .meta { text-align: right; font-size: 11px; color: #64748b; }
          h1 { font-size: 18px; margin: 0 0 6px; color: #0f172a; }
          table { width: 100%; border-collapse: collapse; margin-top: 12px; }
          td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
          td.label { width: 38%; font-weight: 700; color: #475569; background: #f8fafc; }
          td.val { color: #0f172a; font-weight: 500; }
          .footer { margin-top: 28px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 12px; }
          @media print { body { padding: 16px; } }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="brand">HEALTH EXPRESS</div>
            <div class="sub">Patient Data Export • Confidential</div>
          </div>
          <div class="meta">Exported on<br /><strong>${escapeHtml(exportedAt)}</strong></div>
        </div>
        <h1>${escapeHtml(title)}</h1>
        ${subtitle ? `<div class="sub">${escapeHtml(subtitle)}</div>` : ''}
        <table>
          <tbody>${tableRows}</tbody>
        </table>
        <div class="footer">
          Generated from your Health Express Patient Portal. Use your browser's Print / Save as PDF option to keep a copy.
        </div>
        <script>
          window.onload = function() { setTimeout(function() { window.print(); }, 250); };
        </script>
      </body>
    </html>
  `);
  win.document.close();
}
