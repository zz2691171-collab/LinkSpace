import React from 'react';

interface AppShellProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * 应用外壳组件
 * 提供全屏布局容器
 */
export const AppShell: React.FC<AppShellProps> = ({
  children,
  className = '',
}) => {
  return (
    <div className={`bg-aurora h-screen w-screen overflow-hidden text-slate-700 font-sans relative ${className}`}>
      {/* 装饰球 1：左上角紫色 */}
      <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-purple-500/20 rounded-full blur-[100px] pointer-events-none" />
      
      {/* 装饰球 2：右下角蓝色 */}
      <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-blue-500/20 rounded-full blur-[100px] pointer-events-none" />
      
      {/* 内容层 */}
      <div className="relative z-10 h-full w-full">
        {children}
      </div>
    </div>
  );
};

