/**
 * LLM Service for Content Summarization and RAG Chat using Google Gemini
 * 
 * NOTE: API Key is handled by backend proxy server (api_server.py)
 */

const GEMINI_API_URL = '/api/gemini'; // Use Vite proxy to backend server
const MODEL = 'gemini-2.5-flash'; // Fast model for quick tasks (使用最新 Flash 模型，需配合 google-genai v1.0+)
const MODEL_CHAT = 'gemini-2.5-flash'; // Chat model (使用最新 Flash 模型，需配合 google-genai v1.0+)

/**
 * Safely parse JSON from LLM output, removing markdown code blocks
 * @param text - Raw text that may contain ```json blocks
 * @returns Parsed JSON object or null if parsing fails
 */
function safeJSONParse<T>(text: string): T | null {
  try {
    const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    return JSON.parse(cleaned);
  } catch (e) {
    console.error('JSON Parse Failed:', e);
    return null;
  }
}

/**
 * LinkSpace 首席内容分析师 - 深度解析 Prompt
 * 
 * 特性：
 * - 纯文本输出，无 Markdown 符号
 * - 笃定权威的语气，拒绝模糊表达
 * - 600+ 字深度解析
 * - 适用于视频字幕和网页内容
 */
const SYSTEM_PROMPT = `你是 LinkSpace 首席内容分析师。你的职责是将原始内容转化为一份深度、详实、权威的知识简报。

格式规范（强制执行）：
禁止使用任何 Markdown 符号，包括但不限于星号、井号、横杠、反引号。不要使用 ** 加粗，不要使用 ## 标题，不要使用 - 列表。输出必须是绝对纯净的纯文本。仅使用自然段落和换行来组织内容结构。

语气规范（强制执行）：
采用笃定、权威、直接的陈述语气。禁止使用"可能"、"似乎"、"或许"、"大概"、"视频可能涉及"等模糊词汇。你已经完全理解了内容，直接陈述事实。如果原文没有明确标题，根据内容直接概括一个强有力的主题作为开篇，不要提及"标题缺失"或"未提供标题"。

结构规范（目标 600 字以上）：

第一段 核心论点
用一到两句话直击内容本质。通过具体数据、核心冲突或关键结论开篇，立刻抓住注意力。这是整篇简报的灵魂，必须精准有力。

第二段 深度拆解
详细阐述内容的完整逻辑链条。如果是教程类内容，按顺序说明具体操作步骤和技术要点。如果是观点类内容，梳理论点、论据、论证过程，以及可能存在的反驳观点。如果是新闻事件，交代来龙去脉、各方立场、事态发展。这一段应该是最长的，信息密度要高。

第三段 关键数据与细节
提取并罗列所有硬信息：具体数字、百分比、价格、日期、版本号、专有名词、工具名称、人物姓名、机构名称、技术参数等。这些细节是内容的骨架，必须完整呈现。

第四段 舆论与争议
分析评论区、弹幕或相关讨论中的大众反应。观众的真实态度是什么？有哪些补充信息？存在哪些争议点或质疑声音？正面评价和负面评价分别聚焦在哪些方面？这一段让简报具有社会温度和多元视角。

第五段 价值总结
这条内容对用户的实际意义是什么？能解决什么问题？提供什么新认知？值得采取什么行动？用一段话给出明确的价值判断和行动指引。

内容处理原则：
对于视频字幕，将口语化表达转化为书面语，去除语气词和重复内容，保留所有实质信息。对于网页内容，剔除导航、广告等干扰信息，聚焦正文核心。对于弹幕评论，提炼有价值的观点和情绪倾向，忽略无意义的刷屏内容。

如果原始内容确实无法提取任何有效信息（如空白页面、纯广告、乱码），仅返回四个字：无有效内容。`;

/**
 * Summarize web page content using Google Gemini
 * Generates a dense narrative paragraph style summary instead of bullet points
 * @param rawText - The raw text content to summarize
 * @returns Summarized markdown content, or fallback text if API call fails
 */
