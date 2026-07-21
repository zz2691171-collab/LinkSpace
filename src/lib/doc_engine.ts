/**
 * Document Processing Engine
 * 
 * 底层文档解析和修改引擎
 * 支持 Word (.docx) 和 Excel (.xlsx) 的高保真处理
 * 
 * 架构设计：
 * - 纯函数设计，不依赖 Zustand store
 * - 双层模型：原始二进制 + 结构化影子模型
 * - 支持保留原格式的精准编辑
 */

import JSZip from 'jszip';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import type { DocxShadowModel, XlsxShadowModel, DocFileType, ShadowModel } from '../types';

// 配置 PDF.js worker (for Vite)
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

// ============================================================
// 类型定义
// ============================================================

/** Word 段落编辑指令 */
export interface DocxEdit {
  id: number;      // 段落索引
  text: string;    // 新文本内容
}

/** Excel 单元格编辑指令 */
export interface XlsxEdit {
  sheetName: string;  // Sheet 名称
  cell: string;       // 单元格地址（如 "A1", "B2"）
  value: any;         // 新值
}

/** 文件处理结果 */
export interface ProcessedFile {
  type: DocFileType;
  content: string;           // 纯文本（用于 RAG）
  shadowModel: ShadowModel;  // 结构化模型
  arrayBuffer: ArrayBuffer;  // 原始二进制
  title: string;             // 文件标题
  meta?: {
    pageCount?: number;
    sheetCount?: number;
    fileSize?: number;
  };
}

// ============================================================
// Word (.docx) 处理逻辑
// ============================================================

/**
 * 解析 Word 文档，提取结构化影子模型
 * 
 * @param buffer - docx 文件的 ArrayBuffer
 * @returns { shadowModel, plainText } - 影子模型和纯文本
 */
export async function parseDocxToShadow(buffer: ArrayBuffer): Promise<{
  shadowModel: DocxShadowModel;
  plainText: string;
}> {
  try {
    // 1. 解压 docx (本质是 ZIP 文件)
    const zip = await JSZip.loadAsync(buffer);
    
    // 2. 读取主文档 XML
    const documentXml = await zip.file('word/document.xml')?.async('string');
    if (!documentXml) {
      throw new Error('无法读取 word/document.xml');
    }
    
    // 3. 解析 XML
    const parser = new DOMParser();
    const doc = parser.parseFromString(documentXml, 'application/xml');
    
    // 4. 提取所有段落 <w:p>
    const paragraphs: DocxShadowModel['paragraphs'] = [];
    const plainTextParts: string[] = [];
    
    // 使用 getElementsByTagName 获取所有 w:p 元素
    const wpElements = doc.getElementsByTagName('w:p');
    
    for (let i = 0; i < wpElements.length; i++) {
      const wp = wpElements[i];
      
      // 提取段落中所有文本节点 <w:t>
      const textNodes = wp.getElementsByTagName('w:t');
      let paragraphText = '';
      
      for (let j = 0; j < textNodes.length; j++) {
        const textContent = textNodes[j].textContent || '';
        paragraphText += textContent;
      }
      
      // 提取段落样式（可选）
      const pPr = wp.getElementsByTagName('w:pPr')[0];
      const pStyle = pPr?.getElementsByTagName('w:pStyle')[0];
      const styleName = pStyle?.getAttribute('w:val') || undefined;
      
      paragraphs.push({
        id: i,
        text: paragraphText,
        style: styleName,
      });
      
      if (paragraphText.trim()) {
        plainTextParts.push(paragraphText);
      }
    }
    
    return {
      shadowModel: { paragraphs },
      plainText: plainTextParts.join('\n\n'),
    };
  } catch (error) {
    console.error('❌ Word 解析失败:', error);
    throw error;
  }
}

