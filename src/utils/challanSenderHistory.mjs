const fields = ['company', 'careOf', 'address', 'area', 'city', 'pin', 'state', 'contactNo', 'email'];

export function collectPreviousSenders(rows, seen = new Set(), limit = 200) {
  const senders = [];
  for (const row of rows) {
    const source = row.payload?.senderDetails;
    if (!source || typeof source !== 'object') continue;
    const details = Object.fromEntries(fields.map((field) => [field, String(source[field] ?? '').trim()]));
    if (!details.company || !details.address) continue;
    // Keep different addresses for the same company, including different PINs.
    const key = JSON.stringify(['company', 'careOf', 'address', 'area', 'city', 'pin', 'state']
      .map((field) => details[field].toLowerCase().replace(/\s+/g, ' ')));
    if (seen.has(key)) continue;
    seen.add(key);
    senders.push({ details, lastUsed: row.created_at });
    if (senders.length >= limit) break;
  }
  return senders;
}
