// Synthetic parser regression checks. Run with: node --test test/spreadsheet-compat.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('xlsx');

for (const format of ['csv', 'xlsx', 'xls']) {
  test(`first-sheet ${format} import keeps sample product fields`, () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
      ['code', 'name', 'hsnCode', 'rate', 'gstRate'],
      ['SKU-001', 'Tea, strong', '1905', 100.5, 5],
    ]), 'Products');
    const data = XLSX.write(book, { type:'buffer', bookType:format === 'xls' ? 'biff8' : format });
    const parsed = XLSX.read(data, { type:'array' });
    const rows = XLSX.utils.sheet_to_json(parsed.Sheets[parsed.SheetNames[0]], { defval:'' });
    assert.equal(rows.length, 1);
    assert.deepEqual({ ...rows[0], hsnCode:String(rows[0].hsnCode) },
      { code:'SKU-001', name:'Tea, strong', hsnCode:'1905', rate:100.5, gstRate:5 });
  });
}
