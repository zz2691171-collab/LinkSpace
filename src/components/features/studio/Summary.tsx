import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { RefreshCw, Loader2, Copy, Check } from 'lucide-react';
import { useStore, getSelectedContent } from '../../../lib/store';
import { generateArtifact } from '../../../lib/llm';

interface SummaryProps {
  initialData?: any;
}

const Summary: React.FC<SummaryProps> = ({ initialData }) => {
  const { activeNotebookId, addArtifactToHistory } = useStore();
  const [data, setData] = useState<any>(initialData || null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const initializedRef = useRef(false);

  // Sync prop changes (for viewing history)
  useEffect(() => {
    if (initialData) {
      setData(initialData);
      initializedRef.current = false;
    }
  }, [initialData]);

  // Auto-Generate (New Creation Mode)
  useEffect(() => {
    if (data || isLoading || initializedRef.current) return;
    if (!activeNotebookId) return;

    const generate = async () => {
      const context = getSelectedContent(useStore.getState());
      if (!context || context.trim().length === 0) {
        setError('请先在左侧勾选参考资料');
        return;
      }

      setIsLoading(true);
      setError(null);
      initializedRef.current = true;

      try {
        const result = await generateArtifact('summary', context);

        if (typeof result === 'string' && result.trim().length > 0) {
          setData(result);

          // Save to History
          addArtifactToHistory(activeNotebookId, {
            type: 'summary',
            title: `全篇摘要 - ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,
            content: result,
          });
        } else {
          setError('AI 返回的数据格式不正确');
          initializedRef.current = false;
        }
      } catch (err) {
        console.error('Generate Summary Failed:', err);
        setError('AI 生成失败，请重试');
        initializedRef.current = false;
      } finally {
        setIsLoading(false);
      }
    };

    generate();
  }, [activeNotebookId, data, isLoading, addArtifactToHistory]);

  // Regenerate function
  const handleRegenerate = useCallback(() => {
    setData(null);
    initializedRef.current = false;
    setError(null);
  }, []);

  // Copy to clipboard
  const handleCopy = useCallback(async () => {
    if (!data) return;

    try {
      await navigator.clipboard.writeText(data);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Copy failed:', err);
    }
  }, [data]);

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full flex-col gap-4">
        <Loader2 className="w-8 h-8 text-purple-500 animate-spin" />
        <p className="text-slate-400 text-sm">AI 正在生成智能简报...</p>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="flex items-center justify-center h-full flex-col gap-4">
        <p className="text-red-400 text-sm">{error}</p>
        <button
          onClick={() => {
            initializedRef.current = false;
            setError(null);
          }}
          className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          重试
        </button>
      </div>
    );
  }

  // No data state
  if (!data || data.trim().length === 0) {
    return (
      <div className="flex items-center justify-center h-full flex-col gap-4">
        <p className="text-slate-400 text-sm">暂无简报数据</p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col p-6">
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-4 shrink-0">
        <h2 className="text-lg font-bold text-white">智能简报</h2>
        <div className="flex items-center gap-2">
          {/* Copy Button */}
          <button
            onClick={handleCopy}
            className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors flex items-center gap-2 text-sm"
            title="复制到剪贴板"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-400">已复制!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                复制
              </>
            )}
          </button>

          {/* Regenerate Button */}
          <button
            onClick={handleRegenerate}
            className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors flex items-center gap-2 text-sm"
            title="重新生成"
          >
            <RefreshCw className="w-4 h-4" />
            重新设计
          </button>
        </div>
      </div>

      {/* Content Area - The "Paper" */}
      <div className="flex-1 overflow-y-auto custom-scrollbar bg-white/5 border border-white/10 rounded-2xl p-6 shadow-inner">
        <ReactMarkdown
          components={{
            h2: ({ children }) => (
              <h2 className="text-xl font-bold text-purple-300 mt-6 mb-3 first:mt-0">
                {children}
              </h2>
            ),
            p: ({ children }) => (
              <p className="text-slate-300 leading-relaxed mb-4 text-sm tracking-wide">
                {children}
              </p>
            ),
            ul: ({ children }) => (
              <ul className="list-disc list-inside text-slate-300 mb-4 space-y-1">
                {children}
              </ul>
            ),
            li: ({ children }) => (
              <li className="text-slate-300 text-sm leading-relaxed">{children}</li>
            ),
            strong: ({ children }) => (
              <strong className="text-white font-semibold">{children}</strong>
            ),
          }}
        >
          {data}
        </ReactMarkdown>
      </div>
    </div>
  );
};

export default Summary;


