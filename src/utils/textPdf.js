const BLOCK_TAGS = new Set([
  'DIV',
  'P',
  'SECTION',
  'HEADER',
  'FOOTER',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'LI',
  'TABLE',
  'TR',
]);

const WINANSI_EXTRA_CHARACTERS = new Set([
  0x0152, 0x0153, 0x0160, 0x0161, 0x0178, 0x017d, 0x017e, 0x0192,
  0x02c6, 0x02dc, 0x20ac, 0x2013, 0x2014, 0x2018, 0x2019, 0x201a,
  0x201c, 0x201d, 0x201e, 0x2020, 0x2021, 0x2022, 0x2026, 0x2030,
  0x2039, 0x203a, 0x2122,
]);

export class UnsupportedPdfTextError extends Error {
  constructor() {
    super(
      'This PDF font cannot render some characters. Use Print and choose Save as PDF to preserve them.'
    );
    this.name = 'UnsupportedPdfTextError';
  }
}

function assertWinAnsiText(text) {
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    if (
      (codePoint >= 0x80 && codePoint <= 0x9f) ||
      (codePoint > 0xff && !WINANSI_EXTRA_CHARACTERS.has(codePoint))
    ) {
      throw new UnsupportedPdfTextError();
    }
  }
}

function nodeText(node) {
  if (node.nodeType === 3) {
    const text = String(node.nodeValue || '');
    const whiteSpace = node.parentElement
      ? window.getComputedStyle(node.parentElement).whiteSpace
      : 'normal';
    return whiteSpace.startsWith('pre')
      ? text.replace(/[ \t]+/g, ' ')
      : text.replace(/\s+/g, ' ');
  }
  if (node.nodeType !== 1) return '';
  if (node.tagName === 'BR') return '\n';

  const children = Array.from(node.childNodes).map(nodeText);
  const style = window.getComputedStyle(node);
  const isRow =
    node.tagName === 'TR' ||
    style.display === 'grid' ||
    style.display === 'inline-grid' ||
    (style.display === 'flex' && style.flexDirection === 'row');
  const text = children.join(isRow ? ' | ' : '');

  return BLOCK_TAGS.has(node.tagName) ||
    style.display === 'flex' ||
    isRow
    ? `\n${text}\n`
    : text;
}

function extractText(element) {
  return nodeText(element)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function downloadTextPdf(sections, filename, onProgress) {
  if (!sections.length) throw new Error('There is no document content to export.');

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 16;
  const bottomMargin = 15;
  const lineHeight = 4.5;
  const contentWidth = pageWidth - marginX * 2;
  let pageStarted = false;
  let y = 0;

  const startPage = (topMargin) => {
    if (pageStarted) pdf.addPage();
    pageStarted = true;
    y = topMargin;
  };

  for (let index = 0; index < sections.length; index += 1) {
    const { element, title } = sections[index];
    if (!element) throw new Error('A document preview is unavailable.');

    onProgress?.(index + 1, sections.length);

    const text = extractText(element);
    if (!text) throw new Error('A document has no printable text.');
    assertWinAnsiText(text);
    if (title) assertWinAnsiText(title);

    if (pageStarted) pdf.addPage();
    pageStarted = true;

    const paddingTop = Number.parseFloat(window.getComputedStyle(element).paddingTop);
    y = Number.isFinite(paddingTop)
      ? Math.min(Math.max(paddingTop, 12), pageHeight - bottomMargin - lineHeight)
      : 16;

    if (title) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13);
      pdf.text(title, marginX, y);
      y += 8;
    }

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);

    for (const paragraph of text.split('\n')) {
      if (!paragraph.trim()) {
        y += lineHeight / 2;
        continue;
      }

      const lines = pdf.splitTextToSize(paragraph.trim(), contentWidth);
      for (const line of lines) {
        if (y + lineHeight > pageHeight - bottomMargin) {
          startPage(16);
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(9);
        }
        pdf.text(line, marginX, y);
        y += lineHeight;
      }
    }
  }

  pdf.save(filename);
}
