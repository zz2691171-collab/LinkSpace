import React from 'react';

interface ResizablePanelProps {
  children: React.ReactNode;
  className?: string;
  minWidth?: string;
  maxWidth?: string;
}

/**
 * 响应式面板组件
 * 用于三栏布局中的可调整面板
 */
export const ResizablePanel: React.FC<ResizablePanelProps> = ({
  children,
  className = '',
  minWidth = '200px',
  maxWidth = 'none',
}) => {
  return (
    <div
      className={`flex flex-col ${className}`}
      style={{
        minWidth,
        maxWidth: maxWidth !== 'none' ? maxWidth : undefined,
      }}
    >
      {children}
    </div>
  );
};


