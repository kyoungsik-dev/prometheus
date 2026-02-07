import React, { useState, useEffect } from 'react';

interface LoadingViewProps {
  title: string;
  stages: string[];
  stageInterval?: number;
  tips?: string[];
}

const DEFAULT_TIPS = [
  "좋은 슬라이드는 한 가지 핵심 메시지만 전달합니다.",
  "청중과 눈을 맞추면 전달력이 2배 높아집니다.",
  "6×6 규칙: 한 슬라이드에 6줄, 한 줄에 6단어 이하가 이상적입니다.",
  "첫 30초가 청중의 집중도를 결정합니다.",
  "질문으로 시작하면 청중의 참여를 자연스럽게 이끌 수 있습니다.",
  "실습 활동을 포함하면 학습 효과가 75% 향상됩니다.",
  "시각 자료는 텍스트보다 기억에 6배 더 오래 남습니다.",
];

const LoadingView: React.FC<LoadingViewProps> = ({
  title,
  stages,
  stageInterval = 8000,
  tips = DEFAULT_TIPS,
}) => {
  const [currentStage, setCurrentStage] = useState(0);
  const [currentTip, setCurrentTip] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [tipFade, setTipFade] = useState(true);

  // 경과 시간 카운터
  useEffect(() => {
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  // 단계 메시지 전환
  useEffect(() => {
    if (stages.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentStage((prev) => Math.min(prev + 1, stages.length - 1));
    }, stageInterval);
    return () => clearInterval(timer);
  }, [stages.length, stageInterval]);

  // 팁 회전
  useEffect(() => {
    if (tips.length <= 1) return;
    const timer = setInterval(() => {
      setTipFade(false);
      setTimeout(() => {
        setCurrentTip((prev) => (prev + 1) % tips.length);
        setTipFade(true);
      }, 400);
    }, 10000);
    return () => clearInterval(timer);
  }, [tips.length]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col items-center justify-center py-20 animate-in fade-in duration-500">
      {/* 애니메이션 아이콘 */}
      <div className="relative mb-10">
        {/* 외곽 회전 링 */}
        <div className="w-24 h-24 rounded-full border-[3px] border-stone-100 border-t-orange-500 animate-spin" />
        {/* 내부 펄스 */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-12 h-12 bg-orange-500/10 rounded-full flex items-center justify-center animate-pulse">
            <svg className="w-6 h-6 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
          </div>
        </div>
      </div>

      {/* 제목 */}
      <h3 className="text-2xl font-extrabold text-stone-800 mb-2 tracking-tight text-center">{title}</h3>

      {/* 경과 시간 */}
      <div className="flex items-center gap-2 mb-10">
        <span className="text-sm font-mono font-bold text-stone-400">{formatTime(elapsed)}</span>
        <span className="text-xs text-stone-400">경과</span>
      </div>

      {/* 단계별 진행 표시 */}
      <div className="w-full max-w-sm space-y-3 mb-12">
        {stages.map((stage, index) => {
          const isCompleted = index < currentStage;
          const isActive = index === currentStage;
          const isPending = index > currentStage;

          return (
            <div
              key={index}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-500 ${
                isActive
                  ? 'bg-orange-50 border border-orange-200'
                  : isCompleted
                  ? 'bg-stone-50 border border-stone-100'
                  : 'opacity-40'
              }`}
            >
              {/* 상태 아이콘 */}
              <div className="flex-shrink-0">
                {isCompleted ? (
                  <div className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center">
                    <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                ) : isActive ? (
                  <div className="w-6 h-6 rounded-full border-2 border-orange-400 border-t-transparent animate-spin" />
                ) : (
                  <div className="w-6 h-6 rounded-full border-2 border-stone-200" />
                )}
              </div>

              {/* 메시지 */}
              <span
                className={`text-sm font-medium transition-colors duration-300 ${
                  isActive ? 'text-orange-700' : isCompleted ? 'text-stone-500' : 'text-stone-400'
                }`}
              >
                {stage}
              </span>
            </div>
          );
        })}
      </div>

      {/* 회전 팁 */}
      <div className="w-full max-w-md text-center">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-stone-100 rounded-full mb-3">
          <svg className="w-3 h-3 text-orange-500" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
          </svg>
          <span className="text-[10px] font-bold text-stone-500 uppercase tracking-widest">발표 팁</span>
        </div>
        <p
          className={`text-sm text-stone-500 font-medium leading-relaxed transition-opacity duration-400 ${
            tipFade ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {tips[currentTip]}
        </p>
      </div>
    </div>
  );
};

export default LoadingView;