export async function cleanContentWithLLM(rawText: string): Promise<string> {
  // Gemini Flash 支持 1M Token，可以处理更长的内容
  // 将限制提升至 200,000 字符以支持长视频字幕
  // 如果内容过长，仍然进行截断以避免异常
  const maxLength = 200000;
  const limitedText = rawText.length > maxLength ? rawText.slice(0, maxLength) : rawText;

  try {
    console.log('🤖 AI Summarizing...');

    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: limitedText },
        ],
        temperature: 0.2, // Slightly higher for better narrative flow
        top_p: 0.8,
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Gemini API Error:', response.status, errorText);
      throw new Error(`API Error: ${response.statusText}`);
    }

    const data = await response.json();
    let summary = data.choices?.[0]?.message?.content || 'AI 无法生成摘要';

    // ===== 安全网：正则清洗残留的 Markdown 符号 =====
    // 移除加粗符号 **text** 或 __text__
    summary = summary.replace(/\*\*([^*]+)\*\*/g, '$1');
    summary = summary.replace(/__([^_]+)__/g, '$1');
    // 移除斜体符号 *text* 或 _text_（但保留普通的星号用法）
    summary = summary.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '$1');
    // 移除标题符号 ## 或 ###
    summary = summary.replace(/^#{1,6}\s*/gm, '');
    // 移除无序列表符号 - 或 * 开头
    summary = summary.replace(/^[\-\*]\s+/gm, '');
    // 移除有序列表符号 1. 2. 3. 开头
    summary = summary.replace(/^\d+\.\s+/gm, '');
    // 移除代码块反引号
    summary = summary.replace(/```[\s\S]*?```/g, '');
    summary = summary.replace(/`([^`]+)`/g, '$1');
    // 移除引用符号 >
    summary = summary.replace(/^>\s*/gm, '');
    // 清理多余空行（超过2个连续换行变为2个）
    summary = summary.replace(/\n{3,}/g, '\n\n');
    // 清理首尾空白
    summary = summary.trim();

    console.log('✅ AI Summarization Done (已清洗 Markdown)');
    return summary;
  } catch (error) {
    console.error('⚠️ AI Summarization Failed:', error);
    // Fallback: return a snippet of original text if AI fails
    return rawText.slice(0, 500) + '\n\n(AI摘要生成失败，以上为原文片段)';
  }
}

/**
 * ===== 排版专用 Prompt =====
 * 用于"永久性整形"功能
 * 将杂乱文本转换为结构清晰的 Markdown
 */
const FORMAT_PROMPT = `你是一个文档格式化引擎。请将输入的文本转换为结构清晰的 Markdown。

核心原则（强制执行）：
1. 严禁删减内容 - 必须保留所有信息点，一个字都不能丢
2. 严禁修改原意 - 只做格式优化，不改变任何表述的含义
3. 严禁添加内容 - 不要编造或补充任何原文没有的信息

格式化规则：
- 添加合理的标题层级（# 一级标题, ## 二级标题, ### 三级标题）
- 使用列表（- 或 1.）整理并列内容
- 使用加粗（**重点**）突出关键词、数字、专有名词
- 合理分段，每段不超过3-4句话
- 修正明显的错别字和标点错误
- 如果内容本身已经结构清晰，只做微调

