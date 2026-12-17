export function matches(row, where) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'OR') return value.some(item => matches(row, item));
    if (key === 'AND') return value.every(item => matches(row, item));
    if (value === null) return row[key] == null;
    if (typeof value !== 'object' || value instanceof Date) return +value === +row[key] || value === row[key];
    return Object.entries(value).every(([operator, expected]) => operator === 'lt' ? row[key] < expected : operator === 'lte' ? row[key] <= expected : operator === 'notIn' ? row[key] != null && !expected.includes(row[key]) : operator === 'in' ? expected.includes(row[key]) : false);
  });
}
export function identityStore() {
  const rows = new Map();
  const key = where => JSON.stringify(where.dealerId_wabaId_identity);
  return {
    findUnique: async ({ where }) => rows.get(key(where)) || null,
    upsert: async ({ where, create }) => { if (!rows.has(key(where))) rows.set(key(where), create); return rows.get(key(where)); },
  };
}
