import React, { useEffect, useRef } from 'react';
import { useHsnSuggestion } from '../hooks/useHsnSuggestion';
import HsnCodeLookup from './HsnCodeLookup';
import s from '../styles/invoiceWorkspace.module.css';

export default function InvoiceItemHsnField({ item, index, onItemChange, disabled }) {
  const suggestion = useHsnSuggestion(item.description);
  const autoCode = useRef('');
  const manual = useRef(false);

  useEffect(() => {
    if (disabled || manual.current) return;
    const current = item.hsnCode || '';
    if (current && current !== autoCode.current) return;
    const next = suggestion?.hsnCode || '';
    if (current !== next) {
      autoCode.current = next;
      onItemChange(index, { hsnCode: next });
    }
  }, [suggestion, item.hsnCode, index, onItemChange, disabled]);

  const selectCode = (updates) => {
    manual.current = true;
    onItemChange(index, updates);
  };
  return <div className={s.hsnPanel}>
    <HsnCodeLookup itemIndex={index} disabled={disabled} onSelect={(match) =>
      selectCode({ hsnCode: match.code, description: match.description })} />
    <div className={s.field}>
      <label htmlFor={`invoice-item-${index}-hsn`}>HSN code</label>
      <input id={`invoice-item-${index}-hsn`} value={item.hsnCode || ''}
        onChange={(e) => selectCode({ hsnCode: e.target.value })}
        placeholder="Enter or search above" disabled={disabled} />
    </div>
    {suggestion && <small>Suggested HSN {suggestion.hsnCode} · {suggestion.label}. Verify the classification before saving.</small>}
  </div>;
}
