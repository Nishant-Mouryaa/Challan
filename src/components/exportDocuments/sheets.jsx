import React from 'react';
import d from "../../styles/docs.module.css";

export const CertificateSheet = ({ d: cert }) => (
  <div className={d.cBox}>
    <div className={d.cTitle}>
      Shipper&apos;s Certification for Non - Hazardous Cargo
    </div>

    <div className={d.cAwb}>
      <div className={d.cAwbL}>
        <div>AWB No : {cert.awbNo}</div>
        <div>MAWB no. {cert.mawbNo}</div>
      </div>

      <div className={d.cAwbM}>
        <div>Airport of Dep.</div>
        <div>{cert.depAirport}</div>
        <div>{cert.depCountry}</div>
      </div>

      <div className={d.cAwbR}>
        <div>Airport of Dest.</div>
        <div>{cert.destAirport}</div>
      </div>
    </div>

    <div className={d.cStatement}>{cert.statement}</div>

    <div className={d.cHead}>
      <div className={d.pre}>
        {'Marks and\nNumber of\nPackages'}
      </div>

      <div className={`${d.cVl} ${d.pre}`}>
        {
          'Proper description of goods / give technical name\n(Trade Names not Permitted)'
        }
      </div>

      <div className={`${d.center} ${d.pre}`}>
        {'Net Quantity\nPer Package'}
      </div>
    </div>

    <div className={d.cBody}>
      <div className={d.cLeft}>
        <div className={d.pre}>
          {`${cert.shipper || ''}\n\n${cert.consignee || ''}`}
        </div>

        <div className={d.cInv}>
          <div>Invoice No : {cert.invoiceNo}</div>
          <div>Total No Of Package : {cert.totalPackages}</div>
        </div>
      </div>

      <div className={`${d.cMid} ${d.pre}`}>
        {cert.goods}
      </div>

      <div className={d.cRight}>
        <div>
          NET WEIGHT: <span className={d.kgs}>KGS</span>
        </div>

        <div className={d.center}>{cert.netWeight}</div>

        <div className={d.gap} />

        <div>
          GROSS WEIGHT: <span className={d.kgs}>KGS</span>
        </div>

        <div className={d.center}>{cert.grossWeight}</div>
      </div>

      <div className={d.cSign}>
        <div className={d.sRow}>
          <div className={d.sLabel}>NAME</div>
          <div className={d.sVal}>{cert.signerName}</div>
        </div>

        <div className={d.sRow}>
          <div className={d.sLabel}>DESIGNATION</div>

          <div className={`${d.sVal} ${d.italic}`}>
            {cert.signerDesignation}
          </div>
        </div>

        <div className={d.sStamp}>
          SIGNATURE &amp; COMPANY STAMP
        </div>
      </div>
    </div>

    <div className={d.cFoot}>{cert.footer}</div>
  </div>
);

/* =========================================================
   EXISTING DHL AUTHORIZATION TEMPLATE
   ========================================================= */

export const AuthorisationSheet = ({ d: letter }) => {
  const paragraphs = String(letter.body || '')
    .split(/\n\s*\n/)
    .filter(Boolean);

  return (
    <div className={d.letter}>
      <div className={d.lTitle}>
        Authorization for Export shipment
      </div>

      <div className={d.lSub}>
        To whomsoever it may concern
      </div>

      {paragraphs.map((paragraph, index) => (
        <p key={index} className={d.lPara}>
          {paragraph}
        </p>
      ))}

      <div className={d.lThanks}>Thanking you,</div>
      <div className={d.lYours}>Yours sincerely,</div>

      <div className={d.lBoxes}>
        <div className={d.lBox}>
          <div>Company Name: {letter.company}</div>
          <div>GSTIN : {letter.gstin}</div>
          <div>Signature:</div>
          <div>Name: {letter.signerName}</div>
          <div>Designation: {letter.designation}</div>
          <div>Date: {letter.date}</div>
          <div>Mobile No: {letter.mobile}</div>
          <div>Company Stamp</div>
        </div>

        <div className={d.lBox}>
          <div>Individual Shipper Name :</div>

          <div>
            KYC Document :
            <br />
            KYC Document No:
            <br />
            ADHAR CARD NO :
          </div>

          <div>Signature:</div>

          <div>
            Date:
            <br />
            Mobile No:
          </div>
        </div>
      </div>
    </div>
  );
};

export const FedExAuthorisationSheet = ({ d: letter }) => {
  const paragraphs = String(letter.body || '')
    .split(/\n\s*\n/)
    .filter(Boolean);

  const renderKycOptions = (value) =>
    String(value || '')
      .split('\n')
      .map((option) => option.trim())
      .filter(Boolean)
      .map((option, index) => (
        <div
          key={`${index}-${option}`}
          className={d.fedexKycOption}
        >
          <span className={d.fedexCheckbox} aria-hidden="true" />
          <span>{option}</span>
        </div>
      ));

  return (
    <div className={d.fedexLetter}>
      <div className={d.fedexDate}>Date: {letter.date}</div>

      <div className={d.fedexTo}>
        <div>To,</div>
        <div>
          FedEx Express Transportation and Supply Chain
          Services (India) Pvt. Ltd.
        </div>
        <div>Boomerang, Unit 801, 8th Floor, A-Wing</div>
        <div>Chandivali Farm Road, Andheri (E)</div>
        <div>Mumbai - 400072</div>
      </div>

      <h2 className={d.fedexTitle}>
        SHIPPER AUTHORISATION AND KYC DETAILS
      </h2>

      {paragraphs.map((paragraph, index) => (
        <div key={index} className={d.fedexClause}>
          <span>{index + 1}.</span>
          <p>{paragraph}</p>
        </div>
      ))}

      <p className={d.fedexKycIntro}>
        Please mark the applicable Know Your Customer (KYC)
        documents enclosed with this authorisation.
      </p>

      <table className={d.fedexKycTable}>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Category</th>
            <th scope="col">Documents to enclose</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1.</td>
            <td>Individual</td>
            <td>
              <strong>Any one of the following:</strong>
              {renderKycOptions(letter.individualKycDocuments)}
            </td>
          </tr>
          <tr>
            <td>2.</td>
            <td>Firm, company, or institution</td>
            <td>
              <strong>Applicable business documents:</strong>
              {renderKycOptions(letter.businessKycDocuments)}
            </td>
          </tr>
        </tbody>
      </table>

      <div className={d.fedexConfirmation}>
        We confirm that the information and documents supplied
        with this authorisation are accurate and belong to the
        shipper named below.
      </div>

      <div className={d.fedexSignatory}>
        <div>Company / Shipper: {letter.company}</div>
        <div>GSTIN: {letter.gstin}</div>
        <div>Authorised signatory: {letter.signerName}</div>
        <div>Designation: {letter.designation}</div>
        <div>Mobile: {letter.mobile}</div>
        <div>Date: {letter.date}</div>
        <div className={d.fedexSignature}>
          Signature and company stamp
        </div>
      </div>
    </div>
  );
};

/* =========================================================
   FIELD CONFIGURATION
   ========================================================= */
