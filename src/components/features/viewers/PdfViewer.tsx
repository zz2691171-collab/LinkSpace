/**
 * PDF 文档高保真渲染组件
 * 
 * 使用 pdfjs-dist 将 PDF 渲染到 Canvas 上
 * - 最稳定的方案，避免 iframe/object 安全策略问题
 * - 支持翻页、缩放等功能
 */

import React, { useEffect, useState, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { 
  FileText, Loader2, AlertCircle, Download, 
  ChevronLeft, ChevronRight, ZoomIn, ZoomOut, ExternalLink 
} from 'lucide-react';

// 设置 PDF.js Worker（必须在组件外部设置）
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface PdfViewerProps {
  blob?: ArrayBuffer;
  content?: string; // 纯文本内容（作为降级显示）
  title?: string;
  className?: string;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({ 
  blob, 
  content,
  title = 'document',
  className = '' 
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.5);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  // 加载 PDF 文档
  useEffect(() => {
    if (!blob || blob.byteLength === 0) {
      setError('无法加载 PDF 文件（数据为空）');
      setIsLoading(false);
      return;
    }

    const loadPdf = async () => {
      setIsLoading(true);
      setError(null);

      try {
        // 创建 Blob URL 用于下载
        const pdfBlob = new Blob([blob], { type: 'application/pdf' });
        const url = URL.createObjectURL(pdfBlob);
        setBlobUrl(url);

        // 加载 PDF
        const loadingTask = pdfjsLib.getDocument({ data: blob });
        const pdf = await loadingTask.promise;
        
        setPdfDoc(pdf);
        setTotalPages(pdf.numPages);
        setCurrentPage(1);
        setIsLoading(false);
      } catch (err) {
        console.error('PDF 加载失败:', err);
        setError(err instanceof Error ? err.message : 'PDF 加载失败');
        setIsLoading(false);
      }
    };

    loadPdf();

    // 清理
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blob]);

  // 渲染指定页面
  const renderPage = useCallback(async (pageNum: number) => {
    if (!pdfDoc || !canvasRef.current) return;

    try {
      const page = await pdfDoc.getPage(pageNum);
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      
      if (!context) return;

      // 计算视口
      const viewport = page.getViewport({ scale });
      
      // 设置 Canvas 尺寸
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      // 渲染页面
      const renderContext = {
        canvasContext: context,
        viewport: viewport,
      };

      await page.render(renderContext).promise;
    } catch (err) {
      console.error('页面渲染失败:', err);
    }
  }, [pdfDoc, scale]);

  // 当页码或缩放变化时重新渲染
  useEffect(() => {
    if (pdfDoc && currentPage > 0) {
      renderPage(currentPage);
    }
  }, [pdfDoc, currentPage, scale, renderPage]);

  // 翻页处理
  const goToPrevPage = () => {
    if (currentPage > 1) {
      setCurrentPage(prev => prev - 1);
    }
  };

  const goToNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(prev => prev + 1);
    }
  };

  // 缩放处理
  const zoomIn = () => setScale(prev => Math.min(prev + 0.25, 3));
  const zoomOut = () => setScale(prev => Math.max(prev - 0.25, 0.5));

  // 下载 PDF
  const handleDownload = () => {
    if (blobUrl) {
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${title}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  // 在新窗口打开
  const openInNewTab = () => {
    if (blobUrl) {
      window.open(blobUrl, '_blank');
    }
  };

  // 加载状态
  if (isLoading) {
    return (
      <div className={`flex flex-col items-center justify-center h-full bg-slate-900 ${className}`}>
        <Loader2 className="w-10 h-10 text-red-400 animate-spin mb-4" />
        <p className="text-sm text-slate-400">正在加载 PDF...</p>
      </div>
    );
  }

  // 错误状态 - 显示提取的文本
  if (error || !pdfDoc) {
    return (
      <div className={`flex flex-col h-full bg-slate-900 ${className}`}>
        {/* 错误提示 */}
        <div className="flex-shrink-0 px-4 py-3 border-b border-white/10 bg-amber-500/10">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm text-amber-200">
                无法渲染 PDF，正为您显示提取的文本内容
              </p>
              {error && (
                <p className="text-xs text-amber-300/60 mt-1">{error}</p>
              )}
            </div>
            {blobUrl && (
              <button
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs hover:bg-amber-500/30 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                下载 PDF
              </button>
            )}
          </div>
        </div>
        
        {/* 纯文本内容 */}
        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
          <pre className="whitespace-pre-wrap font-sans text-slate-300 leading-relaxed select-text">
            {content || '无法提取 PDF 内容'}
          </pre>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full w-full bg-slate-900 ${className}`}>
      {/* 工具栏 */}
      <div className="flex-shrink-0 px-4 py-2 border-b border-white/10 bg-slate-800/50 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <FileText className="w-4 h-4 text-red-400" />
          <span>PDF 文档</span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-500">{totalPages} 页</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-xs text-slate-300"
          >
            <Download className="w-3.5 h-3.5" />
            下载
          </button>
          <button
            onClick={openInNewTab}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-xs text-slate-300"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            新窗口
          </button>
        </div>
      </div>

      {/* PDF Canvas 渲染区域 */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-auto flex justify-center items-start p-4 bg-slate-900"
      >
        <canvas 
          ref={canvasRef}
          className="shadow-2xl"
          style={{ 
            maxWidth: '100%',
            height: 'auto',
          }}
        />
      </div>

      {/* 底部控制栏 - 翻页和缩放 */}
      <div className="flex-shrink-0 px-4 py-3 border-t border-white/10 bg-slate-800/80 backdrop-blur-sm">
        <div className="flex items-center justify-between">
          {/* 缩放控制 */}
          <div className="flex items-center gap-2">
            <button
              onClick={zoomOut}
              disabled={scale <= 0.5}
              className="p-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed"
              title="缩小"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs text-slate-400 min-w-[50px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={zoomIn}
              disabled={scale >= 3}
              className="p-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed"
              title="放大"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* 翻页控制 */}
          <div className="flex items-center gap-3">
            <button
              onClick={goToPrevPage}
              disabled={currentPage <= 1}
              className="p-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed"
              title="上一页"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            
            <div className="flex items-center gap-2 text-sm">
              <input
                type="number"
                min={1}
                max={totalPages}
                value={currentPage}
                onChange={(e) => {
                  const page = parseInt(e.target.value);
                  if (page >= 1 && page <= totalPages) {
                    setCurrentPage(page);
                  }
                }}
                className="w-12 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200 text-center text-xs focus:outline-none focus:ring-1 focus:ring-red-500/50"
              />
              <span className="text-slate-500">/</span>
              <span className="text-slate-400">{totalPages}</span>
            </div>
            
            <button
              onClick={goToNextPage}
              disabled={currentPage >= totalPages}
              className="p-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed"
              title="下一页"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 占位 - 保持布局平衡 */}
          <div className="w-[106px]" />
        </div>
      </div>
    </div>
  );
};

export default PdfViewer;
