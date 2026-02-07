import React, { useState, useEffect } from 'react';
import { AppStep, Question, Answer, SavedLecture, LectureInfo } from './types';
import { analyzeSyllabus, generateLectureMaterial, generateHTMLSlides } from './services/claudeService';
import StepIndicator from './components/StepIndicator';
import FileUpload from './components/FileUpload';
import RefinementForm from './components/RefinementForm';
import ResultView from './components/ResultView';
import PresentationView from './components/PresentationView';
import HomeView from './components/HomeView';
import LoadingView from './components/LoadingView';

const STORAGE_KEY = 'lecturegen_saved_materials_v2';

const App: React.FC = () => {
  const [step, setStep] = useState<AppStep>(AppStep.HOME);
  const [syllabusText, setSyllabusText] = useState<string>('');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [finalContent, setFinalContent] = useState<string>('');
  const [lectureInfo, setLectureInfo] = useState<LectureInfo | null>(null);
  const [htmlSlides, setHtmlSlides] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [savedLectures, setSavedLectures] = useState<SavedLecture[]>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        console.error("Failed to parse saved lectures", e);
      }
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedLectures));
  }, [savedLectures]);

  const handleSyllabusUpload = async (text: string, info: LectureInfo) => {
    setSyllabusText(text);
    setLectureInfo(info);
    setLoading(true);
    setStep(AppStep.ANALYZING);

    try {
      const analysis = await analyzeSyllabus(text, info);
      if (analysis.questions && analysis.questions.length > 0) {
        setQuestions(analysis.questions);
        setStep(AppStep.REFINE);
      } else {
        await handleGeneration([]); 
      }
    } catch (error) {
      alert("강의계획서 분석 중 오류가 발생했습니다.");
      setStep(AppStep.UPLOAD);
    } finally {
      setLoading(false);
    }
  };

  const handleGeneration = async (answers: Answer[]) => {
    setLoading(true);
    setStep(AppStep.GENERATING);

    try {
      const content = await generateLectureMaterial(syllabusText, answers, lectureInfo);
      setFinalContent(content);
      setStep(AppStep.RESULT);
    } catch (error) {
      alert("강의 자료 생성 중 오류가 발생했습니다.");
      setStep(AppStep.REFINE);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveLecture = (content: string, slides?: string[]) => {
    const titleMatch = content.match(/^# (.*)/);
    const title = titleMatch ? titleMatch[1].trim() : "제목 없는 강의";
    
    const newLecture: SavedLecture = {
      id: crypto.randomUUID(),
      title,
      content,
      htmlSlides: slides,
      createdAt: Date.now()
    };
    
    setSavedLectures(prev => [newLecture, ...prev]);
  };

  const handleSaveSlides = () => {
    if (htmlSlides.length > 0 && finalContent) {
      handleSaveLecture(finalContent, htmlSlides);
    }
  };

  const handleDeleteLecture = (id: string) => {
    if (confirm("이 강의 자료를 삭제하시겠습니까?")) {
      setSavedLectures(prev => prev.filter(l => l.id !== id));
    }
  };

  const handleSelectLecture = (lecture: SavedLecture) => {
    setFinalContent(lecture.content);
    if (lecture.htmlSlides && lecture.htmlSlides.length > 0) {
      setHtmlSlides(lecture.htmlSlides);
      setStep(AppStep.PRESENTATION);
    } else {
      setStep(AppStep.RESULT);
    }
  };

  const handleEditLecture = (lecture: SavedLecture) => {
    setFinalContent(lecture.content);
    if (lecture.htmlSlides) {
      setHtmlSlides(lecture.htmlSlides);
    }
    setStep(AppStep.RESULT);
  };

  const handleSlideGeneration = async (content: string) => {
    setFinalContent(content);
    setLoading(true);
    setStep(AppStep.SLIDE_GENERATING);

    try {
      const slides = await generateHTMLSlides(content);
      setHtmlSlides(slides);
      handleSaveLecture(content, slides);
      setStep(AppStep.PRESENTATION);
    } catch (error) {
      alert("슬라이드 생성 중 오류가 발생했습니다.");
      setStep(AppStep.RESULT);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSyllabusText('');
    setQuestions([]);
    setFinalContent('');
    setLectureInfo(null);
    setHtmlSlides([]);
    setStep(AppStep.HOME);
  };

  const isWizardStep = [AppStep.UPLOAD, AppStep.ANALYZING, AppStep.REFINE, AppStep.GENERATING, AppStep.RESULT, AppStep.SLIDE_GENERATING].includes(step);

  return (
    <div className={`min-h-screen flex flex-col ${step === AppStep.PRESENTATION ? 'overflow-hidden' : 'bg-[#fafaf9]'}`}>
      {step !== AppStep.PRESENTATION && (
        <header className="glass sticky top-0 z-[100] border-b border-stone-200/60 h-20 flex items-center">
          <div className="max-w-7xl mx-auto px-6 w-full flex items-center justify-between">
            <div 
              className="flex items-center space-x-3 cursor-pointer group" 
              onClick={handleReset}
            >
              <div className="w-10 h-10 bg-orange-600 rounded-xl flex items-center justify-center shadow-lg shadow-orange-200 group-hover:scale-105 transition-transform">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"></path></svg>
              </div>
              <span className="text-xl font-extrabold text-stone-900 tracking-tight">강의자료 <span className="text-orange-600">뚝딱</span></span>
            </div>
            <nav className="hidden md:flex items-center space-x-8">
              <button onClick={handleReset} className="text-sm font-semibold text-stone-600 hover:text-orange-600 transition-colors">작업공간</button>
              <a href="#" className="text-sm font-semibold text-stone-600 hover:text-orange-600 transition-colors">문서</a>
              <div className="h-4 w-[1px] bg-stone-200"></div>
              {step !== AppStep.HOME && (
                <button 
                  onClick={handleReset}
                  className="px-4 py-2 text-sm font-bold text-stone-900 bg-stone-100 hover:bg-stone-200 rounded-lg transition-all"
                >
                  세션 종료
                </button>
              )}
            </nav>
          </div>
        </header>
      )}

      <main className={`flex-grow ${step !== AppStep.PRESENTATION ? 'max-w-7xl mx-auto w-full px-6 py-12' : ''}`}>
        {isWizardStep && (
          <div className="mb-12">
            <StepIndicator currentStep={step} />
          </div>
        )}

        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
          {step === AppStep.HOME && (
            <HomeView 
              savedLectures={savedLectures} 
              onStartNew={() => setStep(AppStep.UPLOAD)} 
              onSelectLecture={handleSelectLecture}
              onEditLecture={handleEditLecture}
              onDeleteLecture={handleDeleteLecture}
            />
          )}

          {step === AppStep.UPLOAD && (
            <FileUpload onContentReady={handleSyllabusUpload} isLoading={loading} />
          )}

          {step === AppStep.ANALYZING && (
            <LoadingView
              title="강의계획서를 분석하고 있습니다"
              stages={[
                "문서 구조를 파악하고 있습니다...",
                "핵심 정보를 추출하고 있습니다...",
                "추가 질문을 구성하고 있습니다...",
              ]}
              stageInterval={5000}
            />
          )}

          {step === AppStep.REFINE && (
            <RefinementForm 
              questions={questions} 
              onSubmit={handleGeneration} 
              isLoading={loading}
            />
          )}

          {step === AppStep.GENERATING && (
            <LoadingView
              title="강의 자료를 생성하고 있습니다"
              stages={[
                "강의 구조를 설계하고 있습니다...",
                "슬라이드 내용을 작성하고 있습니다...",
                "발표자 노트를 추가하고 있습니다...",
                "내용의 정확성을 검토하고 있습니다...",
                "대상 수준에 맞게 조정하고 있습니다...",
                "최종 점검 중입니다...",
              ]}
            />
          )}

          {step === AppStep.RESULT && (
            <ResultView 
              content={finalContent} 
              onReset={handleReset} 
              onGenerateSlides={handleSlideGeneration} 
              onSave={handleSaveLecture}
              hasSlides={htmlSlides.length > 0}
              onViewSlides={() => setStep(AppStep.PRESENTATION)}
            />
          )}

          {step === AppStep.SLIDE_GENERATING && (
            <LoadingView
              title="프레젠테이션 슬라이드를 제작하고 있습니다"
              stages={[
                "마크다운을 분석하고 있습니다...",
                "슬라이드 레이아웃을 디자인하고 있습니다...",
                "코드 블록에 구문 강조를 적용하고 있습니다...",
                "시각 요소를 배치하고 있습니다...",
                "16:9 비율에 맞게 최적화하고 있습니다...",
                "마무리 작업 중입니다...",
              ]}
            />
          )}

          {step === AppStep.PRESENTATION && (
            <PresentationView slides={htmlSlides} onExit={() => setStep(AppStep.RESULT)} onSave={handleSaveSlides} />
          )}
        </div>
      </main>

      {step !== AppStep.PRESENTATION && (
        <footer className="bg-white border-t border-stone-200 py-12">
          <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center text-stone-400 text-sm">
            <div className="flex items-center space-x-2 mb-4 md:mb-0">
               <span className="font-bold text-stone-600">강의자료 뚝딱</span>
               <span>&copy; {new Date().getFullYear()}</span>
            </div>
            <div className="flex space-x-6 font-medium">
              <a href="#" className="hover:text-stone-900 transition-colors">개인정보처리방침</a>
              <a href="#" className="hover:text-stone-900 transition-colors">이용약관</a>
              <a href="#" className="hover:text-stone-900 transition-colors">고객센터</a>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};

export default App;