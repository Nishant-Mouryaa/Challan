import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import d from "../../styles/docs.module.css";
import ui from "../../styles/documentCenter.module.css";
import { EXTRA_DOCS } from "../extraDocs";
import { getMode } from "../../data/invoiceModes";
import { getCarrier, recommendedDocIds } from "../../data/carriers";
import {
  downloadTextPdf,
  UnsupportedPdfTextError,
} from "../../utils/textPdf";
import { PRINT_CSS, LETTERHEAD_MARGINS, PLAIN_MARGINS, Icon } from "./printUi";
import { CATEGORY_ORDER, DOCUMENTS, getInitialValues } from "./documentRegistry";

const Field = ({
  label,
  value,
  onChange,
  rows,
  wide,
  options,
  check,
}) => (
  <label
    className={[
      ui.field,
      wide ? ui.fieldWide : '',
      check ? ui.checkField : '',
    ]
      .filter(Boolean)
      .join(' ')}
  >
    {check ? (
      <>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
        />

        <span>{label}</span>
      </>
    ) : (
      <>
        <span className={ui.fieldLabel}>{label}</span>

        {options ? (
          <select
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value)}
          >
            {options.map((option) => (
              <option key={option} value={option}>
                {option || '— Select —'}
              </option>
            ))}
          </select>
        ) : rows ? (
          <textarea
            rows={rows}
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : (
          <input
            type="text"
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
      </>
    )}
  </label>
);

/* =========================================================
   DOCUMENT CENTER MODAL
   ========================================================= */

const ExportDocumentsModal = ({
  invoiceData = {},
  onClose,
  onSave,
}) => {
  const savedDocuments = invoiceData.supportingDocuments || {};
  const selectedCarrier = getCarrier(invoiceData);
  const selectedCarrierName = selectedCarrier.id === 'other'
    ? selectedCarrier.displayName || selectedCarrier.label
    : selectedCarrier.label;
  const documentLabel = (doc) =>
    doc.id === 'sli'
      ? `${selectedCarrierName} SLI`
      : doc.label;
  const documentFields = (doc) =>
    doc.id === 'sli'
      ? (doc.fields || []).map((field) =>
        field.k === 'awb'
          ? { ...field, label: `${selectedCarrierName} AWB number` }
          : field
      )
      : doc.fields || [];

  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const sheetRefs = useRef({});
  const busyRef = useRef(false);

  const [activeId, setActiveId] = useState('cert');
  const [search, setSearch] = useState('');
  const [showEditor, setShowEditor] = useState(false);

  // documents this invoice needs, from its mode and courier
  const recommendedIds = recommendedDocIds(
    invoiceData,
    getMode(invoiceData.mode).docs
  );

  const [selectedIds, setSelectedIds] = useState(recommendedIds);

  const [values, setValues] = useState(() =>
    getInitialValues(invoiceData)
  );

  const [letterhead, setLetterhead] = useState(
    () => savedDocuments.letterhead ?? false
  );

  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(null);
  const [progress, setProgress] = useState('');
  const [notice, setNotice] = useState(null);

  const activeDocument =
    DOCUMENTS.find((doc) => doc.id === activeId) ||
    DOCUMENTS[0];

  const normalizedSearch = search.trim().toLowerCase();
  const activeDocumentLabel = documentLabel(activeDocument);

  const filteredDocuments = DOCUMENTS.filter((doc) => {
    const searchable =
      `${documentLabel(doc)} ${doc.category} ${doc.description}`.toLowerCase();

    return searchable.includes(normalizedSearch);
  });

  const categories = [
    ...new Set([
      ...CATEGORY_ORDER,
      ...DOCUMENTS.map((doc) => doc.category),
    ]),
  ];

  const groups = categories
    .map((category) => ({
      category,
      documents: filteredDocuments.filter(
        (doc) => doc.category === category
      ),
    }))
    .filter((group) => group.documents.length > 0);

  const allVisibleSelected =
    filteredDocuments.length > 0 &&
    filteredDocuments.every((doc) =>
      selectedIds.includes(doc.id)
    );

  const safeInvoiceNumber = String(
    invoiceData.invoiceNo || 'draft'
  ).replace(/[\\/:*?"<>|]/g, '-');
  const safeCarrierName = selectedCarrierName.replace(/[\\/:*?"<>|]/g, '-');

  const isBusy = Boolean(busy);

  /* ---------------- Modal lifecycle ---------------- */

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;

    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, []);

  /* ---------------- Change tracking ---------------- */

  const markChanged = () => {
    setDirty(true);
    setNotice(null);
  };

  const updateField = (documentId, key, value) => {
    setValues((previous) => ({
      ...previous,
      [documentId]: {
        ...previous[documentId],
        [key]: value,
      },
    }));

    markChanged();
  };

  const updateLetterhead = (checked) => {
    setLetterhead(checked);
    markChanged();
  };

  /* ---------------- Selection ---------------- */

  const toggleSelected = (documentId) => {
    setSelectedIds((previous) =>
      previous.includes(documentId)
        ? previous.filter((id) => id !== documentId)
        : [...previous, documentId]
    );
  };

  const toggleVisibleSelection = () => {
    const visibleIds = filteredDocuments.map((doc) => doc.id);

    setSelectedIds((previous) =>
      allVisibleSelected
        ? previous.filter((id) => !visibleIds.includes(id))
        : [...new Set([...previous, ...visibleIds])]
    );
  };

  /* ---------------- Close and keyboard handling ---------------- */

  const requestClose = () => {
    if (busyRef.current) return;

    if (
      dirty &&
      !window.confirm(
        'You have unapplied document changes. Close without applying them?'
      )
    ) {
      return;
    }

    onClose?.();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      requestClose();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = dialogRef.current;

    if (!dialog) return;

    const focusableElements = Array.from(
      dialog.querySelectorAll(
        [
          'button:not(:disabled)',
          'input:not(:disabled)',
          'select:not(:disabled)',
          'textarea:not(:disabled)',
          'a[href]',
          '[tabindex="0"]',
        ].join(',')
      )
    ).filter(
      (element) => element.getClientRects().length > 0
    );

    if (!focusableElements.length) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const first = focusableElements[0];
    const last =
      focusableElements[focusableElements.length - 1];

    const currentFocus = document.activeElement;

    if (
      event.shiftKey &&
      (currentFocus === first || currentFocus === dialog)
    ) {
      event.preventDefault();
      last.focus();
    } else if (
      !event.shiftKey &&
      (currentFocus === last || currentFocus === dialog)
    ) {
      event.preventDefault();
      first.focus();
    }
  };

  /* ---------------- Reset current document ---------------- */

  const resetCurrentDocument = () => {
    if (busyRef.current) return;

    const confirmed = window.confirm(
      `Reset "${activeDocumentLabel}" to invoice data? ` +
        'Any edits to this document will be replaced.'
    );

    if (!confirmed) return;

    try {
      const defaults = activeDocument.build(invoiceData);

      setValues((previous) => ({
        ...previous,
        [activeDocument.id]: defaults,
      }));

      markChanged();

      setNotice({
        type: 'info',
        text:
          'This document was reset to invoice data. ' +
          'Apply changes if you want to keep the reset.',
      });
    } catch (error) {
      console.error('Document reset failed:', error);

      setNotice({
        type: 'error',
        text: 'Could not reset this document. Please try again.',
      });
    }
  };

  /* ---------------- Download ---------------- */

  const downloadDocuments = async (ids) => {
    if (!ids.length || busyRef.current) return;

    const documentsToDownload = DOCUMENTS.filter((doc) =>
      ids.includes(doc.id)
    );

    if (!documentsToDownload.length) return;

    busyRef.current = true;
    setBusy('download');
    setProgress('Preparing PDF…');
    setNotice(null);

    try {
      const sections = documentsToDownload.map(
        (doc) => ({
          element: sheetRefs.current[doc.id],
          title: documentLabel(doc),
        })
      );

      const filename =
        documentsToDownload.length === 1
          ? documentsToDownload[0].id === 'sli'
            ? `${safeCarrierName}-SLI-${safeInvoiceNumber}.pdf`
            : `${documentsToDownload[0].file}-${safeInvoiceNumber}.pdf`
          : `Export-Documents-${safeInvoiceNumber}.pdf`;

      await downloadTextPdf(
        sections,
        filename,
        (current, total) => {
          setProgress(
            `Preparing document ${current} of ${total}…`
          );
        }
      );

      setNotice({
        type: 'success',
        text:
          documentsToDownload.length === 1
            ? 'Document PDF prepared.'
            : `${documentsToDownload.length} documents combined into one PDF.`,
      });
    } catch (error) {
      console.error('PDF generation failed:', error);

      setNotice({
        type: 'error',
        text:
          error instanceof UnsupportedPdfTextError
            ? error.message
            : 'Could not generate the PDF. Please try again.',
      });
    } finally {
      busyRef.current = false;
      setBusy(null);
      setProgress('');
    }
  };

  /* ---------------- Apply document edits ---------------- */

  const applyChanges = async () => {
    if (busyRef.current || !onSave) return;

    busyRef.current = true;
    setBusy('save');
    setNotice(null);

    try {
      // Save only the fields the user edited. Everything else keeps
      // following the invoice, so later invoice changes still flow into
      // the documents instead of being frozen at the first Apply.
      const changedFields = (docId) => {
        const doc = DOCUMENTS.find((item) => item.id === docId);
        const defaults = doc ? doc.build(invoiceData) : {};
        const current = values[docId] || {};

        return Object.fromEntries(
          Object.entries(current).filter(
            ([key, value]) =>
              JSON.stringify(value) !== JSON.stringify(defaults[key])
          )
        );
      };

      // Preserve saved extra-document data not currently registered.
      const extraDocuments = {
        ...(savedDocuments.extraDocuments || {}),
      };

      EXTRA_DOCS.forEach((doc) => {
        extraDocuments[doc.id] = changedFields(doc.id);
      });
      extraDocuments.fedex_authorization =
        changedFields('fedex_authorization');

      const saveResult = await onSave({
        certificate: changedFields('cert'),
        authorizationLetter: changedFields('letter'),
        extraDocuments,
        letterhead,
      });

      setDirty(false);

      setNotice({
        type: 'success',
        text: saveResult?.persisted
          ? 'Document changes saved to the invoice.'
          : 'Document changes applied. Save the invoice to keep them permanently.',
      });
    } catch (error) {
      console.error('Applying document changes failed:', error);

      setNotice({
        type: 'error',
        text: 'Could not apply changes. Please try again.',
      });
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  /* ---------------- Rendering ---------------- */

  if (typeof document === 'undefined') {
    return null;
  }

  const modal = (
    <div id="docs-print-root" className={ui.overlay}>
      <style>{PRINT_CSS}</style>

      <section
        ref={dialogRef}
        className={ui.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-center-title"
        aria-describedby="document-center-description"
        aria-busy={isBusy}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        {/* ================= HEADER ================= */}

        <header className={ui.header}>
          <div className={ui.headerIdentity}>
            <div className={ui.headerIcon}>
              <Icon name="file" size={23} />
            </div>

            <div>
              <div className={ui.eyebrow}>
                SHIPMENT WORKSPACE
              </div>

              <h2
                id="document-center-title"
                className={ui.title}
              >
                Export documents
              </h2>

              <p
                id="document-center-description"
                className={ui.subtitle}
              >
                Review, customize, and download supporting documents.
              </p>
            </div>
          </div>

          <div className={ui.headerActions}>
            <div className={ui.invoiceBadge}>
              <span>Invoice</span>
              <strong>
                {invoiceData.invoiceNo || 'Draft'}
              </strong>
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              className={ui.iconButton}
              onClick={requestClose}
              disabled={isBusy}
              aria-label="Close document center"
              title="Close"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
        </header>

        <div className={ui.workspace}>
          {/* ================= DOCUMENT LIBRARY ================= */}

          <aside
            className={ui.sidebar}
            aria-label="Document library"
          >
            <div className={ui.sidebarTop}>
              <div className={ui.sectionHeading}>
                <h3>Document library</h3>

                <span className={ui.countBadge}>
                  {DOCUMENTS.length}
                </span>
              </div>

              <label className={ui.search}>
                <Icon name="search" size={17} />

                <span className={ui.srOnly}>
                  Search documents
                </span>

                <input
                  type="search"
                  placeholder="Search documents…"
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                />
              </label>

              <div className={ui.selectionTools}>
                <label>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    disabled={
                      !filteredDocuments.length || isBusy
                    }
                    onChange={toggleVisibleSelection}
                  />

                  Select visible
                </label>

                <button
                  type="button"
                  className={ui.textButton}
                  disabled={isBusy}
                  onClick={() => setSelectedIds(recommendedIds)}
                >
                  Recommended
                </button>

                <button
                  type="button"
                  className={ui.textButton}
                  disabled={!selectedIds.length || isBusy}
                  onClick={() => setSelectedIds([])}
                >
                  Clear
                </button>
              </div>
            </div>

            <div className={ui.documentList}>
              {groups.map(({ category, documents }) => (
                <section
                  key={category}
                  className={ui.documentGroup}
                >
                  <h4>{category}</h4>

                  {documents.map((doc) => {
                    const current = activeId === doc.id;
                    const selected = selectedIds.includes(
                      doc.id
                    );

                    return (
                      <div
                        key={doc.id}
                        className={[
                          ui.documentRow,
                          current
                            ? ui.documentRowActive
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        <input
                          type="checkbox"
                          className={ui.documentCheckbox}
                          checked={selected}
                          disabled={isBusy}
                          onChange={() =>
                            toggleSelected(doc.id)
                          }
                          aria-label={`Include ${documentLabel(doc)} in combined PDF`}
                        />

                        <button
                          type="button"
                          className={ui.documentButton}
                          disabled={isBusy}
                          onClick={() =>
                            setActiveId(doc.id)
                          }
                          aria-current={
                            current ? 'true' : undefined
                          }
                        >
                          <span
                            className={ui.documentLabel}
                          >
                            {documentLabel(doc)}
                          </span>

                          <span
                            className={ui.documentCaption}
                          >
                            {current
                              ? 'Currently viewing'
                              : 'Preview document'}
                          </span>
                        </button>

                        {current && (
                          <span
                            className={ui.currentIndicator}
                          >
                            <Icon
                              name="chevron"
                              size={15}
                            />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </section>
              ))}

              {!filteredDocuments.length && (
                <div className={ui.emptyState}>
                  <Icon name="search" size={26} />

                  <strong>No documents found</strong>

                  <span>
                    Try a different name or clear your search.
                  </span>

                  <button
                    type="button"
                    className={ui.textButton}
                    onClick={() => setSearch('')}
                  >
                    Clear search
                  </button>
                </div>
              )}
            </div>

            <div className={ui.sidebarHint}>
              <Icon name="file" size={17} />

              <p>
                Click a document to preview it. Select its
                checkbox to include it in a combined PDF.
              </p>
            </div>
          </aside>

          {/* ================= MAIN WORKSPACE ================= */}

          <main className={ui.main}>
            <div className={ui.toolbar}>
              <div className={ui.documentHeading}>
                <div className={ui.breadcrumb}>
                  {activeDocument.category}
                </div>

                <h3>{activeDocumentLabel}</h3>

                <p>{activeDocument.description}</p>
              </div>

              <div className={ui.toolbarActions}>
                <button
                  type="button"
                  className={`${ui.button} ${
                    showEditor
                      ? ui.buttonSelected
                      : ui.buttonSecondary
                  }`}
                  onClick={() =>
                    setShowEditor((previous) => !previous)
                  }
                  disabled={isBusy}
                  aria-expanded={showEditor}
                  aria-controls="document-editor"
                >
                  <Icon name="edit" size={16} />

                  {showEditor
                    ? 'Hide editor'
                    : 'Edit details'}
                </button>

                <button
                  type="button"
                  className={`${ui.button} ${ui.buttonSecondary}`}
                  onClick={() => window.print()}
                  disabled={isBusy}
                  title="Print the currently displayed document"
                >
                  <Icon name="print" size={16} />
                  Print
                </button>

                <button
                  type="button"
                  className={`${ui.button} ${ui.buttonPrimary}`}
                  onClick={() =>
                    downloadDocuments([activeId])
                  }
                  disabled={isBusy}
                  title="Searchable text PDF. Use Print to preserve the visual layout."
                >
                  {busy === 'download' ? (
                    <span
                      className={ui.spinner}
                      aria-hidden="true"
                    />
                  ) : (
                    <Icon name="download" size={16} />
                  )}

                  {busy === 'download'
                    ? 'Preparing…'
                    : 'Download PDF'}
                </button>
              </div>
            </div>

            {/* ================= PAPER OPTIONS ================= */}

            <div className={ui.previewOptions}>
              <span className={ui.previewBadge}>
                A4 document
              </span>

              <span
                className={ui.optionDivider}
                aria-hidden="true"
              />

              <label className={ui.letterheadToggle}>
                <input
                  type="checkbox"
                  checked={letterhead}
                  onChange={(event) =>
                    updateLetterhead(event.target.checked)
                  }
                  disabled={isBusy}
                />

                Reserve letterhead space
              </label>

              <span className={ui.optionHint}>
                Adds blank space for pre-printed letterhead on
                supported documents.
              </span>
            </div>

            {/* ================= NOTIFICATIONS ================= */}

            {notice && (
              <div
                className={[
                  ui.notice,
                  notice.type === 'error'
                    ? ui.noticeError
                    : notice.type === 'success'
                      ? ui.noticeSuccess
                      : ui.noticeInfo,
                ].join(' ')}
                role={
                  notice.type === 'error'
                    ? 'alert'
                    : 'status'
                }
              >
                <span>{notice.text}</span>

                <button
                  type="button"
                  className={ui.noticeClose}
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss notification"
                >
                  <Icon name="close" size={15} />
                </button>
              </div>
            )}

            {/* ================= PREVIEW + EDITOR ================= */}

            <div
              className={`${ui.canvasLayout} ${
                showEditor ? ui.withEditor : ''
              }`}
            >
              <div
                className={ui.previewScroller}
                aria-label={`${activeDocumentLabel} preview`}
              >
                <div className={ui.stage}>
                  {DOCUMENTS.map((doc) => {
                    const Sheet = doc.Sheet;

                    const margins =
                      letterhead && doc.letterhead
                        ? LETTERHEAD_MARGINS
                        : doc.margins || PLAIN_MARGINS;

                    const current = activeId === doc.id;

                    return (
                      <div
                        key={doc.id}
                        ref={(element) => {
                          if (element) {
                            sheetRefs.current[doc.id] =
                              element;
                          } else {
                            delete sheetRefs.current[doc.id];
                          }
                        }}
                        className={[
                          d.sheet,
                          ui.paper,
                          current ? '' : ui.hiddenPaper,
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={{
                          padding:
                            `${margins.top}mm ` +
                            `${doc.side ?? 20}mm ` +
                            `${margins.bottom}mm`,
                        }}
                        aria-hidden={
                          current ? undefined : true
                        }
                      >
                        <Sheet d={values[doc.id]} />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* ================= EDIT PANEL ================= */}

              {showEditor && (
                <aside
                  id="document-editor"
                  className={ui.editor}
                  aria-label="Edit current document"
                >
                  <div className={ui.editorHeader}>
                    <div>
                      <h3>Edit details</h3>

                      <p>
                        Changes appear in the preview.
                      </p>
                    </div>

                    <button
                      type="button"
                      className={ui.smallIconButton}
                      onClick={() =>
                        setShowEditor(false)
                      }
                      aria-label="Close document editor"
                    >
                      <Icon name="close" size={17} />
                    </button>
                  </div>

                  <fieldset
                    className={ui.editorFields}
                    disabled={isBusy}
                  >
                    <legend className={ui.srOnly}>
                      {activeDocumentLabel} fields
                    </legend>

                    <div className={ui.fieldGrid}>
                      {documentFields(activeDocument).map(
                        (field) => (
                          <Field
                            key={`${activeId}-${field.k}`}
                            label={field.label}
                            value={
                              values[activeId]?.[field.k]
                            }
                            onChange={(value) =>
                              updateField(
                                activeId,
                                field.k,
                                value
                              )
                            }
                            rows={field.rows}
                            wide={field.wide}
                            options={field.options}
                            check={field.check}
                          />
                        )
                      )}
                    </div>
                  </fieldset>

                  <div className={ui.editorFooter}>
                    <button
                      type="button"
                      className={ui.resetButton}
                      onClick={resetCurrentDocument}
                      disabled={isBusy}
                    >
                      <Icon name="reset" size={15} />

                      Reset this document
                    </button>

                    <span>
                      Restores values from the invoice.
                    </span>
                  </div>
                </aside>
              )}
            </div>
          </main>
        </div>

        {/* ================= FOOTER ================= */}

        <footer className={ui.footer}>
          <div className={ui.footerSelection}>
            <div className={ui.selectionCount}>
              <Icon name="file" size={17} />

              <strong>
                {selectedIds.length} document
                {selectedIds.length === 1 ? '' : 's'} selected
              </strong>
            </div>

            <span>
              PDFs are searchable text; use Print to preserve the visual layout.
            </span>
          </div>

          <div className={ui.footerActions}>
            <div
              className={ui.saveStatus}
              aria-live="polite"
            >
              {busy === 'download' ? (
                progress
              ) : dirty ? (
                <>
                  <span className={ui.unsavedDot} />
                  Unapplied changes
                </>
              ) : (
                <>
                  <Icon name="check" size={15} />
                  No unapplied changes
                </>
              )}
            </div>

            <button
              type="button"
              className={`${ui.button} ${ui.buttonSecondary}`}
              onClick={() =>
                downloadDocuments(selectedIds)
              }
              disabled={isBusy || !selectedIds.length}
            >
              <Icon name="download" size={16} />

              Download selected ({selectedIds.length})
            </button>

            <button
              type="button"
              className={`${ui.button} ${ui.buttonPrimary}`}
              onClick={applyChanges}
              disabled={isBusy || !dirty || !onSave}
            >
              {busy === 'save' ? (
                <span
                  className={ui.spinner}
                  aria-hidden="true"
                />
              ) : (
                <Icon name="check" size={16} />
              )}

              {busy === 'save'
                ? 'Applying…'
                : 'Apply changes'}
            </button>
          </div>
        </footer>

        <div
          className={ui.srOnly}
          role="status"
          aria-live="polite"
        >
          {progress}
        </div>
      </section>
    </div>
  );

  return createPortal(modal, document.body);
  
};

export default ExportDocumentsModal;
