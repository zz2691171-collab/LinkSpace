import React, { useState, useEffect, useCallback, useRef } from 'react';
import html2canvas from 'html2canvas';
import { RefreshCw, Loader2, Download } from 'lucide-react';
import { useStore, getSelectedContent } from '../../../lib/store';
import { generateArtifact } from '../../../lib/llm';

interface SharePosterProps {
  initialData?: any;
}

const SharePoster: React.FC<SharePosterProps> = ({ initialData }) => {
  const { activeNotebookId, addArtifactToHistory } = useStore();
  const [data, setData] = useState<any>(initialData || null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  // Ref to track if we have attempted generation for this session
  const initializedRef = useRef(false);
  const posterRef = useRef<HTMLDivElement>(null);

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
        const result = await generateArtifact('poster', context);
        if (result?.quote && result?.author && Array.isArray(result?.keywords)) {
          setData(result);

          // Save to History
          addArtifactToHistory(activeNotebookId, {
            type: 'poster',
            title: `金句海报 - ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,
            content: result,
          });
        } else {
          setError('生成格式错误');
          initializedRef.current = false;
        }
      } catch (err) {
        console.error(err);
        setError('生成失败');
        initializedRef.current = false;
      } finally {
        setIsLoading(false);
      }
    };

    generate();
  }, [activeNotebookId, data, isLoading, addArtifactToHistory]);

  // Regenerate Handler
  const handleRegenerate = useCallback(() => {
    setData(null);
    initializedRef.current = false;
    setError(null);
  }, []);

  // 3. Export Logic
  const handleDownload = useCallback(async () => {
    if (!posterRef.current) return;
    setIsExporting(true);
    try {
      const canvas = await html2canvas(posterRef.current, {
        scale: 3,
        useCORS: true,
        backgroundColor: null,
      });
      const link = document.createElement('a');
      link.href = canvas.toDataURL('image/png');
      link.download = `LinkSpace_Poster_${Date.now()}.png`;
      link.click();
    } catch (e) {
      console.error(e);
      setError('导出失败');
    } finally {
      setIsExporting(false);
    }
  }, []);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
        <p className="text-sm animate-pulse">AI 正在提炼金句...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-red-400">
        <p>{error}</p>
        <button
          onClick={handleRegenerate}
          className="px-4 py-2 bg-white/10 rounded-lg hover:bg-white/20 text-white transition-colors"
        >
          重试
        </button>
      </div>
    );
  }

  if (!data) return null;

  const currentDate = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="h-full w-full flex flex-col items-center justify-between p-4 overflow-hidden">
      {/* Preview Container - SCALED to fit sidebar */}
      <div className="flex-1 w-full flex items-center justify-center overflow-hidden relative">
        <div className="transform scale-[0.80] md:scale-[0.85] origin-center transition-transform duration-300">
          {/* THE POSTER (Fixed Size) */}
          <div
            ref={posterRef}
            className="w-[375px] h-[600px] relative rounded-2xl overflow-hidden shadow-2xl flex flex-col bg-gradient-to-b from-[#0f172a] via-[#1e1b4b] to-[#312e81]"
          >
            {/* Glass Card */}
            <div className="relative z-10 flex-1 m-6 p-8 rounded-xl bg-white/5 border border-white/20 backdrop-blur-md flex flex-col justify-between border-t-4 border-t-amber-400">
              {/* Top: Date */}
              <div className="text-right">
                <span className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">
                  {currentDate}
                </span>
              </div>

              {/* Middle: Quote Content */}
              <div className="flex-1 flex flex-col justify-center relative px-4">
                {/* Massive Quote Watermark (Top-Left Background) */}
                <div className="absolute top-0 left-0 text-[120px] font-serif text-white/10 leading-none pointer-events-none select-none">
                  “
                </div>

                {/* The Quote Text */}
                <h2 className="relative z-10 text-3xl font-bold font-serif text-white leading-tight drop-shadow-md text-left">
                  {data.quote}
                </h2>

                {/* The Author */}
                <p className="relative z-10 text-sm text-slate-300 italic font-medium text-right mt-4">
                  — {data.author}
                </p>
              </div>

              {/* Bottom: Divider + Keywords + Brand */}
              <div className="space-y-4">
                {/* Divider */}
                <div className="w-full h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />

                {/* Keywords (Minimal Tags) */}
                <div className="flex flex-wrap gap-2 justify-center">
                  {data.keywords.map((kw: string, i: number) => (
                    <span
                      key={i}
                      className="px-3 py-1 text-[10px] uppercase tracking-widest text-slate-400 border border-slate-600/50 rounded-sm bg-transparent"
                    >
                      {kw}
                    </span>
                  ))}
                </div>

                {/* Brand */}
                <div className="flex items-center justify-between pt-2">
                  <div className="flex flex-col">
                    <span className="text-white font-bold text-sm tracking-wide">LinkSpace</span>
                    <span className="text-[10px] text-slate-500 uppercase">AI Knowledge Base</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">{currentDate}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="w-full flex items-center justify-center gap-4 pt-2 pb-2">
        <button
          onClick={handleRegenerate}
          disabled={isExporting}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition-all text-xs font-medium border border-white/5"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          重新生成
        </button>
        <button
          onClick={handleDownload}
          disabled={isExporting}
          className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white shadow-lg shadow-purple-500/20 transition-all text-xs font-bold"
        >
          {isExporting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          下载高清海报
        </button>
      </div>
    </div>
  );
};

export default SharePoster;
