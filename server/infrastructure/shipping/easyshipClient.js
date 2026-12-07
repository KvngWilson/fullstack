// Explicit endpoint configuration avoids assuming a generated SDK version.
async function request(method, path, key, body) {
  const base = process.env.EASYSHIP_API_BASE_URL;
  if (!base || !path || !key) throw new Error('Easyship endpoint or credential not configured');
  const url = new URL(base.replace(/\/$/, '') + '/' + path.replace(/^\//, ''));
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Easyship endpoint');
  const response = await fetch(url, { method, redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!response.ok) { const error = new Error(`Easyship HTTP ${response.status}`); error.statusCode = response.status; throw error; }
  return { data: await response.json() };
}
module.exports = {
  rates_request: (body, key) => request('POST', process.env.EASYSHIP_RATES_PATH, key, body),
  shipments: (body, key) => request('POST', process.env.EASYSHIP_SHIPMENTS_PATH, key, body),
  shipment_id: (id, key) => request('GET', process.env.EASYSHIP_SHIPMENTS_PATH && `${process.env.EASYSHIP_SHIPMENTS_PATH.replace(/\/$/, '')}/${encodeURIComponent(id)}`, key),
};
