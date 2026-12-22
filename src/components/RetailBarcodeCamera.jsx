import React, { useEffect, useRef, useState } from 'react';
import { decodeRetailFrame, normalizeBarcode } from '../utils/retailBarcode.mjs';
import s from '../styles/productScanner.module.css';

export default function RetailBarcodeCamera({ onScan }) {
  const videoRef = useRef(null);
  const scanRef = useRef(onScan);
  const [error, setError] = useState('');
  useEffect(() => { scanRef.current = onScan; }, [onScan]);

  useEffect(() => {
    let stopped = false, stream, timer;
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera access requires HTTPS or localhost.');
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        let detector;
        if ('BarcodeDetector' in window) {
          try {
            const formats = await window.BarcodeDetector.getSupportedFormats();
            const supported = ['ean_13', 'ean_8', 'upc_a', 'itf'].filter((f) => formats.includes(f));
            if (supported.length) detector = new window.BarcodeDetector({ formats: supported });
          } catch { /* Use the canvas decoder. */ }
        }
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const tick = async () => {
          if (stopped) return;
          try {
            let code = '';
            if (video.readyState >= 2) {
              if (detector) {
                try {
                  const results = await detector.detect(video);
                  code = results.find((result) => normalizeBarcode(result.rawValue))?.rawValue || '';
                } catch { detector = null; }
              }
              if (!code && !detector && context) {
                canvas.width = Math.min(video.videoWidth, 960);
                canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
                if (canvas.width && canvas.height) {
                  context.drawImage(video, 0, 0, canvas.width, canvas.height);
                  code = decodeRetailFrame(context.getImageData(0, 0, canvas.width, canvas.height));
                }
              }
            }
            if (code && !stopped) {
              stopped = true;
              stream.getTracks().forEach((track) => track.stop());
              scanRef.current(code);
              return;
            }
          } catch { /* Try the next frame. */ }
          if (!stopped) timer = window.setTimeout(tick, 250);
        };
        if (!stopped) tick();
      } catch (err) {
        if (!stopped) setError(err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Enter the barcode below instead.'
          : err.message || 'Camera unavailable. Enter the barcode below.');
        stream?.getTracks().forEach((track) => track.stop());
      }
    };
    start();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <div>
      <div className={s.cameraFrame}>
        <video ref={videoRef} muted playsInline className={s.video} />
        <span className={s.scanGuide} aria-hidden="true" />
      </div>
      {error ? <p role="alert" className={s.error}>{error}</p>
        : <p className={s.hint}>Hold the barcode horizontally inside the guide in good light.</p>}
    </div>
  );
}
