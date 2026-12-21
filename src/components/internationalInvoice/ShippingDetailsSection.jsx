import React from 'react';


import s from "../../styles/invoiceWorkspace.module.css";







import ShipmentBoxes from "../ShipmentBoxes";







import { FormSection } from "./formFields";


export default function ShippingDetailsSection({
  invoiceData,
  addBox,
  updateBox,
  removeBox,
  setVolDivisor,
  step,
  loading,
  items,
  boxes,
  hasBoxList,
  rootField,
}) {
  return (
<FormSection
                id="shipping-details"
                number="04"
                activeStep={step}
                title="Shipping details"
                description="Route, airway bill references, and package weights."
              >
                <div className={s.gridTwo}>
                  {rootField('origin', 'Origin (city / airport)')}
                  {rootField('destination', 'Destination')}
                  {rootField('portOfDischarge', 'Port of discharge')}
                  {rootField('finalDestination', 'Final destination')}

                  {rootField('shipmentNotes', 'Shipment notes', {
                    wide: true,
                    multiline: true,
                    placeholder: 'Handling instructions or shipment notes',
                  })}
                </div>

                <div className={s.subsection}>
                  <h3>Boxes, weights and dimensions</h3>

                  <p>
                    Add each box once. Package count, net and gross weight and
                    dimensional weight are calculated from it and used on the
                    invoice, packing list, certificate and SLI.
                  </p>

                  <ShipmentBoxes
                    boxes={boxes}
                    items={items}
                    divisor={invoiceData.volDivisor || 5000}
                    onAdd={addBox}
                    onUpdate={updateBox}
                    onRemove={removeBox}
                    onDivisorChange={setVolDivisor}
                    disabled={loading}
                  />

                  <div className={s.gridThree}>
                    {rootField('awbNo', 'AWB number')}
                    {rootField('mawbNo', 'MAWB number')}

                    {rootField('totalPackages', 'Total number of packages', {
                      disabled: hasBoxList,
                      hint: hasBoxList ? 'Calculated from the boxes above' : undefined,
                    })}

                    {rootField('netWeight', 'Net weight (KGS)', {
                      disabled: hasBoxList,
                    })}
                    {rootField('grossWeight', 'Gross weight (KGS)', {
                      disabled: hasBoxList,
                    })}

                    {rootField('dimensionalWeight', 'Dimensional weight', {
                      placeholder: '53 × 58 × 96 = 60 KGS',
                      disabled: hasBoxList,
                    })}
                  </div>
                </div>
              </FormSection>
  );
}
