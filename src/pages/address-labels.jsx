import React, { useState } from 'react';
import Head from 'next/head';
import MainLayout from '../components/Layout/MainLayout';
import { createAddressLabel, DEFAULT_LABEL_FONT, labelFontSize } from '../utils/addressLabel.mjs';
import { buildTsplJob, drawLabel, packBitmap, DOTS_WIDTH, DOTS_HEIGHT } from '../utils/tsplLabel.mjs';
import { canPrintDirect, forgetPrinter, getPrinterPort, sendToPrinter } from '../utils/bluetoothPrinter.mjs';
import { canUseBle, forgetBlePrinter, getBlePrinter, sendOverBle } from '../utils/blePrinter.mjs';
import s from '../styles/addressLabels.module.css';

const initial = { name: '', company: '', address: '', city: '', state: '', pin: '', phone: '', sender: '', tracking: '', fontSize: DEFAULT_LABEL_FONT };
const fields = [['name', 'Receiver name'], ['company', 'Company'], ['address', 'Street / building address'],
  ['city', 'City'], ['state', 'State'], ['pin', 'PIN code'], ['phone', 'Phone'], ['sender', 'Sender details'], ['tracking', 'Tracking number']];

export default function AddressLabels() {
  const [label, setLabel] = useState(initial);
  const [preview, setPreview] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState([]);
  const [loaded, setLoaded] = useState(false);
  React.useEffect(() => {
    try { setSaved(JSON.parse(localStorage.getItem('easyop-address-labels') || '[]')); } catch {}
    setLoaded(true);
  }, []);
  React.useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const makePdf = async () => {
    if ((!label.name.trim() && !label.company.trim()) || !label.address.trim() || !label.city.trim())
      throw new Error('Enter a receiver or company, street address and city.');
    const { jsPDF } = await import('jspdf');
    return createAddressLabel(jsPDF, label);
  };
  const run = async (action) => {
    setBusy(true); setNotice('');
    try {
      const pdf = await makePdf();
      if (action === 'preview') setPreview(URL.createObjectURL(pdf.output('blob')));
      if (action === 'download') pdf.save('address-label.pdf');
      if (action === 'share') {
        const file = new File([pdf.output('blob')], 'address-label.pdf', { type: 'application/pdf' });
        if (!navigator.canShare?.({ files: [file] })) throw new Error('File sharing is unavailable here. Download the PDF and open it in your printing app.');
        await navigator.share({ files: [file], title: 'Address label' });
      }
    } catch (e) { if (e.name !== 'AbortError') setNotice(e.message); }
    finally { setBusy(false); }
  };
  const print = async (paired) => {
    setBusy(true); setNotice('');
    try {
      if ((!label.name.trim() && !label.company.trim()) || !label.address.trim() || !label.city.trim())
        throw new Error('Enter a receiver or company, street address and city.');
      if (!(paired ? canPrintDirect() : canUseBle())) throw new Error('Direct printing needs an up-to-date Chrome on Android or a computer.');
      const canvas = document.createElement('canvas');
      canvas.width = DOTS_WIDTH; canvas.height = DOTS_HEIGHT;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      drawLabel(ctx, label);
      const bitmap = packBitmap(ctx.getImageData(0, 0, DOTS_WIDTH, DOTS_HEIGHT).data, DOTS_WIDTH, DOTS_HEIGHT);
      const target = paired ? await getPrinterPort() : await getBlePrinter();
      setNotice('Sending to printer…');
      await (paired ? sendToPrinter : sendOverBle)(target, buildTsplJob(bitmap));
      setNotice('Label sent to printer.');
    } catch (e) {
      setNotice(e.name === 'NotFoundError' ? 'No printer selected. Check it is on and not connected to another app.' : e.message);
    } finally { setBusy(false); }
  };
  const store = (items) => {
    try { localStorage.setItem('easyop-address-labels', JSON.stringify(items)); setSaved(items); }
    catch { setNotice('Unable to save addresses on this device.'); }
  };
  return <MainLayout><Head><title>Address labels — easyOp</title></Head>
    <div className={s.page}>
      <header className={s.intro}><span>Shipment tools</span><h1>Address labels</h1><p>Prepare 3 × 4 inch stickers for your TVS MLP 360.</p></header>
      <section className={s.card}>
        <div className={s.grid}>{fields.map(([key, title]) => <label key={key}>{title}
          {['address', 'sender'].includes(key)
            ? <textarea value={label[key]} onChange={(e) => setLabel({ ...label, [key]: e.target.value })} />
            : <input type={key === 'phone' ? 'tel' : 'text'} inputMode={key === 'pin' ? 'numeric' : undefined} value={label[key] || ''} onChange={(e) => setLabel({ ...label, [key]: e.target.value })} />}
        </label>)}</div>
        <div className={s.fontControl}>
          <div><strong>Label font size</strong><small>Applied to the PDF and Bluetooth print.</small></div>
          <div className={s.stepper}>
            <button type="button" aria-label="Decrease font size" disabled={labelFontSize(label.fontSize) <= 8} onClick={() => setLabel({ ...label, fontSize: labelFontSize(label.fontSize) - 1 })}>−</button>
            <output aria-live="polite">{labelFontSize(label.fontSize)} pt</output>
            <button type="button" aria-label="Increase font size" disabled={labelFontSize(label.fontSize) >= 18} onClick={() => setLabel({ ...label, fontSize: labelFontSize(label.fontSize) + 1 })}>+</button>
          </div>
        </div>
        <div className={s.actions}>
          <button disabled={busy} onClick={() => print(false)}>Print to TVS (Bluetooth)</button>
          <button disabled={busy} onClick={() => print(true)}>Print via paired printer</button>
          <button disabled={busy} onClick={() => run('preview')}>Preview PDF</button>
          <button disabled={busy} onClick={() => run('share')}>Share PDF</button>
          <button disabled={busy} onClick={() => run('download')}>Download PDF</button>
          <button disabled={!loaded || !label.address.trim()} onClick={() => store([...saved, { ...label }])}>Save address on this device</button>
          <button disabled={busy} onClick={async () => {
            forgetBlePrinter();
            if (canPrintDirect()) await forgetPrinter(); setNotice('Printer cleared. Tap Print to choose again.');
          }}>Change printer</button>
          <button onClick={() => { setLabel({ ...initial, sender: label.sender, fontSize: labelFontSize(label.fontSize) }); setPreview(''); }}>Clear receiver</button>
        </div>
        <p role="status">{notice}</p>
      </section>
      <section className={s.card}><h2>Live sticker preview</h2>
        <div className={s.sticker} style={{ '--label-font': labelFontSize(label.fontSize) + 'pt' }}>
          <strong>TO</strong>
          {[label.name, label.company, label.address, [label.city, label.state, label.pin].filter(Boolean).join(', '), label.phone && 'Phone: ' + label.phone]
            .filter(Boolean).map((line, i) => <div key={i}>{line}</div>)}
          {label.sender && <><strong>FROM</strong><div>{label.sender}</div></>}
          {label.tracking && <div className={s.tracking}>Tracking: {label.tracking}</div>}
        </div>
      </section>
      {preview && <section className={s.card}><h2>Label preview</h2><p>Preview reflects the last generated PDF.</p>
        <iframe title="Address label PDF preview" src={preview} className={s.preview} /></section>}
      <section className={s.card}><h2>Printing on Android</h2>
        <p>Turn on the TVS MLP 360, open this page in Chrome, tap Print to TVS and select the printer. Allow Chrome the Nearby devices permission. If it is not listed, pair it in Android settings and use Print via paired printer.</p>
        <p>If direct printing is unavailable, share or download the PDF and print it from an app that supports your printer.</p>
      </section>
      <section className={s.card}><h2>Addresses saved on this device</h2>
        {!saved.length && <p>No saved addresses.</p>}
        {saved.map((item, i) => <div className={s.actions} key={i}><span>{item.name || item.company || item.address}</span>
        <button onClick={() => { setLabel({ ...initial, ...item }); setPreview(''); }}>Use</button>
          <button onClick={() => store(saved.filter((_, n) => n !== i))}>Delete</button></div>)}
      </section>
    </div>
  </MainLayout>;
}
