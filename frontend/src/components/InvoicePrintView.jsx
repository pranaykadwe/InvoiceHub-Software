import { useState } from 'react';
import { Printer, FileText, Receipt } from 'lucide-react';
import { formatDate, formatINR } from '../utils/formatters';

export default function InvoicePrintView({ invoice, company }) {
  const [format, setFormat] = useState('A4'); // 'A4' | 'THERMAL'

  if (!invoice) return null;

  const isIntra = invoice.supplyType === 'INTRA_STATE';

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3 no-print">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFormat('A4')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              format === 'A4'
                ? 'bg-[#7F1D2E] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            {__INVOICEHUB_DEMO__ ? 'A4 Invoice' : 'A4 Tax Invoice'}
          </button>
          <button
            type="button"
            onClick={() => setFormat('THERMAL')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              format === 'THERMAL'
                ? 'bg-[#7F1D2E] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            80mm Thermal Slip
          </button>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-lg bg-[#8C1D38] hover:bg-[#7F1D2E] text-white text-xs font-semibold shadow-sm"
        >
          <Printer className="w-3.5 h-3.5" />
          Print {format === 'A4' ? 'A4 Invoice' : 'Thermal Receipt'}
        </button>
      </div>

      {/* Printable Sheet */}
      {format === 'A4' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-slate-900 print-container text-xs">
          {/* Header */}
          <div className="flex justify-between items-start border-b border-slate-300 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 uppercase">{company?.legalName || company?.name}</h2>
              <p className="text-slate-600 mt-0.5">{company?.address}{company?.city ? `, ${company.city}` : ''}</p>
              <p className="text-slate-600">
                State: {company?.stateName} (Code: {company?.stateCode}) · Phone: {company?.phone || '—'}
              </p>
              <p className="font-mono font-semibold text-slate-800 mt-1">GSTIN: {company?.gstin}</p>
            </div>
            <div className="text-right">
              <span className="inline-block px-2.5 py-1 rounded bg-[#7F1D2E]/10 text-[#7F1D2E] font-bold uppercase tracking-wider text-[11px]">
                {__INVOICEHUB_DEMO__ ? 'Invoice' : 'Tax Invoice'}
              </span>
              <p className="text-base font-bold text-slate-900 mt-2">{invoice.invoiceNumber}</p>
              <p className="text-slate-600">Date: {formatDate(invoice.invoiceDate)}</p>
              <p className="text-slate-600">Due: {formatDate(invoice.dueDate)}</p>
            </div>
          </div>

          {/* Buyer & Dispatch Info */}
          <div className="grid grid-cols-2 gap-4 py-3 border-b border-slate-200">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-400">Bill To</p>
              <p className="font-bold text-slate-900 text-sm mt-0.5">{invoice.shopName}</p>
              <p className="text-slate-600">{invoice.shopAddress || '—'}</p>
              <p className="text-slate-700 font-mono mt-0.5">
                GSTIN: {invoice.shopGstin || 'Unregistered (B2C)'} · State Code: {invoice.shopStateCode}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase text-slate-400">Supply & Dispatch</p>
              <p className="text-slate-700 mt-0.5">
                Supply Type:{' '}
                <span className="font-semibold">{isIntra ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}</span>
              </p>
              {invoice.salesmanId?.name && <p className="text-slate-600">Salesman: {invoice.salesmanId.name}</p>}
              {invoice.vehicleId?.vehicleNumber && (
                <p className="text-slate-600">Vehicle: {invoice.vehicleId.vehicleNumber}</p>
              )}
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-x-auto mt-3">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase">
                  <th className="p-2 text-left border border-slate-200">#</th>
                  <th className="p-2 text-left border border-slate-200">Item Description</th>
                  <th className="p-2 text-left border border-slate-200">HSN</th>
                  <th className="p-2 text-right border border-slate-200">Case / Loose</th>
                  <th className="p-2 text-right border border-slate-200">Qty</th>
                  <th className="p-2 text-right border border-slate-200">Rate</th>
                  <th className="p-2 text-right border border-slate-200">Taxable</th>
                  <th className="p-2 text-right border border-slate-200">GST %</th>
                  <th className="p-2 text-right border border-slate-200">Tax</th>
                  <th className="p-2 text-right border border-slate-200">Total</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items?.map((item, idx) => (
                  <tr key={idx} className="tabular-nums">
                    <td className="p-2 border border-slate-200">{idx + 1}</td>
                    <td className="p-2 border border-slate-200 font-medium text-slate-900">{item.productName}</td>
                    <td className="p-2 border border-slate-200 font-mono">{item.hsnCode}</td>
                    <td className="p-2 border border-slate-200 text-right">
                      {item.cases}C + {item.looseUnits}U
                    </td>
                    <td className="p-2 border border-slate-200 text-right font-medium">{item.totalUnits}</td>
                    <td className="p-2 border border-slate-200 text-right">{formatINR(item.rate)}</td>
                    <td className="p-2 border border-slate-200 text-right">{formatINR(item.taxableValue)}</td>
                    <td className="p-2 border border-slate-200 text-right">{item.gstRate}%</td>
                    <td className="p-2 border border-slate-200 text-right">
                      {formatINR(item.cgstAmount + item.sgstAmount + item.igstAmount)}
                    </td>
                    <td className="p-2 border border-slate-200 text-right font-semibold">
                      {formatINR(item.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* HSN Summary & Totals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            <div>
              <p className="text-[10px] font-bold uppercase text-slate-500 mb-1.5">HSN-wise Tax Summary</p>
              <table className="w-full border-collapse text-[11px] tabular-nums">
                <thead>
                  <tr className="bg-slate-50 text-slate-600">
                    <th className="p-1.5 border border-slate-200 text-left">HSN</th>
                    <th className="p-1.5 border border-slate-200 text-right">Taxable</th>
                    {isIntra ? (
                      <>
                        <th className="p-1.5 border border-slate-200 text-right">CGST</th>
                        <th className="p-1.5 border border-slate-200 text-right">SGST</th>
                      </>
                    ) : (
                      <th className="p-1.5 border border-slate-200 text-right">IGST</th>
                    )}
                    <th className="p-1.5 border border-slate-200 text-right">Total Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.hsnSummary?.map((h, i) => (
                    <tr key={i}>
                      <td className="p-1.5 border border-slate-200 font-mono">
                        {h.hsnCode} ({h.gstRate}%)
                      </td>
                      <td className="p-1.5 border border-slate-200 text-right">{formatINR(h.taxableValue)}</td>
                      {isIntra ? (
                        <>
                          <td className="p-1.5 border border-slate-200 text-right">{formatINR(h.cgstAmount)}</td>
                          <td className="p-1.5 border border-slate-200 text-right">{formatINR(h.sgstAmount)}</td>
                        </>
                      ) : (
                        <td className="p-1.5 border border-slate-200 text-right">{formatINR(h.igstAmount)}</td>
                      )}
                      <td className="p-1.5 border border-slate-200 text-right font-medium">
                        {formatINR(h.totalTax)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600">Taxable Subtotal</span>
                <span className="font-medium">{formatINR(invoice.subtotal)}</span>
              </div>
              {isIntra ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-600">CGST</span>
                    <span>{formatINR(invoice.cgstTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">SGST</span>
                    <span>{formatINR(invoice.sgstTotal)}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span className="text-slate-600">IGST</span>
                  <span>{formatINR(invoice.igstTotal)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Round Off</span>
                <span>{formatINR(invoice.roundOff)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="text-[#7F1D2E]">{formatINR(invoice.grandTotal)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Paid: {formatINR(invoice.amountPaid)}</span>
                <span>Balance Due: {formatINR(invoice.balanceDue)}</span>
              </div>
            </div>
          </div>

          {/* Bank & Footer */}
          <div className="mt-6 pt-3 border-t border-slate-200 flex justify-between items-end text-[11px] text-slate-600">
            <div>
              <p className="font-semibold text-slate-800">Bank Details:</p>
              <p>
                {company?.bankName || 'HDFC Bank'} · A/C: {company?.accountNumber || '—'} · IFSC:{' '}
                {company?.ifscCode || '—'}
              </p>
            </div>
            <div className="text-right">
              <p className="font-semibold text-slate-800">For {company?.name}</p>
              <p className="mt-6 border-t border-slate-300 pt-1">Authorized Signatory</p>
            </div>
          </div>
        </div>
      ) : (
        /* 80mm Thermal Slip */
        <div className="bg-white border border-slate-300 rounded-lg p-4 max-w-[320px] mx-auto font-mono text-[11px] text-slate-900 thermal-sheet print-container">
          <div className="text-center border-b border-dashed border-slate-400 pb-2">
            <p className="font-bold text-sm uppercase">{company?.name}</p>
            <p>{company?.city} · Ph: {company?.phone}</p>
            <p>GSTIN: {company?.gstin}</p>
            <p className="font-bold mt-1">{__INVOICEHUB_DEMO__ ? 'INVOICE' : 'TAX INVOICE'}</p>
          </div>
          <div className="py-2 border-b border-dashed border-slate-400 space-y-0.5">
            <div className="flex justify-between">
              <span>Bill: {invoice.invoiceNumber}</span>
              <span>{formatDate(invoice.invoiceDate)}</span>
            </div>
            <p className="font-semibold">To: {invoice.shopName}</p>
            {invoice.shopGstin && <p>GSTIN: {invoice.shopGstin}</p>}
          </div>
          <div className="py-2 border-b border-dashed border-slate-400">
            <div className="flex justify-between font-bold pb-1">
              <span>Item</span>
              <span>Amt</span>
            </div>
            {invoice.items?.map((item, idx) => (
              <div key={idx} className="py-1 border-b border-dotted border-slate-200 last:border-0">
                <p className="font-medium truncate">{item.productName}</p>
                <div className="flex justify-between text-slate-600">
                  <span>
                    {item.cases}C+{item.looseUnits}U ({item.totalUnits}x{item.rate}) +{item.gstRate}%
                  </span>
                  <span className="text-slate-900 font-semibold">{formatINR(item.totalAmount)}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="py-2 space-y-0.5 tabular-nums">
            <div className="flex justify-between">
              <span>Taxable</span>
              <span>{formatINR(invoice.subtotal)}</span>
            </div>
            {isIntra ? (
              <>
                <div className="flex justify-between">
                  <span>CGST</span>
                  <span>{formatINR(invoice.cgstTotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>SGST</span>
                  <span>{formatINR(invoice.sgstTotal)}</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between">
                <span>IGST</span>
                <span>{formatINR(invoice.igstTotal)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-sm pt-1 border-t border-dashed border-slate-400">
              <span>NET TOTAL</span>
              <span>{formatINR(invoice.grandTotal)}</span>
            </div>
          </div>
          <p className="text-center text-[10px] text-slate-500 mt-2 pt-2 border-t border-dashed border-slate-400">
            Thank you for your business!
          </p>
        </div>
      )}
    </div>
  );
}
