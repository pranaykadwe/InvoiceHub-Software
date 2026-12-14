// Values are always bound separately. Only names declared by the model may be used in SQL.
export function identifier(name) {
  if (!/^[A-Za-z_][A-Za-z_0-9]*$/.test(name)) throw new Error('Invalid database identifier');
  return '"' + name + '"';
}
export function modelFields(model) {
  const fields = new Map();
  for (const [key, path] of Object.entries(model.schema.paths)) {
    if (key.includes('.')) continue;
    let type = { String: 'text', ObjectId: 'text', Date: 'timestamptz', Number: 'numeric', Boolean: 'boolean', Map: 'jsonb' }[path.instance];
    if (path.instance === 'Array') type = path.embeddedSchemaType?.instance === 'ObjectId' ? 'text[]' : 'jsonb';
    if (!type) throw new Error('Unsupported field ' + model.modelName + '.' + key);
    fields.set(key, { type, path });
  }
  return fields;
}
export function sqlValue(value, type) {
  if (value == null) return null;
  if (type === 'jsonb') return JSON.stringify(value instanceof Map ? Object.fromEntries(value) : value);
  if (type === 'text[]') return value.map(String);
  if (type === 'text') return String(value);
  return value;
}
