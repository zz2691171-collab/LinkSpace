import { useRef, useEffect, useCallback } from 'react';

/**
 * 平滑流式输出 Hook
 * 将后端传来的大块文本平滑地逐字显示，实现打字机效果
 * 
 * @param onDisplayUpdate - 当显示内容更新时的回调函数
 * @param onBufferUpdate - 当缓冲区更新时的回调函数（用于 Auto-Edit 检测）
 * @returns 控制函数对象
 */
export function useSmoothStream(
  onDisplayUpdate: (content: string) => void,
  onBufferUpdate?: (content: string) => void
) {
  // 缓冲区：存储后端发来的原始完整文本
  const bufferRef = useRef<string>('');
  
  // 显示内容：当前屏幕上显示的文本
  const displayContentRef = useRef<string>('');
  
  // 定时器引用
  const intervalRef = useRef<number | null>(null);
  
  // 是否正在运行
  const isRunningRef = useRef<boolean>(false);

  /**
   * 追加数据到缓冲区（由外部 SSE 回调调用）
   */
  const appendToBuffer = useCallback((chunk: string) => {
    bufferRef.current += chunk;
    // 如果提供了缓冲区更新回调，通知外部（用于 Auto-Edit 检测）
    if (onBufferUpdate) {
      onBufferUpdate(bufferRef.current);
    }
  }, [onBufferUpdate]);

  /**
   * 启动平滑输出定时器
   */
  const start = useCallback(() => {
    // 如果已经在运行，先停止
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
    }
    
    // 重置状态
    bufferRef.current = '';
    displayContentRef.current = '';
    isRunningRef.current = true;
    
    // 启动定时器，每 20ms 执行一次（约 50 次/秒）
    intervalRef.current = window.setInterval(() => {
      if (!isRunningRef.current) {
        return;
      }
      
      const bufferLength = bufferRef.current.length;
      const displayLength = displayContentRef.current.length;
      
      // 如果缓冲区有未显示的内容
      if (displayLength < bufferLength) {
        // 计算积压量
        const backlog = bufferLength - displayLength;
        
        // 动态速度：如果积压太多（超过 50 个字符），加快消费速度
        let charsToTake: number;
        if (backlog > 50) {
          // 积压严重，一次取 5 个字符，快速追上
          charsToTake = 5;
        } else if (backlog > 20) {
          // 中等积压，一次取 3 个字符
          charsToTake = 3;
        } else {
          // 正常情况，一次取 1-2 个字符（随机，模拟真实打字速度）
          charsToTake = Math.random() > 0.5 ? 1 : 2;
        }
        
        // 从缓冲区取字符追加到显示内容
        const chars = bufferRef.current.slice(displayLength, displayLength + charsToTake);
        displayContentRef.current += chars;
        
        // 通知外部更新 UI
        onDisplayUpdate(displayContentRef.current);
      } else if (bufferLength === 0 && displayLength === 0) {
        // 缓冲区和显示内容都为空，停止定时器
        if (intervalRef.current !== null) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        isRunningRef.current = false;
      }
    }, 20); // 20ms 间隔
  }, [onDisplayUpdate]);

  /**
   * 停止平滑输出
   */
  const stop = useCallback(() => {
    isRunningRef.current = false;
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  /**
   * 等待队列清空（用于流式传输完成后的处理）
   */
  const waitForCompletion = useCallback(async (maxWaitMs: number = 2000): Promise<void> => {
    const startTime = Date.now();
    while (displayContentRef.current.length < bufferRef.current.length) {
      if (Date.now() - startTime > maxWaitMs) {
        // 超时，强制完成
        displayContentRef.current = bufferRef.current;
        onDisplayUpdate(displayContentRef.current);
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 10));
    }
  }, [onDisplayUpdate]);

  /**
   * 获取当前缓冲区内容（用于 Auto-Edit 检测）
   */
  const getBufferContent = useCallback(() => {
    return bufferRef.current;
  }, []);

  /**
   * 获取当前显示内容
   */
  const getDisplayContent = useCallback(() => {
    return displayContentRef.current;
  }, []);

  /**
   * 重置所有状态
   */
  const reset = useCallback(() => {
    stop();
    bufferRef.current = '';
    displayContentRef.current = '';
  }, [stop]);

  // 组件卸载时清理定时器
  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, []);

  return {
    appendToBuffer,
    start,
    stop,
    waitForCompletion,
    getBufferContent,
    getDisplayContent,
    reset,
  };
}





