import React from 'react';
import styles from '../styles/insuranceDeclaration.module.css';

const valueText = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '';
};

const InsuranceDeclarationPreview = ({ data, forPrint = false }) => {
  const goods = data.goods || [];
  const total = goods.reduce((sum, item) => sum + (Number(item.declaredValue) || 0), 0);

  return (
    <div className={`${styles.paper} ${forPrint ? styles.paperPrint : styles.paperScreen}`}>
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
          <div><span>Status</span><strong className={data.insuranceStatus === 'insured' ? styles.summaryInsured : styles.summaryNotInsured}>
            {data.insuranceStatus === 'insured'
              ? 'INSURED'
              : data.insuranceStatus === 'not_insured'
                ? 'NOT INSURED'
                : '____________'}
          </strong></div>
          {data.insuranceStatus === 'insured' ? (
            <>
              <div><span>Premium (₹)</span><strong>{valueText(data.premium)}</strong></div>
              {data.specialHandling && <div className={styles.summaryWide}><span>Special handling</span><strong>{data.specialHandling}</strong></div>}
            </>
          ) : data.insuranceStatus === 'not_insured' ? (
            <div className={styles.summaryWide}><span>Customer choice</span><strong>Customer declined insurance coverage.</strong></div>
          ) : <div className={styles.summaryWide}><span>Customer choice</span><strong>☐ Insured &nbsp;&nbsp; ☐ Not insured</strong></div>}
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
              <td>₹ {valueText(total)}</td>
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

      <section className={styles.signatureGrid}>
        <div className={styles.signatureBox}>
          {data.customerSignature && <img src={data.customerSignature} alt="Customer signature" />}
          <div className={styles.signatureName}>{data.customerName}</div>
          <div className={styles.physicalSignatureSpace}>Physical signature</div>
          <div className={styles.signatureLine}>Customer / Sender</div>
          <div>Date: {data.signatureDate}</div>
        </div>
        <div className={styles.signatureBox}>
          {data.companySignature && <img src={data.companySignature} alt="Carrier/office signature" />}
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
};

export default InsuranceDeclarationPreview;
