import React, { useEffect, useRef, useState } from 'react';
import s from '../styles/productScanner.module.css';

export default function ProductLabelReader({ onText }) {
  const workerRef = useRef(null);
  const mounted = useRef(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const read = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) {
      setError('Choose an image smaller than 12 MB.');
      return;
    }
    setBusy(true);
    setError('');
    setText('');
    let worker;
    try {
      const { createWorker } = await import('tesseract.js');
      const base = process.env.NEXT_PUBLIC_OCR_BASE;
      worker = await createWorker('eng', 1, base ? {
        workerPath: `${base}/worker.min.js`, corePath: `${base}/core`, langPath: `${base}/lang`,
      } : {});
      if (!mounted.current) return;
      workerRef.current = worker;
      const { data } = await worker.recognize(file);
      if (mounted.current) {
        if (!data.text.trim()) setError('No text detected. Try a clearer label photo.');
        else setText(data.text.trim());
      }
    } catch {
      if (mounted.current) setError('Could not read the label. Enter the product description manually.');
    } finally {
      if (worker) await worker.terminate().catch(() => {});
      workerRef.current = null;
      if (mounted.current) setBusy(false);
    }
  };

  return (
    <details className={s.labelReader}>
      <summary>Read a product label photo</summary>
      <p className={s.hint}>Use a clear photo of the product name or model label. OCR may download language files on first use.</p>
      <label className={s.field}>Choose label photo
        <input type="file" accept="image/*" disabled={busy} onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          read(file);
        }} />
      </label>
      {busy && <p role="status">Reading label…</p>}
      {error && <p className={s.error} role="alert">{error}</p>}
      {text && <>
        <label className={s.field}>Recognized text
          <textarea value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <button type="button" className={s.secondary} disabled={!text.trim()}
          onClick={() => onText(text.trim().replace(/\s+/g, ' ').slice(0, 500))}>
          Use text as description
        </button>
      </>}
    </details>
  );
}