/**
 * 修补 Word 文档，保留原格式，仅修改指定段落的文本
 * 
 * 核心原则：不重新生成 docx，而是基于原 buffer 修改 XML
 * 
 * @param buffer - 原始 docx 的 ArrayBuffer
 * @param edits - 编辑指令数组
 * @returns 修改后的 ArrayBuffer
 */
export async function patchDocx(
  buffer: ArrayBuffer,
  edits: DocxEdit[]
): Promise<ArrayBuffer> {
  try {
    // 1. 解压原文档
    const zip = await JSZip.loadAsync(buffer);
    
    // 2. 读取并解析 document.xml
    const documentXml = await zip.file('word/document.xml')?.async('string');
    if (!documentXml) {
      throw new Error('无法读取 word/document.xml');
    }
    
    const parser = new DOMParser();
    const doc = parser.parseFromString(documentXml, 'application/xml');
    
    // 3. 获取所有段落
    const wpElements = doc.getElementsByTagName('w:p');
    
    // 4. 应用编辑
    for (const edit of edits) {
      if (edit.id < 0 || edit.id >= wpElements.length) {
        console.warn(`⚠️ 段落索引 ${edit.id} 超出范围，跳过`);
        continue;
      }
      
      const wp = wpElements[edit.id];
      
      // 保留 <w:pPr>（段落属性/样式）
      const pPr = wp.getElementsByTagName('w:pPr')[0];
      
      // 清空段落内容（保留 pPr）
      while (wp.firstChild) {
        wp.removeChild(wp.firstChild);
      }
      
      // 重新添加 pPr（如果存在）
      if (pPr) {
        wp.appendChild(pPr);
      }
      
      // 创建新的 <w:r><w:t>新文本</w:t></w:r>
      const wr = doc.createElement('w:r');
      const wt = doc.createElement('w:t');
      
      // 设置 xml:space="preserve" 以保留空格
      wt.setAttribute('xml:space', 'preserve');
      wt.textContent = edit.text;
      
      wr.appendChild(wt);
      wp.appendChild(wr);
    }
    
    // 5. 序列化回 XML 字符串
    const serializer = new XMLSerializer();
    const newDocumentXml = serializer.serializeToString(doc);
    
    // 6. 更新 ZIP 中的文件
    zip.file('word/document.xml', newDocumentXml);
    
    // 7. 重新打包为 ArrayBuffer
    const newBuffer = await zip.generateAsync({
      type: 'arraybuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    
    return newBuffer;
  } catch (error) {
    console.error('❌ Word 修补失败:', error);
    throw error;
  }
}

// ============================================================
// Excel (.xlsx) 处理逻辑
// ============================================================

/**
 * 解析 Excel 文档，提取结构化影子模型
 * 
 * @param buffer - xlsx 文件的 ArrayBuffer
 * @returns { shadowModel, plainText } - 影子模型和 CSV 格式纯文本
 */
export async function parseExcelToShadow(buffer: ArrayBuffer): Promise<{
  shadowModel: XlsxShadowModel;
  plainText: string;
}> {
  try {
    // 1. 使用 SheetJS 读取 Excel
    const workbook = XLSX.read(buffer, { type: 'array' });
    
    // 2. 提取所有 Sheet 数据
    const sheets: XlsxShadowModel['sheets'] = [];
    const csvParts: string[] = [];
    
    for (const sheetName of workbook.SheetNames) {
      const worksheet = workbook.Sheets[sheetName];
      
      // 转换为二维数组
      const data: any[][] = XLSX.utils.sheet_to_json(worksheet, {
        header: 1,  // 返回数组格式
        defval: '', // 空单元格默认值
      });
      
      // 提取表头（第一行）
      const headers = data.length > 0 ? data[0].map(String) : undefined;
      
      sheets.push({
        name: sheetName,
        data,
        headers,
      });
      
      // 生成 CSV 格式文本（用于 RAG）
      const csv = XLSX.utils.sheet_to_csv(worksheet);
      csvParts.push(`【Sheet: ${sheetName}】\n${csv}`);
    }
    
    return {
      shadowModel: { sheets },
      plainText: csvParts.join('\n\n'),
    };
  } catch (error) {
    console.error('❌ Excel 解析失败:', error);
    throw error;
  }
}

/**
 * 修补 Excel 文档，更新指定单元格
 * 
 * @param buffer - 原始 xlsx 的 ArrayBuffer
 * @param edits - 编辑指令数组
 * @returns 修改后的 ArrayBuffer
 */
export async function patchExcel(
  buffer: ArrayBuffer,
  edits: XlsxEdit[]
): Promise<ArrayBuffer> {
  try {
    // 1. 读取原文档
    const workbook = XLSX.read(buffer, { type: 'array' });
    
    // 2. 应用编辑
    for (const edit of edits) {
      const worksheet = workbook.Sheets[edit.sheetName];
      
      if (!worksheet) {
        console.warn(`⚠️ Sheet "${edit.sheetName}" 不存在，跳过`);
        continue;
      }
      
      // 更新单元格值
      // 如果单元格不存在，则创建
      if (!worksheet[edit.cell]) {
        worksheet[edit.cell] = { t: 's', v: edit.value };
      } else {
        worksheet[edit.cell].v = edit.value;
        // 根据值类型更新类型标识
        if (typeof edit.value === 'number') {
          worksheet[edit.cell].t = 'n';
        } else if (typeof edit.value === 'boolean') {
          worksheet[edit.cell].t = 'b';
        } else {
          worksheet[edit.cell].t = 's';
        }
      }
    }
    
    // 3. 写回 ArrayBuffer
    const newBuffer = XLSX.write(workbook, {
      type: 'array',
      bookType: 'xlsx',
    });
    
    return newBuffer;
  } catch (error) {
    console.error('❌ Excel 修补失败:', error);
    throw error;
  }
}

// ============================================================
// 通用入口函数
// ============================================================

/**
 * 识别文件类型
 */
function detectFileType(file: File): DocFileType {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const mimeType = file.type.toLowerCase();
  
  // 优先根据扩展名判断
  switch (ext) {
    case 'docx':
      return 'docx';
    case 'xlsx':
    case 'xls':
      return 'xlsx';
    case 'pdf':
      return 'pdf';
    case 'md':
    case 'markdown':
      return 'markdown';
    case 'txt':
      return 'text';
    default:
      break;
  }
  
  // 根据 MIME 类型判断
  if (mimeType.includes('wordprocessingml') || mimeType.includes('msword')) {
    return 'docx';
  }
  if (mimeType.includes('spreadsheetml') || mimeType.includes('excel')) {
    return 'xlsx';
  }
  if (mimeType.includes('pdf')) {
    return 'pdf';
  }
  
  // 默认为纯文本
  return 'text';
}

/**
 * 读取文件为 ArrayBuffer
 */
async function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * 读取文件为文本
 */
async function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsText(file);
  });
}