直接输出 Markdown 内容，不要添加任何解释或前言。`;

/**
 * 将纯文本格式化为 Markdown（永久性整形）
 * 使用流式输出以提供更好的用户体验
 * 
 * @param rawText - 原始纯文本
 * @param onChunk - 流式输出回调
 * @returns Promise
 */
export async function formatTextToMarkdown(
  rawText: string,
  onChunk: (chunk: string) => void
): Promise<void> {
  const maxLength = 100000;
  const limitedText = rawText.length > maxLength ? rawText.slice(0, maxLength) : rawText;

  try {
    console.log('🎨 [LLM] 开始文本格式化...');

    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: FORMAT_PROMPT },
          { role: 'user', content: limitedText },
        ],
        temperature: 0.3, // 低温度保证格式稳定
        top_p: 0.8,
        stream: true,
      }),
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }

    // 处理 SSE 流
    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') continue;
          
          try {
            const parsed = JSON.parse(data);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              onChunk(content);
            }
          } catch (e) {
            // 忽略解析错误
          }
        }
      }
    }

    console.log('✅ [LLM] 文本格式化完成');
  } catch (error) {
    console.error('❌ [LLM] 格式化失败:', error);
    throw error;
  }
}

/**
 * Message type for LLM chat completion (different from store ChatMessage)
 */
export interface LLMChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/**
 * Stream chat completion with RAG context
 * Supports Server-Sent Events (SSE) for typewriter effect
 * 
 * @param messages - Array of chat messages (excluding system prompt)
 * @param context - RAG context string (selected sources content)
 * @param onChunk - Callback function called for each chunk received
 * @returns Promise that resolves when stream completes
 */
export async function streamChatCompletion(
  messages: LLMChatMessage[],
  context: string,
  onChunk: (chunk: string) => void
): Promise<void> {
  // Construct system prompt with context wrapped in XML tags
  const systemPrompt = `你是一个智能助手。请严格基于提供的 <Context> 回答问题。

核心原则：

1. **强制中文**：无论参考资料是英文还是其他语言，你必须翻译成通顺的**中文（简体中文）**进行回答，在所有回答中不要出现任何英文。

2. **基于事实**：如果答案不在上下文中，请直接说"资料中未提及"。不要编造。

3. **格式清晰**：保持回答专业、自然，适当使用 Markdown。

4. **强制自动修改 (Auto-Edit Protocol)**：

   当用户要求修改、润色、纠错或重写文档内容时，你**必须执行修改**。
   执行方式：在回复的**最后一行**，附加一个严格格式的指令块。

   **严禁事项 (Critical)**：

   - ❌ 绝对禁止使用 Markdown 代码块（如 \`\`\`json ... \`\`\`）包裹指令。
   - ❌ 绝对禁止在指令块前后输出任何多余的解释性文字（特别是中文/英文的“下面是 JSON”之类）。
   - ❌ 绝对禁止修改 \`original\` 字段中的文本，\`original\` 必须与原文**每一个字符都完全一致**（包括空格、标点、换行）。如果不一致，系统将无法定位，导致修改失败。
   - ❌ 指令块必须是**纯文本**，直接出现在回复末尾，不能被任何 Markdown 语法包裹。

   **指令格式模板（必须完全遵守此格式）**：

   [[AUTO_EDIT]]{ "id": "TARGET_SOURCE_ID", "original": "原文片段(必须逐字复制)", "new": "修改后的新文本", "scope": "one | all" }[[END_EDIT]]

   **字段说明**：

   - \`id\`：必须是上下文中提供的 <Source id="..."> 中的 ID。
   - \`original\`：必须是文档中存在的原始文本。请**从上下文中逐字复制**需要修改的片段，包括所有标点符号和换行，不要做任何改写或省略。为确保唯一性，建议长度不少于 10-20 个字符。
   - \`new\`：你生成的、已经完成修改的**完整新文本**，用于替换 \`original\`。
   - \`scope\`：修改范围（意图识别字段）。你需要根据用户的自然语言输入判断意图：
     - 如果用户使用了"全部"、"所有"、"统统"、"文中所有的"、"每一处"、"所有地方"等表达，或者语境暗示需要全局修正时，请填入 "all"。
     - 如果用户只是指代当前上下文、或者未明确指定范围，请默认为 "one"（仅替换第一处匹配）。

   **回复结构要求**：

   - 正文部分用自然语言简要说明你做了什么修改（例如：'已为您润色并优化这段文字，使其更专业流畅。'）。
   - 指令块必须紧跟在正文之后，单独占据最后一行，中间不要插入其他内容或空行。

   **示例（示意用，实际内容视上下文而定）**：

   示例 1（单处修改）：
   好的，我已经为您润色了这段关于常德的描述，使其更加热情专业。
   [[AUTO_EDIT]]{ "id": "uuid-123", "original": "湖南常德，一座充满活力的历史古城", "new": "湖南常德，这座蕴含千年文脉的历史名城，以其秀美山水与热情城市气质吸引着越来越多的人驻足停留。", "scope": "one" }[[END_EDIT]]

   示例 2（全局修改）：
   好的，我已经将文中所有的"常德"替换为"长沙"。
   [[AUTO_EDIT]]{ "id": "uuid-123", "original": "常德", "new": "长沙", "scope": "all" }[[END_EDIT]]

<Context>
${context}
</Context>`;

  try {
    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL_CHAT,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages,
        ],
        temperature: 0.7,
        top_p: 0.9,
        stream: true, // Enable streaming
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Gemini API Error:', response.status, errorText);
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    // Handle SSE stream
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Response body is not readable');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      
      // Keep the last line in buffer if it is incomplete
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        // Skip empty lines or lines not starting with data
        if (!trimmed || !trimmed.startsWith('data: ')) continue;
        
        const data = trimmed.slice(6);
        
        // Handle stream end signal
        if (data === '[DONE]') {
          return;
        }

        try {
          const json = JSON.parse(data);
          const content = json.choices?.[0]?.delta?.content;
          if (content) {
            // ✅ 保持原始 Markdown 内容，让 Markdown 渲染器处理格式
            onChunk(content);
          }
        } catch (e) {
          // Robustness: If JSON is incomplete or invalid, just skip this chunk.
          // Do NOT throw error to keep the stream alive.
          console.warn('Skipping malformed SSE chunk:', data);
        }
      }
    }
  } catch (error) {
    console.error('⚠️ Stream Chat Failed:', error);
    throw error;
  }
}

