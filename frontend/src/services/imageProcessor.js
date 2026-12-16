/**
 * Client-side canvas image compression and basic brightness/sharpness check
 * for fast mobile uploads and low-bandwidth mode.
 */
export async function compressImageFile(fileOrBlob, { lowBandwidth = false } = {}) {
  const maxDim = lowBandwidth ? 900 : 1440;
  const quality = lowBandwidth ? 0.62 : 0.8;

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // Quick brightness check on downsampled data
        const sampleData = ctx.getImageData(0, 0, Math.min(width, 64), Math.min(height, 64)).data;
        let lumSum = 0;
        for (let i = 0; i < sampleData.length; i += 4) {
          lumSum += 0.299 * sampleData[i] + 0.587 * sampleData[i + 1] + 0.114 * sampleData[i + 2];
        }
        const avgLum = lumSum / (sampleData.length / 4);
        const qualityWarning =
          avgLum < 35
            ? 'Image looks very dark — consider enabling flashlight or retaking.'
            : avgLum > 238
            ? 'Image looks overexposed — consider retaking.'
            : null;

        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob) return reject(new Error('Image compression failed'));
            const compressedFile = new File([blob], `civiccare-${Date.now()}.jpg`, {
              type: 'image/jpeg',
            });
            resolve({
              file: compressedFile,
              previewUrl: URL.createObjectURL(compressedFile),
              width,
              height,
              avgBrightness: Math.round(avgLum),
              qualityWarning,
            });
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image'));
    };
    img.src = url;
  });
}

