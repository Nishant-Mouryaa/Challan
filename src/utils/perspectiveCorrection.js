let cvPromise;

async function getCv() {
  if (!cvPromise) {
    cvPromise = (async () => {
      const loaded = await import('@techstark/opencv-js');
      const cvModule = loaded.default || loaded;
      return cvModule instanceof Promise
        ? cvModule
        : cvModule.Mat
          ? cvModule
          : new Promise((resolve) => { cvModule.onRuntimeInitialized = () => resolve(cvModule); });
    })().catch((error) => { cvPromise = null; throw error; });
  }
  return cvPromise;
}

function orderedCorners(points) {
  const ordered = [...points].sort((a, b) => (a.x + a.y) - (b.x + b.y));
  const topLeft = ordered[0];
  const bottomRight = ordered[3];
  const remaining = ordered.slice(1, 3).sort((a, b) => (a.y - a.x) - (b.y - b.x));
  return [topLeft, remaining[0], bottomRight, remaining[1]];
}

export async function correctPerspective(source) {
  const cv = await getCv();
  const mats = [];
  let output;
  try {
    const src = cv.matFromImageData(source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, source.width, source.height));
    mats.push(src);
    const gray = new cv.Mat();
    const blurred = new cv.Mat();
    const edges = new cv.Mat();
    mats.push(gray, blurred, edges);
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
    cv.Canny(blurred, edges, 50, 150);

    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();
    mats.push(hierarchy);
    cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

    let candidate = null;
    let candidateArea = 0;
    const imageArea = source.width * source.height;
    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      mats.push(contour);
      const area = cv.contourArea(contour);
      if (area < imageArea * 0.08 || area > imageArea * 0.96) continue;
      const perimeter = cv.arcLength(contour, true);
      const polygon = new cv.Mat();
      cv.approxPolyDP(contour, polygon, perimeter * 0.02, true);
      if (polygon.rows === 4 && cv.isContourConvex(polygon) && area > candidateArea) {
        const points = [];
        for (let p = 0; p < 4; p++) points.push({ x: polygon.data32S[p * 2], y: polygon.data32S[p * 2 + 1] });
        candidate = points;
        candidateArea = area;
      }
      polygon.delete();
    }
    contours.delete();
    if (!candidate) return null;

    const [topLeft, topRight, bottomRight, bottomLeft] = orderedCorners(candidate);
    const widthA = Math.hypot(bottomRight.x - bottomLeft.x, bottomRight.y - bottomLeft.y);
    const widthB = Math.hypot(topRight.x - topLeft.x, topRight.y - topLeft.y);
    const heightA = Math.hypot(topRight.x - bottomRight.x, topRight.y - bottomRight.y);
    const heightB = Math.hypot(topLeft.x - bottomLeft.x, topLeft.y - bottomLeft.y);
    const width = Math.max(1, Math.min(2600, Math.round(Math.max(widthA, widthB))));
    const height = Math.max(1, Math.min(2600, Math.round(Math.max(heightA, heightB))));
    if (width < source.width * 0.25 || height < source.height * 0.25) return null;

    const sourcePoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
      topLeft.x, topLeft.y,
      topRight.x, topRight.y,
      bottomRight.x, bottomRight.y,
      bottomLeft.x, bottomLeft.y,
    ]);
    const destinationPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
      0, 0,
      width - 1, 0,
      width - 1, height - 1,
      0, height - 1,
    ]);
    const transform = cv.getPerspectiveTransform(sourcePoints, destinationPoints);
    const warped = new cv.Mat();
    mats.push(sourcePoints, destinationPoints, transform, warped);
    cv.warpPerspective(src, warped, transform, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
    output = document.createElement('canvas');
    output.width = width;
    output.height = height;
    cv.imshow(output, warped);
    return output;
  } finally {
    mats.forEach((mat) => mat.delete());
  }
}
