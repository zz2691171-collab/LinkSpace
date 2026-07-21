import React from 'react';
import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

interface StudioCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  color: string; // 直接传递渐变颜色类名
  onClick?: () => void;
}

/**
 * 创作工坊功能卡片组件 - 鲜艳渐变风格
 */
export const StudioCard: React.FC<StudioCardProps> = ({
  icon: Icon,
  title,
  description,
  color,
  onClick,
}) => {
  const iconVariants = {
    initial: { rotate: 0, scale: 1 },
    whileHover: { 
      rotate: [0, -10, 10, -10, 0], 
      scale: 1.1, 
      transition: { duration: 0.5 } 
    },
  };

  return (
    <div
      onClick={onClick}
      className={`${color} border-none rounded-2xl p-4 shadow-lg hover:scale-105 transition-transform duration-300 group cursor-pointer`}
    >
      {/* 图标 - 白色 */}
      <motion.div
        variants={iconVariants}
        initial="initial"
        whileHover="whileHover"
        className="w-14 h-14 flex items-center justify-center mb-3 bg-white/20 rounded-xl"
      >
        <Icon className="w-7 h-7 text-white" />
      </motion.div>
      
      {/* 标题 - 白色 */}
      <h3 className="text-sm font-bold text-white mb-1">{title}</h3>
      
      {/* 描述 - 白色 */}
      <p className="text-xs text-white leading-relaxed">{description}</p>
    </div>
  );
};

