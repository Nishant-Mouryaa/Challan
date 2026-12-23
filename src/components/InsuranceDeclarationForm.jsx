import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import workspace from '../styles/challanWorkspace.module.css';
import wizardStyles from '../styles/invoiceWorkspace.module.css';
import styles from '../styles/insuranceDeclaration.module.css';
import InsuranceDeclarationPreview from './InsuranceDeclarationPreview';
import MobilePreview from './Layout/MobilePreview';
import { authenticatedFetch } from '../lib/supabaseClient';
import { DocumentWizardSteps } from './DocumentFormUI';

const PRINT_CLASS = 'printing-insurance-declaration';
const WIZARD_STEPS = [
  { key: 'declaration', label: 'Declaration & customer' },
  { key: 'shipment', label: 'Shipment' },
  { key: 'insurance', label: 'Insurance' },
  { key: 'goods', label: 'Goods' },
  { key: 'remarks', label: 'Remarks' },
  { key: 'signatures', label: 'Signatures' },
];

const emptyGood = () => ({
  description: '',
  model: '',
  quantity: '1',
  declaredValue: '',
});

const todayIso = () => {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const generateDeclarationNo = () => {
  const date = todayIso().replace(/-/g, '');
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `INS-${date}-${suffix}`;
};

const baseData = () => ({
  declarationNo: generateDeclarationNo(),
  declarationDate: todayIso(),
  customerName: '',
  customerPhone: '',
  cnoteNo: '',
  bookingDate: todayIso(),
  origin: '',
  destination: '',
  transportMode: 'Surface',
  packageCount: '',
  totalWeight: '',
  insuranceStatus: 'not_insured',
  premium: '',
  invoiceReference: '',
  specialHandling: '',
  remarks: '',
  goods: [emptyGood(), emptyGood(), emptyGood()],
  acceptTerms: false,
  customerSignature: '',
  companySignature: '',
  staffName: '',
  signatureDate: todayIso(),
});

const blankData = () => ({
  ...baseData(),
  declarationNo: '',
  declarationDate: '',
  customerName: '',
  customerPhone: '',
  cnoteNo: '',
  bookingDate: '',
  origin: '',
  destination: '',
  transportMode: '',
  packageCount: '',
  totalWeight: '',
  insuranceStatus: '',
  premium: '',
  invoiceReference: '',
  specialHandling: '',
  remarks: '',
  goods: [
    { description: '', model: '', quantity: '', declaredValue: '' },
    { description: '', model: '', quantity: '', declaredValue: '' },
    { description: '', model: '', quantity: '', declaredValue: '' },
  ],
  acceptTerms: false,
  customerSignature: '',
  companySignature: '',
  staffName: '',
  signatureDate: '',
});

const SignaturePad = ({ label, value, onChange, canvasId }) => {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.lineWidth = 2;
    context.lineCap = 'round';
    context.strokeStyle = '#111827';

    if (value) {
      const image = new Image();
      image.onload = () => context.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.src = value;
    }
  }, [value]);

  const point = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const start = (event) => {
    event.preventDefault();
    drawingRef.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const next = point(event);
    context.beginPath();
    context.moveTo(next.x, next.y);
  };

  const move = (event) => {
    if (!drawingRef.current) return;
    event.preventDefault();
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const next = point(event);
    context.lineTo(next.x, next.y);
    context.stroke();
  };

  const stop = (event) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    onChange(canvasRef.current.toDataURL('image/png'));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    onChange('');
  };

  return (
    <div className={styles.signatureField}>
      <div className={styles.signatureLabel}>
        <label htmlFor={canvasId}>{label} (optional)</label>
        <button type="button" className={styles.clearSignature} onClick={clear}>Clear</button>
      </div>
      <canvas
        id={canvasId}
        ref={canvasRef}
        width={560}
        height={150}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerLeave={stop}
        aria-label={label}
      />
    </div>
  );
};

