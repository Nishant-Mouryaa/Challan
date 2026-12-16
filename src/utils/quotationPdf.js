/**
 * Turns the rendered quotation pages (elements marked data-quotation-page)
 * into a multi-page A4 PDF and downloads it. Each page is captured on its own
 * so the PDF looks exactly like the preview.
 */
export async function downloadQuotationPdf(rootElement, fileName) {
  const pages = rootElement
    ? Array.from(rootElement.querySelectorAll('[data-quotation-page]'))
    : [];
  if (!pages.length) throw new Error('Nothing to export yet.');

  if (document.fonts?.ready) await document.fonts.ready;

  const html2canvas = (await import('html2canvas')).default;
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });

  for (let index = 0; index < pages.length; index += 1) {
    const canvas = await html2canvas(pages[index], {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDocument) => {
        // The export copy lives off-screen; bring it into view in the clone.
        const root = clonedDocument.querySelector('[data-quotation-export]');
        if (root) {
          root.style.position = 'absolute';
          root.style.left = '0';
          root.style.top = '0';
          root.style.transform = 'none';
          if (root.parentElement) {
            root.parentElement.style.position = 'static';
            root.parentElement.style.left = '0';
            root.parentElement.style.transform = 'none';
          }
        }
      },
    });
    if (index > 0) pdf.addPage();
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.88), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  }

  pdf.save(fileName);
}

export const quotationFileName = (data) => {
  const safe = (value) =>
    String(value || '')
      .replace(/[^\w\- ]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 40);
  const parts = ['Quotation', safe(data.toCompany), safe(data.quotationNo)].filter(Boolean);
  return `${parts.join('-')}.pdf`;
};
