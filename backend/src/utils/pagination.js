// Opt-in preserves existing consumers that require the full data set.
// Callers must switch filters, totals, selection and exports together.
export function parsePagination(query) {
  if (query.page === undefined && query.pageSize === undefined) return null;
  const parse = (value, fallback) => {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) throw Object.assign(new Error('page and pageSize must be positive integers.'), { statusCode: 400 });
    const n = Number(value);
    if (!Number.isSafeInteger(n)) throw Object.assign(new Error('page and pageSize are too large.'), { statusCode: 400 });
    return n;
  };
  const page = parse(query.page, 1), pageSize = parse(query.pageSize, 25);
  if (pageSize > 100 || (page - 1) * pageSize > 100000) throw Object.assign(new Error('pageSize must be at most 100 and offset at most 100000.'), { statusCode: 400 });
  return { page, pageSize, offset: (page - 1) * pageSize };
}
export function paginationMeta(pagination, total) {
  return { page: pagination.page, pageSize: pagination.pageSize, total, totalPages: Math.ceil(total / pagination.pageSize) };
}
