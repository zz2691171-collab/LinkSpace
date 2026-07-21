import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface ThinkingBubbleProps {
  /** 是否显示 */
  isVisible: boolean;
  /** 自定义类名 */
  className?: string;
}

/**
 * 思考中气泡动画组件
 * 在 AI 生成响应前显示，提供视觉反馈
 */
export const ThinkingBubble: React.FC<ThinkingBubbleProps> = ({ 
  isVisible, 
  className = '' 
}) => {
  // 三个跳动的圆点动画配置
  const dotVariants = {
    animate: {
      y: [0, -8, 0],
      scale: [1, 1.2, 1],
      opacity: [0.6, 1, 0.6],
    },
  };

  // 每个圆点的延迟时间（错开动画）
  const delays = [0, 0.2, 0.4];

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-purple-500/10 via-violet-500/10 to-purple-500/10 backdrop-blur-md border border-purple-500/20 ${className}`}
        >
          {/* 三个跳动的圆点 */}
          {[0, 1, 2].map((index) => (
            <motion.div
              key={index}
              variants={dotVariants}
              animate="animate"
              transition={{
                duration: 1.2,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: delays[index],
              }}
              className="w-2 h-2 rounded-full bg-gradient-to-br from-purple-400 to-violet-500 shadow-lg shadow-purple-500/50"
            />
          ))}
          
          {/* 可选的文字提示 */}
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="ml-2 text-sm text-slate-400 font-light"
          >
            AI 思考中...
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ThinkingBubble;





