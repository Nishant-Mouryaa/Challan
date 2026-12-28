export const LABEL_WIDTH = 76.2;
export const LABEL_HEIGHT = 101.6;
export const DEFAULT_LABEL_FONT = 12;
export const labelFontSize = (value) => Number.isFinite(Number(value)) && value !== '' && value != null
  ? Math.min(18, Math.max(8, Math.round(Number(value)))) : DEFAULT_LABEL_FONT;

export function createAddressLabel(jsPDF, label) {
  const pdf = new jsPDF({ unit: 'mm', format: [LABEL_WIDTH, LABEL_HEIGHT], orientation: 'portrait' });
  const clean = (value) => String(value || '').trim();
  const width = LABEL_WIDTH - 10;
  const sections = [
    { title: 'TO', text: [label.name, label.company, label.address, [label.city, label.state, label.pin].map(clean).filter(Boolean).join(', '), label.phone && 'Phone: ' + label.phone].map(clean).filter(Boolean), size: 11 },
    { title: 'FROM', text: [label.sender].map(clean).filter(Boolean), size: 9 },
  ];
  let size = labelFontSize(label.fontSize);
  let layout;
  const measure = () => {
    let height = 0;
    const blocks = sections.filter((s) => s.text.length).map((s) => {
      const fontSize = s.title === 'TO' ? size : Math.max(7, size - 2);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(fontSize);
      const lines = s.text.flatMap((line) => pdf.splitTextToSize(line, width));
      const lineHeight = fontSize * 0.4233 * 1.2;
      const block = { ...s, lines, fontSize, lineHeight };
      height += 6 + lines.length * lineHeight + 3;
      return block;
    });
    if (clean(label.tracking)) height += 9;
    return { blocks, height };
  };
  do { layout = measure(); if (layout.height <= LABEL_HEIGHT - 10 || size <= 8) break; size -= 0.5; } while (true);
  if (layout.height > LABEL_HEIGHT - 10) throw new Error('Address is too long for this sticker. Shorten the address or sender details.');
  let y = 6;
  for (const block of layout.blocks) {
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9);
    pdf.text(block.title, 5, y); y += 5;
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(block.fontSize);
    for (const line of block.lines) { pdf.text(line, 5, y); y += block.lineHeight; }
    y += 3;
  }
  if (clean(label.tracking)) {
    pdf.setFontSize(9);
    const lines = pdf.splitTextToSize('Tracking: ' + clean(label.tracking), width);
    if (lines.length > 1) throw new Error('Tracking number is too long for the sticker.');
    pdf.text(lines[0], 5, y);
  }
  return pdf;
}
