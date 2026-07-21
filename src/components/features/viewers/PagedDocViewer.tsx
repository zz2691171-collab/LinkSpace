import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Loader2, Sparkles } from 'lucide-react';
import { formatTextToMarkdown } from '../../../lib/llm';

interface PagedDocViewerProps {
  /** PDF/文本提取的纯文本内容 */
  content: string;
  /** 可选标题 */
  title?: string;
  className?: string;
}

interface PageBlock {
  pageNumber: number;
  content: string;
  formatted?: string;
  isFormatting?: boolean;
}

const MAX_AI_LENGTH = 4000; // 限制单次 LLM 处理长度，避免超长文本
const FORCED_PAGE_LENGTH = 2500; // 当无分页符且文本过长时的强制分页长度

/**
 * PagedDocViewer
 * - 清除灰色背景，呈现白纸 A4 视图
 * - 使用 Gemini 进行智能排版，输出 Markdown
 */
export const PagedDocViewer: React.FC<PagedDocViewerProps> = ({
  content,
  title,
  className = '',
}) => {
  const [pages, setPages] = useState<PageBlock[]>([]);

  // 初始化/更新分页数据
  useEffect(() => {
    if (!content || !content.trim()) {
      setPages([]);
      return;
    }

    let rawParts = content.split('\f');

    // 如果没有分页符且内容过长，强制按长度分页，防止一坨文本
    if (rawParts.length === 1 && content.length > FORCED_PAGE_LENGTH) {
      rawParts = content.match(new RegExp(`.{1,${FORCED_PAGE_LENGTH}}`, 'gs')) || [content];
    }

    setPages(
      rawParts.map((text, idx) => ({
        pageNumber: idx + 1,
        content: text,
        formatted: undefined,
        isFormatting: false,
      }))
    );
  }, [content]);

  // AI 排版处理
  const handleFormatPage = async (targetPage: PageBlock) => {
    // 标记为处理中
    setPages((prev) =>
      prev.map((p) =>
        p.pageNumber === targetPage.pageNumber ? { ...p, isFormatting: true } : p
      )
    );

    let buffer = '';
    try {
      await formatTextToMarkdown(targetPage.content.slice(0, MAX_AI_LENGTH), (chunk) => {
        buffer += chunk;
      });

      setPages((prev) =>
        prev.map((p) =>
          p.pageNumber === targetPage.pageNumber
            ? { ...p, formatted: buffer || targetPage.content, isFormatting: false }
            : p
        )
      );
    } catch (err) {
      console.error('AI 排版失败:', err);
      setPages((prev) =>
        prev.map((p) =>
          p.pageNumber === targetPage.pageNumber ? { ...p, isFormatting: false } : p
        )
      );
    }
  };

  // 空内容/加载状态
  if (!content || pages.length === 0) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-200 text-slate-500 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
        <p className="text-sm font-medium">正在解析文档结构...</p>
      </div>
    );
  }

  return (
    <div
      className={`w-full h-full bg-slate-200 flex flex-col items-center overflow-y-auto custom-scrollbar pt-10 pb-20 ${className}`}
    >
      {/* 标题栏 */}
      {title && (
        <div className="sticky top-0 z-10 mb-6 px-4 py-2 bg-slate-800/80 backdrop-blur text-white text-xs rounded-full shadow-lg">
          正在预览: {title} ({pages.length} 页)
        </div>
      )}

      {/* 页列表 */}
      {pages.map((page) => (
        <PageSheet key={page.pageNumber} page={page} onFormat={handleFormatPage} />
      ))}

      <div className="text-slate-400 text-xs mt-4">-- 文档结束 --</div>
    </div>
  );
};

// 单页渲染组件
const PageSheet = ({ page, onFormat }: { page: PageBlock; onFormat: (p: PageBlock) => void }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!page.formatted && !page.isFormatting) {
        onFormat(page);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [onFormat, page]);

  return (
    <div className="relative w-[210mm] min-h-[297mm] bg-white shadow-2xl mx-auto mb-10 p-[2.5cm] transition-all shrink-0 text-black">
      {/* 页码 & 状态 */}
      <div className="absolute top-6 right-8 flex items-center gap-3">
        {page.isFormatting && (
          <div className="flex items-center gap-1.5 text-purple-600 text-xs font-medium animate-pulse bg-purple-50 px-2 py-1 rounded-full">
            <Sparkles className="w-3 h-3" />
            <span>AI 美化中...</span>
          </div>
        )}
        <span className="text-slate-400 text-xs font-mono">Page {page.pageNumber}</span>
      </div>

      {/* 内容区 */}
      <div className="w-full h-full">
        {page.formatted ? (
          <div className="prose prose-slate max-w-none font-serif leading-relaxed text-justify bg-transparent">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{page.formatted}</ReactMarkdown>
          </div>
        ) : (
          <div className="whitespace-pre-wrap font-mono text-sm text-slate-700 leading-7 break-words bg-transparent">
            {page.content || '(本页无文字内容)'}
          </div>
        )}
      </div>
    </div>
  );
};

export default PagedDocViewer;

