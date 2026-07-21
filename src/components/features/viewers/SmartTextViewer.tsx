/**
 * 智能文本渲染组件 - 永久性整形版
 * 
 * 核心逻辑：
 * - 首次加载未美化内容时，自动调用 Gemini 2.5 Flash 进行排版
 * - 排版结果直接覆盖保存到数据库（永久性整形）
 * - 后续访问直接显示 Markdown 内容
 */

import React, { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Sparkles, Copy, Check, Loader2, FileText, Wand2, FileDown } from 'lucide-react';
import { formatTextToMarkdown } from '../../../lib/llm';
import { useStore } from '../../../lib/store';
import { exportToWord } from '../../../lib/exportUtils';

interface SmartTextViewerProps {
  /** 资料 ID */
  sourceId: string;
  /** 笔记本 ID */
  notebookId: string;
  /** 原始内容 */
  content: string;
  /** 是否已格式化 */
  isFormatted?: boolean;
  /** 是否为只读模式（临时预览时使用，跳过自动整形和持久化） */
  isReadOnly?: boolean;
  /** 强制刷新回调（用于空白页自动修复） */
  onForceRefresh?: () => void;
  className?: string;
}

export const SmartTextViewer: React.FC<SmartTextViewerProps> = ({ 
  sourceId,
  notebookId,
  content, 
  isFormatted = false,
  isReadOnly = false,
  onForceRefresh,
  className = '' 
}) => {
  // ===== DEBUG 探针 =====
  console.log("DEBUG_SMART_VIEWER_CONTENT:", {
    sourceId,
    contentLength: content?.length,
    contentPreview: content?.substring(0, 100),
    isFormatted,
    isReadOnly
  });
  
  // Store action（仅非只读模式需要）
  const formatSourceContent = useStore((state) => state.formatSourceContent);
  
  // 本地状态
  const [displayContent, setDisplayContent] = useState(content);
  const [isFormatting, setIsFormatting] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [hasBeenFormatted, setHasBeenFormatted] = useState(isFormatted || isReadOnly);
  const sourceDoc = useStore((state) =>
    state.notebooks.find((nb) => nb.id === notebookId)?.sources.find((s) => s.id === sourceId)
  );
  
  // 防止重复触发自动排版
  const autoFormatTriggered = useRef(false);
  
  // ===== 看门狗 Ref =====
  const contentRef = useRef<HTMLDivElement>(null);
  const watchdogTriggered = useRef(false);

  // 同步外部内容变化
  useEffect(() => {
    setDisplayContent(content);
    setHasBeenFormatted(isFormatted || isReadOnly);
    // 重置看门狗状态
    watchdogTriggered.current = false;
  }, [content, isFormatted, isReadOnly]);

  // ===== 本地强制刷新状态（用于自愈）=====
  const [localForceUpdate, setLocalForceUpdate] = useState(0);
  
  // ===== 看门狗 Hook：检测空白页并自动修复（使用 useLayoutEffect 更早检测）=====
  useLayoutEffect(() => {
    // 只有当有内容时才检查
    if (!displayContent || displayContent.length < 10) return;
    // 防止重复触发
    if (watchdogTriggered.current) return;
    // 如果正在格式化中，不检查
    if (isFormatting) return;

    // 使用 requestAnimationFrame 确保 DOM 已经渲染
    const rafId = requestAnimationFrame(() => {
      const element = contentRef.current;
      if (!element) return;

      // 核心检查：如果元素存在，但 scrollHeight 为0（比 clientHeight 更可靠）
      const isBlank = element.scrollHeight === 0 || 
                      (element.scrollHeight < 20 && displayContent.length > 50);

      if (isBlank) {
        console.warn('⚠️ [Watchdog] useLayoutEffect 检测到空白页！内容长度:', displayContent.length, '元素 scrollHeight:', element.scrollHeight);
        watchdogTriggered.current = true;
        
        // 首先尝试本地强制刷新
        console.log('🔄 [Watchdog] 触发本地强制刷新...');
        setLocalForceUpdate(n => n + 1);
        
        // 如果有父组件回调，也触发
        if (onForceRefresh) {
          setTimeout(() => {
            console.log('🔄 [Watchdog] 触发父组件刷新...');
            onForceRefresh();
          }, 100);
        }
      }
    });

    return () => cancelAnimationFrame(rafId);
  }, [displayContent, isFormatting, onForceRefresh]);
  
  // ===== 延迟检查（第二道防线）=====
  useEffect(() => {
    // 只有当有内容时才检查
    if (!displayContent || displayContent.length < 10) return;
    // 如果正在格式化中，不检查
    if (isFormatting) return;

    // 延迟 800ms 再次检查（等待所有动画完成）
    const timer = setTimeout(() => {
      const element = contentRef.current;
      if (!element) return;

      // 核心检查
      const isBlank = element.scrollHeight === 0 || 
                      element.innerText.trim() === '' ||
                      element.innerText.trim() === '暂无内容';

      if (isBlank && displayContent.length > 10 && !watchdogTriggered.current) {
        console.warn('⚠️ [Watchdog-Delayed] 检测到空白页！内容长度:', displayContent.length, '元素 scrollHeight:', element.scrollHeight);
        watchdogTriggered.current = true;
        
        // 触发刷新
        if (onForceRefresh) {
          console.log('🔄 [Watchdog-Delayed] 触发自动修复...');
          onForceRefresh();
        }
      } else if (!isBlank) {
        console.log('✅ [Watchdog] 内容正常渲染，scrollHeight:', element.scrollHeight);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [displayContent, isFormatting, onForceRefresh]);

  // ===== 核心逻辑：自动整形（只读模式下跳过）=====
  useEffect(() => {
    // 只读模式跳过自动整形
    if (isReadOnly) return;
    
    // 条件：未格式化 + 有内容 + 未触发过 + 不在格式化中
    if (!isFormatted && content && content.trim().length > 50 && !autoFormatTriggered.current && !isFormatting) {
      autoFormatTriggered.current = true;
      performAutoFormat();
    }
  }, [isFormatted, content, isReadOnly]);

  // 执行自动排版
  const performAutoFormat = async () => {
    if (isFormatting) return;
    
    console.log('🎨 [SmartTextViewer] 开始自动整形...');
    setIsFormatting(true);
    setDisplayContent(''); // 清空准备流式输出

    try {
      let formattedContent = '';

      await formatTextToMarkdown(
        content,
        (chunk) => {
          formattedContent += chunk;
          setDisplayContent(formattedContent);
        }
      );

      // ===== 永久性整形：直接覆盖保存到数据库 =====
      if (formattedContent && formattedContent.trim()) {
        formatSourceContent(notebookId, sourceId, formattedContent);
        setHasBeenFormatted(true);
        console.log('✅ [SmartTextViewer] 自动整形完成并保存');
      }
    } catch (error) {
      console.error('❌ AI 排版失败:', error);
      // 恢复原内容
      setDisplayContent(content);
      autoFormatTriggered.current = false; // 允许重试
    } finally {
      setIsFormatting(false);
    }
  };

  // 手动触发排版（针对已格式化但用户想重新排版的情况）
  const handleManualFormat = useCallback(async () => {
    if (isFormatting) return;
    
    setIsFormatting(true);
    setDisplayContent('');

    try {
      let formattedContent = '';

      await formatTextToMarkdown(
        content,
        (chunk) => {
          formattedContent += chunk;
          setDisplayContent(formattedContent);
        }
      );

      if (formattedContent && formattedContent.trim()) {
        formatSourceContent(notebookId, sourceId, formattedContent);
        setHasBeenFormatted(true);
      }
    } catch (error) {
      console.error('AI 排版失败:', error);
      setDisplayContent(content);
    } finally {
      setIsFormatting(false);
    }
  }, [content, isFormatting, formatSourceContent, notebookId, sourceId]);

  // 导出 Word
  const handleExport = useCallback(async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const fileName = sourceDoc?.title || 'Document';
      const fileContent = displayContent || content || '';
      await exportToWord(fileName, fileContent);
    } finally {
      setIsExporting(false);
    }
  }, [content, displayContent, isExporting, sourceDoc]);

  // 复制内容
  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(displayContent);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch (err) {
      console.error('复制失败:', err);
    }
  }, [displayContent]);

  // 手动映射的 Markdown 组件样式
  const markdownComponents = {
    h1: ({ children }: any) => (
      <h1 className="text-2xl font-bold text-white mb-4 mt-6 first:mt-0">
        {children}
      </h1>
    ),
    h2: ({ children }: any) => (
      <h2 className="text-xl font-semibold text-slate-200 mb-3 mt-5 border-b border-white/10 pb-2">
        {children}
      </h2>
    ),
    h3: ({ children }: any) => (
      <h3 className="text-lg font-semibold text-slate-200 mb-2 mt-4">
        {children}
      </h3>
    ),
    h4: ({ children }: any) => (
      <h4 className="text-base font-semibold text-slate-300 mb-2 mt-3">
        {children}
      </h4>
    ),
    p: ({ children }: any) => (
      <p className="text-slate-300 leading-relaxed mb-4">
        {children}
      </p>
    ),
    ul: ({ children }: any) => (
      <ul className="list-disc pl-5 mb-4 space-y-1.5 text-slate-300">
        {children}
      </ul>
    ),
    ol: ({ children }: any) => (
      <ol className="list-decimal pl-5 mb-4 space-y-1.5 text-slate-300">
        {children}
      </ol>
    ),
    li: ({ children }: any) => (
      <li className="leading-relaxed">
        {children}
      </li>
    ),
    strong: ({ children }: any) => (
      <strong className="font-semibold text-white">
        {children}
      </strong>
    ),
    em: ({ children }: any) => (
      <em className="italic text-slate-200">
        {children}
      </em>
    ),
    code: ({ inline, children }: any) => {
      if (inline) {
        return (
          <code className="bg-slate-800 px-1.5 py-0.5 rounded text-amber-300 font-mono text-sm">
            {children}
          </code>
        );
      }
      return (
        <code className="block bg-slate-800/80 p-4 rounded-lg text-slate-300 font-mono text-sm overflow-x-auto mb-4">
          {children}
        </code>
      );
    },
    pre: ({ children }: any) => (
      <pre className="bg-slate-800/80 p-4 rounded-lg overflow-x-auto mb-4 border border-white/5">
        {children}
      </pre>
    ),
    blockquote: ({ children }: any) => (
      <blockquote className="border-l-4 border-purple-500/50 pl-4 py-2 my-4 bg-purple-500/5 rounded-r-lg">
        {children}
      </blockquote>
    ),
    a: ({ href, children }: any) => (
      <a 
        href={href} 
        target="_blank" 
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()} // 防止触发父级点击
        className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 underline underline-offset-2 transition-colors break-all"
      >
        {children}
        <svg className="w-3 h-3 flex-shrink-0 opacity-60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
        </svg>
      </a>
    ),
    hr: () => (
      <hr className="border-white/10 my-6" />
    ),
    table: ({ children }: any) => (
      <div className="overflow-x-auto mb-4">
        <table className="w-full border-collapse border border-white/10 rounded-lg overflow-hidden">
          {children}
        </table>
      </div>
    ),
    thead: ({ children }: any) => (
      <thead className="bg-slate-800/50">
        {children}
      </thead>
    ),
    tbody: ({ children }: any) => (
      <tbody className="divide-y divide-white/5">
        {children}
      </tbody>
    ),
    tr: ({ children }: any) => (
      <tr className="hover:bg-white/5 transition-colors">
        {children}
      </tr>
    ),
    th: ({ children }: any) => (
      <th className="px-4 py-3 text-left text-sm font-semibold text-slate-200 border-b border-white/10">
        {children}
      </th>
    ),
    td: ({ children }: any) => (
      <td className="px-4 py-3 text-sm text-slate-300">
        {children}
      </td>
    ),
  };

  return (
    <div className={`flex flex-col h-full ${className}`}>
      {/* 工具栏 */}
      <div className="flex-shrink-0 px-4 py-3 border-b border-white/10 bg-slate-800/30 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <FileText className="w-4 h-4" />
          <span>智能文档</span>
          {hasBeenFormatted && (
            <span className="px-2 py-0.5 rounded-full bg-green-500/10 text-green-400 text-xs border border-green-500/20 flex items-center gap-1">
              <Wand2 className="w-3 h-3" />
              已美化
            </span>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          {/* 重新排版按钮（仅在已排版后显示，只读模式下隐藏） */}
          {hasBeenFormatted && !isFormatting && !isReadOnly && (
            <button
              onClick={handleManualFormat}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-xs text-slate-300"
            >
              <Sparkles className="w-3.5 h-3.5" />
              重新排版
            </button>
          )}
          
          {/* 导出 Word */}
          <button
            onClick={handleExport}
            disabled={isFormatting || isExporting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-xs text-slate-300 disabled:opacity-50"
            title="导出为 Word"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>导出 Word</span>
          </button>

          {/* 复制按钮 */}
          <button
            onClick={handleCopy}
            disabled={isFormatting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-xs text-slate-300 disabled:opacity-50"
          >
            {isCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-green-400" />
                <span className="text-green-400">已复制</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>复制</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 内容区域 - 添加 ref 用于看门狗检测，使用动态 Key 强制重绘 */}
      <div 
        ref={contentRef} 
        key={`content-${sourceId}-${displayContent?.length || 0}-${localForceUpdate}`}
        className="flex-1 overflow-y-auto p-6 custom-scrollbar"
      >
        {isFormatting && !displayContent ? (
          // ===== 骨架屏 Loading 状态 =====
          <div className="flex flex-col items-center justify-center h-full">
            <div className="relative">
              <div className="absolute inset-0 bg-purple-500/20 rounded-full blur-xl animate-pulse" />
              <Loader2 className="w-12 h-12 text-purple-400 animate-spin relative z-10" />
            </div>
            <p className="text-sm text-slate-400 mt-6">正在进行智能排版...</p>
            <p className="text-xs text-slate-500 mt-2">首次加载需要几秒钟，排版结果将永久保存</p>
          </div>
        ) : (
          <div className="max-w-none">
            <ReactMarkdown 
              remarkPlugins={[remarkGfm]}
              components={markdownComponents}
            >
              {displayContent || '暂无内容'}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
};

export default SmartTextViewer;
