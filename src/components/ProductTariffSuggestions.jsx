import React, { useEffect, useMemo, useState } from 'react';
import { rankTariffItems, suggestProductClassification } from '../utils/productClassification.mjs';
import s from '../styles/productScanner.module.css';

let directoryRequest;
function loadDirectory() {
  if (!directoryRequest) {
    directoryRequest = fetch('/hsn-codes.json').then((response) => {
      if (!response.ok) throw new Error('Directory unavailable');
      return response.json();
    }).catch((error) => { directoryRequest = undefined; throw error; });
  }
  return directoryRequest;
}

export default function ProductTariffSuggestions({ description, sourceCategory, onSelect, onSearchHeading }) {
  const classification = useMemo(
    () => suggestProductClassification(description, sourceCategory),
    [description, sourceCategory]
  );
  const [directory, setDirectory] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!classification?.heading) return undefined;
    let active = true;
    loadDirectory().then((data) => { if (active) setDirectory(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [classification?.heading]);
  const matches = useMemo(() => directory && classification?.heading
    ? rankTariffItems(directory, classification, description) : [], [directory, classification, description]);

  if (!classification) return null;
  return (
    <section className={s.suggestions} aria-label="Classification suggestions">
      <strong>Suggested category · {classification.category}</strong>
      <p>{classification.label}{classification.heading ? ` · Heading ${classification.heading}` : ''}</p>
      {classification.detail && <p>{classification.detail}</p>}
      {classification.heading && (
        <button type="button" className={s.secondary} onClick={() => onSearchHeading(classification.heading)}>
          Search heading {classification.heading}
        </button>
      )}
      {failed && <p>HSN directory unavailable. Use the HSN search below.</p>}
      {matches.length > 0 && <>
        <small>Possible directory matches. Check the full description before selecting.</small>
        {matches.map((match) => (
          <button type="button" className={s.tariffOption} key={match.code} onClick={() => onSelect(match.code)}>
            <strong>{match.code}</strong><span>{match.description}</span>
          </button>
        ))}
      </>}
      {!matches.length && classification.heading && !failed && directory && (
        <p>No close tariff item found. Search the HSN directory below.</p>
      )}
    </section>
  );
}
