import { DEFAULT_CATEGORY_CONFIG, type CategoryConfig } from '../types';

/**
 * 颜色调色板 - 用于动态生成分类颜色
 * 匹配应用的深色主题风格
 */
const COLOR_PALETTE: string[] = [
  'bg-pink-500/10 text-pink-400 border-pink-500/20 hover:bg-pink-500/20',
  'bg-indigo-500/10 text-indigo-400 border-indigo-500/20 hover:bg-indigo-500/20',
  'bg-cyan-500/10 text-cyan-400 border-cyan-500/20 hover:bg-cyan-500/20',
  'bg-lime-500/10 text-lime-400 border-lime-500/20 hover:bg-lime-500/20',
  'bg-rose-500/10 text-rose-400 border-rose-500/20 hover:bg-rose-500/20',
  'bg-violet-500/10 text-violet-400 border-violet-500/20 hover:bg-violet-500/20',
  'bg-teal-500/10 text-teal-400 border-teal-500/20 hover:bg-teal-500/20',
  'bg-orange-500/10 text-orange-400 border-orange-500/20 hover:bg-orange-500/20',
];

/**
 * 简单的字符串哈希函数
 * 生成一个确定性哈希值，确保相同字符串总是得到相同结果
 */
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash);
}

/**
 * 获取分类配置
 * 
 * 逻辑：
 * 1. 如果分类存在于默认配置中，返回默认配置
 * 2. 否则，基于字符串哈希生成确定性颜色
 * 
 * @param category - 分类名称
 * @returns 分类配置对象
 */
export function getCategoryConfig(category: string): CategoryConfig {
  // 检查是否在默认配置中
  if (category in DEFAULT_CATEGORY_CONFIG) {
    return DEFAULT_CATEGORY_CONFIG[category];
  }

  // 基于字符串哈希生成确定性颜色
  const hash = hashString(category);
  const colorIndex = hash % COLOR_PALETTE.length;
  const color = COLOR_PALETTE[colorIndex];

  return {
    label: category,
    color: color,
  };
}













































