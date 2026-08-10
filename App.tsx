import React, { useState, useCallback } from 'react';
import { MatchReport } from './types';
import { parseLiveTagProXML } from './parser';
import { SAMPLE_LIVE_TAG_PRO_XML } from './sampleXml';
import MatchHeader from './components/MatchHeader';
import StatsSection from './components/StatsSection';
import PossessionCharts from './components/PossessionCharts';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

const App: React.FC = () => {
  const [report, setReport] = useState<MatchReport | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processXmlContent = (content: string) => {
    setIsProcessing(true);
    setError(null);
    try {
      const parsedReport = parseLiveTagProXML(content);
      setReport(parsedReport);
    } catch (err) {
      console.error("XML Parsing Error:", err);
      setError("Erro ao processar o arquivo XML. Certifique-se de que é um formato válido do Live Tag Pro.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setError(null);

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      processXmlContent(content);
    };
    reader.onerror = () => {
      setError("Erro ao ler o arquivo selecionado.");
      setIsProcessing(false);
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const handleLoadSample = () => {
    processXmlContent(SAMPLE_LIVE_TAG_PRO_XML);
  };

  const handleExportPDF = async () => {
    if (!report) return;
    
    setIsExporting(true);
    const element = document.getElementById('printable-report');
    if (!element) {
      setIsExporting(false);
      return;
    }

    try {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: 'a4'
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        width: 1200,
        onclone: (clonedDoc) => {
          const inputs = clonedDoc.querySelectorAll('input');
          inputs.forEach((input) => {
            const span = clonedDoc.createElement('span');
            span.textContent = input.value;
            span.className = input.className;
            span.style.display = 'inline-block';
            span.style.color = window.getComputedStyle(input).color;
            span.style.fontFamily = window.getComputedStyle(input).fontFamily;
            span.style.fontSize = window.getComputedStyle(input).fontSize;
            span.style.fontWeight = window.getComputedStyle(input).fontWeight;
            span.style.textAlign = window.getComputedStyle(input).textAlign;
            span.style.textTransform = window.getComputedStyle(input).textTransform;
            
            if (input.parentNode) {
              input.parentNode.replaceChild(span, input);
            }
          });

          const clonedReport = clonedDoc.getElementById('printable-report');
          if (clonedReport) {
            clonedReport.style.width = '1200px';
            clonedReport.style.margin = '0';
          }
        }
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const imgProps = pdf.getImageProperties(imgData);
      const canvasHeightInPdfUnits = (imgProps.height * pdfWidth) / imgProps.width;

      let heightLeft = canvasHeightInPdfUnits;
      let position = 0;

      pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, canvasHeightInPdfUnits);
      heightLeft -= pdfHeight;

      while (heightLeft > 0) {
        position = heightLeft - canvasHeightInPdfUnits;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, pdfWidth, canvasHeightInPdfUnits);
        heightLeft -= pdfHeight;
      }
      
      const fileName = `Relatorio_${report.header.homeTeam.replace(/\s+/g, '_')}_vs_${report.header.awayTeam.replace(/\s+/g, '_')}_${report.header.date.replace(/\//g, '-')}.pdf`;
      pdf.save(fileName);
    } catch (err) {
      console.error("PDF Export Error:", err);
      alert("Ocorreu um erro ao gerar o PDF. Verifique o console para mais detalhes.");
    } finally {
      setIsExporting(false);
    }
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
        <div className="relative bg-white rounded-2xl p-8 md:p-14 text-center space-y-8 border border-slate-200 shadow-xl">
          <div className="flex flex-col items-center">
            <div className="w-20 h-20 bg-slate-900 rounded-3xl flex items-center justify-center mb-5 relative shadow-lg">
              <i className="fa-solid fa-microchip text-blue-500 text-3xl"></i>
            </div>
            <h1 className="text-3xl md:text-5xl font-black oswald uppercase text-slate-900 tracking-tight">Performance Analytics Portal</h1>
            <p className="text-slate-500 mt-2 text-[12px] font-bold uppercase tracking-[0.3em]">DAO COIMBRA • PROFESSIONAL ENGINE</p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <label className="cursor-pointer bg-slate-900 hover:bg-blue-600 text-white font-black oswald py-4 px-10 rounded-sm transition-all shadow-xl hover:scale-105 active:scale-95 flex items-center gap-3 uppercase tracking-[0.2em] text-[12px]">
              <i className="fa-solid fa-cloud-arrow-up text-lg"></i>
              IMPORTAR XML LIVE TAG PRO
              <input type="file" accept=".xml" className="hidden" onChange={handleFileUpload} />
            </label>

            <button 
              onClick={handleLoadSample}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 font-black oswald py-4 px-8 rounded-sm transition-all hover:scale-105 active:scale-95 flex items-center gap-3 uppercase tracking-[0.15em] text-[12px]"
            >
              <i className="fa-solid fa-vial text-blue-600"></i>
              VER COM XML DE EXEMPLO
            </button>
          </div>

          <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest italic">
            Suporta os novos tags do Live Tag Pro (instâncias com _adv, rótulos de tempo e métricas sincronizadas)
          </p>

          {isProcessing && <div className="text-blue-600 font-black text-[11px] uppercase tracking-widest animate-pulse">Processando instâncias e tags do XML...</div>}
          {error && <div className="text-red-600 text-[11px] font-black uppercase bg-red-50 p-4 border border-red-100 max-w-md mx-auto rounded">{error}</div>}
        </div>
      </div>

      {report && (
        <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
          {/* Controls Bar */}
          <div className="no-print flex flex-col sm:flex-row justify-between items-center bg-slate-900 p-6 rounded-sm shadow-2xl border-l-4 border-blue-600 gap-4">
            <div className="flex flex-col text-center sm:text-left">
              <span className="text-blue-400 text-[10px] font-black uppercase tracking-widest">RELATÓRIO DE DESEMPENHO PROCESSADO</span>
              <span className="text-white oswald font-bold uppercase text-lg">{report.header.homeTeam} vs {report.header.awayTeam}</span>
            </div>
            <button 
              onClick={handleExportPDF}
              disabled={isExporting}
              className={`
                group flex items-center gap-4 bg-blue-600 text-white px-8 py-4 rounded-sm oswald font-black uppercase tracking-[0.2em] text-[12px] 
                transition-all hover:bg-blue-500 shadow-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed
              `}
            >
              {isExporting ? (
                <>
                  <i className="fa-solid fa-circle-notch animate-spin text-lg"></i>
                  GERANDO PDF...
                </>
              ) : (
                <>
                  <i className="fa-solid fa-file-pdf text-lg"></i>
                  EXPORTAR PDF
                </>
              )}
            </button>
          </div>

          {/* Main Container */}
          <div id="printable-report" className="bg-white shadow-2xl border border-slate-200 overflow-hidden mx-auto" style={{ minWidth: '1000px', width: '100%' }}>
            <MatchHeader header={report.header} onUpdate={updateHeader} />
            
            <div className="p-8 md:p-16 space-y-20">
              <div className="space-y-20">
                <StatsSection title="Análise Geral da Partida" stats={report.total} />
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-12 items-start">
                  <StatsSection title="Métricas 1º Tempo" stats={report.p1} compact />
                  <StatsSection title="Métricas 2º Tempo" stats={report.p2} compact />
                </div>
              </div>
              
              <PossessionCharts stats={report.total} awayTeamName={report.header.awayTeam} />

              {/* Footer */}
              <div className="pt-12 border-t border-slate-100 flex justify-between items-center bg-white">
                <div className="flex flex-col gap-1">
                  <span className="text-[9px] font-black text-slate-300 uppercase tracking-widest">DATA DE EMISSÃO</span>
                  <span className="text-[11px] font-bold text-slate-500">{new Date().toLocaleDateString('pt-BR')} às {new Date().toLocaleTimeString('pt-BR')}</span>
                </div>
                <div className="bg-[#020617] text-white px-8 py-4 relative">
                   <div className="absolute top-0 left-0 w-1.5 h-full bg-blue-600"></div>
                   <span className="text-[13px] font-black oswald uppercase tracking-[0.2em]">DAO Coimbra • MSC. Vitor Rezende</span>
                </div>
                <div className="text-right">
                  <span className="text-[9px] font-black text-blue-500 uppercase tracking-widest">DOC. OFICIAL DE ANÁLISE</span>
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
