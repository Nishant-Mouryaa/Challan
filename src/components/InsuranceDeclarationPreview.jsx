import React, { useLayoutEffect, useRef, useState } from 'react';
import styles from '../styles/insuranceDeclaration.module.css';

const valueText = (value) => {
  if (value === null || value === undefined || String(value).trim() === '') return '';
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '';
};

const PAPER_WIDTH_PX = (210 / 25.4) * 96;

const InsuranceDeclarationPreview = ({ data, forPrint = false, isBlank = false }) => {
  const goods = data.goods || [];
  const total = goods.reduce((sum, item) => sum + (Number(item.declaredValue) || 0), 0);
  const scalerRef = useRef(null);
  const paperRef = useRef(null);
  const [scale, setScale] = useState(0.45);
  const [height, setHeight] = useState(0);

  // Fit the A4 page to whatever width the preview column has, so it never overflows.
  useLayoutEffect(() => {
    if (forPrint || !scalerRef.current) return undefined;
    const fit = () => {
      const width = scalerRef.current.clientWidth;
      if (!width) return;
      const next = Math.min(1, width / PAPER_WIDTH_PX);
      setScale(next);
      if (paperRef.current) setHeight(paperRef.current.offsetHeight * next);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(scalerRef.current);
    if (paperRef.current) observer.observe(paperRef.current);
    return () => observer.disconnect();
  }, [forPrint]);

  const paper = (
    <div
      ref={forPrint ? undefined : paperRef}
      className={`${styles.paper} ${forPrint ? styles.paperPrint : styles.paperScreen}`}
      style={forPrint ? undefined : { transform: `scale(${scale})` }}
    >
      <header className={styles.documentHeader}>
        <div>
          <div className={styles.brand}>Aryan Express Service</div>
          <div className={styles.documentType}>DECLARATION  FORM</div>
        </div>
        <div className={styles.documentNo}>
          <span>Declaration No.</span>
          <strong>{data.declarationNo}</strong>
          <span>Date</span>
          <strong>{data.declarationDate}</strong>
        </div>
      </header>

      <section className={styles.section}>
        <h2>1. Shipment details</h2>
        <div className={styles.detailsGrid}>
          <div><span>Customer name</span><strong>{data.customerName}</strong></div>
          <div><span>Mobile / phone</span><strong>{data.customerPhone}</strong></div>
          <div><span>C/N No.</span><strong>{data.cnoteNo}</strong></div>
          <div><span>Booking date</span><strong>{data.bookingDate}</strong></div>
          <div><span>Origin</span><strong>{data.origin}</strong></div>
          <div><span>Destination</span><strong>{data.destination}</strong></div>
          <div><span>Mode of transport</span><strong>{data.transportMode}</strong></div>
          <div><span>No. of packages</span><strong>{data.packageCount}</strong></div>
          <div><span>Total weight (kg)</span><strong>{data.totalWeight}</strong></div>
          <div><span>Invoice / purchase ref.</span><strong>{data.invoiceReference}</strong></div>
        </div>
      </section>

      <section className={styles.section}>
        <h2>2. Insurance option</h2>
        <div className={styles.insuranceSummary}>
          <div><span>Status</span><strong className={data.insuranceStatus === 'insured' ? styles.summaryInsured : data.insuranceStatus === 'not_insured' ? styles.summaryNotInsured : styles.summaryPending}>
            {data.insuranceStatus === 'insured'
              ? 'INSURED'
              : data.insuranceStatus === 'not_insured'
                ? 'NOT INSURED'
                : '☐ Insured\u00a0\u00a0\u00a0\u00a0☐ Not insured'}
          </strong></div>
          {data.insuranceStatus === 'insured' ? (
            <>
              <div><span>Premium (₹)</span><strong>{valueText(data.premium)}</strong></div>
              {data.specialHandling && <div className={styles.summaryWide}><span>Special handling</span><strong>{data.specialHandling}</strong></div>}
            </>
          ) : data.insuranceStatus === 'not_insured' ? (
            <div><span>Customer choice</span><strong>Insurance declined</strong></div>
          ) : <div><span>Premium (₹)</span><strong>&nbsp;</strong></div>}
        </div>
      </section>

      <section className={styles.section}>
        <h2>3. Goods and declared value</h2>
        <table className={styles.goodsTable}>
          <thead>
            <tr>
              <th>Sr.</th>
              <th>Goods / product description</th>
              <th>Make / model / serial no.</th>
              <th>Qty.</th>
              <th>Declared value (₹)</th>
            </tr>
          </thead>
          <tbody>
            {goods.map((item, index) => (
              <tr key={index}>
                <td>{index + 1}</td>
                <td>{item.description}</td>
                <td>{item.model}</td>
                <td>{item.quantity}</td>
                <td>{valueText(item.declaredValue)}</td>
              </tr>
            ))}
            {goods.length < 3 && Array.from({ length: 3 - goods.length }, (_, index) => (
              <tr key={`blank-${index}`}><td>&nbsp;</td><td /><td /><td /><td /></tr>
            ))}
            <tr className={styles.totalRow}>
              <td colSpan={4}>TOTAL DECLARED VALUE</td>
              <td>{isBlank ? '' : `₹ ${valueText(total)}`}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className={styles.section}>
        <h2>4. Declaration and acknowledgement</h2>
        <p className={styles.statement}>
          I/We declare that the above particulars are true and complete. I/We confirm that the value
          declared is the actual value of the goods being consigned and that the goods have been
          properly packed for transportation. {data.insuranceStatus === 'insured'
            ? 'I/We understand that insurance cover is subject to acceptance, policy terms and proof of loss or damage.'
            : data.insuranceStatus === 'not_insured'
              ? 'I/We confirm that insurance was offered and declined by the customer.'
              : 'Insurance choice: ☐ Insured  ☐ Not insured.'} I/We authorise
          the carrier to record this declaration with the booking.
        </p>
        {data.remarks && <div className={styles.remarksPrint}><strong>Additional remarks:</strong> {data.remarks}</div>}
        <div className={styles.checkboxRow}>
          <span className={styles.checkbox}>{data.acceptTerms ? '✓' : ''}</span>
          <span>The customer has read and accepted the above declaration.</span>
        </div>
      </section>

      <section className={styles.signatureRow}>
        <div className={styles.signatureBox}>
          <div className={styles.digitalSignatureSpace}>
            {data.customerSignature && <img src={data.customerSignature} alt="Customer digital signature" />}
          </div>
          <div className={styles.signatureName}>{data.customerName}</div>
          <div className={styles.physicalSignatureSpace}>Physical signature</div>
          <div className={styles.signatureLine}>Customer / Sender</div>
          <div>Date: {data.signatureDate}</div>
        </div>
        <div className={styles.signatureBox}>
          <div className={styles.digitalSignatureSpace}>
            {data.companySignature && <img src={data.companySignature} alt="Carrier/office digital signature" />}
          </div>
          <div className={styles.signatureName}>{data.staffName}</div>
          <div className={styles.physicalSignatureSpace}>Physical signature</div>
          <div className={styles.signatureLine}>Carrier / Office</div>
          <div>Date: {data.signatureDate}</div>
        </div>
      </section>

      <footer className={styles.documentFooter}>
        Original: Customer &nbsp;&nbsp;|&nbsp;&nbsp; Copy: Office records
      </footer>
    </div>
  );

  if (forPrint) return paper;
  return (
    <div ref={scalerRef} className={styles.previewScaler} style={{ height: height || undefined }}>
      {paper}
    </div>
  );
};

export default InsuranceDeclarationPreview;
