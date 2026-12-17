import type { BusinessProfile, ReconciledTransaction } from '../../../shared/types.ts';

function csvCell(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadLedgerCsv(
  profile: BusinessProfile,
  transactions: ReconciledTransaction[]
): void {
  const headers = [
    'TX_ID',
    'Date',
    'Counterparty_Masked',
    'Canonical_Name',
    'Item_Note',
    'Category',
    'Payment_Channel',
    'Proof_Tier',
    'Reconciliation_Status',
    'UPI_UTR',
    'Linked_Sources',
    'Amount_INR',
    'Confidence',
    'Human_Edits',
  ];

  const rows = transactions.map((tx) => [
    csvCell(tx.tx_id),
    csvCell(tx.date),
    csvCell(tx.counterparty_masked),
    csvCell(tx.canonical_latin_name),
    csvCell(tx.raw_item_note),
    csvCell(tx.category),
    csvCell(tx.payment_channel),
    csvCell(tx.proof_tier),
    csvCell(tx.reconciliation_status),
    csvCell(tx.upi_utr || ''),
    csvCell(tx.linked_source_ids.join(' + ')),
    csvCell(tx.amount_inr),
    csvCell(Math.round(tx.confidence * 100) + '%'),
    csvCell(tx.edit_history.length),
  ]);

  const csvContent =
    '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug =
    (profile.shop_name || 'pramaansetu')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'pramaansetu';
  a.href = url;
  a.download = `${slug}-verified-ledger.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printCleanDocument(
  title: string,
  subtitle: string,
  htmlBody: string
): void {
  const popup = window.open('', '_blank', 'width=900,height=720');
  if (!popup) {
    window.print();
    return;
  }

  popup.document.open();
  popup.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link
    href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&family=Noto+Sans+Kannada:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap"
    rel="stylesheet"
  />
  <style>
    body {
      font-family: 'Plus Jakarta Sans', 'Noto Sans Devanagari', 'Noto Sans Kannada', system-ui, -apple-system, 'Segoe UI', sans-serif;
      color: #0f172a;
      margin: 28px 36px;
      line-height: 1.5;
    }
    .header {
      border-bottom: 2px solid #0f3d3e;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .badge {
      display: inline-block;
      background: #0f3d3e;
      color: #fcd34d;
      font-size: 11px;
      font-weight: 800;
      padding: 3px 10px;
      border-radius: 999px;
      letter-spacing: 0.4px;
    }
    h1 { font-size: 20px; margin: 8px 0 4px; color: #0f3d3e; }
    .sub { font-size: 12px; color: #475569; margin: 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-weight: 700; color: #334155; }
    pre {
      white-space: pre-wrap;
      font-family: inherit;
      font-size: 13px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 16px;
    }
    ul { padding-left: 18px; font-size: 13px; }
    li { margin-bottom: 6px; }
    .footer {
      margin-top: 22px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="header">
    <span class="badge">PRAMAANSETU VERIFIED DOCUMENT</span>
    <h1>${escapeHtml(title)}</h1>
    <p class="sub">${escapeHtml(subtitle)}</p>
  </div>
  ${htmlBody}
  <div class="footer">
    Generated deterministically by PramaanSetu on ${new Date().toLocaleString()} · Zero LLM Math Hallucination
  </div>
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 200); };
  </script>
</body>
</html>`);
  popup.document.close();
}
