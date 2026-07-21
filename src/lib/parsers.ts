import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';
import { cleanContentWithLLM } from './llm';

// Configure PDF.js worker for Vite
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

/**
 * Parse PDF file and extract text content
 */
async function parsePDF(file: File): Promise<string> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    
    const textParts: string[] = [];
    
    // Loop through all pages
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      // Extract text items and join them
      const pageText = textContent.items
        .map((item: any) => item.str)
        .join('\n');
      
      textParts.push(pageText);
    }
    
    // 使用分页符 \f 分隔每一页，便于前端按页渲染
    return textParts.join('\f');
  } catch (error) {
    throw new Error(`Failed to parse PDF: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Parse Word (.docx) file and extract text content
 */
async function parseWord(file: File): Promise<string> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer });
    return result.value;
  } catch (error) {
    throw new Error(`Failed to parse Word document: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Parse plain text file (.txt, .md, etc.)
 */
async function parseText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      const text = e.target?.result as string;
      resolve(text);
    };
    
    reader.onerror = () => {
      reject(new Error('Failed to read text file'));
    };
    
    reader.readAsText(file);
  });
}

/**
 * Clean Jina Reader markdown output by removing navigation metadata and clutter
 */
function cleanJinaMarkdown(text: string): string {
  const lines = text.split('\n');
  const cleanedLines: string[] = [];
  let skipNextEmpty = false;
  let consecutiveBullets = 0;
  const maxConsecutiveBullets = 5; // Threshold for detecting nav bars

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const lowerLine = line.toLowerCase();

    // Skip empty lines if we just skipped one
    if (skipNextEmpty && !line) {
      skipNextEmpty = false;
      continue;
    }
    skipNextEmpty = false;

    // 1. Remove metadata headers
    if (
      line.startsWith('Title:') ||
      line.startsWith('URLSource:') ||
      line.startsWith('Published Time:') ||
      line.startsWith('Published:') ||
      line.startsWith('Author:') ||
      line.startsWith('Date:')
    ) {
      skipNextEmpty = true;
      continue;
    }

    // 2. Remove navigation links (Skip to content patterns)
    if (
      lowerLine.includes('[skip to') ||
      lowerLine.includes('[跳转到') ||
      lowerLine.includes('skip to content') ||
      lowerLine.includes('skip to main')
    ) {
      continue;
    }

    // 3. Remove menu clutter
    if (
      lowerLine === 'main menu' ||
      lowerLine === 'sidebar' ||
      lowerLine === '导航' ||
      lowerLine === '菜单' ||
      lowerLine.match(/^[-*]\s*\[[x ]?\]\s*(主菜单|main menu|menu)/i) ||
      lowerLine.match(/^[-*]\s*(主菜单|main menu|sidebar|导航)/i)
    ) {
      continue;
    }

    // 4. Remove icon images
    if (line.match(/^!\[.*(image|icon|logo|img).*\]/i)) {
      continue;
    }

    // 5. Detect and remove long sequences of bullet points at the beginning (nav bars)
    if (line.match(/^[-*]\s*\[.*\]\(.*\)/)) {
      consecutiveBullets++;
      if (consecutiveBullets > maxConsecutiveBullets && cleanedLines.length < 10) {
        // Likely a nav bar at the start, skip this line
        continue;
      }
    } else {
      consecutiveBullets = 0;
    }

    // Keep the line
    cleanedLines.push(lines[i]);
  }

  // Join and clean up excessive newlines
  let cleaned = cleanedLines.join('\n');
  
  // Remove excessive newlines (more than 2 consecutive)
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');
  
  // Trim leading/trailing whitespace
  cleaned = cleaned.trim();

  return cleaned;
}

/**
 * Parse Bilibili video URL using local backend API to extract subtitles
 */
async function parseBilibiliUrl(url: string): Promise<{ title: string; content: string }> {
  try {
    const response = await fetch('/api/ingest/bilibili', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ url }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(errorData.error || `Failed to extract Bilibili subtitles: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const { title, content } = data;

    if (!title || !content) {
      throw new Error('Invalid response from Bilibili API: missing title or content');
    }

    // 对字幕内容进行 LLM 清洗（去除冗余、优化格式）
    const finalContent = await cleanContentWithLLM(content);

    return {
      title,
      content: finalContent,
    };
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to parse Bilibili URL: ${error.message}`);
    }
    throw new Error(`Failed to parse Bilibili URL: Unknown error`);
  }
}

/**
 * Parse web URL using Jina Reader API and extract title and content
 * For Bilibili URLs, uses local backend API instead
 * 
 * 关键改进：Jina 返回错误时不抛出异常，而是返回兜底内容
 */
