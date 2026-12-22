/**
 * Capture the rendered international-invoice A4 sheets so Download PDF
 * matches the preview and printed document instead of using a text layout.
 */
export async function downloadInternationalInvoicePdf(rootElement, fileName) {
  const sheets = rootElement
    ? Array.from(rootElement.querySelectorAll('[data-sheet]'))
    : [];

  if (!sheets.length) throw new Error('Nothing to export yet.');
  if (document.fonts?.ready) await document.fonts.ready;

  const html2canvas = (await import('html2canvas')).default;
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    unit: 'mm',
    format: 'a4',
    orientation: 'portrait',
    compress: true,
  });

  for (let index = 0; index < sheets.length; index += 1) {
    const canvas = await html2canvas(sheets[index], {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      scrollX: 0,
      scrollY: 0,
    });

    if (index > 0) pdf.addPage();
    pdf.addImage(
      canvas.toDataURL('image/jpeg', 0.92),
      'JPEG',
      0,
      0,
      210,
      297,
      undefined,
      'FAST'
    );
  }

  pdf.save(fileName);
}
