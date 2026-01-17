
import { SplitConfig, ImageAdjustments, SplitResult } from '../types';

/**
 * Load image from file/url with safety timeout and cross-origin support
 */
export const loadImage = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
    
    // Safety timeout
    setTimeout(() => reject(new Error('Image load timeout')), 30000);
  });
};

/**
 * Process and Split Image
 */
export const processAndSplit = async (
  image: HTMLImageElement,
  config: SplitConfig,
  adjustments: ImageAdjustments
): Promise<SplitResult[]> => {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas context not found');

  // 1. Prepare base canvas with adjustments
  // Handle rotation orientation
  const normalizedRotation = ((adjustments.rotation % 360) + 360) % 360;
  const is90 = normalizedRotation === 90 || normalizedRotation === 270;
  
  const targetWidth = is90 ? image.height : image.width;
  const targetHeight = is90 ? image.width : image.height;

  canvas.width = targetWidth;
  canvas.height = targetHeight;

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normalizedRotation * Math.PI) / 180);
  ctx.scale(adjustments.flipX ? -1 : 1, adjustments.flipY ? -1 : 1);
  ctx.filter = `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%)`;
  ctx.drawImage(image, -image.width / 2, -image.height / 2);
  ctx.restore();

  // 2. Obtain adjusted base image for cropping
  const adjustedDataUrl = canvas.toDataURL('image/png'); // Use PNG for intermediate step to preserve quality
  const adjustedImg = await loadImage(adjustedDataUrl);

  const splitArea = {
    x: (adjustments.cropX / 100) * adjustedImg.width,
    y: (adjustments.cropY / 100) * adjustedImg.height,
    w: (adjustments.cropWidth / 100) * adjustedImg.width,
    h: (adjustments.cropHeight / 100) * adjustedImg.height,
  };

  const results: SplitResult[] = [];
  const sourcePartWidth = splitArea.w / config.cols;
  const sourcePartHeight = splitArea.h / config.rows;

  // Calculate target dimensions for each part
  let targetPartWidth = sourcePartWidth;
  let targetPartHeight = sourcePartHeight;

  if (config.targetResolution !== 'original') {
    const targetEdge = config.targetResolution === '4K' ? 3840 : 1080;
    const aspectRatio = sourcePartWidth / sourcePartHeight;
    
    if (aspectRatio > 1) {
      targetPartWidth = targetEdge;
      targetPartHeight = targetEdge / aspectRatio;
    } else {
      targetPartHeight = targetEdge;
      targetPartWidth = targetEdge * aspectRatio;
    }
  }

  for (let r = 0; r < config.rows; r++) {
    for (let c = 0; c < config.cols; c++) {
      const partCanvas = document.createElement('canvas');
      partCanvas.width = targetPartWidth;
      partCanvas.height = targetPartHeight;
      const partCtx = partCanvas.getContext('2d');
      
      if (partCtx) {
        partCtx.imageSmoothingEnabled = true;
        partCtx.imageSmoothingQuality = 'high';
        
        partCtx.drawImage(
          adjustedImg,
          splitArea.x + c * sourcePartWidth,
          splitArea.y + r * sourcePartHeight,
          sourcePartWidth,
          sourcePartHeight,
          0,
          0,
          targetPartWidth,
          targetPartHeight
        );

        // Naming pattern logic
        const rowStr = (r + 1).toString().padStart(2, '0');
        const colStr = (c + 1).toString().padStart(2, '0');
        const fileName = `${config.prefix}${rowStr}-${colStr}${config.suffix}`;
        
        results.push({
          id: `${Date.now()}-${r}-${c}`,
          name: fileName,
          dataUrl: partCanvas.toDataURL(config.format, config.quality / 100),
          row: r + 1,
          col: c + 1
        });
      }
    }
  }

  return results;
};

/**
 * Download a file helper
 */
export const downloadBlob = (dataUrl: string, filename: string) => {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};
