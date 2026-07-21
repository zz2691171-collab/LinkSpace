/**
 * Excel 文档高保真渲染组件
 * 
 * 使用 AG Grid 渲染 Excel 数据为交互式表格
 * 深色主题适配，防止白屏闪烁
 */

import React, { useState, useMemo, useCallback } from 'react';
import { AgGridReact } from 'ag-grid-react';
import { ModuleRegistry, AllCommunityModule, ColDef, GridReadyEvent } from 'ag-grid-community';
import { Table, FileSpreadsheet } from 'lucide-react';
import type { XlsxShadowModel } from '../../../types';

// 注册 AG Grid 社区版模块（必须在组件外部执行一次）
ModuleRegistry.registerModules([AllCommunityModule]);

// AG Grid 样式 - 仅引入主题 CSS（v33+ 不需要 ag-grid.css，会冲突）
import 'ag-grid-community/styles/ag-theme-quartz.css';

interface ExcelViewerProps {
  model: XlsxShadowModel;
  className?: string;
}

// 将列索引转换为 Excel 列字母（A, B, ..., Z, AA, AB, ...）
function getColumnLetter(index: number): string {
  let result = '';
  let num = index;
  while (num >= 0) {
    result = String.fromCharCode((num % 26) + 65) + result;
    num = Math.floor(num / 26) - 1;
  }
  return result;
}

export const ExcelViewer: React.FC<ExcelViewerProps> = ({ model, className = '' }) => {
  // 当前选中的 Sheet 索引
  const [activeSheetIndex, setActiveSheetIndex] = useState(0);

  // 获取当前 Sheet 数据
  const activeSheet = model.sheets?.[activeSheetIndex];

  // 将二维数组转换为 AG Grid 需要的格式
  const { columnDefs, rowData } = useMemo(() => {
    if (!activeSheet?.data || activeSheet.data.length === 0) {
      return { columnDefs: [], rowData: [] };
    }

    const data = activeSheet.data;
    
    // 找出最大列数
    const maxCols = Math.max(...data.map(row => (row ? row.length : 0)), 1);
    
    // 生成列定义（A, B, C, ...）
    const cols: ColDef[] = [];
    for (let i = 0; i < maxCols; i++) {
      const colLetter = getColumnLetter(i);
      cols.push({
        headerName: colLetter,
        field: `col_${i}`,
        minWidth: 100,
        flex: 1,
        resizable: true,
        sortable: true,
        filter: true,
      });
    }

    // 生成行数据
    const rows = data.map((row, rowIndex) => {
      const rowObj: Record<string, any> = { _rowIndex: rowIndex + 1 };
      if (row) {
        row.forEach((cell, colIndex) => {
          rowObj[`col_${colIndex}`] = cell !== null && cell !== undefined ? String(cell) : '';
        });
      }
      return rowObj;
    });

    return { columnDefs: cols, rowData: rows };
  }, [activeSheet]);

  // 默认列定义
  const defaultColDef = useMemo<ColDef>(() => ({
    resizable: true,
    sortable: true,
    filter: true,
  }), []);

  // Grid 就绪时自适应列宽
  const onGridReady = useCallback((params: GridReadyEvent) => {
    // 延迟执行以确保 DOM 已渲染
    setTimeout(() => {
      params.api.sizeColumnsToFit();
    }, 100);
  }, []);

  // 空状态
  if (!model.sheets || model.sheets.length === 0) {
    return (
      <div className={`flex flex-col items-center justify-center h-full bg-slate-800 ${className}`}>
        <FileSpreadsheet className="w-16 h-16 text-slate-600 mb-4" />
        <h3 className="text-lg font-medium text-slate-300 mb-2">无数据</h3>
        <p className="text-sm text-slate-500">该 Excel 文件没有可显示的数据</p>
      </div>
    );
  }

  return (
    <div 
      className={`flex flex-col h-full w-full ${className}`}
      style={{ backgroundColor: '#1e293b' }} // Slate-800 防止闪烁
    >
      {/* Sheet 标签栏 */}
      {model.sheets.length > 1 && (
        <div className="flex-shrink-0 px-4 py-3 border-b border-white/10 bg-slate-800/80">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {model.sheets.map((sheet, index) => (
              <button
                key={`${sheet.name}-${index}`}
                onClick={() => setActiveSheetIndex(index)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  index === activeSheetIndex
                    ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                    : 'bg-white/5 text-slate-400 border border-transparent hover:bg-white/10'
                }`}
              >
                <Table className="w-3 h-3" />
                {sheet.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* AG Grid 表格容器 */}
      <div 
        className="flex-1 p-4"
        style={{ minHeight: 0, backgroundColor: '#1e293b' }}
      >
        <div 
          className="ag-theme-quartz-dark w-full h-full rounded-lg overflow-hidden"
          style={{ height: '100%', backgroundColor: '#1e293b' }}
        >
          <AgGridReact
            columnDefs={columnDefs}
            rowData={rowData}
            defaultColDef={defaultColDef}
            animateRows={true}
            rowSelection={{ mode: 'multiRow', checkboxes: false }}
            enableCellTextSelection={true}
            ensureDomOrder={true}
            onGridReady={onGridReady}
            getRowId={(params) => String(params.data._rowIndex)}
          />
        </div>
      </div>

      {/* 底部状态栏 */}
      <div className="flex-shrink-0 px-4 py-2 border-t border-white/10 bg-slate-800/80 flex items-center justify-between text-xs text-slate-500">
        <span>
          {activeSheet?.name} · {rowData.length} 行 × {columnDefs.length} 列
        </span>
        <span>
          共 {model.sheets.length} 个工作表
        </span>
      </div>
    </div>
  );
};

export default ExcelViewer;
