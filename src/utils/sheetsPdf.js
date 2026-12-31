/**
 * Build the PDF from the same rendered A4 sheets the preview and Print use,
 * so borders, fonts and spacing match.
 */
const A4_W = 210;
const A4_H = 297;

export async function downloadSheetsPdf(sections, fileName, onProgress) {
  if (!sections.length || sections.some((s) => !s.element)) {
    throw new Error('Nothing to export yet.');
  }
  if (document.fonts?.ready) await document.fonts.ready;

  const html2canvas = (await import('html2canvas')).default;
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  let pages = 0;

  for (let i = 0; i < sections.length; i += 1) {
    onProgress?.(i + 1, sections.length);
    const source = sections[i].element;

    // Unselected documents are display:none, so capture an off-screen copy.
    const holder = document.createElement('div');
    holder.style.cssText = 'position:absolute;left:-10000px;top:0;';
    const stage = document.createElement('div');
    stage.className = source.parentElement.className;
    const sheet = source.cloneNode(true);
    // Keep the sheet and margin classes, drop only the "hidden" one.
    sheet.className = Array.from(source.classList)
      .filter((name) => !name.includes('hiddenPaper'))
      .join(' ');
    sheet.style.boxShadow = 'none';
    stage.appendChild(sheet);
    holder.appendChild(stage);
    source.parentElement.parentElement.appendChild(holder);

    try {
      const canvas = await html2canvas(sheet, {
        scale: 3,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        // A "img { display: block }" reset makes html2canvas draw text too low.
        onclone: (doc) => {
          const style = doc.createElement('style');
          style.textContent = 'img { display: inline-block; }';
          doc.head.appendChild(style);
        },
      });

      const pageHeight = Math.floor((canvas.width * A4_H) / A4_W);
      // Ignore a few millimetres of rounding so no blank page is added.
      const count = Math.max(1, Math.ceil((canvas.height - pageHeight * 0.015) / pageHeight));

      for (let p = 0; p < count; p += 1) {
        const page = document.createElement('canvas');
        page.width = canvas.width;
        page.height = pageHeight;
        const ctx = page.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, page.width, page.height);
        ctx.drawImage(canvas, 0, -p * pageHeight);
        if (pages > 0) pdf.addPage();
        pdf.addImage(page.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, A4_W, A4_H, undefined, 'FAST');
        pages += 1;
      }
    } finally {
      holder.remove();
    }
  }

  pdf.save(fileName);
}