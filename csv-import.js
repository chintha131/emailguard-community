'use strict';

// Shared by the browser CSV importer and Node regression tests.
// Read data only: this module never authenticates or handles passwords.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EmailGuardCsv = api;
})(typeof window === 'undefined' ? null : window, function () {
  function delimiterOf(text) {
    const counts = { ',': 0, '\t': 0, ';': 0 };
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') i++;
        else quoted = !quoted;
      } else if (!quoted && (ch === '\n' || ch === '\r')) break;
      else if (!quoted && Object.hasOwn(counts, ch)) counts[ch]++;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1]
      ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
      : ',';
  }

  function parseDelimited(input) {
    const text = String(input ?? '').replace(/^\uFEFF/, '');
    if (!text.trim()) return [];
    const delimiter = delimiterOf(text), rows = [];
    let row = [], field = '', quoted = false;
    const append = () => { row.push(field); field = ''; };
    const finish = () => {
      append();
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
    };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') { field += '"'; i++; }
        else if (!quoted && !field.trim()) quoted = true;
        else if (quoted) quoted = false;
        else field += ch;
      } else if (!quoted && ch === delimiter) append();
      else if (!quoted && (ch === '\n' || ch === '\r')) {
        finish();
        if (ch === '\r' && text[i + 1] === '\n') i++;
      } else field += ch;
    }
    if (quoted) throw Error('CSV contains an unclosed quoted field.');
    if (field || row.length) finish();
    return rows;
  }

  function extractEmails(rows) {
    if (!Array.isArray(rows) || !rows.length) return [];
    const header = rows[0].map(v => String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_'));
    const column = header.findIndex(v => ['email', 'email_address', 'e_mail'].includes(v));
    if (column >= 0) return rows.slice(1).map(r => String(r[column] ?? '').trim()).filter(Boolean);
    const values = rows.flat().map(v => String(v ?? '').trim()).filter(Boolean);
    // Accept a plain text list of email addresses, but never mistake account
    // fields (passwords, recovery codes, etc.) for email addresses.
    if (rows.some(r => r.length > 1) && !values.every(v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))) {
      throw Error('Multi-column imports need an email header. No account secrets were imported.');
    }
    return values;
  }
  return { parseDelimited, extractEmails };
});
