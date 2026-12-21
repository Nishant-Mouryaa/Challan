import React from 'react';





import ItemsTable from "../ItemsTable";


import ChallanSectionHeading from "../ChallanSectionHeading";
import sectionStyles from "../../styles/challanSections.module.css";
import documentStyles from "../../styles/invoiceWorkspace.module.css";




export default function ChallanItemsSection({
  challanData,
  addItem,
  removeItem,
  handleItemChange,
}) {
  return (
<fieldset id="challan-items" className={`${documentStyles.card} ${sectionStyles.card}`}>
        <ChallanSectionHeading number="04" title="Goods and items" description="Enter quantities and declared values for each item." />
                <div className={documentStyles.cardBody}>
        <ItemsTable
          items={challanData.items}
          onItemChange={handleItemChange}
          onAddItem={addItem}
          onRemoveItem={removeItem}
        />
      </div>
              </fieldset>
  );
}
