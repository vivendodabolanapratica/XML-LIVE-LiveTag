import { TagEvent, Team, Period, MatchReport, PeriodStats, StatRow } from './types';

// Helper to remove accents, lowercase and strip non-alphanumeric characters for robust comparison
const norm = (str: string): string => {
  if (!str) return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");
};

// Helper to sanitize XML string before DOM parsing
const cleanXmlString = (xml: string): string => {
  if (!xml) return "";
  let cleaned = xml;
  
  // Remove UTF-8/UTF-16 BOM and null characters
  cleaned = cleaned.replace(/^\uFEFF/, '').replace(/\0/g, '');
  
  // Skip any junk before first '<'
  const firstAngle = cleaned.indexOf('<');
  if (firstAngle > 0) {
    cleaned = cleaned.substring(firstAngle);
  }
  
  // Remove non-printable control characters (except standard newlines/tabs)
  cleaned = cleaned.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');

  return cleaned;
};

interface RawInstance {
  id: string;
  code: string;
  start: number;
  end: number;
  labelText?: string;
  group?: string;
}

export const parseLiveTagProXML = (xmlString: string): MatchReport => {
  const sanitizedXml = cleanXmlString(xmlString);
  let rawInstances: RawInstance[] = [];

  // 1. Try DOMParser
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(sanitizedXml, "text/xml");
    const parserError = xmlDoc.getElementsByTagName("parsererror");

    if (parserError.length === 0) {
      const instances = xmlDoc.getElementsByTagName("instance");
      for (let i = 0; i < instances.length; i++) {
        const inst = instances[i];
        const id = inst.getElementsByTagName("ID")[0]?.textContent || i.toString();
        const code = inst.getElementsByTagName("code")[0]?.textContent || "";
        const start = parseFloat(inst.getElementsByTagName("start")[0]?.textContent || "0");
        const end = parseFloat(inst.getElementsByTagName("end")[0]?.textContent || "0");

        let labelText: string | undefined;
        let group: string | undefined;

        const labels = inst.getElementsByTagName("label");
        for (let j = 0; j < labels.length; j++) {
          const txt = labels[j].getElementsByTagName("text")[0]?.textContent;
          const grp = labels[j].getElementsByTagName("group")[0]?.textContent;
          if (txt) labelText = txt;
          if (grp) group = grp;
        }

        rawInstances.push({ id, code, start, end, labelText, group });
      }
    }
  } catch (e) {
    console.warn("DOMParser failed, falling back to regex parser:", e);
  }

  // 2. Fallback to Regex if DOMParser returned 0 instances
  if (rawInstances.length === 0) {
    const instanceRegex = /<instance>([\s\S]*?)<\/instance>/gi;
    let match;
    let idx = 0;
    while ((match = instanceRegex.exec(sanitizedXml)) !== null) {
      const block = match[1];
      const id = (block.match(/<ID>(.*?)<\/ID>/i)?.[1] || idx.toString()).trim();
      const start = parseFloat(block.match(/<start>(.*?)<\/start>/i)?.[1] || "0");
      const end = parseFloat(block.match(/<end>(.*?)<\/end>/i)?.[1] || "0");
      const code = (block.match(/<code>(.*?)<\/code>/i)?.[1] || "").trim();
      const labelText = (block.match(/<text>(.*?)<\/text>/i)?.[1] || "").trim();
      const group = (block.match(/<group>(.*?)<\/group>/i)?.[1] || "").trim();

      rawInstances.push({ id, code, start, end, labelText, group });
      idx++;
    }
  }

  // Find period boundaries from markers like `1º Tempo` / `1 Tempo` and `2º Tempo` / `2 Tempo`
  const p1Marker = rawInstances.find(inst => {
    const nCode = norm(inst.code);
    return nCode === '1tempo' || nCode === '1o_tempo' || nCode === '1o tempo' || nCode === '1tempo';
  });

  const p2Marker = rawInstances.find(inst => {
    const nCode = norm(inst.code);
    return nCode === '2tempo' || nCode === '2o_tempo' || nCode === '2o tempo' || nCode === '2tempo';
  });

  // Calculate threshold timestamp to separate 1st and 2nd half if labels are missing
  let p2StartBoundary = 999999;
  if (p2Marker) {
    p2StartBoundary = p2Marker.start;
  } else if (p1Marker) {
    p2StartBoundary = p1Marker.end + 1;
  }

  // Convert raw instances to TagEvents
  const events: TagEvent[] = rawInstances.map(inst => {
    const rawCode = inst.code || "";
    const nCode = norm(rawCode);
    const nLabel = norm(inst.labelText || "");
    const nGroup = norm(inst.group || "");

    // Determine period:
    let periodLabel = Period.P1;
    if (nLabel.includes("2tempo") || nLabel.includes("2o") || nLabel.includes("2_tempo") || nLabel.startsWith("2")) {
      periodLabel = Period.P2;
    } else if (nLabel.includes("1tempo") || nLabel.includes("1o") || nLabel.includes("1_tempo") || nLabel.startsWith("1")) {
      periodLabel = Period.P1;
    } else if (inst.start >= p2StartBoundary) {
      periodLabel = Period.P2;
    }

    // Determine team:
    let team = Team.COIMBRA;
    if (
      rawCode.toLowerCase().endsWith("_adv") ||
      rawCode.toLowerCase().includes("_adv") ||
      nCode.endsWith("adv") ||
      nCode.includes("adversario") ||
      nGroup.includes("adv")
    ) {
      team = Team.ADVERSARIO;
    }

    return {
      id: inst.id,
      code: inst.code,
      start: inst.start,
      end: inst.end,
      team,
      periodLabel
    };
  });

  const countEvents = (periodEvents: TagEvent[], indicatorType: string, teamFilter: Team) => {
    return periodEvents.filter(e => {
      const rawCode = e.code || "";
      const nCode = norm(rawCode);
      const isOpponentEvent =
        e.team === Team.ADVERSARIO ||
        rawCode.toLowerCase().endsWith("_adv") ||
        rawCode.toLowerCase().includes("_adv") ||
        nCode.endsWith("adv") ||
        nCode.includes("adversario");

      if (teamFilter === Team.ADVERSARIO && !isOpponentEvent) return false;
      if (teamFilter === Team.COIMBRA && isOpponentEvent) return false;

      switch (indicatorType) {
        case 'Gol':
          return nCode === 'gol' || nCode === 'goladv';
        
        case 'Finalização':
          // Check for direct shot events
          return (
            nCode === 'finalizacao' ||
            nCode === 'finalizacaoadv' ||
            (nCode.startsWith('finaliza') && !nCode.includes('nogol') && !nCode.includes('fora') && !nCode.includes('bloquead'))
          );

        case 'Finalização no Gol':
          return nCode.includes('finaliz') && nCode.includes('nogol');

        case 'Finalização Fora/Bloq.':
          return nCode.includes('finaliz') && (nCode.includes('fora') || nCode.includes('bloquead'));

        case 'Cruzamento':
          return nCode.includes('cruzamento');

        case 'Impedimento':
          return nCode.includes('impedimento');

        case 'Falta Cometida':
          return nCode.includes('falta');

        case 'Escanteio':
          return nCode.includes('escanteio');

        case 'Tiro de Meta':
          return nCode.includes('tirodemeta') || (nCode.includes('tiro') && nCode.includes('meta'));

        case 'Cartão Amarelo':
          return nCode.includes('amarel');

        case 'Cartão Vermelho':
          return nCode.includes('vermelh');

        default:
          return false;
      }
    }).length;
  };

  const calculateStatsForPeriod = (periodName: Period): PeriodStats => {
    const periodEvents = events.filter(e => e.periodLabel === periodName);

    // If 'Finalização' events were not directly logged, sum on-target + off-target
    let homeTotalShots = countEvents(periodEvents, 'Finalização', Team.COIMBRA);
    let awayTotalShots = countEvents(periodEvents, 'Finalização', Team.ADVERSARIO);

    const homeOnTarget = countEvents(periodEvents, 'Finalização no Gol', Team.COIMBRA);
    const awayOnTarget = countEvents(periodEvents, 'Finalização no Gol', Team.ADVERSARIO);

    const homeOffTarget = countEvents(periodEvents, 'Finalização Fora/Bloq.', Team.COIMBRA);
    const awayOffTarget = countEvents(periodEvents, 'Finalização Fora/Bloq.', Team.ADVERSARIO);

    if (homeTotalShots === 0 && (homeOnTarget > 0 || homeOffTarget > 0)) {
      homeTotalShots = homeOnTarget + homeOffTarget;
    }
    if (awayTotalShots === 0 && (awayOnTarget > 0 || awayOffTarget > 0)) {
      awayTotalShots = awayOnTarget + awayOffTarget;
    }

    const indicators: StatRow[] = [
      { label: 'Gol', coimbra: countEvents(periodEvents, 'Gol', Team.COIMBRA), adversario: countEvents(periodEvents, 'Gol', Team.ADVERSARIO) },
      { label: 'Finalização', coimbra: homeTotalShots, adversario: awayTotalShots },
      { label: 'Finalização no Gol', coimbra: homeOnTarget, adversario: awayOnTarget },
      { label: 'Finalização Fora/Bloq.', coimbra: homeOffTarget, adversario: awayOffTarget },
      { label: 'Cruzamento', coimbra: countEvents(periodEvents, 'Cruzamento', Team.COIMBRA), adversario: countEvents(periodEvents, 'Cruzamento', Team.ADVERSARIO) },
      { label: 'Impedimento', coimbra: countEvents(periodEvents, 'Impedimento', Team.COIMBRA), adversario: countEvents(periodEvents, 'Impedimento', Team.ADVERSARIO) },
      { label: 'Falta Cometida', coimbra: countEvents(periodEvents, 'Falta Cometida', Team.COIMBRA), adversario: countEvents(periodEvents, 'Falta Cometida', Team.ADVERSARIO) },
      { label: 'Escanteio', coimbra: countEvents(periodEvents, 'Escanteio', Team.COIMBRA), adversario: countEvents(periodEvents, 'Escanteio', Team.ADVERSARIO) },
      { label: 'Tiro de Meta', coimbra: countEvents(periodEvents, 'Tiro de Meta', Team.COIMBRA), adversario: countEvents(periodEvents, 'Tiro de Meta', Team.ADVERSARIO) },
      { label: 'Cartão Amarelo', coimbra: countEvents(periodEvents, 'Cartão Amarelo', Team.COIMBRA), adversario: countEvents(periodEvents, 'Cartão Amarelo', Team.ADVERSARIO) },
      { label: 'Cartão Vermelho', coimbra: countEvents(periodEvents, 'Cartão Vermelho', Team.COIMBRA), adversario: countEvents(periodEvents, 'Cartão Vermelho', Team.ADVERSARIO) },
    ];

    // Check for explicit possession tags
    const possessionEvents = periodEvents.filter(e => norm(e.code).includes("posse"));

    let coimbraPoss = possessionEvents
      .filter(e => norm(e.code).includes("coimbra"))
      .reduce((acc, curr) => acc + Math.max(0, curr.end - curr.start), 0);

    let adversarioPoss = possessionEvents
      .filter(e => !norm(e.code).includes("coimbra"))
      .reduce((acc, curr) => acc + Math.max(0, curr.end - curr.start), 0);

    let explicitOutTime = periodEvents
      .filter(e => {
        const c = norm(e.code);
        return c.includes("bolaforadejogo") || c.includes("bolafora") || (c.includes("fora") && c.includes("jogo"));
      })
      .reduce((acc, curr) => acc + Math.max(0, curr.end - curr.start), 0);

    let explicitEffectiveTime = periodEvents
      .filter(e => {
        const c = norm(e.code);
        return c.includes("bolaemjogo");
      })
      .reduce((acc, curr) => acc + Math.max(0, curr.end - curr.start), 0);

    // Calculate period total duration
    let totalTime = 0;
    if (periodName === Period.P1 && p1Marker) {
      totalTime = p1Marker.end - p1Marker.start;
    } else if (periodName === Period.P2 && p2Marker) {
      totalTime = p2Marker.end - p2Marker.start;
    }

    if (totalTime <= 0) {
      const timestamps = periodEvents.map(e => [e.start, e.end]).flat().filter(t => t > 0);
      if (timestamps.length > 0) {
        totalTime = Math.max(...timestamps) - Math.min(...timestamps);
      }
    }

    let effectiveTime = 0;
    if (coimbraPoss > 0 || adversarioPoss > 0) {
      effectiveTime = coimbraPoss + adversarioPoss;
    } else if (explicitEffectiveTime > 0) {
      effectiveTime = explicitEffectiveTime;
    }

    let outTime = explicitOutTime;

    // Smart fallback or correction for possession and out of play time if tags are missing
    if (coimbraPoss === 0 && adversarioPoss === 0 && effectiveTime === 0) {
      const totalCoimbraActions = indicators.reduce((acc, ind) => acc + ind.coimbra, 0);
      const totalAwayActions = indicators.reduce((acc, ind) => acc + ind.adversario, 0);
      const sumActions = totalCoimbraActions + totalAwayActions;

      const coimbraRatio = sumActions > 0 ? totalCoimbraActions / sumActions : 0.5;

      if (outTime > 0 && totalTime > outTime) {
        effectiveTime = Math.max(0, totalTime - outTime);
      } else {
        if (totalTime <= 0) totalTime = 2700;
        effectiveTime = Math.round(totalTime * 0.65); // ~65% effective game time
        outTime = totalTime - effectiveTime;
      }
      coimbraPoss = Math.round(effectiveTime * coimbraRatio);
      adversarioPoss = effectiveTime - coimbraPoss;
    } else {
      // Possession tags or effective time tags are present
      if (outTime === 0 && totalTime > effectiveTime) {
        outTime = Math.max(0, totalTime - effectiveTime);
      }
    }

    if (totalTime < effectiveTime + outTime) {
      totalTime = effectiveTime + outTime;
    }

    return {
      period: periodName,
      indicators,
      possession: {
        coimbraSeconds: coimbraPoss,
        adversarioSeconds: adversarioPoss,
        effectiveSeconds: effectiveTime,
        outSeconds: outTime,
        totalSeconds: totalTime
      }
    };
  };

  const p1Stats = calculateStatsForPeriod(Period.P1);
  const p2Stats = calculateStatsForPeriod(Period.P2);

  const totalIndicators: StatRow[] = p1Stats.indicators.map((p1Ind, idx) => {
    const p2Ind = p2Stats.indicators[idx];
    return {
      label: p1Ind.label,
      coimbra: p1Ind.coimbra + p2Ind.coimbra,
      adversario: p1Ind.adversario + p2Ind.adversario
    };
  });

  const totalStats: PeriodStats = {
    period: Period.TOTAL,
    indicators: totalIndicators,
    possession: {
      coimbraSeconds: p1Stats.possession.coimbraSeconds + p2Stats.possession.coimbraSeconds,
      adversarioSeconds: p1Stats.possession.adversarioSeconds + p2Stats.possession.adversarioSeconds,
      effectiveSeconds: p1Stats.possession.effectiveSeconds + p2Stats.possession.effectiveSeconds,
      outSeconds: p1Stats.possession.outSeconds + p2Stats.possession.outSeconds,
      totalSeconds: p1Stats.possession.totalSeconds + p2Stats.possession.totalSeconds
    }
  };

  const coimbraGoals = totalStats.indicators.find(i => i.label === 'Gol')?.coimbra || 0;
  const adversarioGoals = totalStats.indicators.find(i => i.label === 'Gol')?.adversario || 0;

  // Attempt to extract away team name if present in possession codes (e.g., "Posse Flamengo")
  let awayTeamName = "Adversário";
  const possCodes = rawInstances.map(i => i.code).filter(c => norm(c).startsWith("posse"));
  for (const pc of possCodes) {
    const cleanPc = pc.replace(/^posse\s+/i, '').trim();
    if (cleanPc && norm(cleanPc) !== "coimbra" && norm(cleanPc) !== "adversario" && norm(cleanPc) !== "adv") {
      awayTeamName = cleanPc;
      break;
    }
  }

  return {
    header: {
      homeTeam: Team.COIMBRA,
      awayTeam: awayTeamName,
      date: new Date().toLocaleDateString('pt-BR'),
      competition: "CAMPEONATO NACIONAL",
      score: `${coimbraGoals} - ${adversarioGoals}`
    },
    p1: p1Stats,
    p2: p2Stats,
    total: totalStats
  };
};
