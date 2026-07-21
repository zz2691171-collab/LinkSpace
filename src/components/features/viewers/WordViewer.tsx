/**
 * Word 文档高保真渲染组件
 * 
 * 使用 docx-preview 库将 .docx 文件渲染为原生样式
 * 包含完善的错误处理和降级机制
 */

import React, { useRef, useEffect, useState } from 'react';
import { renderAsync } from 'docx-preview';
import { Loader2, AlertCircle, FileX2, Download } from 'lucide-react';

interface WordViewerProps {
  blob?: ArrayBuffer;
  content?: string; // 纯文本内容（作为降级显示）
  className?: string;
}

export const WordViewer: React.FC<WordViewerProps> = ({ 
  blob, 
  content,
  className = '' 
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // ===== 数据校验 =====
    // 检查 blob 是否存在且有效
    if (!blob) {
      setError('缺少原始文档数据（可能是历史文件）');
      setIsLoading(false);
      return;
    }

    // 检查 blob 是否有内容
    if (blob.byteLength === 0) {
      setError('文档数据为空');
      setIsLoading(false);
      return;
    }

    // 检查容器是否存在
    if (!containerRef.current) {
      return;
    }

    const renderDocument = async () => {
      setIsLoading(true);
      setError(null);

      try {
        // 清空容器
        containerRef.current!.innerHTML = '';

        // 关键修复：强制转为 Blob，防止 ArrayBuffer 类型丢失或格式不对
        // docx-preview 需要标准的 Blob 对象
        const safeBlob = blob instanceof Blob 
          ? blob 
          : new Blob([blob as ArrayBuffer], { 
              type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' 
            });

        // 渲染 Word 文档
        await renderAsync(safeBlob, containerRef.current!, undefined, {
          className: 'docx-preview-container',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: true,
          experimental: false,
          trimXmlDeclaration: true,
          useBase64URL: true,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
          renderEndnotes: true,
        });

        setIsLoading(false);
      } catch (err) {
        console.error('Word 渲染失败:', err);
        
        // 解析错误信息，提供友好提示
        const errorMessage = err instanceof Error ? err.message : '文档渲染失败';
        
        if (errorMessage.includes('end of central directory')) {
          setError('文档格式损坏或不完整（ZIP 结构错误）');
        } else if (errorMessage.includes("Can't read the data")) {
          setError('无法读取文档数据（可能是历史文件或格式不兼容）');
        } else {
          setError(errorMessage);
        }
        
        setIsLoading(false);
      }
    };

    renderDocument();
  }, [blob]);

  // 下载原始文件
  const handleDownload = () => {
    if (blob && blob.byteLength > 0) {
      const docBlob = new Blob([blob], { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' 
      });
      const url = URL.createObjectURL(docBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'document.docx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  // ===== 错误状态 - 降级 UI =====
  if (error) {
    return (
      <div className={`relative h-full w-full bg-white ${className}`}>
        <div className="flex flex-col items-center justify-center h-full p-8 text-center">
          <FileX2 className="w-16 h-16 text-slate-400 mb-6 opacity-60" />
          <h3 className="text-lg font-medium text-slate-700 mb-2">
            无法预览原始文档
          </h3>
          <p className="text-sm text-slate-500 max-w-md mb-2">
            {error}
          </p>
          <p className="text-xs text-slate-400 mb-6">
            建议切换到"纯文"模式查看提取的文本内容
          </p>
          
          {/* 如果有 blob 数据，提供下载选项 */}
          {blob && blob.byteLength > 0 && (
            <button
              onClick={handleDownload}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-500/10 border border-blue-500/30 text-blue-600 hover:bg-blue-500/20 transition-colors text-sm"
            >
              <Download className="w-4 h-4" />
              下载原始文件
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative h-full w-full ${className}`}>
      {/* Loading State */}
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/90 z-10">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
            <span className="text-sm text-slate-600">正在渲染文档...</span>
          </div>
        </div>
      )}

      {/* Document Container - 直接渲染，无额外包装 */}
      <div 
        ref={containerRef}
        className="word-viewer-container h-full w-full overflow-auto"
      />

      {/* Custom Styles for docx-preview */}
      <style>{`
        .word-viewer-container .docx-wrapper {
          background: #ffffff !important;
          padding: 0;
          min-height: 100%;
        }
        
        .word-viewer-container .docx-wrapper > section.docx {
          background: #ffffff !important;
          box-shadow: none !important;
          margin: 0 auto;
          padding: 60px 80px;
          max-width: 100%;
        }
        
        .word-viewer-container article {
          color: #1a1a1a !important;
        }
        
        .word-viewer-container p {
          margin: 0.5em 0;
          line-height: 1.7;
        }
        
        .word-viewer-container h1, 
        .word-viewer-container h2, 
        .word-viewer-container h3 {
          color: #111827;
          margin-top: 1.5em;
          margin-bottom: 0.5em;
        }
        
        .word-viewer-container table {
          border-collapse: collapse;
          width: 100%;
          margin: 1em 0;
        }
        
        .word-viewer-container td, 
        .word-viewer-container th {
          border: 1px solid #d1d5db;
          padding: 10px 14px;
        }
        
        .word-viewer-container th {
          background-color: #f9fafb;
          font-weight: 600;
        }
        
        .word-viewer-container img {
          max-width: 100%;
          height: auto;
          margin: 1em 0;
        }
        
        .word-viewer-container ul,
        .word-viewer-container ol {
          padding-left: 2em;
          margin: 0.5em 0;
        }
        
        .word-viewer-container li {
          margin: 0.3em 0;
        }
      `}</style>
    </div>
  );
};

export default WordViewer;
