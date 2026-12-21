# Project organization

## Document forms

- `src/components/ChallanForm.jsx` coordinates challan state, validation and navigation.
- `src/components/challan/` contains the individual challan sections.
- `src/components/InternationalInvoiceForm.jsx` forwards to the international invoice form.
- `src/components/internationalInvoice/` contains the invoice coordinator, section components, field controls and form settings.
- `src/components/DocumentFormUI.jsx` provides the shared wizard navigation and section headers.
- `src/hooks/` contains the existing document state hooks.

## Export documents

- `src/components/ExportDocumentsModal.jsx` forwards to the document center.
- `src/components/exportDocuments/` contains the modal, document registry, print controls and templates.
- `src/components/extraDocs.jsx` exports the existing additional-document registry.
- `src/components/extraDocs/` contains additional templates, field definitions and the registry.

## MIS billing

- `src/pages/mis-billing.jsx` remains the Next.js route entry.
- `src/features/misBilling/` contains the page coordinator, tabs, invoice view and shared page helpers.

## Working on a feature

Keep route entry files in `src/pages/` so Next.js can discover them. Put feature components beside the feature coordinator or in its feature directory. Keep shared state and event handlers with the coordinator or its existing hook, and pass the required values and callbacks to section components.

The original component entry points remain available for existing imports. Document templates and field definitions can be edited independently of the modal controls.
