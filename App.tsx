
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { 
  Plus, 
  Trash2, 
  Download, 
  Settings, 
  Scissors, 
  Grid, 
  RefreshCw, 
  RotateCw, 
  FlipHorizontal, 
  FlipVertical, 
  Image as ImageIcon,
  CheckCircle,
  FileArchive,
  Menu,
  X,
  Zap,
  CheckSquare,
  Square,
  LayoutGrid,
  ChevronRight,
  ChevronLeft,
  UploadCloud
} from 'lucide-react';
import { SplitConfig, ImageAdjustments, BatchItem, SplitResult } from './types';
import { loadImage, processAndSplit, downloadBlob } from './utils/imageProcess';

// Initial States
const DEFAULT_CONFIG: SplitConfig = {
  rows: 3,
  cols: 3,
  quality: 95,
  prefix: 'split-',
  suffix: '',
  namingPattern: 'x-x-x',
  format: 'image/jpeg',
  preserveAspectRatio: true,
  targetResolution: 'original',
};

const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  brightness: 100,
  contrast: 100,
  rotation: 0,
  flipX: false,
  flipY: false,
  cropX: 0,
  cropY: 0,
  cropWidth: 100,
  cropHeight: 100,
};

const PRESETS = [
  { name: '1×1', r: 1, c: 1 },
  { name: '2×2', r: 2, c: 2 },
  { name: '3×3', r: 3, c: 3 },
  { name: '4×4', r: 4, c: 4 },
  { name: '九宫格', r: 3, c: 3 },
  { name: '1×3 (横)', r: 1, c: 3 },
  { name: '3×1 (纵)', r: 3, c: 1 },
];

