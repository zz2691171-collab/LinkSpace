import { create } from 'zustand';

import { persist, createJSONStorage } from 'zustand/middleware';

import { get, set, del } from 'idb-keyval';

import type { AppState, Notebook, SourceDocument, ChatMessage, CategoryType, ArtifactItem, ShadowModel } from '../types';

import { generateQuestions } from './llm';

import { processFile as processDocFile, shadowModelToPlainText } from './doc_engine';



// --- Helper Functions ---

function generateUUID(): string {

  // 优先使用 crypto.randomUUID()，如果环境不支持则回退到旧的随机数逻辑

  if (typeof crypto !== 'undefined' && crypto.randomUUID) {

    try {

      return crypto.randomUUID();

    } catch (e) {

      // 如果调用失败，回退到旧逻辑

    }

  }

  // 回退到旧的随机数逻辑（兼容旧环境）

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {

    const r = (Math.random() * 16) | 0;

    const v = c === 'x' ? r : (r & 0x3) | 0x8;

    return v.toString(16);

  });

}



function deepClone<T>(obj: T): T {

  return JSON.parse(JSON.stringify(obj));

}



// --- Store Implementation ---

export const useStore = create<AppState>()(

  persist(

    (set, get) => ({

      notebooks: [],

      activeNotebookId: null,

      isGenerating: false,

      suggestedQuestions: [],

      streamingContent: '',



      createNotebook: (title: string, category: CategoryType) => {

        const now = Date.now();

        const newNotebook: Notebook = {

          id: generateUUID(),

          title,

          category,

          createdAt: now,

          updatedAt: now,

          sources: [],

          chatHistory: [],

          artifacts: {}, // Legacy support

          artifactHistory: [], // New History Support

        };

        set((state) => ({

          notebooks: [...state.notebooks, newNotebook],

          activeNotebookId: newNotebook.id,

        }));

      },



      renameNotebook: (id, newTitle) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) =>

            nb.id === id ? { ...nb, title: newTitle, updatedAt: Date.now() } : nb

          ),

        }));

      },



      updateNotebookCategory: (id, category) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) =>

            nb.id === id ? { ...nb, category, updatedAt: Date.now() } : nb

          ),

        }));

      },



      deleteNotebook: (id) => {

        set((state) => {

          const filtered = state.notebooks.filter((nb) => nb.id !== id);

          const newActive = state.activeNotebookId === id ? (filtered[0]?.id || null) : state.activeNotebookId;

          return { notebooks: filtered, activeNotebookId: newActive };

        });

      },



      setActiveNotebook: (id) => set({ activeNotebookId: id }),



      addSource: (notebookId, source) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) =>

            nb.id === notebookId

              ? { ...nb, sources: [...nb.sources, { ...source, id: generateUUID(), createdAt: Date.now() }], updatedAt: Date.now() }

              : nb

          ),

        }));

      },



      deleteSource: (notebookId, sourceId) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) =>

            nb.id === notebookId

              ? { ...nb, sources: nb.sources.filter((s) => s.id !== sourceId), updatedAt: Date.now() }

              : nb

          ),

        }));

      },

      // 新增：更新资料内容（用于 AI 编辑后同步更新 blob、shadowModel、content）
      updateSourceContent: (
        notebookId: string,
        sourceId: string,
        newBlob: ArrayBuffer,
        newShadow: ShadowModel,
        newPlainText: string
      ) => {
        set((state) => ({
          notebooks: state.notebooks.map((nb) =>
            nb.id === notebookId
              ? {
                  ...nb,
                  sources: nb.sources.map((s) =>
                    s.id === sourceId
                      ? {
                          ...s,
                          originalFileBlob: newBlob,
                          shadowModel: newShadow,
                          content: newPlainText,
                        }
                      : s
                  ),
                  updatedAt: Date.now(),
                }
              : nb
          ),
        }));
        console.log(`✅ [Store] 资料内容已更新 (ID: ${sourceId})`);
      },

      // 【永久性整形】格式化纯文本内容并标记为已美化
      formatSourceContent: (notebookId: string, sourceId: string, formattedContent: string) => {
        set((state) => ({
          notebooks: state.notebooks.map((nb) =>
            nb.id === notebookId
              ? {
                  ...nb,
                  sources: nb.sources.map((s) =>
                    s.id === sourceId
                      ? {
                          ...s,
                          content: formattedContent,
                          meta: {
                            ...s.meta,
                            isFormatted: true, // 标记为已美化
                          },
                        }
                      : s
                  ),
                  updatedAt: Date.now(),
                }
              : nb
          ),
        }));
        console.log(`✅ [Store] 资料已永久整形 (ID: ${sourceId})`);
      },

      // 新增：添加文件资料（使用 doc_engine 处理 docx/xlsx）
      addFileSource: async (notebookId: string, file: File) => {
        try {
          // 使用 doc_engine 处理文件
          const processed = await processDocFile(file);
          
          // 构建 SourceDocument
          const newSource: Omit<SourceDocument, 'id' | 'createdAt'> = {
            title: processed.title || file.name,
            type: processed.type,
            content: processed.content,
            isSelected: true,
            originalFileBlob: processed.arrayBuffer,
            shadowModel: processed.shadowModel,
            meta: {
              fileSize: processed.meta?.fileSize,
              pageCount: processed.meta?.pageCount,
              sheetCount: processed.meta?.sheetCount,
            },
          };

          // 添加到 store
          set((state) => ({
            notebooks: state.notebooks.map((nb) =>
              nb.id === notebookId
                ? {
                    ...nb,
                    sources: [
                      ...nb.sources,
                      { ...newSource, id: generateUUID(), createdAt: Date.now() },
                    ],
                    updatedAt: Date.now(),
                  }
                : nb
            ),
          }));

          console.log(`✅ [Store] 文件资料已添加: ${file.name} (类型: ${processed.type})`);
          return { success: true, type: processed.type };
        } catch (error) {
          console.error('❌ [Store] 文件处理失败:', error);
          return { success: false, error: String(error) };
        }
      },



      toggleSourceSelection: (notebookId, sourceId) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) =>

            nb.id === notebookId

              ? { ...nb, sources: nb.sources.map((s) => s.id === sourceId ? { ...s, isSelected: !s.isSelected } : s) }

              : nb

          ),

        }));

      },



      autoUpdateSource: (sourceId, originalText, newText, scope?: 'one' | 'all') => {
        const state = get();

        // 默认 scope 为 'one'（向后兼容）
        const editScope = scope || 'one';

        // 辅助函数：标准化字符串（去除所有空白字符）
        const normalize = (str: string): string => {
          return str.replace(/\s+/g, '');
        };

        // 辅助函数：转义正则表达式特殊字符
        const escapeRegex = (str: string): string => {
          return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        };

        // 遍历所有 notebooks 找到包含目标 sourceId 的笔记本
        for (const notebook of state.notebooks) {

          const source = notebook.sources.find((s) => s.id === sourceId);

          if (source) {

            let updatedContent: string | null = null;
            let isSuccess = false;
            let strategyUsed = '';

            // ========== 策略 1: 精确全等匹配 ==========
            if (source.content.includes(originalText)) {

              if (editScope === 'all') {
                // 全局替换：使用 split/join 或 replaceAll
                updatedContent = source.content.split(originalText).join(newText);
              } else {
                // 单处替换：仅替换第一个匹配
                updatedContent = source.content.replace(originalText, newText);
              }

              // 检查是否真的改变了内容
              if (updatedContent !== source.content) {

                isSuccess = true;
                strategyUsed = `策略1: 精确全等匹配 (${editScope === 'all' ? '全局' : '单处'})`;

              }

            }

            // ========== 策略 2: 标准化模糊匹配 ==========
            if (!isSuccess) {

              try {

                const normalizedContent = normalize(source.content);
                const normalizedOriginal = normalize(originalText);

                if (normalizedContent.includes(normalizedOriginal)) {

                  // 构建宽容的正则表达式：每个字符之间允许插入任意空白符
                  // 转义每个字符（如果是特殊字符），然后在字符之间插入 \s*
                  const chars = originalText.split('');
                  const escapedChars = chars.map(char => escapeRegex(char));
                  const flexiblePattern = escapedChars.join('\\s*');

                  try {

                    // 根据 scope 决定正则标志：'all' 使用全局标志 'g'，'one' 不使用
                    const regexFlags = editScope === 'all' ? 'gi' : 'i';
                    const regex = new RegExp(flexiblePattern, regexFlags);
                    updatedContent = source.content.replace(regex, newText);

                    // 检查是否真的改变了内容
                    if (updatedContent !== source.content) {

                      isSuccess = true;
                      strategyUsed = `策略2: 标准化模糊匹配 (${editScope === 'all' ? '全局' : '单处'})`;

                    }

                  } catch (regexError) {
                    // 正则构建失败，静默跳过

                  }

                }

              } catch (error) {
                // 标准化匹配过程出错，静默跳过

              }

            }

            // ========== 策略 3: 首尾锚点匹配（针对长文本）==========
            if (!isSuccess && originalText.length > 20) {

              try {

                const head = originalText.substring(0, 10);
                const tail = originalText.substring(originalText.length - 10);
                const expectedLength = originalText.length;
                const lengthTolerance = Math.floor(expectedLength * 0.2); // 20% 误差

                // 查找所有可能的匹配位置
                const matches: Array<{ start: number; end: number; text: string }> = [];
                let searchIndex = 0;

                while (true) {

                  const headIndex = source.content.indexOf(head, searchIndex);

                  if (headIndex === -1) break;

                  // 在 head 位置附近查找 tail（允许长度误差）
                  const searchStart = headIndex;
                  const minLength = expectedLength - lengthTolerance;
                  const maxLength = expectedLength + lengthTolerance;
                  const searchEnd = Math.min(source.content.length, headIndex + maxLength + 50);

                  const searchArea = source.content.substring(searchStart, searchEnd);
                  const tailIndexInArea = searchArea.indexOf(tail);

                  if (tailIndexInArea !== -1) {

                    const actualStart = headIndex;
                    const actualEnd = searchStart + tailIndexInArea + tail.length;
                    const matchedLength = actualEnd - actualStart;

                    // 检查长度是否在允许范围内
                    if (matchedLength >= minLength && matchedLength <= maxLength) {

                      const matchedText = source.content.substring(actualStart, actualEnd);
                      matches.push({ start: actualStart, end: actualEnd, text: matchedText });

                    }

                  }

                  searchIndex = headIndex + 1;

                }

                // 如果找到匹配项，执行替换
                if (matches.length > 0) {
                  if (editScope === 'all') {
                    // 全局替换：替换所有匹配项
                    let tempContent = source.content;
                    for (const match of matches) {
                      tempContent = tempContent.split(match.text).join(newText);
                    }
                    updatedContent = tempContent;
                  } else {
                    // 单处替换：仅替换第一个匹配项
                    const matchedText = matches[0].text;
                    updatedContent = source.content.split(matchedText).join(newText);
                  }

                  if (updatedContent !== source.content) {

                    isSuccess = true;
                    strategyUsed = `策略3: 首尾锚点匹配 (${editScope === 'all' ? '全局' : '单处'})`;

                  }

                }

              } catch (error) {
                // 锚点匹配过程出错，静默跳过

              }

            }

            // ========== 更新状态 ==========
            if (isSuccess && updatedContent) {

              // 更新状态（遵循不可变性原则）
              set((currentState) => ({

                notebooks: currentState.notebooks.map((nb) =>

                  nb.id === notebook.id

                    ? {

                        ...nb,

                        sources: nb.sources.map((s) =>

                          s.id === sourceId

                            ? { ...s, content: updatedContent! }

                            : s

                        ),

                        updatedAt: Date.now(),

                      }

                    : nb

                ),

              }));

              // 只在成功时打印日志
              console.log(`✅ [Auto-Edit] 文档更新成功 (策略: ${strategyUsed})`);

              return true; // 成功替换

            } else {

              // 所有策略都失败时才打印最终错误（降噪）
              console.warn(`⚠️ [Auto-Edit] 文档更新失败: 所有策略均未找到匹配的原文 (ID: ${sourceId})`);

              return false; // 没找到原文

            }

          }

        }

        // 未找到 sourceId 时打印警告（降噪）
        console.warn(`⚠️ [Auto-Edit] 文档更新失败: 未找到 sourceId (${sourceId})`);

        return false; // 没找到 sourceId

      },



      importSourceFromHistory: (targetId, sourceId, sourceNbId) => {

        set((state) => {

          const sourceNb = state.notebooks.find((nb) => nb.id === sourceNbId);

          const source = sourceNb?.sources.find((s) => s.id === sourceId);

          if (!source) return state;

          

          const cloned = deepClone(source);

          cloned.id = generateUUID();

          cloned.origin = sourceNb!.title;

          cloned.isSelected = false;

          cloned.createdAt = Date.now();

          if (cloned.meta) cloned.meta.originNotebook = sourceNb!.title;

          else cloned.meta = { originNotebook: sourceNb!.title };



          return {

            notebooks: state.notebooks.map((nb) =>

              nb.id === targetId ? { ...nb, sources: [...nb.sources, cloned], updatedAt: Date.now() } : nb

            ),

          };

        });

      },



      batchImportSources: (targetId, sourcesToImport) => {

        set((state) => {

          const newSources: SourceDocument[] = [];

          const now = Date.now();

          sourcesToImport.forEach(item => {

            const nb = state.notebooks.find(n => n.id === item.sourceNotebookId);

            const src = nb?.sources.find(s => s.id === item.sourceId);

            if (src) {

              const cloned = deepClone(src);

              cloned.id = generateUUID();

              cloned.origin = nb!.title;

              cloned.isSelected = false;

              cloned.createdAt = now;

              if (cloned.meta) cloned.meta.originNotebook = nb!.title;

              else cloned.meta = { originNotebook: nb!.title };

              newSources.push(cloned);

            }

          });

          if (newSources.length === 0) return state;

          return {

            notebooks: state.notebooks.map(nb => 

              nb.id === targetId ? { ...nb, sources: [...nb.sources, ...newSources], updatedAt: now } : nb

            )

          };

        });

      },



      updateNotebookArtifacts: (notebookId, artifacts) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) =>

            nb.id === notebookId ? { ...nb, artifacts: { ...nb.artifacts, ...artifacts } } : nb

          ),

        }));

      },



      addChatMessage: (notebookId, message) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) =>

            nb.id === notebookId

              ? { ...nb, chatHistory: [...nb.chatHistory, { ...message, id: generateUUID(), timestamp: Date.now() }], updatedAt: Date.now() }

              : nb

          ),

        }));

      },



      clearChatHistory: (notebookId) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) =>

            nb.id === notebookId ? { ...nb, chatHistory: [], updatedAt: Date.now() } : nb

          ),

        }));

      },



      setStreamingContent: (content) => set({ streamingContent: content }),

      setIsGenerating: (isGenerating) => set({ isGenerating }),



      generateSuggestionsAction: async (notebookId) => {

        const state = get();

        const notebook = state.notebooks.find((nb) => nb.id === notebookId);

        if (!notebook) return;

        const selectedSources = notebook.sources.filter((s) => s.isSelected);

        if (selectedSources.length === 0) {

          set({ suggestedQuestions: [] });

          return;

        }

        const fullContext = selectedSources.map(s => `<Source id="${s.id}" title="${s.title}">\n${s.content}\n</Source>`).join('\n\n');
        const context = fullContext.length > 200000 ? fullContext.slice(0, 200000) : fullContext;

        try {

          set({ isGenerating: true });

          const questions = await generateQuestions(context);

          set({ suggestedQuestions: questions, isGenerating: false });

        } catch {

          set({ suggestedQuestions: [], isGenerating: false });

        }

      },



      // --- NEW HISTORY ACTIONS ---

      addArtifactToHistory: (notebookId, item) => {

        set((state) => {

          return {

            notebooks: state.notebooks.map((nb) => {

              if (nb.id !== notebookId) return nb;

              // Safety Check

              const currentHistory = Array.isArray(nb.artifactHistory) ? nb.artifactHistory : [];

              const newItem: ArtifactItem = { ...item, id: generateUUID(), createdAt: Date.now() };

              return {

                ...nb,

                artifactHistory: [newItem, ...currentHistory],

                updatedAt: Date.now()

              };

            })

          };

        });

      },



      deleteArtifactFromHistory: (notebookId, artifactId) => {

        set((state) => ({

          notebooks: state.notebooks.map((nb) => {

             if (nb.id !== notebookId) return nb;

             const currentHistory = Array.isArray(nb.artifactHistory) ? nb.artifactHistory : [];

             return {

               ...nb,

               artifactHistory: currentHistory.filter(i => i.id !== artifactId),

               updatedAt: Date.now()

             };

          })

        }));

      },

    }),

    {

      name: 'linkspace-storage',

      version: 6, // Forced Migration

      storage: createJSONStorage(() => ({

        getItem: async (name: string) => {

          const value = await get(name);

          return value || null;

        },

        setItem: async (name: string, value: string) => {

          await set(name, value);

        },

        removeItem: async (name: string) => {

          await del(name);

        },

      })),

      partialize: (state) => ({

        notebooks: state.notebooks,

        activeNotebookId: state.activeNotebookId,

      }),

      migrate: (persistedState: any, version: number) => {

        let state = persistedState;

        if (version < 6 && state?.notebooks) {

          state.notebooks = state.notebooks.map((nb: any) => ({

            ...nb,

            artifactHistory: Array.isArray(nb.artifactHistory) ? nb.artifactHistory : [],

            artifactList: undefined, // Clean up legacy garbage

          }));

        }

        return state;

      },

    }

  )

);



export function getSelectedContent(state: AppState): string {

  const nb = state.notebooks.find((n) => n.id === state.activeNotebookId);

  if (!nb) return '';

  const selected = nb.sources.filter((s) => s.isSelected);

  if (selected.length === 0) return '';

  return selected.map(s => `<Source id="${s.id}" title="${s.title}">\n${s.content}\n</Source>`).join('\n\n');

}
