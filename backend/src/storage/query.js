import { identifier, sqlValue } from './fields.js';

export function queryBuilder(fields) {
  const values = [];
  function param(value) { values.push(value); return '$' + values.length; }
  function column(key) {
    if (!fields.has(key)) throw new Error('Unknown database field: ' + key);
    return identifier(key);
  }
  function condition(key, value) {
    if (key === '$or' || key === '$and') {
      const clauses = value.map(filter);
      return clauses.length ? '(' + clauses.join(key === '$or' ? ' OR ' : ' AND ') + ')' : (key === '$or' ? 'FALSE' : 'TRUE');
    }
    if (key === '$expr') {
      const [a,b] = value.$lte;
      return column(a.slice(1)) + ' <= ' + column(b.slice(1));
    }
    if (key === 'items.productId') return column('items') + ' @> ' + param(JSON.stringify([{productId:String(value)}])) + '::jsonb';
    const day = /^days\.(\d{2})$/.exec(key);
    const col = day ? '(' + column('days') + ' ->> ' + param(day[1]) + ')::numeric' : column(key);
    const type = day ? 'numeric' : fields.get(key).type;
    if (value == null) return col + ' IS NULL';
    if (value instanceof RegExp) return col + (value.ignoreCase ? ' ~* ' : ' ~ ') + param(value.source);
    if (value.constructor === Object && !value._bsontype) {
      const ops = Object.entries(value).map(([op, arg]) => {
        if (op === '$exists') return col + (arg ? ' IS NOT NULL' : ' IS NULL');
        if (op === '$ne' && arg == null) return col + ' IS NOT NULL';
        if (op === '$in' || op === '$nin') {
          const list = arg.map(v => sqlValue(v, type === 'text[]' ? 'text' : type));
          const predicate = type === 'text[]' ? col + ' && ' + param(list) + '::text[]' : col + ' = ANY(' + param(list) + '::' + type + '[])';
          return op === '$in' ? predicate : 'NOT COALESCE((' + predicate + '),false)';
        }
        const symbol = { $lte: '<=', $lt: '<', $gte: '>=', $gt: '>', $ne: 'IS DISTINCT FROM' }[op];
        if (!symbol) throw new Error('Unsupported database comparison: ' + op);
        return col + ' ' + symbol + ' ' + param(sqlValue(arg,type));
      });
      return '(' + ops.join(' AND ') + ')';
    }
    if (type === 'text[]') return param(String(value)) + ' = ANY(' + col + ')';
    return col + ' = ' + param(sqlValue(value,type));
  }
  function filter(obj) {
    const clauses = Object.entries(obj).map(([k,v]) => condition(k,v));
    return clauses.length ? '(' + clauses.join(' AND ') + ')' : 'TRUE';
  }
  function projection(selection = {}) {
    const entries = Object.entries(selection);
    const inclusive = entries.some(([k,v]) => k !== '_id' && v === 1) || (entries.length === 1 && selection._id === 1);
    const keys = [...fields.keys()].filter(k => inclusive ? selection[k] === 1 || (k === '_id' && selection[k] !== 0) : selection[k] !== 0);
    return keys.map(column).join(', ');
  }
  function order(sort = {}) {
    const keys = Object.entries(sort).map(([k,v]) => column(k) + (v === -1 ? ' DESC NULLS LAST' : ' ASC NULLS FIRST'));
    return keys.length ? ' ORDER BY ' + keys.join(', ') : '';
  }
  return { values, param, column, filter, projection, order };
}