/**
 * 从 PDF ArrayBuffer 提取文本内容
 * 
 * @param arrayBuffer - PDF 文件的 ArrayBuffer
 * @returns 提取的纯文本
 */
async function extractPdfText(arrayBuffer: ArrayBuffer): Promise<string> {
  try {
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    
    const textParts: string[] = [];
    
    // 遍历所有页面
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      // 提取文本项并合并
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join('\n');
      
      textParts.push(pageText);
    }
    
    return textParts.join('\n\n');
  } catch (error) {
    console.error('❌ PDF 文本提取失败:', error);
    return '[无法提取 PDF 文本内容]';
  }
}

/**
 * 通用文件处理入口
 * 
 * 识别文件类型，调用相应的解析器，返回统一格式的结果
 * 
 * @param file - 用户上传的 File 对象
 * @returns ProcessedFile - 统一的处理结果
 */
export async function processFile(file: File): Promise<ProcessedFile> {
  const fileType = detectFileType(file);
  const arrayBuffer = await readFileAsArrayBuffer(file);
  const title = file.name.replace(/\.[^/.]+$/, ''); // 去除扩展名
  
  try {
    switch (fileType) {
      // ===== Word 文档 =====
      case 'docx': {
        const { shadowModel, plainText } = await parseDocxToShadow(arrayBuffer);
        return {
          type: 'docx',
          content: plainText,
          shadowModel,
          arrayBuffer,
          title,
          meta: {
            fileSize: file.size,
            pageCount: Math.ceil(shadowModel.paragraphs.length / 20), // 估算页数
          },
        };
      }
      
      // ===== Excel 文档 =====
      case 'xlsx': {
        const { shadowModel, plainText } = await parseExcelToShadow(arrayBuffer);
        return {
          type: 'xlsx',
          content: plainText,
          shadowModel,
          arrayBuffer,
          title,
          meta: {
            fileSize: file.size,
            sheetCount: shadowModel.sheets.length,
          },
        };
      }
      
      // ===== PDF (提取文本内容 + 保存原始二进制) =====
      case 'pdf': {
        // 使用 pdfjs-dist 提取文本内容
        const pdfContent = await extractPdfText(arrayBuffer);
        return {
          type: 'pdf',
          content: pdfContent,
          shadowModel: null,
          arrayBuffer, // 保存原始二进制以支持高保真渲染
          title,
          meta: { fileSize: file.size },
        };
      }
      
      // ===== Markdown =====
      case 'markdown': {
        const textContent = await readFileAsText(file);
        return {
          type: 'markdown',
          content: textContent,
          shadowModel: null,
          arrayBuffer,
          title,
          meta: { fileSize: file.size },
        };
      }
      
      // ===== 纯文本 =====
      case 'text':
      default: {
        const textContent = await readFileAsText(file);
        return {
          type: 'text',
          content: textContent,
          shadowModel: null,
          arrayBuffer,
          title,
          meta: { fileSize: file.size },
        };
      }
    }
  } catch (error) {
    console.error(`❌ 文件处理失败 (${fileType}):`, error);
    
    // 降级：尝试作为纯文本读取
    try {
      const textContent = await readFileAsText(file);
      return {
        type: 'text',
        content: textContent,
        shadowModel: null,
        arrayBuffer,
        title,
        meta: { fileSize: file.size },
      };
    } catch {
      // 最终降级：返回空内容
      return {
        type: 'text',
        content: `[无法解析文件: ${file.name}]`,
        shadowModel: null,
        arrayBuffer,
        title,
        meta: { fileSize: file.size },
      };
    }
  }
}

