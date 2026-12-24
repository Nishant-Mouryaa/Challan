import React, { useEffect, useRef, useState } from 'react';

let readerPromise;
// Loaded on demand; the decoder file is served from /public.
const loadReader = () => {
  readerPromise ||= import('zxing-wasm/reader').then((lib) => {
    lib.prepareZXingModule({ overrides: { locateFile: (file) => `/${file}` } });
    return lib;
  });
  return readerPromise;
};

async function decode(source, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, width, height);
  const { readBarcodes } = await loadReader();
  const found = await readBarcodes(context.getImageData(0, 0, width, height), {
    formats: ['Code128'], tryHarder: true,
  });
  return found[0]?.text || '';
}

export default function PostBarcodeCamera({ onScan }) {
  const videoRef = useRef(null);
  const scanRef = useRef(onScan);
  const [status, setStatus] = useState('Starting camera…');
  useEffect(() => { scanRef.current = onScan; }, [onScan]);

  useEffect(() => {
    let stopped = false, stream, timer;
    const tick = async () => {
      const video = videoRef.current;
      try {
        if (video?.videoWidth) {
          const code = await decode(video, video.videoWidth, video.videoHeight);
          if (code && !stopped) {
            setStatus(`Read ${code}`);
            scanRef.current(code);
          }
        }
      } catch (error) {
        setStatus(`Barcode reader failed: ${error.message}`);
      }
      if (!stopped) timer = setTimeout(tick, 200);
    };
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setStatus('Fill the width of the picture with the barcode and hold steady.');
        tick();
      } catch {
        setStatus('Camera unavailable. Use a photo or type the number.');
      }
    };
    start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const fromPhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const image = await createImageBitmap(file);
      const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
      const code = await decode(image, Math.round(image.width * scale), Math.round(image.height * scale));
      setStatus(code ? `Read ${code}` : 'No barcode found. Take a closer, sharper photo.');
      if (code) scanRef.current(code);
    } catch (error) {
      setStatus(`Could not read the photo: ${error.message}`);
    }
  };

  return (
    <div>
      <video ref={videoRef} muted playsInline style={{ width: '100%', maxWidth: 520, borderRadius: 8 }} />
      <p role="status">{status}</p>
      <p><label>Not reading? Take a photo instead <input type="file" accept="image/*" capture="environment" onChange={fromPhoto} /></label></p>
    </div>
  );
}