const InsuranceDeclarationForm = ({ initialData = null }) => {
  const [data, setData] = useState(() => {
    if (!initialData) return baseData();
    const merged = { ...baseData(), ...initialData };
    if (!initialData.insuranceStatus) {
      merged.insuranceStatus = initialData.premium ? 'insured' : 'not_insured';
    }
    if (merged.insuranceStatus !== 'insured') merged.premium = '';
    return merged;
  });
  const [savedId, setSavedId] = useState(initialData?.id || null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState({ type: '', text: '' });
  const [portalReady, setPortalReady] = useState(false);
  const [printBlank, setPrintBlank] = useState(false);
  const [step, setStep] = useState(0);
  const formColumnRef = useRef(null);

  const goToStep = (nextStep) => {
    setStep(nextStep);
    formColumnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    const before = () => document.body.classList.add(PRINT_CLASS);
    const after = () => {
      document.body.classList.remove(PRINT_CLASS);
      setPrintBlank(false);
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      after();
    };
  }, []);

  const setField = (field, value) => setData((previous) => ({ ...previous, [field]: value }));

  const setInsuranceStatus = (status) => setData((previous) => ({
    ...previous,
    insuranceStatus: status,
    ...(status === 'not_insured' ? { premium: '' } : {}),
  }));

  const setGood = (index, field, value) => {
    setData((previous) => {
      const goods = previous.goods.slice();
      goods[index] = { ...goods[index], [field]: value };
      return { ...previous, goods };
    });
  };

  const addGood = () => setData((previous) => ({
    ...previous,
    goods: [...previous.goods, emptyGood()],
  }));

  const removeGood = (index) => setData((previous) => ({
    ...previous,
    goods: previous.goods.filter((_, itemIndex) => itemIndex !== index),
  }));

  const handleSave = async () => {
    if (!String(data.customerName || '').trim()) {
      setNotice({ type: 'error', text: 'Enter the customer or sender name.' });
      return;
    }
    if (!String(data.cnoteNo || '').trim()) {
      setNotice({ type: 'error', text: 'Enter the C/N number.' });
      return;
    }
    if (!data.goods?.some((item) => String(item.description || '').trim())) {
      setNotice({ type: 'error', text: 'Add at least one goods description.' });
      return;
    }

    setSaving(true);
    setNotice({ type: '', text: '' });
    try {
      const response = await authenticatedFetch(
        savedId ? `/api/insurance-declarations/${savedId}` : '/api/insurance-declarations',
        {
          method: savedId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to save this declaration.');
      setSavedId(result.id);
      setData((previous) => ({ ...previous, declarationNo: result.declarationNo || previous.declarationNo }));
      setNotice({
        type: 'success',
        text: savedId ? 'Changes saved.' : `Saved declaration ${result.declarationNo || data.declarationNo}.`,
      });
    } catch (error) {
      setNotice({ type: 'error', text: error.message || 'Unable to save this declaration.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    setPrintBlank(false);
    document.body.classList.add(PRINT_CLASS);
    setTimeout(() => window.print(), 0);
  };

  const handlePrintBlank = () => {
    setPrintBlank(true);
    document.body.classList.add(PRINT_CLASS);
    setTimeout(() => window.print(), 100);
  };

  const startNew = () => {
    setSavedId(null);
    setData(baseData());
    setNotice({ type: '', text: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalDeclared = data.goods.reduce(
    (sum, item) => sum + (Number(item.declaredValue) || 0),
    0
  );

  return (
    <div className={workspace.page}>
      <header className={workspace.pageHeader}>
        <div>
          <div className={workspace.eyebrow}>SHIPMENT INSURANCE</div>
          <h1>Declaration Form</h1>
          <p>Record the consignment, declared goods value and signatures, then print or save it.</p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/view-insurance-declarations" className={`${workspace.button} ${workspace.secondaryButton}`}>
            Saved declarations
          </Link>
          <button type="button" className={`${workspace.button} ${workspace.secondaryButton}`} onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : savedId ? 'Save changes' : 'Save'}
          </button>
          <button type="button" className={`${workspace.button} ${workspace.primaryButton}`} onClick={handlePrint}>
            Print declaration
          </button>
          <button type="button" className={`${workspace.button} ${workspace.secondaryButton}`} onClick={handlePrintBlank}>
            Print blank form
          </button>
        </div>
      </header>

      {notice.text && (
        <div className={notice.type === 'error' ? workspace.errorAlert : workspace.successAlert} role={notice.type === 'error' ? 'alert' : 'status'}>
          {notice.text}
          {notice.type === 'success' && (
            <button type="button" className={styles.linkButton} onClick={startNew}>Start new declaration</button>
          )}
        </div>
      )}

      <div className={styles.layout}>
        <div className={styles.formColumn} ref={formColumnRef}>
          <DocumentWizardSteps
            steps={WIZARD_STEPS}
            activeStep={step}
            onStepChange={goToStep}
            label="Insurance declaration steps"
          />

          <div className={styles.wizardSteps}>
          <div hidden={step !== 0}>
          <section className={styles.card}>
            <h2>Declaration &amp; customer</h2>
            <div className={styles.grid}>
              <label><span>Declaration no.</span><input value={data.declarationNo} onChange={(e) => setField('declarationNo', e.target.value)} /></label>
              <label><span>Declaration date</span><input type="date" value={data.declarationDate} onChange={(e) => setField('declarationDate', e.target.value)} /></label>
              <label><span>Customer / sender name *</span><input value={data.customerName} onChange={(e) => setField('customerName', e.target.value)} /></label>
              <label><span>Mobile / phone</span><input value={data.customerPhone} onChange={(e) => setField('customerPhone', e.target.value)} /></label>
            </div>
          </section>
          </div>

          <div hidden={step !== 1}>
          <section className={styles.card}>
            <h2>Shipment details</h2>
            <div className={styles.grid}>
              <label><span>C/N / consignment no. *</span><input value={data.cnoteNo} onChange={(e) => setField('cnoteNo', e.target.value)} /></label>
              <label><span>Booking date</span><input type="date" value={data.bookingDate} onChange={(e) => setField('bookingDate', e.target.value)} /></label>
              <label><span>Origin</span><input value={data.origin} onChange={(e) => setField('origin', e.target.value)} /></label>
              <label><span>Destination</span><input value={data.destination} onChange={(e) => setField('destination', e.target.value)} /></label>
              <label><span>Mode of transport</span><select value={data.transportMode} onChange={(e) => setField('transportMode', e.target.value)}><option>Surface</option><option>Air</option><option>Express</option><option>Train</option><option>Sea</option></select></label>
              <label><span>No. of packages</span><input inputMode="numeric" value={data.packageCount} onChange={(e) => setField('packageCount', e.target.value)} /></label>
              <label><span>Total weight (kg)</span><input inputMode="decimal" value={data.totalWeight} onChange={(e) => setField('totalWeight', e.target.value)} /></label>
              <label><span>Invoice / purchase reference</span><input value={data.invoiceReference} onChange={(e) => setField('invoiceReference', e.target.value)} placeholder="Invoice, bill or purchase proof ref." /></label>
            </div>
          </section>
          </div>

          <div hidden={step !== 2}>
          <section className={`${styles.card} ${styles.insuranceCard}`} aria-labelledby="insurance-option-heading">
            <div className={styles.insuranceHeading}>
              <div>
                <h2 id="insurance-option-heading">Insurance option</h2>
                <p>Ask the customer whether they want insurance for this shipment.</p>
              </div>
              <span className={`${styles.statusBadge} ${data.insuranceStatus === 'insured' ? styles.statusInsured : styles.statusNotInsured}`}>
                {data.insuranceStatus === 'insured' ? 'Insured' : 'Not insured'}
              </span>
            </div>

            <div className={styles.insuranceBody}>
              <div className={styles.insuranceChoices} role="radiogroup" aria-label="Insurance option">
                <label className={`${styles.insuranceChoice} ${data.insuranceStatus === 'insured' ? styles.choiceActive : ''}`}>
                  <input type="radio" name="insuranceStatus" checked={data.insuranceStatus === 'insured'} onChange={() => setInsuranceStatus('insured')} />
                  <span className={styles.choiceIndicator} aria-hidden="true" />
                  <span className={styles.choiceText}>
                    <strong>Yes, insure this shipment</strong>
                    <small>Insurance details and premium will be recorded.</small>
                  </span>
                </label>
                <label className={`${styles.insuranceChoice} ${data.insuranceStatus === 'not_insured' ? styles.choiceActive : ''}`}>
                  <input type="radio" name="insuranceStatus" checked={data.insuranceStatus === 'not_insured'} onChange={() => setInsuranceStatus('not_insured')} />
                  <span className={styles.choiceIndicator} aria-hidden="true" />
                  <span className={styles.choiceText}>
                    <strong>No, do not insure</strong>
                    <small>Premium and insured coverage fields will be left out.</small>
                  </span>
                </label>
              </div>

              {data.insuranceStatus === 'insured' ? (
                <div className={styles.insuredFields}>
                  <div className={styles.grid}>
                    <label>
                      <span>Insurance premium</span>
                      <span className={styles.inputPrefix}>
                        <b aria-hidden="true">₹</b>
                        <input inputMode="decimal" value={data.premium} onChange={(e) => setField('premium', e.target.value)} placeholder="0.00" />
                      </span>
                    </label>
                  </div>
                  <label className={styles.fullField}>
                    <span>Special handling or high-risk notes</span>
                    <textarea rows={3} value={data.specialHandling} onChange={(e) => setField('specialHandling', e.target.value)} placeholder="Fragile item, battery, sensitive equipment…" />
                  </label>
                </div>
              ) : (
                <div className={styles.noInsuranceNote}>
                  No insurance premium or insured coverage is included in this declaration.
                </div>
              )}
            </div>
          </section>
          </div>

          <div hidden={step !== 3}>
          <section className={styles.card}>
            <div className={styles.cardHeader}>
              <h2>Goods details</h2>
              <button type="button" className={styles.addButton} onClick={addGood}>+ Add goods row</button>
            </div>
            <div className={styles.goodsEditor}>
              {data.goods.map((item, index) => (
                <div className={styles.goodRow} key={index}>
                  <label><span>Description *</span><input value={item.description} onChange={(e) => setGood(index, 'description', e.target.value)} placeholder="Laptop, phone, equipment…" /></label>
                  <label><span>Make / model / serial no.</span><input value={item.model} onChange={(e) => setGood(index, 'model', e.target.value)} /></label>
                  <label><span>Qty.</span><input inputMode="numeric" value={item.quantity} onChange={(e) => setGood(index, 'quantity', e.target.value)} /></label>
                  <label><span>Declared value (₹)</span><input inputMode="decimal" value={item.declaredValue} onChange={(e) => setGood(index, 'declaredValue', e.target.value)} /></label>
                  <button type="button" className={styles.removeRow} onClick={() => removeGood(index)} disabled={data.goods.length === 1} aria-label={`Remove goods row ${index + 1}`}>×</button>
                </div>
              ))}
            </div>
            <div className={styles.totalValue}>Total declared value: <strong>₹ {totalDeclared.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong></div>
          </section>
          </div>

          <div hidden={step !== 4}>
          <section className={styles.card}>
            <h2>Additional remarks</h2>
            <label className={styles.fullField}><span>Important booking notes</span><textarea rows={3} value={data.remarks} onChange={(e) => setField('remarks', e.target.value)} placeholder="Existing damage, proof provided, packing details or other important information…" /></label>
          </section>
          </div>

          <div hidden={step !== 5}>
          <section className={styles.card}>
            <h2>Declaration and signatures</h2>
            <label className={styles.acceptBox}>
              <input type="checkbox" checked={data.acceptTerms} onChange={(e) => setField('acceptTerms', e.target.checked)} />
              <span>The customer confirms the declared value and goods details are accurate.</span>
            </label>
            <div className={styles.signatureGrid}>
              <SignaturePad label="Customer / sender digital signature" canvasId="customer-signature" value={data.customerSignature} onChange={(value) => setField('customerSignature', value)} />
              <div>
                <label className={styles.staffField}><span>Prepared / signed by</span><input value={data.staffName} onChange={(e) => setField('staffName', e.target.value)} /></label>
                <SignaturePad label="Carrier / office digital signature" canvasId="company-signature" value={data.companySignature} onChange={(value) => setField('companySignature', value)} />
              </div>
            </div>
            <label className={styles.dateField}><span>Signature date</span><input type="date" value={data.signatureDate} onChange={(e) => setField('signatureDate', e.target.value)} /></label>
          </section>
          </div>
          </div>

          <div className={wizardStyles.wizardActions}>
            <button
              type="button"
              className={`${wizardStyles.button} ${wizardStyles.secondaryButton}`}
              disabled={step === 0}
              onClick={() => goToStep(step - 1)}
            >
              Previous
            </button>
            <span>Step {step + 1} of {WIZARD_STEPS.length}</span>
            {step < WIZARD_STEPS.length - 1 && (
              <button
                type="button"
                className={`${wizardStyles.button} ${wizardStyles.primaryButton}`}
                onClick={() => goToStep(step + 1)}
              >
                Next: {WIZARD_STEPS[step + 1].label}
              </button>
            )}
          </div>
        </div>

        <aside className={styles.previewColumn}>
          <div className={styles.previewSticky}>
            <h2>Print preview</h2>
            <MobilePreview>
              <div className={styles.previewFrame}>
                <InsuranceDeclarationPreview data={data} />
              </div>
            </MobilePreview>
          </div>
        </aside>
      </div>

      {portalReady &&
        createPortal(
          <div className={styles.printPortal}>
            <InsuranceDeclarationPreview data={printBlank ? blankData() : data} forPrint isBlank={printBlank} />
          </div>,
          document.body
        )}
    </div>
  );
};

export default InsuranceDeclarationForm;