/**
 * Generate suggested questions based on context
 * Uses gemini-2.5-flash for speed
 * 
 * @param context - The context string (selected sources content)
 * @returns Promise resolving to array of 3 suggested questions in Chinese
 */
export async function generateQuestions(context: string): Promise<string[]> {
  const prompt = `基于提供的上下文（可能是英文），预测用户可能会问的 3 个相关问题。

要求：

1. **必须将问题翻译成中文，不许出现英文**。

2. 即使原文是英文，输出的 3 个问题也必须是**中文**，3个问题的字数尽可能一样。

3. 只返回一个字符串 JSON 数组：string[]。

Context:
${context.length > 200000 ? context.slice(0, 200000) : context}
`;

  try {
    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL, // Use gemini-2.5-flash for speed
        messages: [
          { role: 'user', content: prompt },
        ],
        temperature: 0.7,
        top_p: 0.9,
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Gemini API Error:', response.status, errorText);
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '[]';

    // Parse JSON array from response
    try {
      // Remove markdown code blocks if present
      const cleaned = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      const questions = JSON.parse(cleaned);
      
      if (Array.isArray(questions) && questions.length > 0) {
        return questions.slice(0, 3).filter((q: any) => typeof q === 'string');
      }
      
      return [];
    } catch (parseError) {
      console.error('Failed to parse questions JSON:', content);
      return [];
    }
  } catch (error) {
    console.error('⚠️ Generate Questions Failed:', error);
    return [];
  }
}

/**
 * Generate Studio artifacts (MindMap, Quiz, Flashcards, Debate, Summary)
 * Uses different prompts based on artifact type
 * 
 * @param type - Artifact type: 'mindmap' | 'flashcards' | 'debate' | 'quiz' | 'summary'
 * @param context - The context string (selected sources content)
 * @returns Promise resolving to the generated artifact (JSON object or Markdown string)
 */