// ============================================================
// 辅助函数
// ============================================================

/**
 * 从影子模型重建纯文本（用于 RAG 更新）
 */
export function shadowModelToPlainText(shadowModel: ShadowModel, type: DocFileType): string {
  if (!shadowModel) return '';
  
  if (type === 'docx' && 'paragraphs' in shadowModel) {
    return shadowModel.paragraphs
      .map(p => p.text)
      .filter(t => t.trim())
      .join('\n\n');
  }
  
  if (type === 'xlsx' && 'sheets' in shadowModel) {
    return shadowModel.sheets
      .map(sheet => {
        const rows = sheet.data.map(row => row.join('\t')).join('\n');
        return `【Sheet: ${sheet.name}】\n${rows}`;
      })
      .join('\n\n');
  }
  
  return '';
}

/**
 * 下载 ArrayBuffer 为文件
 */
export function downloadArrayBuffer(
  buffer: ArrayBuffer,
  filename: string,
  mimeType: string = 'application/octet-stream'
): void {
  const blob = new Blob([buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 获取文件对应的 MIME 类型
 */
export function getMimeType(type: DocFileType): string {
  switch (type) {
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'pdf':
      return 'application/pdf';
    case 'markdown':
      return 'text/markdown';
    case 'text':
    default:
      return 'text/plain';
  }
}

