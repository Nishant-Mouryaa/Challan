import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export default function PostBarcodeCamera({ onScan }) {
  const videoRef = useRef(null);
  const scanRef = useRef(onScan);
  const [error, setError] = useState('');
  useEffect(() => { scanRef.current = onScan; }, [onScan]);

  useEffect(() => {
    let controls;
    let stopped = false;
    const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128]]]);
    new BrowserMultiFormatReader(hints)
      .decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } } },
        videoRef.current,
        (result) => { if (result && !stopped) scanRef.current(result.getText()); },
      )
      .then((c) => { if (stopped) c.stop(); else controls = c; })
      .catch(() => setError('Camera unavailable. Allow camera access over HTTPS, or type the number.'));
    return () => { stopped = true; controls?.stop(); };
  }, []);

  if (error) return <p role="alert">{error}</p>;
  return <video ref={videoRef} muted playsInline style={{ width: '100%', maxWidth: 520, borderRadius: 8 }} />;
}
