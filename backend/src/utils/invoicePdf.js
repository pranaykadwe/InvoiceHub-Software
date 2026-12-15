import PDFDocument from 'pdfkit';
import { showcase } from '../config/hosting.js';

const fmtMoney = (n) =>
  `Rs. ${Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const streamInvoicePdf = ({ invoice, company, res, download = false }) => {
  const doc = new PDFDocument({ size: 'A4', margin: 36 });
  const filename = `${invoice.invoiceNumber || 'Invoice'}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="${filename}"`
  );
  doc.pipe(res);

  const pageWidth = doc.page.width - 72;
  const left = 36;
  const right = left + pageWidth;

  // Seller Header
  const sellerName = company?.legalName || company?.tradeName || company?.name || 'Company';
  doc.font('Helvetica-Bold').fontSize(15).fillColor('#111827').text(sellerName, left, 36);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#8B1D24').text(showcase() ? 'SAMPLE INVOICE' : 'TAX INVOICE', right - 140, 36, {
    width: 140,
    align: 'right',
  });

  doc.font('Helvetica').fontSize(8.5).fillColor('#4b5563');
  const addressParts = [
    company?.address,
    company?.addressLine2,
    [company?.city, company?.stateName, company?.pincode].filter(Boolean).join(', '),
  ].filter(Boolean);
  let y = 55;
  for (const line of addressParts) {
    doc.text(line, left, y, { width: 340 });
    y += 11;
  }
  const metaLine = [
    company?.gstin ? `GSTIN: ${company.gstin}` : '',
    company?.phone ? `Ph: ${company.phone}` : '',
    company?.email ? company.email : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (metaLine) {
    doc.text(metaLine, left, y, { width: 370 });
    y += 12;
  }

  // Right-side Invoice Meta
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#111827');
  doc.text(`Invoice No: ${invoice.invoiceNumber}`, right - 180, 56, {
    width: 180,
    align: 'right',
  });
  doc.font('Helvetica').fontSize(8.5).fillColor('#374151');
  doc.text(`Date: ${fmtDate(invoice.invoiceDate)}`, right - 180, 70, {
    width: 180,
    align: 'right',
  });
  if (invoice.dueDate) {
    doc.text(`Due Date: ${fmtDate(invoice.dueDate)}`, right - 180, 82, {
      width: 180,
      align: 'right',
    });
  }
  doc.text(`Status: ${invoice.status}`, right - 180, 94, { width: 180, align: 'right' });

  y = Math.max(y + 8, 112);
  doc.moveTo(left, y).lineTo(right, y).strokeColor('#e5e7eb').stroke();
  y += 10;

  // Buyer & Dispatch Block
  const buyerStartY = y;
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#6b7280').text('BILL TO', left, y);
  y += 12;
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(invoice.shopName || '—', left, y, {
    width: 280,
  });
  y += 13;
  doc.font('Helvetica').fontSize(8.5).fillColor('#4b5563');
  if (invoice.shopAddress) {
    doc.text(invoice.shopAddress, left, y, { width: 280 });
    y += 12;
  }
  doc.text(
    `GSTIN: ${invoice.shopGstin || 'Unregistered'}  |  State Code: ${invoice.shopStateCode || '—'}`,
    left,
    y,
    { width: 290 }
  );

  // Right Dispatch info
  const dispatchX = left + 310;
  let dy = buyerStartY;
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#6b7280').text('DISPATCH DETAILS', dispatchX, dy);
  dy += 12;
  doc.font('Helvetica').fontSize(8.5).fillColor('#374151');
  const dispatchRows = [
    `Principal: ${invoice.principalId?.name || company?.name || '—'}`,
    `Salesman: ${invoice.salesmanId?.name || '—'}`,
    `Beat: ${invoice.beatId?.name || '—'}   |   Vehicle: ${
      invoice.vehicleId?.vehicleNumber || '—'
    }`,
  ];
  for (const r of dispatchRows) {
    doc.text(r, dispatchX, dy, { width: right - dispatchX });
    dy += 11;
  }

  y = Math.max(y + 18, dy + 12);

  // Items Table Header
  const cols = [
    { label: '#', x: left, w: 20, align: 'left' },
    { label: 'Product', x: left + 22, w: 168, align: 'left' },
    { label: 'HSN', x: left + 192, w: 48, align: 'left' },
    { label: 'Cas/Pcs', x: left + 242, w: 50, align: 'right' },
    { label: 'Free', x: left + 294, w: 28, align: 'right' },
    { label: 'Rate', x: left + 324, w: 52, align: 'right' },
    { label: 'Disc', x: left + 378, w: 40, align: 'right' },
    { label: 'GST%', x: left + 420, w: 32, align: 'right' },
    { label: 'Amount', x: left + 454, w: right - (left + 454), align: 'right' },
  ];

  doc.rect(left, y, pageWidth, 20).fill('#f8fafc');
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569');
  for (const c of cols) {
    doc.text(c.label, c.x + 2, y + 6, { width: c.w - 4, align: c.align });
  }
  y += 22;

  doc.font('Helvetica').fontSize(8).fillColor('#1f2937');
  (invoice.items || []).forEach((item, idx) => {
    if (y > doc.page.height - 150) {
      doc.addPage();
      y = 40;
    }
    const rowY = y;
    const casPcs = `${item.cases || 0}-${item.looseUnits || 0}`;
    const vals = [
      String(idx + 1),
      item.productName || '—',
      item.hsnCode || '—',
      casPcs,
      String(item.freeUnits || 0),
      Number(item.rate || 0).toFixed(2),
      Number(item.discountAmount || 0).toFixed(2),
      `${item.gstRate || 0}%`,
      Number(item.totalAmount || 0).toFixed(2),
    ];

    cols.forEach((c, ci) => {
      doc.text(vals[ci], c.x + 2, rowY + 3, {
        width: c.w - 4,
        align: c.align,
        ellipsis: true,
        lineBreak: false,
      });
    });

    y += 18;
    doc.moveTo(left, y).lineTo(right, y).strokeColor('#f1f5f9').stroke();
  });

  y += 12;
  if (y > doc.page.height - 160) {
    doc.addPage();
    y = 40;
  }

  // Bottom Totals + Bank Details
  const bankX = left;
  if (company?.bankName || company?.accountNumber) {
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#374151').text('Bank Details', bankX, y);
    doc.font('Helvetica').fontSize(8).fillColor('#4b5563');
    let by = y + 12;
    if (company.bankName) {
      doc.text(`Bank: ${company.bankName}`, bankX, by);
      by += 11;
    }
    if (company.accountNumber) {
      doc.text(`A/C: ${company.accountNumber}`, bankX, by);
      by += 11;
    }
    if (company.ifscCode) {
      doc.text(`IFSC: ${company.ifscCode}`, bankX, by);
    }
  }

  const totX = right - 210;
  const totW = 210;
  let ty = y;
  const drawTotalLine = (label, val, bold = false) => {
    doc
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 10 : 8.5)
      .fillColor(bold ? '#8B1D24' : '#374151');
    doc.text(label, totX, ty, { width: 110, align: 'left' });
    doc.text(val, totX + 110, ty, { width: 100, align: 'right' });
    ty += bold ? 16 : 13;
  };

  drawTotalLine('Taxable Amount', fmtMoney(invoice.subtotal));
  if (invoice.totalDiscount > 0) {
    drawTotalLine('Total Discount', `- ${fmtMoney(invoice.totalDiscount)}`);
  }
  if (invoice.supplyType === 'INTRA_STATE') {
    drawTotalLine('CGST', fmtMoney(invoice.cgstTotal));
    drawTotalLine('SGST', fmtMoney(invoice.sgstTotal));
  } else {
    drawTotalLine('IGST', fmtMoney(invoice.igstTotal));
  }
  if (invoice.roundOff !== 0) {
    drawTotalLine('Round Off', fmtMoney(invoice.roundOff));
  }
  doc.moveTo(totX, ty).lineTo(totX + totW, ty).strokeColor('#cbd5e1').stroke();
  ty += 5;
  drawTotalLine('Grand Total', fmtMoney(invoice.grandTotal), true);
  drawTotalLine('Paid', fmtMoney(invoice.amountPaid));
  drawTotalLine('Balance Due', fmtMoney(invoice.balanceDue));

  // Signatory Footer
  const sigY = Math.max(ty + 20, y + 70);
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#6b7280')
    .text(`For ${sellerName}`, right - 180, sigY, { width: 180, align: 'right' });
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#111827')
    .text(company?.signatoryLabel || 'Authorized Signatory', right - 180, sigY + 26, {
      width: 180,
      align: 'right',
    });

  doc.end();
};