const App: React.FC = () => {
  const [batch, setBatch] = useState<BatchItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [config, setConfig] = useState<SplitConfig>(DEFAULT_CONFIG);
  const [adjustments, setAdjustments] = useState<ImageAdjustments>(DEFAULT_ADJUSTMENTS);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showSettings, setShowSettings] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0) return;
    
    const newItems: BatchItem[] = files.map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      file,
      previewUrl: URL.createObjectURL(file),
      status: 'pending',
      results: []
    }));
    
    setBatch(prev => [...prev, ...newItems]);
    if (currentIndex === -1) setCurrentIndex(batch.length);
  };

  const removeItem = (id: string) => {
    setBatch(prev => {
      const item = prev.find(i => i.id === id);
      if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter(i => i.id !== id);
    });
    if (batch.length <= 1) setCurrentIndex(-1);
    else if (currentIndex >= batch.length - 1) setCurrentIndex(prev => prev - 1);
  };

  const currentItem = currentIndex >= 0 ? batch[currentIndex] : null;

  const handleProcessAll = async () => {
    if (batch.length === 0) return;
    setIsProcessing(true);
    
    const newBatch = [...batch];
    for (let i = 0; i < newBatch.length; i++) {
      const item = newBatch[i];
      try {
        const img = await loadImage(item.previewUrl);
        const results = await processAndSplit(img, config, adjustments);
        newBatch[i] = { 
          ...item, 
          results: results.map(r => ({ ...r, selected: true })), 
          status: 'done' 
        };
      } catch (err) {
        console.error("Error processing item", item.id, err);
        newBatch[i] = { ...item, status: 'error' };
      }
    }
    setBatch(newBatch);
    setIsProcessing(false);
  };

  const toggleResultSelection = (resultId: string) => {
    if (!currentItem) return;
    setBatch(prev => prev.map(item => 
      item.id === currentItem.id 
        ? { 
            ...item, 
            results: item.results.map(r => r.id === resultId ? { ...r, selected: !r.selected } : r) 
          } 
        : item
    ));
  };

  const deleteResult = (resultId: string) => {
    if (!currentItem) return;
    setBatch(prev => prev.map(item => 
      item.id === currentItem.id 
        ? { ...item, results: item.results.filter(r => r.id !== resultId) } 
        : item
    ));
  };

  const selectAllInCurrent = (selected: boolean) => {
    if (!currentItem) return;
    setBatch(prev => prev.map(item => 
      item.id === currentItem.id 
        ? { ...item, results: item.results.map(r => ({ ...r, selected })) } 
        : item
    ));
  };

  const handleDownloadZip = async () => {
    // @ts-ignore - JSZip loaded via CDN
    const JSZip = window.JSZip;
    if (!JSZip) return;
    
    const zip = new JSZip();
    let hasFiles = false;

    batch.forEach(item => {
      if (item.status === 'done') {
        const selectedResults = item.results.filter(r => r.selected);
        if (selectedResults.length > 0) {
          const folder = zip.folder(item.file.name.replace(/\.[^/.]+$/, ""));
          selectedResults.forEach(res => {
            const base64Data = res.dataUrl.split(',')[1];
            folder.file(`${res.name}.${config.format.split('/')[1]}`, base64Data, { base64: true });
            hasFiles = true;
          });
        }
      }
    });

    if (!hasFiles) {
      alert("没有选中的图片可供下载");
      return;
    }

    const content = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(content);
    downloadBlob(url, `split-images-${new Date().toISOString().slice(0,10)}.zip`);
    URL.revokeObjectURL(url);
  };

  const GridLines = () => {
    if (!currentItem) return null;
    const lines = [];
    // Vertical lines
    for (let i = 1; i < config.cols; i++) {
      const left = (adjustments.cropX + (i * adjustments.cropWidth) / config.cols);
      lines.push(
        <div 
          key={`v-${i}`} 
          className="grid-preview-line h-full top-0" 
          style={{ left: `${left}%`, borderStyle: 'dashed', borderColor: 'rgba(59, 130, 246, 0.6)' }}
        />
      );
    }
    // Horizontal lines
    for (let i = 1; i < config.rows; i++) {
      const top = (adjustments.cropY + (i * adjustments.cropHeight) / config.rows);
      lines.push(
        <div 
          key={`h-${i}`} 
          className="grid-preview-line w-full left-0" 
          style={{ top: `${top}%`, borderStyle: 'dashed', borderColor: 'rgba(59, 130, 246, 0.6)' }}
        />
      );
    }
    // Boundary lines
    lines.push(
      <div 
        key="boundary"
        className="absolute border-2 border-dashed border-blue-500 pointer-events-none ring-2 ring-white/20 ring-inset"
        style={{
          left: `${adjustments.cropX}%`,
          top: `${adjustments.cropY}%`,
          width: `${adjustments.cropWidth}%`,
          height: `${adjustments.cropHeight}%`
        }}
      />
    );
    return <>{lines}</>;
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 overflow-hidden">
      {/* Sidebar Toggle (Mobile) */}
      <button 
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="md:hidden fixed bottom-6 right-6 z-50 p-4 bg-blue-600 text-white rounded-full shadow-2xl"
      >
        {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {/* Sidebar - Batch Control */}
      <div className={`
        fixed inset-0 z-40 bg-white transition-transform duration-300 md:static md:translate-x-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        w-full md:w-80 border-r flex flex-col h-screen shrink-0
      `}>
        <div className="p-5 border-b flex items-center justify-between bg-white/80 backdrop-blur-md sticky top-0 z-10">
          <h1 className="font-bold text-xl flex items-center gap-2 text-slate-800">
            <LayoutGrid className="text-blue-600" /> Image Splitter
          </h1>
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-all active:scale-95"
          >
            <Plus size={22} />
          </button>
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            multiple 
            accept="image/*" 
            onChange={handleFileUpload}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
          {batch.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 text-center px-6">
              <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4 border border-slate-100">
                <ImageIcon size={32} className="opacity-20" />
              </div>
              <p className="text-sm font-medium text-slate-500">队列是空的</p>
              <p className="text-xs mt-1">上传一张图片来开始处理</p>
            </div>
          ) : (
            batch.map((item, idx) => (
              <div 
                key={item.id}
                onClick={() => {
                   setCurrentIndex(idx);
                   if (window.innerWidth < 768) setSidebarOpen(false);
                }}
                className={`group relative p-3 rounded-xl border-2 transition-all cursor-pointer select-none ${
                  currentIndex === idx ? 'border-blue-500 bg-blue-50 shadow-sm' : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex gap-3 items-center">
                  <div className="w-14 h-14 rounded-lg bg-slate-200 overflow-hidden flex-shrink-0 shadow-inner">
                    <img src={item.previewUrl} className="w-full h-full object-cover" alt="Preview" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-700 truncate">{item.file.name}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      {item.status === 'done' ? (
                        <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded-full font-bold flex items-center gap-1">
                          <CheckCircle size={10} /> {item.results.length}P
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded-full font-bold">
                          待处理
                        </span>
                      )}
                    </div>
                  </div>
                  <button 
                    onClick={(e) => { e.stopPropagation(); removeItem(item.id); }}
                    className="p-1.5 text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 rounded-lg transition-all"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-5 border-t bg-slate-50 space-y-3">
          <button 
            disabled={batch.length === 0 || isProcessing}
            onClick={handleProcessAll}
            className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-700 disabled:opacity-50 transition-all shadow-lg shadow-blue-200 active:scale-[0.98]"
          >
            {isProcessing ? <RefreshCw className="animate-spin" size={20} /> : <Scissors size={20} />}
            {isProcessing ? '处理中...' : '开始批量拆分'}
          </button>
          <button 
            disabled={!batch.some(i => i.status === 'done' && i.results.some(r => r.selected))}
            onClick={handleDownloadZip}
            className="w-full py-3 bg-white text-slate-700 border border-slate-200 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-50 transition-all active:scale-[0.98]"
          >
            <FileArchive size={20} />
            导出选中 (ZIP)
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden bg-slate-100">
        {currentItem ? (
          <>
            {/* Header / Actions */}
            <div className="bg-white border-b px-6 py-3 flex items-center justify-between z-10">
              <div className="flex items-center gap-4">
                <button 
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-bold transition-all ${showSettings ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                  onClick={() => setShowSettings(!showSettings)}
                >
                  <Settings size={16} />
                  <span>工具箱</span>
                  {showSettings ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
                </button>
                <div className="h-4 w-px bg-slate-200 hidden md:block" />
                <div className="hidden md:flex items-center gap-2 text-sm text-slate-600">
                  <span className="font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-blue-700">
                    {config.rows} × {config.cols}
                  </span>
                  <span className="font-medium">当前网格</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button 
                     onClick={() => setAdjustments(prev => ({ ...prev, rotation: (prev.rotation + 90) % 360 }))}
                     className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-slate-600 transition-all" title="旋转"
                  >
                    <RotateCw size={18} />
                  </button>
                  <button 
                    onClick={() => setAdjustments(prev => ({ ...prev, flipX: !prev.flipX }))}
                    className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-slate-600 transition-all" title="水平翻转"
                  >
                    <FlipHorizontal size={18} />
                  </button>
                  <button 
                    onClick={() => setAdjustments(prev => ({ ...prev, flipY: !prev.flipY }))}
                    className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-slate-600 transition-all" title="垂直翻转"
                  >
                    <FlipVertical size={18} />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 flex overflow-hidden">
              {/* Preview Area */}
              <div className="flex-1 p-6 md:p-12 flex flex-col items-center justify-center overflow-hidden relative">
                <div className="relative shadow-2xl bg-white max-h-full max-w-full rounded-sm overflow-hidden border-8 border-white ring-1 ring-slate-200">
                  <div 
                    className="canvas-container relative flex items-center justify-center"
                    style={{
                      transform: `rotate(${adjustments.rotation}deg)`,
                      transition: 'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
                    }}
                  >
                    <img 
                      src={currentItem.previewUrl} 
                      className="max-h-[50vh] md:max-h-[60vh] w-auto block select-none pointer-events-none"
                      style={{
                        filter: `brightness(${adjustments.brightness}%) contrast(${adjustments.contrast}%)`,
                        transform: `scale(${adjustments.flipX ? -1 : 1}, ${adjustments.flipY ? -1 : 1})`
                      }}
                      alt="Workspace"
                    />
                    <GridLines />
                  </div>
                </div>
                
                <p className="mt-6 text-xs text-slate-400 font-medium bg-white/50 px-3 py-1 rounded-full backdrop-blur-sm border border-white/20">
                  实时预览: {config.rows}行 {config.cols}列
                </p>
              </div>

              {/* Settings Panel */}
              <div className={`
                bg-white border-l transition-all duration-300 overflow-y-auto custom-scrollbar
                ${showSettings ? 'w-80 opacity-100' : 'w-0 opacity-0 overflow-hidden'}
              `}>
                <div className="p-6 space-y-8">
                  {/* Grid Presets */}
                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                      <LayoutGrid size={14} /> 预设网格
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      {PRESETS.map((p) => (
                        <button
                          key={p.name}
                          onClick={() => setConfig({ ...config, rows: p.r, cols: p.c })}
                          className={`py-2 text-[10px] font-bold rounded-lg border transition-all ${
                            config.rows === p.r && config.cols === p.c 
                              ? 'bg-blue-600 border-blue-600 text-white shadow-md' 
                              : 'bg-white border-slate-200 text-slate-600 hover:border-blue-400'
                          }`}
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                      <Grid size={14} /> 自定义网格
                    </h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold">行数 (Rows)</label>
                        <input 
                          type="number" 
                          min="1" max="50"
                          value={config.rows}
                          onChange={(e) => setConfig({ ...config, rows: Math.max(1, parseInt(e.target.value) || 1) })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold">列数 (Cols)</label>
                        <input 
                          type="number" 
                          min="1" max="50"
                          value={config.cols}
                          onChange={(e) => setConfig({ ...config, cols: Math.max(1, parseInt(e.target.value) || 1) })}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                      <Scissors size={14} /> 拆分范围 (百分比)
                    </h3>
                    <div className="space-y-5">
                      {[
                        { id: 'cropX', label: 'X 轴偏移' },
                        { id: 'cropY', label: 'Y 轴偏移' },
                        { id: 'cropWidth', label: '有效宽度' },
                        { id: 'cropHeight', label: '有效高度' }
                      ].map(field => (
                        <div key={field.id} className="space-y-1.5">
                          <div className="flex justify-between text-[10px] font-bold">
                            <span className="text-slate-500">{field.label}</span>
                            <span className="text-blue-600">{adjustments[field.id as keyof ImageAdjustments]}%</span>
                          </div>
                          <input 
                            type="range" 
                            min="0" max="100" 
                            value={adjustments[field.id as keyof ImageAdjustments] as number}
                            onChange={(e) => setAdjustments({ ...adjustments, [field.id]: parseInt(e.target.value) })}
                            className="w-full accent-blue-600 h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-6 border-t border-slate-100">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                      <Settings size={14} /> 输出选项
                    </h3>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-slate-500 flex items-center gap-1 uppercase tracking-tighter">
                          <Zap size={10} className="text-yellow-500" /> 分辨率级别
                        </label>
                        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                          {['original', '1K', '4K'].map((res) => (
                            <button
                              key={res}
                              onClick={() => setConfig({ ...config, targetResolution: res as any })}
                              className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all ${
                                config.targetResolution === res 
                                  ? 'bg-white text-blue-600 shadow-sm border border-slate-200/50' 
                                  : 'text-slate-500 hover:text-slate-700'
                              }`}
                            >
                              {res === 'original' ? '原始' : res}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] text-slate-500 font-bold">文件名前缀</label>
                        <input 
                          type="text" 
                          value={config.prefix}
                          onChange={(e) => setConfig({ ...config, prefix: e.target.value })}
                          placeholder="例如: split-"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-3">
                         <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 font-bold">格式</label>
                          <select 
                            value={config.format}
                            onChange={(e) => setConfig({ ...config, format: e.target.value as any })}
                            className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white"
                          >
                            <option value="image/jpeg">JPEG</option>
                            <option value="image/png">PNG</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] text-slate-500 font-bold">质量 ({config.quality}%)</label>
                          <input 
                            type="number" 
                            min="10" max="100"
                            value={config.quality}
                            onChange={(e) => setConfig({ ...config, quality: Math.min(100, parseInt(e.target.value) || 10) })}
                            className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Results Bar */}
            {currentItem.status === 'done' && (
              <div className="h-64 bg-white border-t p-4 flex flex-col shadow-2xl relative z-20">
                <div className="flex items-center justify-between mb-4 px-2">
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Scissors size={12} /> 拆分结果 ({currentItem.results.length})
                    </span>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => selectAllInCurrent(true)}
                        className="text-[10px] px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600 font-bold transition-all"
                      >
                        全选
                      </button>
                      <button 
                        onClick={() => selectAllInCurrent(false)}
                        className="text-[10px] px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600 font-bold transition-all"
                      >
                        全不选
                      </button>
                    </div>
                  </div>
                  <div className="text-[10px] font-bold text-blue-500 bg-blue-50 px-2.5 py-1 rounded-full border border-blue-100">
                    已选: {currentItem.results.filter(r => r.selected).length} / {currentItem.results.length}
                  </div>
                </div>

                <div className="flex-1 overflow-x-auto flex gap-4 items-center pb-4 px-2 custom-scrollbar">
                  {currentItem.results.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-slate-300 text-sm font-medium italic">
                      没有生成的结果
                    </div>
                  ) : (
                    currentItem.results.map((res) => (
                      <div 
                        key={res.id} 
                        onClick={() => toggleResultSelection(res.id)}
                        className={`group relative flex-shrink-0 w-36 h-36 rounded-xl border-2 overflow-hidden shadow-sm transition-all cursor-pointer ${
                          res.selected ? 'border-blue-500 ring-4 ring-blue-500/10' : 'border-slate-100 hover:border-slate-300'
                        }`}
                      >
                        <img 
                          src={res.dataUrl} 
                          className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-110 ${res.selected ? '' : 'grayscale-[20%]'}`} 
                          alt={res.name} 
                        />
                        
                        {/* Overlay Controls */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                          <div className="flex justify-end">
                            <button 
                              onClick={(e) => { e.stopPropagation(); deleteResult(res.id); }}
                              className="p-1.5 bg-white/90 rounded-lg text-red-600 shadow-md hover:bg-white transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <div className="flex justify-center mb-4">
                            <button 
                              onClick={(e) => { 
                                e.stopPropagation(); 
                                downloadBlob(res.dataUrl, `${res.name}.${config.format.split('/')[1]}`); 
                              }}
                              className="p-2.5 bg-blue-600 text-white rounded-full shadow-lg hover:bg-blue-700 transform hover:scale-110 transition-all active:scale-95"
                            >
                              <Download size={18} />
                            </button>
                          </div>
                        </div>

                        {/* Selection Checkmark */}
                        <div className={`absolute top-2 left-2 transition-transform duration-300 ${res.selected ? 'scale-100' : 'scale-0'}`}>
                           <div className="bg-blue-600 text-white p-1 rounded-lg shadow-lg border border-white/20">
                            <CheckSquare size={14} />
                          </div>
                        </div>

                        <div className="absolute bottom-2 left-2 right-2 bg-black/40 backdrop-blur-sm text-white text-[9px] px-1.5 py-0.5 rounded font-mono truncate border border-white/10">
                          {res.name}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50">
            <div className="w-32 h-32 bg-white rounded-[40px] shadow-2xl flex items-center justify-center mb-8 border border-slate-100 animate-pulse-slow">
              <UploadCloud size={64} className="text-blue-200" />
            </div>
            <h2 className="text-3xl font-extrabold text-slate-800 mb-4 tracking-tight">智能九宫格拆分器</h2>
            <p className="text-slate-500 mb-10 max-w-md leading-relaxed font-medium">
              专业级拼图处理工具。支持批量上传、自定义网格行列、
              一键生成高清切图，适用于朋友圈、小红书等社交媒体。
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <button 
                 onClick={() => fileInputRef.current?.click()}
                 className="px-10 py-4 bg-blue-600 text-white rounded-2xl font-bold hover:bg-blue-700 transition-all flex items-center justify-center gap-3 shadow-xl shadow-blue-200 active:scale-95 group"
              >
                <Plus size={24} className="group-hover:rotate-90 transition-transform" /> 
                立即开始上传
              </button>
              <div className="px-10 py-4 bg-white text-slate-400 rounded-2xl font-bold border border-slate-200 flex items-center justify-center gap-2 cursor-not-allowed italic">
                拖拽图片到此处
              </div>
            </div>
            
            <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6 w-full max-w-4xl opacity-50 grayscale hover:grayscale-0 transition-all duration-700">
               <div className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm text-left">
                  <div className="w-8 h-8 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600 mb-3"><LayoutGrid size={18}/></div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">自定义行列</h4>
                  <p className="text-[10px] text-slate-500">不仅支持3x3，任何网格规模都能轻松应对。</p>
               </div>
               <div className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm text-left">
                  <div className="w-8 h-8 bg-purple-50 rounded-lg flex items-center justify-center text-purple-600 mb-3"><Zap size={18}/></div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">批量极速</h4>
                  <p className="text-[10px] text-slate-500">同时处理多张图片，一键打包下载全部成果。</p>
               </div>
               <div className="p-4 bg-white rounded-2xl border border-slate-100 shadow-sm text-left">
                  <div className="w-8 h-8 bg-green-50 rounded-lg flex items-center justify-center text-green-600 mb-3"><ImageIcon size={18}/></div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">无损导出</h4>
                  <p className="text-[10px] text-slate-500">保持原始画质，支持 4K 分辨率无损裁剪输出。</p>
               </div>
            </div>
          </div>
        )}
      </div>
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 5px;
          height: 5px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e2e8f0;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #cbd5e1;
        }
        @keyframes pulse-slow {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }
        .animate-pulse-slow {
          animation: pulse-slow 4s infinite ease-in-out;
        }
      `}</style>
    </div>
  );
};

export default App;
