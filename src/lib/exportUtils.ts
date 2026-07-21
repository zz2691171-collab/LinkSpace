import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { saveAs } from 'file-saver';

/**
 * 将文本内容导出为 Word 文件（纯前端，无需后端）
 */
export const exportToWord = async (title: string, content: string) => {
  try {
    const lines = content.split('\n');

    const children = lines.map((line) => {
      const trimmed = line.trim();

      // 简单的 Markdown 标题处理
      if (trimmed.startsWith('# ')) {
        return new Paragraph({
          text: trimmed.replace('# ', ''),
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 200, before: 200 },
        });
      }

      if (trimmed.startsWith('## ')) {
        return new Paragraph({
          text: trimmed.replace('## ', ''),
          heading: HeadingLevel.HEADING_2,
          spacing: { after: 150, before: 150 },
        });
      }

      // 普通段落
      return new Paragraph({
        children: [new TextRun({ text: line, size: 24 })], // 12pt 字体
        spacing: { after: 120 }, // 段后距
      });
    });

    const doc = new Document({
      sections: [
        {
          properties: {},
          children: [
            new Paragraph({
              text: title,
              heading: HeadingLevel.TITLE,
              spacing: { after: 400 },
            }),
            ...children,
          ],
        },
      ],
    });

    const blob = await Packer.toBlob(doc);
    saveAs(blob, `${title || 'Document'}.docx`);
    return true;
  } catch (error) {
    console.error('Export failed:', error);
    return false;
  }
};










