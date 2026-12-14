import { useState, useRef } from 'react';
import {
  Upload,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import Modal from './Modal';

function normalizeKey(key) {
  return String(key || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function normalizeSheetRow(rawRow) {
  const out = {};
  for (const [k, v] of Object.entries(rawRow || {})) {
    out[normalizeKey(k)] = typeof v === 'string' ? v.trim() : v;
  }
  return out;
}

export default function SpreadsheetImportModal({
  open,
  onClose,
  title,
  subtitle,
  sampleFileName,
  sampleCsvContent,
  columns,
  parseRow,
  confirmLabel,
  onConfirm,
}) {
  const fileInputRef = useRef(null);
  const [fileName, setFileName] = useState('');
  const [parsedRows, setParsedRows] = useState([]);
  const [parseError, setParseError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const resetState = () => {
    setFileName('');
    setParsedRows([]);
    setParseError('');
    setSubmitting(false);
    setDragActive(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (submitting) return;
    resetState();
    onClose();
  };

  const handleDownloadSample = () => {
    const blob = new Blob([sampleCsvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = sampleFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const processFile = async (file) => {
    if (!file) return;
    setParseError('');
    try {
      // Load the spreadsheet parser only when an import is actually started.
      const XLSX = await import('xlsx');
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParseError('The uploaded file contains no sheets.');
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      if (!Array.isArray(rawRows) || rawRows.length === 0) {
        setParseError('No data rows found in the uploaded file.');
        return;
      }

      const evaluated = rawRows.map((raw, idx) => {
        const normalizedRaw = normalizeSheetRow(raw);
        return {
          rowNumber: idx + 1,
          ...parseRow(normalizedRaw, idx),
        };
      });

      setFileName(file.name);
      setParsedRows(evaluated);
    } catch (err) {
      setParseError(err?.message || 'Unable to parse spreadsheet. Please upload a valid .csv or .xlsx file.');
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const validRows = parsedRows.filter((r) => r.valid);
  const invalidCount = parsedRows.length - validRows.length;

  const handleSubmit = async () => {
    if (validRows.length === 0 || submitting) return;
    setSubmitting(true);
    setParseError('');
    try {
      await onConfirm(validRows.map((r) => r.payload));
      resetState();
      onClose();
    } catch (err) {
      setParseError(err?.response?.data?.message || err?.message || 'Import failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title={title} subtitle={subtitle} maxWidth="max-w-4xl">
      <div className="space-y-4">
        {/* Sample Template Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-slate-600">
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#8B1D24]" />
            <span>
              Upload a <strong className="font-semibold text-slate-800">.csv</strong> or{' '}
              <strong className="font-semibold text-slate-800">.xlsx</strong> spreadsheet matching the template columns.
            </span>
          </div>
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download Sample CSV
          </button>
        </div>

        {/* File Dropzone */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileChange}
          className="hidden"
        />

        {parsedRows.length === 0 ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              dragActive
                ? 'border-[#8B1D24] bg-[#8B1D24]/5'
                : 'border-slate-200 bg-slate-50/40 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#8B1D24]/10 text-[#8B1D24]">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">Click to select a file or drag and drop</p>
            <p className="mt-1 text-xs text-slate-500">Supports .csv, .xlsx, and .xls files</p>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Summary Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-slate-800">{fileName}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {validRows.length} valid
                </span>
                {invalidCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 font-medium text-red-700 ring-1 ring-inset ring-red-600/15">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {invalidCount} invalid (will be skipped)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={resetState}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#8B1D24] hover:underline"
              >
                <RefreshCw className="h-3 w-3" />
                Choose another file
              </button>
            </div>

            {/* Preview Table */}
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 shadow-[inset_0_-1px_0_rgb(226_232_240)]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">#</th>
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        className={`px-3 py-2.5 font-semibold ${col.align === 'right' ? 'text-right' : ''}`}
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 font-semibold">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {parsedRows.map((row) => (
                    <tr key={row.rowNumber} className={!row.valid ? 'bg-red-50/40' : ''}>
                      <td className="px-3 py-2 tabular-nums text-slate-400">{row.rowNumber}</td>
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-3 py-2 ${col.align === 'right' ? 'text-right tabular-nums' : ''} ${
                            col.mono ? 'font-mono text-slate-700' : 'text-slate-800'
                          }`}
                        >
                          {row.preview[col.key] ?? '—'}
                        </td>
                      ))}
                      <td className="px-3 py-2">
                        {!row.valid ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-inset ring-red-600/15">
                            {row.errors[0]}
                          </span>
                        ) : row.warnings?.length > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
                            {row.warnings[0]}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                            Ready
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {parseError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            className="h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={validRows.length === 0 || submitting}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#8B1D24] px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#73161C] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {submitting ? 'Importing...' : confirmLabel(validRows.length)}
          </button>
        </div>
      </div>
    </Modal>
  );
}
