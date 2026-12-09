const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

async function addDirectorVerificationMark(pdfBytes, director, verifiedAt = new Date()) {
  const pdfDocument = await PDFDocument.load(pdfBytes);
  const pages = pdfDocument.getPages();
  if (!pages.length) throw new Error('RAC confirmation PDF has no pages.');
  const page = pages[pages.length - 1];
  const font = await pdfDocument.embedFont(StandardFonts.Helvetica);
  const millimetresToPoints = 72 / 25.4;
  const boxX = 18 * millimetresToPoints;
  const boxTop = 278 * millimetresToPoints;
  const boxSize = 5 * millimetresToPoints;
  const boxY = page.getHeight() - boxTop - boxSize;
  const green = rgb(0, 0.35, 0);

  page.drawRectangle({
    x: boxX, y: boxY, width: boxSize, height: boxSize,
    borderWidth: 1, borderColor: green
  });
  page.drawLine({
    start: { x: boxX + boxSize * 0.18, y: boxY + boxSize * 0.52 },
    end: { x: boxX + boxSize * 0.42, y: boxY + boxSize * 0.25 },
    thickness: 1.8, color: green
  });
  page.drawLine({
    start: { x: boxX + boxSize * 0.42, y: boxY + boxSize * 0.25 },
    end: { x: boxX + boxSize * 0.84, y: boxY + boxSize * 0.78 },
    thickness: 1.8, color: green
  });
  const label = `Verified by Research Director: ${director.full_name} (${director.username}) on ${verifiedAt.toISOString()}`;
  page.drawText(label, {
    x: boxX + boxSize + 4,
    y: page.getHeight() - (281 * millimetresToPoints),
    size: 8,
    font,
    color: rgb(0, 0.25, 0)
  });

  return Buffer.from(await pdfDocument.save());
}

module.exports = { addDirectorVerificationMark };
