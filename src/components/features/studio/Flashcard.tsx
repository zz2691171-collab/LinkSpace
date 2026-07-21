import React from 'react';

import { motion } from 'framer-motion';

import { Sparkles, MousePointerClick, Lightbulb, Zap } from 'lucide-react';

import GradientText from '../../ui/GradientText/GradientText'; 



interface FlashcardProps {

  front: string;

  back: string;

  isFlipped: boolean;

  onClick: () => void;

}



const Flashcard: React.FC<FlashcardProps> = ({ front, back, isFlipped, onClick }) => {

  return (

    <div 

      className="w-full h-full cursor-pointer group relative" 

      onClick={onClick}

      style={{ perspective: '1000px' }}

    >

      <motion.div

        className="w-full h-full relative"

        initial={false}

        animate={{ rotateY: isFlipped ? 180 : 0 }}

        transition={{ duration: 0.6, type: "spring", stiffness: 260, damping: 20 }}

        style={{ transformStyle: 'preserve-3d' }}

      >

        

        {/* ================= 正面 (Front) ================= */}

        <div 

          className="absolute inset-0 w-full h-full rounded-2xl border border-white/10 bg-gradient-to-b from-[#1E2230] to-[#0f1219] flex flex-col overflow-hidden transition-all duration-300"

          style={{ 

            backfaceVisibility: 'hidden', 

            WebkitBackfaceVisibility: 'hidden',

            transform: 'translateZ(1px)',

            // 核心优化：外发光阴影，制造立体感

            boxShadow: '0 20px 50px -12px rgba(79, 70, 229, 0.3)' 

          }}

        >

          {/* 顶部高亮边框线 */}

          <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-purple-400 to-transparent opacity-50" />



          {/* 内部光效 */}

          <div className="absolute top-0 right-0 w-64 h-64 bg-purple-600/10 blur-[80px] rounded-full pointer-events-none" />

          <div className="absolute bottom-0 left-0 w-64 h-64 bg-blue-600/10 blur-[80px] rounded-full pointer-events-none" />



          <div className="relative h-full flex flex-col p-6 md:p-8 z-10">

            {/* Header */}

            <div className="flex justify-between items-center mb-4 shrink-0">

              <span className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-bold text-purple-300 tracking-wider backdrop-blur-sm">

                <Sparkles className="w-3 h-3 text-amber-400" />

                思考题

              </span>

              <span className="flex items-center gap-1 text-[10px] text-slate-500 uppercase tracking-widest group-hover:text-white transition-colors">

                <MousePointerClick className="w-3 h-3" />

                点击翻转

              </span>

            </div>



            {/* Content */}

            <div className="flex-1 flex items-center justify-center w-full overflow-y-auto custom-scrollbar">

              <div className="w-full">

                <GradientText

                  colors={["#c084fc", "#818cf8", "#38bdf8", "#ffffff", "#c084fc"]}

                  animationSpeed={5}

                  showBorder={false}

                  className="text-xl md:text-3xl font-bold leading-relaxed"

                >

                  {front}

                </GradientText>

              </div>

            </div>

            

            {/* Footer - 核心优化：高亮显示 */}

            <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-center gap-2 shrink-0">

               <Zap className="w-3.5 h-3.5 text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.5)]" />

               <span className="text-[11px] text-white tracking-[0.3em] font-medium drop-shadow-md">

                 灵犀空间 · LINKSPACE

               </span>

            </div>

          </div>

        </div>



        {/* ================= 背面 (Back) ================= */}

        <div 

          className="absolute inset-0 w-full h-full rounded-2xl border border-white/10 bg-[#0B0F19] flex flex-col overflow-hidden"

          style={{ 

            backfaceVisibility: 'hidden', 

            WebkitBackfaceVisibility: 'hidden',

            transform: 'rotateY(180deg) translateZ(1px)',

            // 背面使用不同的冷色调阴影

            boxShadow: '0 20px 50px -12px rgba(56, 189, 248, 0.2)'

          }}

        >

          {/* 背面纹理 */}

          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-indigo-900/30 via-transparent to-transparent" />



          <div className="relative h-full flex flex-col p-6 md:p-8 z-10">

            <div className="flex items-center gap-2 mb-4 shrink-0">

               <span className="flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs font-bold text-indigo-300 tracking-wider">

                 <Lightbulb className="w-3 h-3 text-yellow-400" /> 

                 核心考点

               </span>

            </div>



            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">

              <div className="text-base md:text-lg text-slate-200 leading-relaxed font-light whitespace-pre-wrap">

                {back}

              </div>

            </div>



            <div className="mt-4 pt-4 border-t border-white/10 text-center shrink-0">

              <span className="text-[10px] text-indigo-400/60 tracking-widest font-mono">MEMORY UNLOCKED</span>

            </div>

          </div>

        </div>



      </motion.div>

    </div>

  );

};



export default Flashcard;
