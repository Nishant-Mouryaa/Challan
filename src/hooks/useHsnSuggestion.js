import { useEffect, useMemo, useState } from 'react';
import { suggestProductClassification } from '../utils/productClassification.mjs';
import { findHsnSuggestions, loadHsnCodes } from '../utils/hsnSuggestions.mjs';

export function useHsnSuggestion(description, sourceCategory = '') {
  const text = String(description || '').trim();
  const [codes, setCodes] = useState(null);
  const [searchText, setSearchText] = useState('');
  const classification = useMemo(
    () => suggestProductClassification(text, sourceCategory),
    [text, sourceCategory]
  );

  useEffect(() => {
    if (classification?.heading || text.length < 4 || codes) return undefined;
    let active = true;
    loadHsnCodes().then((list) => {
      if (active) setCodes(list);
    }).catch(() => {
      // Manual HSN entry and the lookup control remain available.
    });
    return () => { active = false; };
  }, [classification, text, codes]);

  useEffect(() => {
    const timer = setTimeout(() => setSearchText(text), 250);
    return () => clearTimeout(timer);
  }, [text]);

  return useMemo(() => {
    if (classification?.heading) {
      return {
        hsnCode: classification.heading,
        label: classification.label,
        category: classification.category,
      };
    }
    if (!codes || searchText !== text) return null;
    const match = findHsnSuggestions(searchText, codes, 1)[0];
    return match ? { hsnCode: match.code, label: match.description, category: '' } : null;
  }, [classification, codes, searchText, text]);
}
