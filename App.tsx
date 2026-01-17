
import React, { useState, useCallback } from 'react';
import { MatchReport } from './types';
import { parseLiveTagProXML } from './parser';
import MatchHeader from './components/MatchHeader';
import StatsSection from './components/StatsSection';
import PossessionCharts from './components/PossessionCharts';

const App: React.FC = () => {
  const [report, setReport] = useState<MatchReport | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setError(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const parsedReport = parseLiveTagProXML(content);
        setReport(parsedReport);
      } catch (err) {
        console.error("XML Parsing Error:", err);
        setError("Erro ao processar o arquivo XML. Certifique-se de que é um formato válido do Live Tag Pro.");
      } finally {
        setIsProcessing(false);
      }
    };
    reader.onerror = () => {
      setError("Erro ao ler o arquivo selecionado.");
      setIsProcessing(false);
    };
    reader.readAsText(file);
  };

  const updateHeader = useCallback((updates: Partial<MatchReport['header']>) => {
    setReport(prev => {
      if (!prev) return null;
      return {
        ...prev,
        header: { ...prev.header, ...updates }
      };
    });
  }, []);

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-10 space-y-12 pb-24">
      {/* Upload Portal */}
      <div className="no-print relative group">
        <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
        <div className="relative bg-white rounded-2xl p-10 md:p-16 text-center space-y-10 border border-slate-200 shadow-xl">
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 bg-slate-900 rounded-3xl flex items-center justify-center mb-6 relative shadow-lg">
              <i className="fa-solid fa-microchip text-blue-500 text-3xl"></i>
            </div>
            <h1 className="text-3xl md:text-5xl font-black oswald uppercase text-slate-900 tracking-tight">Performance Analytics Portal</h1>
            <p className="text-slate-500 mt-3 text-[12px] font-bold uppercase tracking-[0.3em]">DAO COIMBRA • PROFESSIONAL ENGINE</p>
          </div>

          <div className="flex flex-col items-center gap-5">
            <label className="cursor-pointer bg-slate-900 hover:bg-blue-600 text-white font-black oswald py-5 px-14 rounded-sm transition-all shadow-xl hover:scale-105 active:scale-95 flex items-center gap-4 uppercase tracking-[0.2em] text-[12px]">
              <i className="fa-solid fa-cloud-arrow-up text-lg"></i>
              IMPORTAR XML
              <input type="file" accept=".xml" className="hidden" onChange={handleFileUpload} />
            </label>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Suporte Live Tag Pro</span>
          </div>

          {isProcessing && <div className="text-blue-600 font-black text-[10px] uppercase tracking-widest animate-pulse">Processando métricas...</div>}
          {error && <div className="text-red-600 text-[10px] font-black uppercase bg-red-50 p-5 border border-red-100 max-w-md mx-auto">{error}</div>}
        </div>
      </div>

      {report && (
        <div className="space-y-10">
          {/* Main Container */}
          <div id="printable-report" className="bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <MatchHeader header={report.header} onUpdate={updateHeader} />
            
            <div className="p-8 md:p-16 space-y-20">
              <div className="space-y-20">
                <StatsSection title="Análise jogo completo" stats={report.total} />
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-12 items-start">
                  <StatsSection title="ANÁLISE 1º TEMPO" stats={report.p1} compact />
                  <StatsSection title="ANÁLISE 2º TEMPO" stats={report.p2} compact />
                </div>
              </div>
              
              <PossessionCharts stats={report.total} />

              {/* Footer */}
              <div className="pt-12 border-t border-slate-100 flex justify-between items-center bg-white">
                <div className="flex flex-col gap-1">
                  <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest">RELATÓRIO GERADO EM</span>
                  <span className="text-[11px] font-bold text-slate-500">{new Date().toLocaleDateString('pt-BR')}</span>
                </div>
                <div className="bg-[#020617] text-white px-6 py-3 relative">
                   <div className="absolute top-0 left-0 w-1 h-full bg-blue-600"></div>
                   <span className="text-[12px] font-black oswald uppercase tracking-[0.2em]">DAO Coimbra - MSc. Vitor Rezende</span>
                </div>
                <div className="text-right hidden md:block">
                  <span className="text-[9px] font-black text-blue-500 uppercase tracking-widest">CLASSIFIED ANALYTICS</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