export async function parseWebUrl(url: string): Promise<{ title: string; content: string }> {
  // Ensure URL is properly formatted
  let formattedUrl = url.trim();
  if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
    formattedUrl = `https://${formattedUrl}`;
  }

  // 提取域名用于兜底标题
  let fallbackTitle = 'Web Page';
  try {
    const urlObj = new URL(formattedUrl);
    fallbackTitle = urlObj.hostname.replace(/^www\./, '');
  } catch {
    // 忽略 URL 解析错误
  }

  // ===== 生成兜底内容的辅助函数 =====
  const createFallbackContent = (errorMsg: string) => ({
    title: `抓取受限 - ${fallbackTitle}`,
    content: `## 内容抓取受限

**原始链接**: [${formattedUrl}](${formattedUrl})

---

### ⚠️ 无法自动提取内容

${errorMsg}

**可能的原因**:
- 网站启用了反爬虫保护
- 需要登录才能访问
- 内容为动态加载（JavaScript 渲染）
- 网络连接不稳定

**建议操作**:
1. 点击上方链接在浏览器中打开
2. 手动复制需要的内容
3. 或尝试其他来源的文章`
  });

  try {
    // Check if this is a Bilibili URL
    if (formattedUrl.includes('bilibili.com')) {
      console.log('🎬 检测到 Bilibili URL，使用本地字幕提取接口');
      try {
        return await parseBilibiliUrl(formattedUrl);
      } catch (biliError) {
        console.error('❌ Bilibili 解析失败:', biliError);
        return createFallbackContent(`Bilibili 内容提取失败: ${biliError instanceof Error ? biliError.message : '未知错误'}`);
      }
    }

    // For other URLs, use Jina Reader API
    let response: Response;
    try {
      response = await fetch(`https://r.jina.ai/${formattedUrl}`, {
        headers: {
          'X-Return-Format': 'markdown',
        },
      });
    } catch (fetchError) {
      // 网络错误（如 DNS 失败、连接超时）
      console.error('❌ Jina Reader 网络错误:', fetchError);
      return createFallbackContent(`网络请求失败: ${fetchError instanceof Error ? fetchError.message : '连接超时'}`);
    }

    // ===== 关键：Jina 返回错误码时不抛异常，返回兜底内容 =====
    if (!response.ok) {
      console.warn(`⚠️ Jina Reader 返回错误: ${response.status} ${response.statusText}`);
      return createFallbackContent(`Jina Reader 返回错误代码 ${response.status}。该网站可能不支持自动抓取。`);
    }

    // Get the markdown content
    const rawMarkdown = await response.text();
    
    // 检查内容是否有效
    if (!rawMarkdown || rawMarkdown.trim().length < 50) {
      console.warn('⚠️ Jina 返回内容过短:', rawMarkdown?.length || 0);
      return createFallbackContent('抓取到的内容过短或为空，可能是付费内容或需要登录。');
    }

    // Step 1: Pre-process with regex cleaning (reduces token usage for LLM)
    const regexCleaned = cleanJinaMarkdown(rawMarkdown);

    // Step 2: Intelligent cleaning with LLM
    let finalContent: string;
    try {
      finalContent = await cleanContentWithLLM(regexCleaned);
    } catch (llmError) {
      console.warn('⚠️ LLM 清洗失败，使用原始内容:', llmError);
      finalContent = regexCleaned; // 兜底使用 regex 清洗后的内容
    }

    // Extract title from the final cleaned content
    let title = '';
    const lines = finalContent.split('\n');
    
    // Strategy 1: Check if first line starts with `# `
    if (lines.length > 0 && lines[0].startsWith('# ')) {
      title = lines[0].substring(2).trim();
    } else {
      // Strategy 2: Look for `Title: ...` pattern
      const titleMatch = finalContent.match(/^Title:\s*(.+)$/im);
      if (titleMatch && titleMatch[1]) {
        title = titleMatch[1].trim();
      } else {
        // Strategy 3: Fallback to domain name or last segment of URL
        try {
          const urlObj = new URL(formattedUrl);
          const hostname = urlObj.hostname;
          // Remove 'www.' if present
          const domain = hostname.replace(/^www\./, '');
          // Use domain as title, or last path segment if available
          const pathSegments = urlObj.pathname.split('/').filter(seg => seg.length > 0);
          if (pathSegments.length > 0) {
            // Decode URL-encoded segments
            title = decodeURIComponent(pathSegments[pathSegments.length - 1])
              .replace(/[-_]/g, ' ')
              .replace(/\.[^.]+$/, '') // Remove file extension
              .trim();
            // If title is empty or too short, use domain
            if (!title || title.length < 3) {
              title = domain;
            }
          } else {
            title = domain;
          }
        } catch {
          // If URL parsing fails, use the last segment of the original URL
          const segments = formattedUrl.split('/').filter(seg => seg.length > 0);
          title = segments[segments.length - 1] || 'Web Page';
        }
      }
    }

    // If title is still empty, use a default
    if (!title) {
      title = 'Web Page';
    }

    // Clean Bilibili title suffix if present
    if (title.includes('_bilibili')) {
      title = title.replace(/_bilibili/g, '').trim();
    }

    return {
      title,
      content: finalContent,
    };
  } catch (error) {
    // 最终兜底：任何未捕获的错误都返回兜底内容，而不是抛出异常
    console.error('❌ parseWebUrl 未预期错误:', error);
    return createFallbackContent(`解析过程出错: ${error instanceof Error ? error.message : '未知错误'}`);
  }
}

/**
 * Main function to parse files based on their type
 * Automatically detects file type and calls the appropriate parser
 */
export async function parseFile(file: File): Promise<string> {
  const fileName = file.name.toLowerCase();
  const fileExtension = fileName.split('.').pop() || '';

  try {
    switch (fileExtension) {
      case 'pdf':
        return await parsePDF(file);
        
      case 'docx':
      case 'doc':
        return await parseWord(file);
        
      case 'txt':
      case 'md':
      case 'markdown':
        return await parseText(file);
        
      default:
        throw new Error(`Unsupported file type: ${fileExtension}. Supported types: pdf, docx, doc, txt, md, markdown`);
    }
  } catch (error) {
    // Re-throw with more context
    if (error instanceof Error) {
      throw error;
    }
    throw new Error(`Failed to parse file: ${error}`);
  }
}


