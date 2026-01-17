
import React, { useRef } from 'react';

interface MatchHeaderProps {
  header: {
    homeTeam: string;
    awayTeam: string;
    homeLogo?: string;
    awayLogo?: string;
    date: string;
    competition: string;
    score: string;
  };
  onUpdate: (updates: Partial<MatchHeaderProps['header']>) => void;
}

const MatchHeader: React.FC<MatchHeaderProps> = ({ header, onUpdate }) => {
  const homeLogoInput = useRef<HTMLInputElement>(null);
  const awayLogoInput = useRef<HTMLInputElement>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, side: 'home' | 'away') => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (side === 'home') onUpdate({ homeLogo: result });
        else onUpdate({ awayLogo: result });
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  return (
    <div className="relative overflow-hidden bg-[#020617] text-white">
      {/* Inputs */}
      <input type="file" ref={homeLogoInput} className="hidden" accept="image/*" onChange={(e) => handleImageUpload(e, 'home')} />
      <input type="file" ref={awayLogoInput} className="hidden" accept="image/*" onChange={(e) => handleImageUpload(e, 'away')} />

      {/* Simplified Background Pattern */}
      <div className="absolute inset-0 pointer-events-none opacity-5">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_top_left,_#0050FF,_transparent)]"></div>
        <div className="absolute bottom-0 right-0 w-full h-full bg-[radial-gradient(circle_at_bottom_right,_#0050FF,_transparent)]"></div>
      </div>

      <div className="relative z-10 border-b border-white/5 bg-black/20 px-6 py-2 flex justify-between items-center text-[10px] font-black uppercase tracking-[0.2em]">
        <div className="flex items-center gap-3">
          <span className="text-blue-500">LIVE TAG PRO</span>
          <input 
            value={header.competition} 
            onChange={(e) => onUpdate({ competition: e.target.value })}
            className="bg-transparent border-none focus:outline-none min-w-[180px] hover:bg-white/5 transition-colors rounded px-2"
          />
        </div>
        <span className="opacity-50">PERFORMANCE DOCUMENT</span>
      </div>

      <div className="relative z-10 px-8 py-10 md:py-16">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-10">
          
          {/* Home */}
          <div className="flex-1 flex flex-col items-center md:items-end gap-5 w-full">
             <div 
              onClick={() => homeLogoInput.current?.click()}
              className="group relative w-24 h-24 md:w-36 md:h-36 bg-white/5 border border-white/10 flex items-center justify-center cursor-pointer transition-all hover:bg-white/10"
            >
              {header.homeLogo ? (
                <img src={header.homeLogo} alt="L1" className="w-full h-full object-contain p-4" />
              ) : (
                <div className="flex flex-col items-center opacity-30"><i className="fa-solid fa-shield text-2xl mb-2"></i><span className="text-[9px] font-bold">ESCUDO</span></div>
              )}
            </div>
            <input 
              value={header.homeTeam} 
              onChange={(e) => onUpdate({ homeTeam: e.target.value })}
              className="bg-transparent text-center md:text-right text-2xl md:text-4xl font-black oswald uppercase tracking-tight focus:outline-none w-full"
            />
          </div>

          {/* Score HUD */}
          <div className="flex flex-col items-center shrink-0">
            <div className="relative bg-blue-950/40 border border-blue-500/30 px-10 py-4 shadow-[0_0_30px_rgba(0,80,255,0.1)]">
              <input 
                value={header.score} 
                onChange={(e) => onUpdate({ score: e.target.value })}
                className="bg-transparent text-center text-6xl md:text-8xl font-black oswald tracking-tighter w-40 focus:outline-none"
              />
            </div>
            <input 
              value={header.date}
              onChange={(e) => onUpdate({ date: e.target.value })}
              className="bg-transparent text-center text-[12px] font-bold text-slate-400 uppercase tracking-widest mt-4 focus:outline-none"
            />
          </div>

          {/* Away */}
          <div className="flex-1 flex flex-col items-center md:items-start gap-5 w-full">
            <div 
              onClick={() => awayLogoInput.current?.click()}
              className="group relative w-24 h-24 md:w-36 md:h-36 bg-white/5 border border-white/10 flex items-center justify-center cursor-pointer transition-all hover:bg-white/10"
            >
              {header.awayLogo ? (
                <img src={header.awayLogo} alt="L2" className="w-full h-full object-contain p-4" />
              ) : (
                <div className="flex flex-col items-center opacity-30"><i className="fa-solid fa-shield text-2xl mb-2"></i><span className="text-[9px] font-bold">ESCUDO</span></div>
              )}
            </div>
            <input 
              value={header.awayTeam} 
              onChange={(e) => onUpdate({ awayTeam: e.target.value })}
              className="bg-transparent text-center md:text-left text-2xl md:text-4xl font-black oswald uppercase tracking-tight focus:outline-none w-full"
            />
          </div>

        </div>
      </div>
    </div>
  );
};

export default MatchHeader;
