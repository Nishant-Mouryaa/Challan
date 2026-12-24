let codesRequest;

export function loadHsnCodes() {
  if (!codesRequest) {
    codesRequest = fetch('/hsn-codes.json')
      .then((response) => {
        if (!response.ok) throw new Error('Unable to load the HSN catalogue.');
        return response.json();
      })
      .then((codes) => {
        if (!Array.isArray(codes) || !codes.every(
          (entry) => typeof entry?.description === 'string' && typeof entry?.code === 'string'
        )) throw new Error('Invalid HSN catalogue.');
        return codes;
      })
      .catch((error) => {
        codesRequest = undefined;
        throw error;
      });
  }
  return codesRequest;
}

const ignoredWords = new Set([
  'with', 'from', 'that', 'this', 'other', 'made', 'form', 'type',
  'pack', 'piece', 'pieces', 'including', 'whether', 'retail', 'sale',
  'and', 'the', 'for', 'are', 'not', 'set',
]);

function words(value) {
  return (String(value || '').toLowerCase().match(/[a-z]{3,}/g) || [])
    .filter((word) => !ignoredWords.has(word))
    .map((word) => word.length > 3 && !word.endsWith('ss') ? word.replace(/s$/, '') : word);
}

// Match meaningful product words against catalogue descriptions. The result
// remains a suggestion because material and intended use can change the HSN.
export function findHsnSuggestions(description, codes, limit = 5) {
  const terms = [...new Set(words(description))];
  if (!terms.length || !Array.isArray(codes)) return [];

  const ranked = [];
  for (const entry of codes) {
    if (!/^(\d{4}|\d{6}|\d{8})$/.test(entry.code)) continue;
    const entryWords = new Set(words(entry.description));
    const matched = terms.filter((term) => entryWords.has(term));
    if (!matched.length) continue;

    const coverage = matched.length / terms.length;
    if (coverage < 0.5 && matched.length < 2) continue;
    const score = matched.reduce((sum, term) => sum + term.length, 0) +
      coverage * 8 - Math.min(entryWords.size, 40) * 0.15;
    ranked.push({ entry, score });
  }
  ranked.sort((a, b) => b.score - a.score);
  const seen = new Set();
  return ranked.filter(({ entry }) => {
    if (seen.has(entry.code)) return false;
    seen.add(entry.code);
    return true;
  }).slice(0, limit).map(({ entry }) => entry);
}
