import React, { useState, useEffect, useRef } from 'react';

import { CheckCircle2, XCircle, RefreshCw, Loader2, Zap } from 'lucide-react';

import { useStore, getSelectedContent } from '../../../lib/store';

import { generateArtifact } from '../../../lib/llm';



interface QuizItem {

  question: string;

  options: string[];

  answer: number;

}



interface QuizProps {

  initialData?: QuizItem[];

}



const Quiz: React.FC<QuizProps> = ({ initialData }) => {

  const { activeNotebookId, addArtifactToHistory } = useStore();

  const [data, setData] = useState<QuizItem[]>(initialData || []);

  const [userAnswers, setUserAnswers] = useState<Record<number, number>>({});

  const [showResult, setShowResult] = useState(false);

  const [isLoading, setIsLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const initializedRef = useRef(false);



  // Sync Props

  useEffect(() => {

    if (initialData && initialData.length > 0) {

      setData(initialData);

      setUserAnswers({});

      setShowResult(false);

    }

  }, [initialData]);



  // Auto-Generate

  useEffect(() => {

    if (data.length > 0 || isLoading || initializedRef.current) return;

    if (!activeNotebookId) return;



    const generate = async () => {

      const context = getSelectedContent(useStore.getState());

      if (!context || context.trim().length === 0) {

        setError('请先在左侧勾选参考资料');

        return;

      }



      setIsLoading(true);

      setError(null);

      initializedRef.current = true;



      try {

        const result = await generateArtifact('quiz', context);

        if (Array.isArray(result) && result.length > 0) {

          // CLEANUP: Remove "A.", "B." prefixes if AI added them

          const cleanedResult = result.map((q: any) => ({

            ...q,

            options: q.options.map((opt: string) => opt.replace(/^[A-D][\.\、]\s*/, ''))

          }));

          

          setData(cleanedResult);

          addArtifactToHistory(activeNotebookId, {

            type: 'quiz',

            title: `智能测验 - ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`,

            content: cleanedResult

          });

        } else {

          setError('生成失败，请重试');

          initializedRef.current = false;

        }

      } catch (err) {

        console.error(err);

        setError('生成出错');

        initializedRef.current = false;

      } finally {

        setIsLoading(false);

      }

    };



    generate();

  }, [activeNotebookId, data.length, isLoading, addArtifactToHistory]);



  const handleSelect = (qIndex: number, optionIndex: number) => {

    if (showResult) return;

    setUserAnswers(prev => ({ ...prev, [qIndex]: optionIndex }));

  };



  const handleSubmit = () => setShowResult(true);



  const handleRegenerate = () => {

    setData([]);

    setUserAnswers({});

    setShowResult(false);

    setError(null);

    initializedRef.current = false;

  };



  const score = data.reduce((acc, q, idx) => acc + (userAnswers[idx] === q.answer ? 1 : 0), 0);



  if (isLoading) {

    return (

      <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">

        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />

        <p>正在出题中...</p>

      </div>

    );

  }



  if (error) {

    return (

      <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-4">

        <p className="text-red-400">{error}</p>

        <button onClick={handleRegenerate} className="px-4 py-2 bg-white/10 rounded-lg hover:bg-white/20 transition-colors">重试</button>

      </div>

    );

  }



  if (data.length === 0) return null;



  return (

    <div className="h-full flex flex-col bg-[#0B0F19]">

      {/* Header */}

      <div className="h-14 px-6 flex items-center justify-between border-b border-white/5 shrink-0 bg-black/10 backdrop-blur-sm">

        <div className="flex items-center gap-2 text-slate-400">

          <Zap className="w-4 h-4 text-indigo-400" />

          <span className="text-sm font-medium">共 {data.length} 题</span>

          {showResult && (

            <span className={`ml-2 font-bold ${score === data.length ? 'text-green-400' : 'text-orange-400'}`}>

              得分: {score} / {data.length}

            </span>

          )}

        </div>

        <button onClick={handleRegenerate} className="p-2 hover:bg-white/10 rounded-lg transition-colors text-slate-400 hover:text-white">

          <RefreshCw className="w-4 h-4" />

        </button>

      </div>



      {/* Scrollable Content */}

      <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">

        <div className="max-w-3xl mx-auto space-y-8 pb-10">

          {data.map((item, qIndex) => (

            <div key={qIndex} className="space-y-4">

              <h3 className="text-lg font-medium text-slate-200 leading-relaxed">

                <span className="text-indigo-500 mr-2 font-mono">{qIndex + 1}.</span>

                {item.question}

              </h3>

              <div className="grid grid-cols-1 gap-2.5 pl-0 md:pl-6">

                {item.options.map((opt, oIndex) => {

                  const isSelected = userAnswers[qIndex] === oIndex;

                  const isCorrect = item.answer === oIndex;

                  

                  let borderClass = "border-white/10 hover:border-indigo-500/50 hover:bg-white/5";

                  let textClass = "text-slate-400";

                  let indicatorClass = "border-slate-600 text-slate-500";



                  if (showResult) {

                    if (isCorrect) {

                      borderClass = "border-green-500/50 bg-green-500/10";

                      textClass = "text-green-100";

                      indicatorClass = "border-green-500 bg-green-500 text-white";

                    } else if (isSelected) {

                      borderClass = "border-red-500/50 bg-red-500/10";

                      textClass = "text-red-200";

                      indicatorClass = "border-red-500 bg-red-500 text-white";

                    }

                  } else if (isSelected) {

                    borderClass = "border-indigo-500 bg-indigo-500/10";

                    textClass = "text-indigo-100";

                    indicatorClass = "border-indigo-500 bg-indigo-500 text-white";

                  }



                  return (

                    <button

                      key={oIndex}

                      onClick={() => handleSelect(qIndex, oIndex)}

                      disabled={showResult}

                      className={`w-full text-left p-3.5 rounded-xl border transition-all duration-200 flex items-center gap-4 group ${borderClass}`}

                    >

                      <div className={`w-8 h-8 rounded-full border flex items-center justify-center text-sm font-medium transition-colors shrink-0 ${indicatorClass}`}>

                        {String.fromCharCode(65 + oIndex)}

                      </div>

                      <span className={`text-sm md:text-base flex-1 ${textClass}`}>{opt}</span>

                      

                      {showResult && isCorrect && <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />}

                      {showResult && isSelected && !isCorrect && <XCircle className="w-5 h-5 text-red-500 shrink-0" />}

                    </button>

                  );

                })}

              </div>

            </div>

          ))}

        </div>

      </div>



      {/* Footer Action */}

      {!showResult && (

        <div className="p-4 border-t border-white/5 flex justify-center shrink-0 bg-[#0B0F19]/80 backdrop-blur-md z-10">

          <button

            onClick={handleSubmit}

            // 关键修复：确保选中数量等于题目数量才能提交

            disabled={Object.keys(userAnswers).length !== data.length}

            className="px-10 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-full font-medium transition-all shadow-lg shadow-indigo-600/20 active:scale-95"

          >

            {Object.keys(userAnswers).length === data.length ? '提交答案' : `还剩 ${data.length - Object.keys(userAnswers).length} 题`}

          </button>

        </div>

      )}

    </div>

  );

};



export default Quiz;
