export function assessImageQuality(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const width = canvas.width;
  const height = canvas.height;
  let sum = 0;
  let bright = 0;
  const pixels = new Uint8Array(width * height);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const value = Math.round((data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000);
    pixels[p] = value;
    sum += value;
    if (value >= 245) bright++;
  }

  const mean = sum / pixels.length;
  let laplacianSum = 0;
  let laplacianSquaredSum = 0;
  let laplacianCount = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const laplacian = 4 * pixels[i] - pixels[i - 1] - pixels[i + 1] - pixels[i - width] - pixels[i + width];
      laplacianSum += laplacian;
      laplacianSquaredSum += laplacian * laplacian;
      laplacianCount++;
    }
  }
  const laplacianMean = laplacianSum / laplacianCount;
  const variance = laplacianSquaredSum / laplacianCount - laplacianMean * laplacianMean;
  const glareRatio = bright / pixels.length;
  const warnings = [];
  if (variance < 180) warnings.push('Image may be blurry');
  if (mean < 72) warnings.push('Image is too dark');
  if (glareRatio > 0.12) warnings.push('Possible glare or overexposed areas');

  return {
    blurVariance: Math.round(variance),
    meanBrightness: Math.round(mean),
    glareRatio: Number(glareRatio.toFixed(3)),
    warnings,
  };
}