export async function generateArtifact(type: string, context: string): Promise<any> {
  // Select system prompt based on type
  let systemPrompt = '';
  let userPrompt = '';
  
  switch (type) {
    case 'mindmap':
      systemPrompt = `你是一个思维导图专家。请基于上下文提取**核心知识框架**。

核心原则：

1. **仅提取标题**：节点内容必须是**极短的关键词或小标题**（如"UI规范"、"API接口"），**严禁**生成完整的句子或段落。

2. **字数限制**：每个节点内容**不得超过 15 个字**。

3. **结构清晰**：生成 3-4 层深度的树形结构，聚焦于展示知识的骨架。

4. **根节点**：必须有一个概括性的根节点名称。

5. **严禁废话**：不要解释，直接返回 JSON。

JSON 结构示例（严格遵守）：

{
  "root": {
    "label": "项目核心",
    "children": [
      {
        "label": "模块一",
        "children": [
          { "label": "功能点A" },
          { "label": "功能点B" }
        ]
      }
    ]
  }
}`;
      userPrompt = `请提取以下内容的**核心骨架**生成思维导图数据（JSON Tree）：\n\n${context.length > 10000 ? context.slice(0, 10000) : context}`;
      break;
      
    case 'flashcards':
      systemPrompt = `你是一个抽认卡生成专家。基于提供的上下文，生成一组抽认卡。

要求：
1. 返回严格的 JSON 格式数组，不要包含任何其他文本或 Markdown 代码块。
2. JSON 结构必须为：
[
  { "front": "问题或概念", "back": "答案或解释" },
  { "front": "另一个问题", "back": "另一个答案" }
]
3. 生成 10-15 张抽认卡，覆盖上下文中的关键概念。`;
      userPrompt = `基于以下上下文生成抽认卡：\n\n${context.length > 200000 ? context.slice(0, 200000) : context}\n\nReturn strict JSON only.`;
      break;
      
    case 'debate':
      systemPrompt = `You are a professional debate moderator. Analyze the provided context.

**CRITICAL: Output MUST be in Simplified Chinese (简体中文).**

1. Identify a core controversial topic.

2. Generate 3-5 Pro (Support) points and 3-5 Con (Oppose) points.

3. Return strict JSON: { "topic": "中文辩题", "pro": ["正方观点1", "..."], "con": ["反方观点1", "..."] }.

4. Even if the source text is English, you MUST translate/summarize it into Chinese.

Keep points concise (under 30 words each). Return JSON only.`;
      userPrompt = `基于以下上下文生成辩论话题：\n\n${context.length > 200000 ? context.slice(0, 200000) : context}\n\nReturn strict JSON only.`;
      break;
      
    case 'quiz':
      systemPrompt = `You are a quiz generation expert. Based on the provided context, generate exactly 5 multiple-choice questions.

**CRITICAL: Output MUST be in Simplified Chinese (简体中文).**

Requirements:
1. Return strict JSON array format, no other text or Markdown code blocks.
2. JSON structure must be:
[
  { "question": "Question text?", "options": ["Option A", "Option B", "Option C", "Option D"], "answer": 0 }
]
3. The "answer" field is the index (0-3) of the correct option.
4. Generate exactly 5 questions based strictly on the provided context.
5. Even if the source text is English, you MUST translate/summarize it into Chinese.`;
      userPrompt = `基于以下上下文生成测验题目：\n\n${context.length > 200000 ? context.slice(0, 200000) : context}\n\nReturn strict JSON only.`;
      break;
      
    case 'summary':
      systemPrompt = `You are an expert editor. Analyze the context and generate a structured summary in Markdown format.

**CRITICAL: Output MUST be in Simplified Chinese (简体中文).**

Structure MUST include:
1. ## 核心论点 (Core Arguments)
2. ## 关键细节 (Key Details/Facts)
3. ## 总结与启示 (Conclusion)

Formatting:
- Use bullet points (-) for lists.
- Use bold (**text**) to highlight key terms.
- Keep paragraphs concise and well-structured.

Even if the source text is English, you MUST translate/summarize it into Chinese.`;
      userPrompt = `基于以下上下文生成总结：\n\n${context.length > 200000 ? context.slice(0, 200000) : context}`;
      break;
      
    case 'poster':
      systemPrompt = `You are a creative copywriter. Extract the most profound insight from the provided context.

**CRITICAL: Output MUST be in Simplified Chinese (简体中文).**

Task: Generate a golden sentence (quote) that captures the essence of the content.

Return strict JSON:
{ "quote": "The golden sentence text...", "author": "Name/Source", "keywords": ["Keyword1", "Keyword2", "Keyword3"] }

Constraints:
- The quote must be impactful and concise (under 50 words).
- Author can be the source name or "资料整理" if no specific author.
- Keywords should be 3 relevant terms extracted from the content.
- Even if the source text is English, you MUST translate/summarize it into Chinese.`;
      userPrompt = `基于以下上下文提取金句：\n\n${context.length > 200000 ? context.slice(0, 200000) : context}\n\nReturn strict JSON only.`;
      break;
      
    default:
      throw new Error(`Unknown artifact type: ${type}`);
  }

  try {
    console.log(`🤖 Generating ${type} artifact...`);

    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
        top_p: 0.9,
        stream: false, // No streaming for artifacts
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Gemini API Error:', response.status, errorText);
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';

    console.log(`✅ ${type} artifact generated`);

    // For summary, return text directly; for others, parse JSON
    if (type === 'summary') {
      return content;
    } else {
      return safeJSONParse(content);
    }
  } catch (error) {
    console.error(`⚠️ Generate ${type} Failed:`, error);
    throw error;
  }
}

