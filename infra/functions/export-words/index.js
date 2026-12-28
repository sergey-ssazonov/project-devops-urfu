function csvCell(value) {
  // Neutralize spreadsheet formulas in imported dictionary text.
  const text = /^[\s\u0000-\u001F]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };

  let rows;
  try {
    const body = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    rows = JSON.parse(body);
    if (!Array.isArray(rows) || rows.length > 100 || rows.some(row =>
      !Array.isArray(row) || row.length !== 2 || row.some(cell => typeof cell !== 'string')
    )) throw new Error('Invalid rows');
  } catch {
    return { statusCode: 400, body: 'Invalid rows' };
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
    body: '\uFEFF' + [['Слово', 'Значение'], ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n',
  };
};
