import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Loader2, ShieldCheck, Swords } from 'lucide-react';
import { useStore, getSelectedContent } from '../../../lib/store';
import { generateArtifact } from '../../../lib/llm';

interface DebateProps {
  initialData?: any;
}

const Debate: React.FC<DebateProps> = ({ initialData }) => {
  const { activeNotebookId, addArtifactToHistory } = useStore();
  const [data, setData] = useState<any>(initialData || null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
        const result = await generateArtifact('debate', context);

        if (result && result.topic && Array.isArray(result.pro) && Array.isArray(result.con)) {
          setData(result);

          // Save to History
          addArtifactToHistory(activeNotebookId, {
            type: 'debate',
            title: `多维辩论 - ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,
            content: result,
          });
        } else {
          setError('AI 返回的数据格式不正确');
          initializedRef.current = false;
        }
      } catch (err) {
        console.error('Generate Debate Failed:', err);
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

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full flex-col gap-4">
        <Loader2 className="w-8 h-8 text-purple-500 animate-spin" />
        <p className="text-slate-400 text-sm">AI 正在激辩中...</p>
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
  if (!data || !data.topic) {
    return (
      <div className="flex items-center justify-center h-full flex-col gap-4">
        <p className="text-slate-400 text-sm">暂无辩论数据</p>
      </div>
    );
  }

  const { topic, pro, con } = data;

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.4,
        ease: 'easeOut',
      },
    },
  };

  return (
    <div className="relative h-full w-full group">
      {/* Scrollable Content */}
      <div className="h-full flex flex-col overflow-y-auto custom-scrollbar p-4 gap-6">
        {/* Header */}
        <div className="text-center pt-2">
          <h2 className="text-xl font-bold text-white text-center mb-3">{topic}</h2>
          <div className="px-6 py-2 rounded-full mx-auto w-fit">
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-purple-400 to-red-400 text-3xl italic font-black tracking-widest inline-block">
              VS
            </span>
          </div>
        </div>

        {/* Pro Section (Positive) */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-2"
        >
          <h3 className="text-blue-400 font-semibold text-sm mb-3 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" />
            正方观点 (Support)
          </h3>
          {pro.map((point: string, index: number) => (
            <motion.div
              key={`pro-${index}`}
              variants={itemVariants}
              className="border-l-4 border-l-blue-500 bg-blue-500/5 border border-blue-500/20 text-white p-3 rounded-xl text-sm"
              style={{ transform: 'translateX(-10px)' }}
            >
              {point}
            </motion.div>
          ))}
        </motion.div>

        {/* Con Section (Negative) */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-2"
        >
          <h3 className="text-red-400 font-semibold text-sm mb-3 flex items-center gap-2">
            <Swords className="w-4 h-4" />
            反方观点 (Oppose)
          </h3>
          {con.map((point: string, index: number) => (
            <motion.div
              key={`con-${index}`}
              variants={itemVariants}
              className="border-l-4 border-l-red-500 bg-red-500/5 border border-red-500/20 text-white p-3 rounded-xl text-sm"
              style={{ transform: 'translateX(10px)' }}
            >
              {point}
            </motion.div>
          ))}
        </motion.div>
      </div>

      {/* Regenerate Button - Bottom Right */}
      <button
        onClick={handleRegenerate}
        className="absolute bottom-6 right-6 z-10 p-3 rounded-full bg-[#1E2230] border border-white/20 shadow-xl hover:bg-white/10 hover:scale-105 hover:border-white/40 transition-all flex items-center justify-center"
        title="重新设计"
      >
        <RefreshCw className="w-5 h-5 text-white" />
      </button>
    </div>
  );
};

export default Debate;
