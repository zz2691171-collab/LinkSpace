import React, { useState, useEffect, useRef } from 'react';

import { AnimatePresence, motion } from 'framer-motion';

import { ChevronLeft, ChevronRight, RefreshCw, Layers } from 'lucide-react';

import { useStore, getSelectedContent } from '../../../lib/store';

import { generateArtifact } from '../../../lib/llm';

import Flashcard from './Flashcard';



const MOCK_CARDS = [

  { front: "欢迎使用灵犀闪念卡", back: "这里是您的知识缓冲区。\n\n当您在左侧选择资料并生成卡片后，AI 将为您提炼出最核心的考点。" },

  { front: "如何使用键盘快捷键？", back: "• 空格键 (Space)：翻转卡片\n• 左右方向键：切换上一张/下一张" },

];



interface FlashcardsProps {

  initialData?: any[]; // 用于传入历史数据

}



const Flashcards: React.FC<FlashcardsProps> = ({ initialData }) => {

  const { activeNotebookId, addArtifactToHistory } = useStore();

  const [currentIndex, setCurrentIndex] = useState(0);

  const [isFlipped, setIsFlipped] = useState(false);

  const [isLoading, setIsLoading] = useState(false);

  

  // 核心状态：如果有 initialData 就用它，否则为空等待生成

  const [cards, setCards] = useState<any[]>(initialData || []);

  const initializedRef = useRef(false);



  // 1. 监听 initialData 变化（用于从历史列表切回来时更新）

  useEffect(() => {

    if (initialData && initialData.length > 0) {

      setCards(initialData);

      setCurrentIndex(0);

      setIsFlipped(false);

    }

  }, [initialData]);



  // 2. 自动生成逻辑 (仅当没有数据且未初始化时触发)

  useEffect(() => {

    // 如果已经有数据了，或者正在加载，或者已经初始化过，就跳过

    if (cards.length > 0 || isLoading || initializedRef.current) return;

    if (!activeNotebookId) return;



    const generate = async () => {

      const context = getSelectedContent(useStore.getState());

      if (!context || context.trim().length === 0) return;



      setIsLoading(true);

      initializedRef.current = true; // 标记为已开始，防止重复触发



      try {

        const result = await generateArtifact('flashcards', context);

        if (Array.isArray(result) && result.length > 0) {

          setCards(result);

          

          // --- 核心：保存到历史记录 ---

          addArtifactToHistory(activeNotebookId, {

            type: 'flashcards',

            title: `闪念卡 - ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,

            content: result

          });

        }

      } catch (err) {

        console.error("生成失败:", err);

      } finally {

        setIsLoading(false);

      }

    };



    generate();

  }, [activeNotebookId, cards.length, isLoading, addArtifactToHistory]);



  const totalCards = cards.length > 0 ? cards.length : MOCK_CARDS.length;

  const displayCards = cards.length > 0 ? cards : MOCK_CARDS;



  const handleNext = () => { if (currentIndex < totalCards - 1) { setCurrentIndex(c => c + 1); setIsFlipped(false); } };

  const handlePrev = () => { if (currentIndex > 0) { setCurrentIndex(c => c - 1); setIsFlipped(false); } };

  

  // 重新生成：清空当前数据，触发 useEffect 重新运行

  const handleRegenerate = () => {

    setCards([]);

    initializedRef.current = false;

    setCurrentIndex(0);

    setIsFlipped(false);

  };



  // Keyboard shortcuts

  useEffect(() => {

    const onKey = (e: KeyboardEvent) => {

      if (e.key === ' ') { e.preventDefault(); setIsFlipped(p => !p); } 

      else if (e.key === 'ArrowRight') handleNext();

      else if (e.key === 'ArrowLeft') handlePrev();

    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);

  }, [currentIndex, totalCards]);



  return (

    <div className="h-full flex flex-col relative bg-transparent overflow-hidden">

      

      {/* Atmosphere Background */}

      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">

         <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[80%] bg-indigo-900/20 blur-[100px] rounded-full mix-blend-screen" />

         <div className="absolute bottom-0 right-0 w-[300px] h-[300px] bg-purple-600/10 blur-[80px] rounded-full mix-blend-screen" />

      </div>



      {/* Top Bar */}

      <div className="h-14 px-6 flex items-center justify-between border-b border-white/5 shrink-0 z-20 backdrop-blur-sm bg-black/10">

        <div className="flex items-center gap-2 text-slate-400">

          <Layers className="w-4 h-4" />

          <span className="font-mono text-sm">

            {String(currentIndex + 1).padStart(2, '0')} / {String(totalCards).padStart(2, '0')}

          </span>

          {isLoading && <span className="text-xs text-purple-400 animate-pulse ml-2">正在生成...</span>}

        </div>

        <button onClick={handleRegenerate} className="p-2 hover:bg-white/10 rounded-md text-slate-400 hover:text-white transition-colors" title="重新生成">

          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />

        </button>

      </div>



      {/* Main Stage */}

      <div className="flex-1 flex items-center justify-center w-full relative z-10 px-4 py-4 min-h-0">

        <button onClick={handlePrev} disabled={currentIndex === 0} className={`p-4 z-30 rounded-full bg-black/20 backdrop-blur-md border border-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all hover:scale-110 ${currentIndex === 0 ? 'opacity-0 pointer-events-none' : ''}`}>

          <ChevronLeft className="w-6 h-6" />

        </button>



        <div className="relative w-full max-w-sm md:max-w-md mx-6 perspective-1000 flex-shrink-0 z-20" style={{ height: '60vh', minHeight: '400px' }}>

          <AnimatePresence mode="wait">

            <motion.div

              key={currentIndex + (isLoading ? 'loading' : 'loaded')}

              initial={{ opacity: 0, x: 50 }}

              animate={{ opacity: 1, x: 0 }}

              exit={{ opacity: 0, x: -50 }}

              transition={{ duration: 0.3 }}

              className="absolute inset-0 w-full h-full"

            >

              <Flashcard 

                front={displayCards[currentIndex].front}

                back={displayCards[currentIndex].back}

                isFlipped={isFlipped}

                onClick={() => setIsFlipped(!isFlipped)}

              />

            </motion.div>

          </AnimatePresence>

        </div>



        <button onClick={handleNext} disabled={currentIndex >= totalCards - 1} className={`p-4 z-30 rounded-full bg-black/20 backdrop-blur-md border border-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-all hover:scale-110 ${currentIndex >= totalCards - 1 ? 'opacity-0 pointer-events-none' : ''}`}>

          <ChevronRight className="w-6 h-6" />

        </button>

      </div>



      <div className="h-10 flex items-center justify-center text-xs text-slate-400/60 font-medium tracking-widest shrink-0 z-20">

        按空格键翻转 · 左右方向键切换

      </div>

    </div>

  );

};



export default Flashcards;
