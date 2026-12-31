import React from 'react';
import x from "../../styles/extraDocs.module.css";
import { SB_TYPES, SLI_DOCS } from "../../utils/exportDocuments";

const lines = (s) => (s || '').split('\n');
const Tick = ({ on }) => <span className={x.tick}>{on ? '✓' : ''}</span>;

/* =============== PACKING LIST =============== */
const LR = ({ label, children, top, plain }) => (
  <div className={`${x.lr} ${top ? x.lrTop : ''}`}>
    <div>{label}</div>
    <div className={`${x.lv} ${x.pre} ${plain ? x.plain : ''}`}>{children}</div>
  </div>
);

export const PackingListSheet = ({ d }) => {
  const desc = lines(d.goodsDesc);
  const qty = lines(d.goodsQty);
  const rem = lines(d.goodsRemarks);
  const n = Math.max(desc.length, qty.length, rem.length);

  return (
    <div className={x.pBox}>
      <div className={x.pTop}>
        <div className={x.pLeft}>
          <LR label="Exporter">{d.exporterBlock}</LR>
          <LR label="Zip Code">{d.exporterZip}</LR>
          <LR label="Country">{d.exporterCountry}</LR>
          <LR label="ctc person">{d.exporterContact}</LR>
          <LR label="Tel.No.s">{d.exporterTel}</LR>
          <LR label="E-mail ID" plain>{d.exporterEmail}</LR>
          <LR label="Consignee" top>{d.consigneeBlock}</LR>
          <LR label="Zip Code">{d.consigneeZip}</LR>
          <LR label="Country">{d.consigneeCountry}</LR>
          <LR label="ctc person">{d.consigneeContact}</LR>
          <LR label="Tel No">{d.consigneeTel}</LR>
          <LR label="E-mail ID">{d.consigneeEmail}</LR>
        </div>

        <div className={x.pRight}>
          <div className={`${x.rr} ${x.r1}`}>
            <div className={x.invL}>
              <div>Invoice No. &amp; Date</div>
              <div className={x.center}>{d.invoiceNo}</div>
            </div>
            <div className={x.invR}>{d.invoiceDate}</div>
          </div>
          <div className={`${x.rr} ${x.r2}`}>Buyer's Order No. &amp; Date {d.buyersOrder}</div>
          <div className={`${x.rr} ${x.r3}`}>Other reference(s) {d.otherRef}</div>
          <div className={`${x.rr} ${x.r4}`}>
            <div>IEC Code No: {d.iec}</div>
            <div>AD Code : {d.ad}</div>
          </div>
          <div className={`${x.rr} ${x.r5}`}>
            <div>Buyer ( if other than consignee )</div>
            <div className={x.r5v}>{d.buyerOther}</div>
          </div>
          <div className={`${x.rr} ${x.r6}`}>
            <div><div>Country of origin of goods</div><div>{d.originCountry}</div></div>
            <div><div>Country of final destination</div><div>{d.destCountry}</div></div>
          </div>
        </div>
      </div>

      <div className={x.pMid}>
        <div className={x.mLeft}>
          <div className={`${x.mRow} ${x.m1}`}>
            <div>Pre-Carriage by<div className={x.center}>{d.preCarriage}</div></div>
            <div>Place of Receipt by pre-carrier<div className={x.center}>{d.placeOfReceipt}</div></div>
          </div>
          <div className={`${x.mRow} ${x.m2}`}>
            <div>Vessel / Flight No.<div className={x.center}>{d.vessel}</div></div>
            <div>Port of Loading<div className={x.center}>{d.portLoading}</div></div>
          </div>
          <div className={`${x.mRow} ${x.m3}`}>
            <div>Port of Discharge<div className={x.center}>{d.portDischarge}</div></div>
            <div>Final Destination<div className={x.center}>{d.finalDest}</div></div>
          </div>
        </div>
        <div className={x.mRight}>
          <div className={x.mHead}>Terms of Delivery &amp; payment</div>
          <div className={x.mPad}>{d.termsDelivery}</div>
          <div className={`${x.mPad} ${x.payT}`}>Payment Terms: {d.paymentTerms}</div>
        </div>
      </div>

      <div className={x.gHead}>
        <div className={x.pre}>{'Marks & No.\nOf Packages'}</div>
        <div className={x.gh2}>Description of the Goods Description of Goods</div>
        <div className={x.center}>Quantity</div>
        <div className={x.center}>Remarks</div>
      </div>

      <div className={x.gBody}>
        {Array.from({ length: n }).map((_, i) => (
          <div key={i} className={x.gRow}>
            <div className={x.gc}>{i === 0 ? d.marks : ''}</div>
            <div className={x.gc} />
            <div className={x.gc}>{desc[i]}</div>
            <div className={x.gc}>{qty[i]}</div>
            <div className={x.gc}>{rem[i]}</div>
          </div>
        ))}
        <div className={`${x.gRow} ${x.gFill}`}>
          <div className={x.gc} /><div className={x.gc} /><div className={x.gc} />
          <div className={x.gc} /><div className={x.gc} />
          <div className={x.wBox}>
            <div className={x.wRow}><u>NET WT.</u><u>GRS.WT.</u><span>DIMENSIONAL WEIGHT</span></div>
            <div className={x.wRow}><span>{d.netWt} KGS</span><span>{d.grsWt} KGS</span><span>{d.dimWt}</span></div>
            <div className={x.wRow}><span>KGS.</span><span>KGS.</span><span /></div>
          </div>
        </div>
      </div>

      <div className={x.pFoot}>
        <div className={x.fLeft}>
          <div>Declaration:</div>
          <div>{d.declaration}</div>
        </div>
        <div className={x.fRight}>
          <div className={x.fTotal}>{d.totalRemark}</div>
          <div className={x.sign}>
            <div>For</div>
            <div>{d.exporterName}</div>
            <div className={x.signBot}>Authorised Signatory</div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* =============== DHL SLI =============== */
const KV = ({ label, children, h = 3.6, bot, left }) => (
  <div className={`${x.kv} ${bot ? x.bot : ''} ${left ? x.left : ''}`} style={{ minHeight: `${h}mm` }}>
    <div className={x.pre}>{label}</div>
    <div className={x.pre}>{children}</div>
  </div>
);
const K3 = ({ label, children }) => (
  <div className={x.k3}>
    <div>{label}</div>
    <div className={x.center}>:</div>
    <div className={`${x.k3v} ${x.pre}`}>{children}</div>
  </div>
);

export const SliSheet = ({ d }) => (
  <div className={x.sBox}>
    <div className={`${x.yel} ${x.yTop}`} />
    <div className={x.hdr}>
      <div>Shipper Name:</div><div className={x.center}>{d.shipper}</div>
      <div>Invoice No.:</div><div className={x.center}>{d.invoiceNo}</div>
      <div>Consignee Name:</div><div className={x.center}>{d.consignee}</div>
      <div>Invoice Date:</div><div className={x.center}>{d.invoiceDate}</div>
    </div>
    <div className={`${x.yel} ${x.yMid}`} />

    <KV label={`${d.carrierName || 'DHL'} AIR WAYBILL NUMBER (AWB) :`}>{d.awb}</KV>
    <KV label="IE CODE NO (10 DIGIT) :">{d.iec}</KV>
    <KV label="IEC BRANCH CODE :">{d.branch}</KV>
    <KV label="PAN NUMBER :">{d.pan}</KV>
    <div className={x.kv}>
      <div>GSTIN NUMBER :</div>
      <div className={x.gstin}><div>{d.gstin}</div><div /><div /></div>
    </div>
    <KV h={7} label="IGST Payment Status (Mandatory to TICK MARK from below option (A, B or C) in front of column provided :" />
    <KV h={7.2} bot label="A ) NOT APPLICABLE (Valid Reason to be provided)">{d.igstA}</KV>
    <KV h={7.6} bot label="B ) LUT- Export Under Bond (Copy of valid LUT Required)">{d.igstB}</KV>
    <KV h={12.7} bot left label="C ) Export Against Payment (in INR on export invoice)">{d.igstC}</KV>
    <KV label="End use code (EU Code)" />
    <div className={x.kv} style={{ minHeight: '15.7mm' }}>
      <div className={x.botLabel}>RoDTEP Benefit to be claimed (Please tick Y / N)</div>
      <div className={x.rod}>
        <div>Y<br />(Invoice should mention intent to claim RoDTEP benefit and UQC at line item level)</div>
        <div><Tick /></div>
        <div>N</div>
        <div><Tick /></div>
        <div>Total No. of line items in invoice?</div>
        <div />
        <div>RoDTEP will be claimed for which line item numbers?</div>
        <div />
      </div>
    </div>
    <KV label="BANK AD CODE # (PART I & II) :">{d.adCode}</KV>
    <KV label="INCOTERMS : F O B / C & F / C & I / C I F :">{d.incoterms}</KV>
    <KV label="NATURE OF PAYMENT : D P / D A / A P">{d.nature}</KV>

    <K3 label="FOB VALUE">{d.fob}</K3>
    <K3 label="FREIGHT (IF ANY)">{d.freight}</K3>
    <K3 label="INSURANCE (IF ANY)">{d.insurance}</K3>
    <K3 label="COMMISSION (IF ANY)">{d.commission}</K3>
    <K3 label="DISCOUNT (IF ANY)">{d.discount}</K3>
    <K3 label="PACKING CHARGES (IF ANY)">{d.packing}</K3>
    <K3 label="NO. OF PKGS.">{d.pkgs}</K3>
    <K3 label="NET WT. (KGS.)">{d.net}</K3>
    <K3 label="GROSS WT. (KGS)">{d.gross}</K3>
    <K3 label="STATE OF ORIGIN">{d.state}</K3>
    <K3 label="DISTRICT OF ORIGIN">{d.district}</K3>
    <K3 label="EXPORT UNDER PTA/FTA"><span className={x.reg}>{d.pta}</span></K3>
    <div className={x.k3}>
      <div>CATEGORY OF SHIPPER (Please tick)</div><div className={x.center}>:</div>
      <div className={x.cat}><div>Merchant</div><div><Tick /></div><div>Manufacturer</div><div><Tick /></div><div /></div>
    </div>
    <div className={x.k3} style={{ minHeight: '7mm' }}>
      <div>If Merchant, manufacturer details to be updated in SB (Please Tick)</div><div className={x.center}>:</div>
      <div className={x.cat2}><div>Y</div><div><Tick /></div><div>N</div><div><Tick /></div><div>If Y, Please provide Manufacturer name:</div><div /></div>
    </div>

    <div className={`${x.yel} ${x.yRow}`}>Special instructons, if any</div>
    <div className={`${x.special} ${x.pre}`}>{d.special}</div>

    <div className={`${x.yel} ${x.sbH}`}>
      <div>TYPE OF SHIPPING BILL (TICK MARK)</div>
      <div>BELOW DOCUMENTS REQUIRED WITH THE SHIPMENT</div>
    </div>
    {SB_TYPES.map(([l, label, , docs]) => (
      <div key={l} className={x.sb}>
        <div>{l}) {label}</div>
        <div className={`${x.center} ${d[`sb${l}`] === 'N/A' ? x.b : ''}`}>{d[`sb${l}`]}</div>
        <div className={x.reg}>{docs}</div>
      </div>
    ))}

    <div className={`${x.yel} ${x.yRow}`}>Please TICK &amp; LIST the documents provided to {d.carrierName || 'DHL'} with the shipment :</div>
    <div className={x.dk}>
      <div>{SLI_DOCS.slice(0, 4).map(([k, l]) => (
        <div key={k} className={x.dkItem}><span>{l}</span><Tick on={d[`tick_${k}`]} /></div>))}</div>
      <div>{SLI_DOCS.slice(4, 8).map(([k, l]) => (
        <div key={k} className={x.dkItem}><span>{l}</span><Tick on={d[`tick_${k}`]} /></div>))}</div>
      <div>{SLI_DOCS.slice(8).map(([k, l]) => (
        <div key={k} className={x.dkItem}><span>{l}</span><Tick on={d[`tick_${k}`]} /></div>))}</div>
    </div>
    <div className={x.auth}>
      In forwarding this document, I/We authorize {d.carrierLegalName && d.carrierShort
        ? `${d.carrierLegalName} (‘${d.carrierShort}’)`
        : 'DHL Express (India) Pvt. Ltd. (‘DHL’)'}, its group companies and their agents, to act as our agent to clear this Shipment from Customs and also give our consent to sign, submit and file in physical or digitally, the e-way bill / shipping bill and other forms, as and when required, under various statutes to authorities for undertaking the Shipment on our behalf.
    </div>
    <div className={x.notes}>
      <div className={x.pre}>{`Please indicate API (As per Invoice) if any detail is mentioned in the Invoice.
We hereby confirm that the above details declared are true and correct.
We confirm that our company's IEC & Bank AD Code are registered with EDI System of Air Cargo at the port of clearance
SCOMET Declaration is applicable for chapters 28,29,34,38,70,72-85,87-90
LC (Letter of Credit) Shipments are not handled by ${d.carrierName || 'DHL'}`}</div>
      <div className={x.noteSign}>SIGNATURE OF EXPORTER/ STAMP</div>
    </div>
  </div>
);

/* =============== ANNEXURE-A =============== */
const slot = (on, mark = 'X') => (on ? `___${mark}____` : '_________');

export const AnnexureSheet = ({ d }) => (
  <div className={x.aWrap}>
    <div className={x.aTitle}>Annexure-A</div>
    <div className={x.aSub}>EXPORT VALUE DECLARATION</div>
    <div className={x.aRule}>( See Rule 7 of Customs Valuation (Determination of Value of Export Goods) Rules, 2007.)</div>

    <div className={x.aInd}>
      <div>Shipping Bill No. &amp; Date: - {d.shippingBill}</div>
      <div>Invoice No. &amp; Date: - {d.invoiceRef}</div>
      <div className={x.aGap}>Nature of Transaction</div>
    </div>

    <div className={x.aSmall}>{`Sale   ${slot(d.nature === 'Sale', 'yes')}    Sale on consignment   ${slot(d.nature === 'Sale on consignment', 'yes')}    Gift   ${slot(d.nature === 'Gift', 'yes')}    Basis`}</div>
    <div className={x.aSmall}>{`Sample   ${slot(d.nature === 'Sample', 'yes')}                                         Other   ${slot(d.nature === 'Other', 'yes')}`}</div>
    <div className={x.aSmall}>{`4. Method of Valuation    Rule 3 ${slot(d.valuationRule === 'Rule 3')}   Rule 4 ${slot(d.valuationRule === 'Rule 4')}   Rule 5 ${slot(d.valuationRule === 'Rule 5')}   Rule 6 ${slot(d.valuationRule === 'Rule 6')}\n( See Export Valuation Rules )`}</div>
    <div className={x.aSmall}>{`5.Whether seller and buyer are related    Yes ${slot(d.related === 'Yes')}    No ${slot(d.related === 'No')}`}</div>
    <div className={x.aSmall}>{`6. If yes, whether relationship has    Yes ${slot(d.influenced === 'Yes')}    No ${slot(d.influenced === 'No')}\nInfluenced the price`}</div>
    <div className={x.aSmall}>7.Terms of Payment: - {d.termsPayment}</div>
    <div className={x.aSmall}>8.Terms of Delivery: - {d.termsDelivery}</div>
    <div className={x.aSmall}>9.Previous export of identical / similar goods, if any Shipping Bill No. and Date :- {d.previousExport}</div>
    <div className={x.aSmall}>10. Any other relevant information (Attach separate sheet, if necessary ) {d.otherInfo}</div>

    <div className={x.aDeclH}>DECLARATION</div>
    <div className={x.aDecl}>I/We hereby declare that the information furnished above is true, complete and correct in every respect.{'\n'}I/We also undertake to bring to the notice of proper officer any particulars which subsequently come to my/our knowledge which will have bearing on a valuation.</div>
    <div className={x.aDecl}>Place: {d.place}</div>
    <div className={x.aDecl}>Date : <b>{d.date}</b></div>

    <div className={x.aCo}>{d.company}</div>
    <div className={x.aCo}>DESIGNATION &nbsp;{d.designation}</div>
  </div>
);

/* =============== NON-SCOMET =============== */
export const NonScometSheet = ({ d }) => {
  const to = lines(d.toBlock);
  return (
    <div className={x.nWrap}>
      {to.map((l, i) => (
        <div key={i} className={i === to.length - 1 ? x.u : ''}>{l}</div>
      ))}
      <div className={x.nTitle}>NON SCOMET DECLARATION</div>
      <div className={`${x.u} ${x.nRef}`}>Reference: <b>Our Invoice No</b>:- {d.invoiceRef}</div>
      {d.body.split(/\n\s*\n/).filter(Boolean).map((p, i) => (
        <p key={i} className={x.nPara}>{p}</p>
      ))}
      <div className={x.nThanks}>Thanking you</div>
      <div>For {d.company}</div>
      <div className={x.nYours}>Yours faithfully</div>
    </div>
  );
};

/* =============== SHIPPER SELF DECLARATION (NEW) =============== */
export const SelfDeclarationSheet = ({ d }) => (
  <div className={x.sdWrap}>
    <div className={x.sdTitle}>SHIPPER SELF -- DECLARATION FORM</div>
    
    <div className={x.sdTop}>
      <div>Date: {d.date}</div>
      <div>To: {d.carrierName || 'DHL EXPRESS LTD'}</div>
      <div>Name of Sales Partner: {d.carrierShort || 'DHL'}</div>
      <div>Address: MUMBAI</div>
    </div>

    <div className={x.sdBody}>
      <p>
        As a Shipper of shipment bearing {d.carrierShort || 'DHL'} Awb# <strong>{d.awbNo}</strong>, I hereby declare that the Medicines being shipped to <strong>{d.recipientName}</strong> to <strong>{d.recipientCountry}</strong> are permissible for carriage to the destination country as per the prevailing statutory regulations and are also not mentioned in the Narcotic Drugs and Psychotropic Substances Act list by generic name or any trade name and it can be legally exported out of India.
      </p>
      <p>
        I / We declare that we have given accurate and up-to-date contact information in the waybill and shipment documents, including name, address, telephone/mobile number and email address. KYC documents are true and verifiable with original KYC documents. I / We are fully aware that if Shipment related information are found to be incorrect or misleading, I/We will take complete responsibility and will cooperate in any incident of reported violation and legal proceedings as per law.
      </p>
      <p>
        I/We further agree and give consent for the disclosure of all information and documents related to my KYC, when required for verification.
      </p>
    </div>

    <div className={x.sdBottom}>
      <div className={x.sdBox}>
        <div className={x.sdBoxTitle}>Company / Shipper Name & Address :-</div>
        <div>{d.shipperName}</div>
        <div className={x.pre}>{d.shipperAddress}</div>
        <div>MOB: {d.shipperMobile}</div>
        {d.aadharNo && <div>ADHAR CARD NO: {d.aadharNo}</div>}
        <div className={x.sdSign}> (Company stamp / Shipper sign)</div>
      </div>
      <div className={x.sdBox}>
        <div className={x.sdBoxTitle}>Recipient Name and address :-</div>
        <div>{d.recipientName}</div>
        <div className={x.pre}>{d.recipientAddress}</div>
        <div>{d.recipientCity}</div>
        <div>{d.recipientCountry}</div>
        <div>MOB: {d.recipientMobile}</div>
      </div>
    </div>
  </div>
);

/* =============== INDEMNITY LETTER (NEW) =============== */
export const IndemnitySheet = ({ d }) => (
  <div className={x.indWrap}>
    <div className={x.indDate}>DATE: {d.date}</div>
    
    <div className={x.indTitle}>
      {d.companyName} <br /><br />
      INDEMNITY LETTER / DECLARATION FOR FRAGILE SHIPMENTS
    </div>

    <div className={x.indTo}>
      <div>TO</div>
      <div>{d.carrierName || 'DHL EXPRESS LTD'}</div>
      <div>MUMBAI</div>
    </div>

    <div className={x.indBody}>
      <p>
        WE HEREBY UNDERTAKE TO SEND OUR CONSIGNMENT THROUGH {d.carrierName || 'DHL EXPRESS LTD'} BEING FULLY AWARE THAT IT IS FRAGILE ({d.contents}) & DESPITE THE BEST EFFORTS OF {d.carrierShort || 'DHL'}, IT MAY BE DAMAGED IN TRANSIT.
      </p>
      <p>
        THIS HAS BEEN CLEARLY EXPLAINED TO US BY {d.carrierShort || 'DHL'} AND WE ARE ACCEPTING THESE FACTS & CONSEQUENTLY UNDERTAKE TO INDEMNIFY {d.carrierName || 'DHL EXPRESS LTD'}, IN FULL AGAINST ANY CLAIMS FOR DAMAGE TO THIS FRAGILE SHIPMENT BEING SHIPPED BY US.
      </p>
      <div className={x.indRef}>
        <div>AWB NO: {d.awbNo}</div>
        <div>CONTENT: {d.contents}</div>
      </div>
    </div>

    <div className={x.indSign}>
      <div>THANKING YOU</div>
      <div style={{ marginTop: '20px' }}>For {d.companyName}</div>
      <div className={x.indSignSpace}></div>
      <div style={{ fontWeight: 'bold' }}>{d.companyName}</div>
    </div>
  </div>
);

/* =============== NON-HAZARDOUS CARGO CERTIFICATE =============== */

export const NonHazardousSheet = ({ d }) => (
  <div className={x.nhWrap}>
    <div className={x.nhTitle}>
      Shipper’s Certification for Non-Hazardous Cargo
    </div>

    <div className={`${x.nhIntro} ${x.pre}`}>
      {d.certificationText}
    </div>

    <table className={x.nhTable}>
      <thead>
        <tr>
          <th>
            UN / ID Number
            <span className={x.nhHint}>
              When not applicable, enter N.A.
            </span>
          </th>

          <th>
            Proper Description of Goods
            <span className={x.nhHint}>
              Trade names not permitted. Specify each article separately
              with its chemical or proper shipping name.
            </span>
          </th>

          <th>
            Quantity per package
            <div className={x.nhValue}>{d.quantityPerPackage}</div>
          </th>
        </tr>
      </thead>

      <tbody>
        <tr>
          <td className={x.pre}>{d.unIdNumber}</td>

          <td className={x.pre}>{d.goodsDescription}</td>

          <td>
            <div className={x.nhWeight}>
              <strong>NET WEIGHT:</strong>
              <div>{d.netWeight}</div>
            </div>

            <div className={x.nhWeight}>
              <strong>GROSS WEIGHT:</strong>
              <div>{d.grossWeight}</div>
            </div>
          </td>
        </tr>

        <tr>
          <td colSpan={3}>
            <strong>TOTAL NUMBER OF PACKAGES:</strong> {d.packageCount}
          </td>
        </tr>
      </tbody>
    </table>

    <div className={x.nhDetails}>
      <div>
        <div className={x.nhSectionTitle}>CONSIGNOR</div>
        <div className={x.pre}>{d.consignorBlock}</div>

        <div className={x.nhSectionTitle}>CONSIGNEE</div>
        <div className={x.pre}>{d.consigneeBlock}</div>
      </div>

      <div>
        <div className={x.nhDetailRow}>
          <strong>Name:</strong> {d.signatoryName}
        </div>

        <div className={x.nhDetailRow}>
          <strong>Designation:</strong> {d.designation}
        </div>

        <div className={`${x.nhCompetency} ${x.pre}`}>
          {d.competencyNote}
        </div>
      </div>
    </div>

    <div className={x.nhFooter}>
      <div>
        <div>Place: {d.place}</div>
        <div>Date: {d.date}</div>
      </div>

      <div className={x.nhSignature}>
        SIGNATURE / COMPANY STAMP
      </div>
    </div>

    <div className={`${x.nhWarning} ${x.pre}`}>
      {d.warningText}
    </div>

    <div className={`${x.nhCopies} ${x.pre}`}>
      {d.copiesNote}
    </div>
  </div>
);

/* =============== EXPORT CLEARANCE AUTHORITY LETTER =============== */

export const ExportAuthoritySheet = ({ d }) => (
  <div className={x.eaWrap}>
    <div className={x.eaDate}>Date: {d.date}</div>

    <div className={`${x.eaTo} ${x.pre}`}>
      {d.toBlock}
    </div>

    <div className={x.eaSubject}>
      Subject: {d.subject}
    </div>

    <div className={x.eaSalutation}>Respected Sir / Madam,</div>

    <div className={x.eaBody}>
      <p>
        We, the undersigned {d.authorizerName}, under our risk and
        responsibility, hereby authorize {d.courierName} to clear{' '}
        {d.consignmentScope} on our behalf.
      </p>

      <p className={x.pre}>{d.responsibilityText}</p>
    </div>

    <div className={x.eaThanks}>Thanking you,</div>

    <div className={x.eaCompany}>
      For {d.companyName}
    </div>

    <div className={x.eaSignatureSpace} />

    <div>{d.authorizerName}</div>
    {d.designation && <div>{d.designation}</div>}

    <div className={x.eaSignatureLabel}>
      Authorised Signatory / Company Stamp
    </div>
  </div>
);

/* =============== KYC AUTHORIZATION LETTER =============== */

export const KycAuthorizationSheet = ({ d }) => {
  const documentOption = (field, label) => (
    <div className={x.kycOption}>
      <Tick on={d[field]} />
      <span>{label}</span>
    </div>
  );

  return (
    <div className={x.kycWrap}>
      <div className={x.kycTop}>
        <div className={x.pre}>{d.toBlock}</div>
        <div>Date: {d.date}</div>
      </div>

      <div className={x.kycSubject}>
        Subject: Authorization with “Know Your Customer” (KYC) Documents
      </div>

      <p>
        We hereby authorize <strong>{d.courierName || '________________'}</strong>{' '}
        and their affiliates (together hereinafter “the said courier company”,
        which expression shall include their respective holding companies and
        their customs clearance agents), to:
      </p>

      <div className={`${x.kycText} ${x.pre}`}>
        {d.authorizationText}
      </div>

      <p className={x.pre}>{d.validityText}</p>

      <p className={x.pre}>{d.responsibilityText}</p>

      <p>
        We / I hereby enclose the following Know Your Customer (KYC)
        documents, as applicable.
      </p>

      <table className={x.kycTable}>
        <thead>
          <tr>
            <th>#</th>
            <th>Category</th>
            <th>Documents Required / Enclosed</th>
          </tr>
        </thead>

        <tbody>
          <tr>
            <td>1.</td>
            <td>Individual</td>
            <td>
              <div className={x.kycTableNote}>
                Any one of the following documents:
              </div>

              {documentOption(
                'tick_passport',
                'Passport copy with address page'
              )}

              {documentOption(
                'tick_aadhaar',
                'Aadhaar card copy'
              )}

              {documentOption(
                'tick_individualPan',
                'PAN card copy'
              )}
            </td>
          </tr>

          <tr>
            <td>2.</td>
            <td>
              Firm, company, institution registered under GST laws
            </td>
            <td>
              {documentOption(
                'tick_gstin',
                'GSTIN registration copy'
              )}

              {documentOption(
                'tick_registeredIec',
                `IEC number ${d.registeredIec || '_______________'} — copy`
              )}
            </td>
          </tr>

          <tr>
            <td>3.</td>
            <td>
              Exempted / non-registered firms, companies, institutions
              under GST laws
            </td>
            <td>
              {documentOption(
                'tick_nonRegisteredPan',
                'PAN card copy'
              )}

              {documentOption(
                'tick_nonRegisteredIec',
                `IEC number ${d.nonRegisteredIec || '_______________'} — copy`
              )}
            </td>
          </tr>

          <tr>
            <td>4.</td>
            <td>
              Embassy / U.N. bodies / Government entities
            </td>
            <td>
              {documentOption(
                'tick_uin',
                'Unique Identification Number (UIN) copy'
              )}
            </td>
          </tr>
        </tbody>
      </table>

      <div className={`${x.kycFootnote} ${x.pre}`}>
        {d.iecNote}
      </div>

      <p className={x.pre}>{d.verificationText}</p>

      <div className={x.kycSignatureRow}>
        <div>
          <div>Name: {d.signatoryName}</div>

          {d.designation && (
            <div>Designation: {d.designation}</div>
          )}

          {d.companyName && (
            <div>For: {d.companyName}</div>
          )}
        </div>

        <div className={x.kycSignature}>
          Sign / Stamp by Authorized Signatory
        </div>
      </div>
    </div>
  );
};


/* =============== FIELD LISTS (edit panel) =============== */