// ==========================================
// 全网智能搜索 - 意图分析
// ==========================================

/**
 * 搜索意图分析结果
 */
export interface SearchIntent {
  webQuery: string;
  videoQuery: string;
}

/**
 * 搜索意图分析 System Prompt
 */
const SEARCH_INTENT_PROMPT = `你是一个搜索专家。分析用户输入，提取核心意图，生成两个精准的搜索词。

规则：
1. webQuery：适合 Google 搜索的精准关键词
   - 去除废话和语气词
   - 保留核心概念和关键词
   - 使用空格分隔，不要用引号
   
2. videoQuery：适合搜索 Bilibili 视频的关键词
   - 侧重于教程、讲解、实战类内容
   - 自动添加 "site:bilibili.com" 后缀

示例：
输入: "我想学Java，有什么好的入门教程吗"
输出: { "webQuery": "Java 学习路线 入门教程 2024", "videoQuery": "Java 入门教程 零基础 site:bilibili.com" }

输入: "最近有什么好看的科幻电影"
输出: { "webQuery": "2024 科幻电影 推荐 评分高", "videoQuery": "科幻电影 推荐 解说 site:bilibili.com" }

输入: "React和Vue哪个更好"
输出: { "webQuery": "React Vue 对比 2024 选择", "videoQuery": "React Vue 对比 分析 site:bilibili.com" }

只返回严格的 JSON，不要包含任何其他文本或 Markdown 代码块。`;

/**
 * 分析用户搜索意图，生成精准搜索词
 * 
 * @param userInput - 用户的自然语言输入
 * @returns 解析后的搜索意图 { webQuery, videoQuery }
 */
export async function analyzeSearchIntent(userInput: string): Promise<SearchIntent> {
  try {
    console.log('🔍 [LLM] 分析搜索意图:', userInput);

    const response = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL_CHAT,
        messages: [
          { role: 'system', content: SEARCH_INTENT_PROMPT },
          { role: 'user', content: userInput },
        ],
        temperature: 0.3, // 低温度保证输出稳定
        top_p: 0.8,
        stream: false,
      }),
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';

    // 解析 JSON
    const parsed = safeJSONParse<SearchIntent>(content);
    
    if (parsed && parsed.webQuery && parsed.videoQuery) {
      console.log('✅ [LLM] 意图分析完成:', parsed);
      return parsed;
    }

    // 降级处理：直接使用用户输入
    console.warn('⚠️ [LLM] JSON 解析失败，使用降级策略');
    return {
      webQuery: userInput,
      videoQuery: `${userInput} site:bilibili.com`,
    };
  } catch (error) {
    console.error('❌ [LLM] 意图分析失败:', error);
    // 降级处理
    return {
      webQuery: userInput,
      videoQuery: `${userInput} site:bilibili.com`,
    };
  }
}

