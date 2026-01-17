
export interface SplitConfig {
  rows: number;
  cols: number;
  quality: number; // 0-100
  prefix: string;
  suffix: string;
  namingPattern: string; // e.g. "prefix-row-col-suffix"
  format: 'image/jpeg' | 'image/png';
  preserveAspectRatio: boolean;
  targetResolution: 'original' | '1K' | '4K';
}

export interface ImageAdjustments {
  brightness: number;
  contrast: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
}

export interface SplitResult {
  id: string;
  name: string;
  dataUrl: string;
  row: number;
  col: number;
  selected?: boolean;
}

export interface BatchItem {
  id: string;
  file: File;
  previewUrl: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  results: SplitResult[];
}
