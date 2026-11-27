/// <reference types="vite/client" />
import * as pdfjsLib from 'pdfjs-dist/build/pdf';
import pdfWorker from 'pdfjs-dist/build/pdf.worker?url';
import { TrainType } from '../types';

// Set worker source locally from build to avoid cross-origin/version mismatches (Step 1 & 2)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

// Robust header detection for IR timetables
// Matches "12623 CHENNAI - TVC" or "PGTGOC001 PGT-GOC GOODS" etc.
const headerRegex = /(?:TRAIN\s*NO\.?|T\.?NO\.?|#)?\s*([A-Z0-9]{3,10})[\s\-\/\\\|]+([^0-9\n]{3,})/i;

export const extractTextFromPdfFile = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  // Use .promise to get the actual Document proxy (Step 3)
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const doc = await loadingTask.promise;
  const maxPages = doc.numPages;
  let fullText = '';
  for (let i = 1; i <= maxPages; i++) {
    const page: any = await doc.getPage(i);
    const content = await page.getTextContent();
    
    // Group and sort by Y coordinate
    // transform: [a, b, c, d, tx, ty] -> ty is transform[5]
    const items = content.items as any[];
    items.sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4]);
    
    let pageText = '';
    let lastY = -1;
    for (const item of items) {
      if (lastY !== -1 && Math.abs(item.transform[5] - lastY) > 5) {
        pageText += '\n';
      }
      pageText += (item.str || '') + ' ';
      lastY = item.transform[5];
    }
    
    fullText += pageText + '\n';
  }
  console.log("EXTRACTED PDF TEXT LENGTH:", fullText.length);
  return fullText;
};

export const parseTimetableText = (text: string) => {
  // STEP 6: DEBUG LOGGING
  console.log("DEBUG: RAW PDF TEXT STARTING (First 1000 chars):", text.substring(0, 1000));
  
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  console.log("DEBUG: TOTAL LINES DETECTED:", lines.length);
  if (lines.length === 0) return { trains: [] };

  // STEP 1: DETECT ALL TRAIN SECTIONS OR USE FULL TEXT
  const getTNum = (s: string) => {
    // Priority: Alphanumeric strings at the start OR digits in boundaries
    const startMatch = s.match(/^\s*([A-Z0-9]{3,10})\s+/i);
    if (startMatch) return startMatch[1];
    const boundaryMatch = s.match(/\b(\d{4,6})\b/);
    return boundaryMatch ? boundaryMatch[1] : null;
  };

  const sections: { headerLine: string; lines: string[]; text: string }[] = [];
  let currentSectionLines: string[] = [];
  let currentHeader = '';

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    
    const timeMatchesInLine: string[] = trimmed.match(/(\d{1,2}:\d{2})/g) || [];
    const isExplicitHeader = /^(TRAIN|SERVICE|SCHEDULE|T\.?NO\.?|SR\s*NO)\s+/i.test(trimmed) || /^#\s*[A-Z0-9]+/.test(trimmed);
    const hasNumAndName = /^\s*[A-Z0-9]{3,10}[\s\-\/\\\|]+[A-Z]/.test(trimmed);
    const isLikelyHeader = (isExplicitHeader || hasNumAndName) && trimmed.length < 90 && timeMatchesInLine.length === 0 && !trimmed.includes('Station Name');

    if (isLikelyHeader) {
      const newNum = getTNum(trimmed);
      const currentNum = getTNum(currentHeader);
      
      // Only start a new section if it's a DIFFERENT train number
      // If we don't have a number for either, we assume it's a new section if it's a header
      const isNewTrain = !currentHeader || (newNum && newNum !== currentNum);

      if (isNewTrain) {
        if (currentHeader && currentSectionLines.length > 0) {
          sections.push({ headerLine: currentHeader, lines: currentSectionLines, text: currentSectionLines.join('\n') });
        }
        currentHeader = trimmed;
        currentSectionLines = [];
      } else {
        // Continuation of the same train (e.g. repeated header on new page)
        currentSectionLines.push(line);
      }
    } else {
      currentSectionLines.push(line);
    }
  });

  if (currentHeader || currentSectionLines.length > 0) {
    sections.push({ headerLine: currentHeader || lines[0], lines: currentSectionLines, text: currentSectionLines.join('\n') });
  }

  const finalTrains: any[] = [];
  const minStopsToCount = 1; // Keep inclusive for preview, filter later in UI (Step 7)
  console.log("DEBUG: SPLIT SECTIONS COUNT:", sections.length);

  // Fallback: If no headers matched, treat whole thing as one section
  if (sections.length === 0 || sections.every(s => !s.headerLine)) {
    console.log("DEBUG: NO HEADERS FOUND, USING FALLBACK (FULL TEXT AS SINGLE SECTION)");
    sections.length = 0;
    sections.push({ headerLine: lines[0] || 'Unknown Header', lines, text: lines.join('\n') });
  }

  // STEP 2: PARSE EACH SECTION
  sections.forEach((section, idx) => {
    try {
      const sLines = section.lines;
      let number = '';
      let name = '';
      const match = section.headerLine.match(headerRegex);

      if (match) {
        number = match[1]?.trim() || '';
        name = match[2]?.trim() || section.headerLine;
      } else {
        const numMatch = section.headerLine.match(/\b(\d{5})\b/);
        number = numMatch ? numMatch[1] : '';
        name = section.headerLine.replace(number, '').trim() || 'Imported Train';
      }
      
      // Secondary cleanup for cleaned names (removes number/slash noise)
      name = name.replace(/^[\d\s\-\/\\\|]+/, '').trim() || 'Imported Train';

      if (!number) number = 'T' + Math.floor(10000 + Math.random() * 90000);

      console.log(`DEBUG: SECTION ${idx} PARSING ATTEMPT:`, { number, name, lineCount: sLines.length });

      if (!name || name === 'Unknown') {
        console.log(`DEBUG: SECTION ${idx} FAILED (NO NAME)`);
        return;
      }

      // STEP 3: FLEXIBLE ROW PARSING
      // Locate the start of the timetable. Look for time patterns or "Station" keywords.
      const tableStartIdx = sLines.findIndex(l => /\b(Code|STN|Stn|Station|Arr|Dep)\b/i.test(l) || /\d{1,2}:\d{2}/.test(l));
      const currentStart = tableStartIdx >= 0 ? tableStartIdx : 0;
      const intermediateStops: any[] = [];
      
      for (let i = currentStart; i < sLines.length; i++) {
        const row = sLines[i];
        const trimmedRow = row.trim();
        if (/https?:\/\/|www\.|indiarailinfo|202\d|Generated|Page\s+\d/i.test(row)) continue;
        if (i > currentStart) {
          const isAnotherHeader = /^(TRAIN|SERVICE|SCHEDULE|T\.?NO\.?|SR\s*NO)\s+/i.test(trimmedRow) || /^\d{4,6}[\s\-\/\\\|]+[A-Z]/.test(trimmedRow);
          if (isAnotherHeader) {
             const nNum = getTNum(trimmedRow);
             // ONLY break if we found a header for a DIFFERENT train number
             if (nNum && nNum !== number) break;
             // If no number found but it's clearly a high-level header, maybe skip it but keep parsing
             continue;
          }
        }

        const tokens = trimmedRow.split(/\s+/).filter(Boolean);
        const timeMatches: string[] = trimmedRow.match(/(\d{1,2}:\d{2})/g) || [];
        if (timeMatches.length === 0) continue;

        let stationCode = 'STN';
        let stationName = '';
        
        // Flexible time indices search (matches HH:MM, HH.MM, or H:MM)
        const timeIndices = tokens.map((t, idx) => /^(\d{1,2})[:.](\d{2})$/.test(t) || /^\d{4}$/.test(t) ? idx : -1).filter(idx => idx !== -1);
        
        if (timeIndices.length > 0) {
          // Robust code detection: looks for 2-5 letter uppercase string, potentially in parentheses
          const codeTokenIdx = tokens.findIndex(t => {
            const clean = t.replace(/[()]/g, '');
            return /^[A-Z0-9]{3,6}$/.test(clean) && !clean.includes(':') && !clean.includes('.');
          });

          if (codeTokenIdx !== -1) {
             // Heuristic: If we have multiple potential codes, prefer the one in parentheses or the one furthest to the right before times
             const parenthesisIdx = tokens.findIndex(t => /^\([A-Z0-9]{2,5}\)$/.test(t));
             const finalCodeIdx = parenthesisIdx !== -1 ? parenthesisIdx : codeTokenIdx;
             
             stationCode = tokens[finalCodeIdx].replace(/[()]/g, '');
             
             // Robust Name detection: 
             // 1. If code was in parentheses, the name is likely everything before it.
             // 2. Otherwise, use the previous logic.
             if (finalCodeIdx < timeIndices[0]) {
                const potentialName = tokens.slice(0, finalCodeIdx).filter(t => !/^\d+$/.test(t)).join(' ');
                if (potentialName.length > 2) {
                   stationName = potentialName;
                } else {
                   stationName = tokens.slice(finalCodeIdx + 1, timeIndices[0]).join(' ');
                }
             } else {
                stationName = tokens.slice(0, finalCodeIdx).filter(t => !/^\d+$/.test(t)).join(' ');
             }
          } else {
             const hasLeadingIndex = /^\d+$/.test(tokens[0]);
             stationCode = hasLeadingIndex ? (tokens[1] || 'STN') : tokens[0];
             const nameStart = hasLeadingIndex ? 2 : 1;
             stationName = tokens.slice(nameStart, timeIndices[0]).join(' ') || stationCode;
          }
          
          // KM EXTRACTION: Look for numeric tokens after the times/name
          let km = -1;
          const numericTokens = tokens.filter((tok, idx) => /^\d{1,5}$/.test(tok) && !timeMatches.includes(tok) && (idx > 0 || tokens.length > 5));
          if (numericTokens.length >= 1) {
             // Heuristic: The largest number is often KM
             const potKms = numericTokens.map(t => parseInt(t)).filter(n => n > 0 && n < 5000);
             if (potKms.length > 0) km = Math.max(...potKms);
          }

          const arrivalRaw = tokens[timeIndices[0]].replace('.', ':');
          const departureRaw = timeIndices.length > 1 ? tokens[timeIndices[1]].replace('.', ':') : arrivalRaw;

          intermediateStops.push({ 
            stationCode: stationCode.toUpperCase().replace(/[^A-Z0-9]/g, ''), 
            stationName: stationName.replace(/[^A-Za-z0-9\s()]/g, '').trim() || stationCode,
            arrival: arrivalRaw, 
            departure: departureRaw,
            day: parseInt(trimmedRow.match(/Day\s*(\d+)/i)?.[1] || '-1'),
            km: km >= 0 ? km : undefined,
            rawLine: trimmedRow,
            timeCount: timeIndices.length
          });
        }
      }

      // POST-PROCESS: Mark first and last stops correctly if they only had one time
      if (intermediateStops.length >= 2) {
        const first = intermediateStops[0];
        const last = intermediateStops[intermediateStops.length - 1];
        if (first.timeCount === 1) first.arrival = '--';
        if (last.timeCount === 1) last.departure = '--';
      }

      console.log(`DEBUG: SECTION ${idx} INTERMEDIATE STOPS COUNT:`, intermediateStops.length);

      const dedupedStops = processIntermediateStops(intermediateStops);
      if (dedupedStops.length >= minStopsToCount) {
        finalTrains.push(assembleTrain(number, name, dedupedStops, section.text));
      }
    } catch (err) {
      console.error(`Error parsing section ${idx}:`, err);
    }
  });

  // STEP 4: MERGE TRAIN FRAGMENTS (Handle multi-page/multi-section captures of same train)
  const mergedTrains: any[] = [];
  const trainMap = new Map<string, any>();
  
  finalTrains.forEach(t => {
    // If it's a generated ID (starts with T and random), don't merge blindly
    if (!t.number || t.number.startsWith('T0') || t.number.length < 3) {
       mergedTrains.push(t);
       return;
    }
    
    if (trainMap.has(t.number)) {
      const existing = trainMap.get(t.number);
      // Combine stops
      const combinedStops = [...existing.stops, ...t.stops];
      // Dedup exactly identical stops at boundary
      const uniqueStops = combinedStops.filter((s, i, arr) => 
        i === 0 || s.stationCode !== arr[i-1].stationCode || s.arrival !== arr[i-1].arrival
      );
      
      // Update day sequence and index for merged stops to ensure consistency
      let currentDay = uniqueStops[0].day || 1;
      let lastMin = -1;
      uniqueStops.forEach((s, idx) => {
        s.index = idx + 1; // RE-INDEX
        if (idx > 0) {
          const [h, m] = s.arrival.split(':').map(Number);
          const currentMin = (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
          if (lastMin !== -1 && currentMin < lastMin - 60) { // Tolerate small time regressions for station stops
             currentDay++;
          }
          lastMin = currentMin;
        }
        s.day = currentDay;
      });

      existing.stops = uniqueStops;
      existing.destinationStation = uniqueStops[uniqueStops.length - 1]?.stationName || existing.destinationStation;
      console.log(`✓ Merged fragment for train ${t.number}, new total stops: ${uniqueStops.length}`);
    } else {
      trainMap.set(t.number, t);
      mergedTrains.push(t);
    }
  });

  // LAST RESORT (STEP 2 & 3): Always generate output if any HH:MM times exist
  if (mergedTrains.length === 0) {
    const allStops: any[] = [];
    lines.forEach(line => {
      const trimmed = line.trim();
      const timeMatches = trimmed.match(/(\d{1,2}:\d{2})/g) || [];
      if (timeMatches.length > 0) {
        const tokens = trimmed.split(/\s+/);
        // KM EXTRACTION
        let km = -1;
        const numericTokens = tokens.filter(tok => /^\d{1,5}$/.test(tok));
        if (numericTokens.length >= 2) {
           const potKm = parseInt(numericTokens[numericTokens.length - 1]);
           if (potKm > 0) km = potKm;
        }

        const codeToken = tokens.find(t => /^[A-Z0-9]{2,7}$/.test(t) && !t.includes(':'));
        allStops.push({
          stationCode: codeToken || 'STN',
          stationName: tokens.slice(0, tokens.findIndex(t => t.includes(':'))).join(' ') || 'Station',
          arrival: timeMatches[0],
          departure: timeMatches.length > 1 ? timeMatches[1] : timeMatches[0],
          day: parseInt(trimmed.match(/Day\s*(\d+)/i)?.[1] || '-1'),
          km: km >= 0 ? km : undefined
        });
      }
    });

    const finalResortStops = processIntermediateStops(allStops);
    if (finalResortStops.length >= 1) {
      mergedTrains.push(assembleTrain('', 'Imported Train', finalResortStops, text));
    }
  }

  // STEP 6: DEBUG LOGGING
  console.log("DEBUG: FINAL PARSED TRAINS:", mergedTrains);
  return { trains: mergedTrains };
};

function processIntermediateStops(stops: any[]): any[] {
  const finalStops: any[] = [];
  let currentDaySequence = 1;
  let lastTimeMinutes = -1;

  stops.forEach((p, idx) => {
    if (!p.arrival) return;
    const [h, m] = p.arrival.split(':').map(Number);
    const totalMinutes = (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);

    if (p.day && p.day !== -1) {
      currentDaySequence = parseInt(p.day.toString(), 10);
    } else if (lastTimeMinutes !== -1 && totalMinutes < lastTimeMinutes) {
      currentDaySequence++;
    }
    
    finalStops.push({
      ...p,
      index: idx + 1,
      day: currentDaySequence,
      time: p.arrival
    });
    lastTimeMinutes = totalMinutes;
  });

  return finalStops.filter((s, i, arr) => i === 0 || s.stationCode !== arr[i-1].stationCode || s.time !== arr[i-1].time);
}

function assembleTrain(number: string, name: string, stops: any[], context: string) {
  let finalType: TrainType = TrainType.EXPRESS;
  const searchStr = context.toUpperCase();
  
  // Category DETECTION (Step 1 & 2)
  if (searchStr.includes('RAJDHANI')) finalType = TrainType.RAJDHANI;
  else if (searchStr.includes('VANDE BHARAT') || searchStr.includes('VB')) finalType = TrainType.VANDE_BHARAT;
  else if (searchStr.includes('JAN SHATABDI')) finalType = TrainType.JAN_SHATABDI;
  else if (searchStr.includes('SHATABDI')) finalType = TrainType.SHATABDI;
  else if (searchStr.includes('DURONTO')) finalType = TrainType.DURONTO;
  else if (searchStr.includes('HUMSAFAR')) finalType = TrainType.HUMSAFAR;
  else if (searchStr.includes('SAMPARK KRANTI')) finalType = TrainType.SAMPARK_KRANTI;
  else if (searchStr.includes('GARIB RATH')) finalType = TrainType.GARIB_RATH;
  else if (searchStr.includes('TEJAS')) finalType = TrainType.TEJAS;
  else if (searchStr.includes('GATIMAAN')) finalType = TrainType.GATIMAAN;
  else if (searchStr.includes('UDAY')) finalType = TrainType.UDAY;
  else if (searchStr.includes('ANTYODAYA')) finalType = TrainType.ANTYODAYA;
  else if (searchStr.includes('SUPERFAST') || searchStr.includes('SF')) finalType = TrainType.SUPERFAST;
  else if (searchStr.includes('MEMU') || searchStr.includes('DEMU')) finalType = TrainType.MEMU_DEMU;
  else if (searchStr.includes('PASSENGER')) finalType = TrainType.PASSENGER;
  else if (searchStr.includes('SUBURBAN')) finalType = TrainType.SUBURBAN;
  else if (searchStr.includes('MIXED')) finalType = TrainType.MIXED;
  else if (searchStr.includes('INTERCITY')) finalType = TrainType.INTERCITY;
  else if (searchStr.includes('GOODS') || searchStr.includes('FREIGHT')) finalType = TrainType.FREIGHT;

  // FREQUENCY DETECTION (Step 4: Days of Service) - Robust logic
  let days: number[] = [0, 1, 2, 3, 4, 5, 6];
  const allContext = context + ' ' + (stops[0]?.rawLine || '') + ' ' + (stops[stops.length-1]?.rawLine || '');
  const freqLine = allContext.split('\n').find(l => /(?:Runs\s*[oO]n|Frequency|Runs|Days|Schd|Freq)/i.test(l)) || context;
  
  const s = freqLine.toUpperCase().trim();
  const allDays = [0, 1, 2, 3, 4, 5, 6];
  const dayMap: Record<string, number> = {
    'MON': 1, 'TUE': 2, 'WED': 3, 'THU': 4, 'FRI': 5, 'SAT': 6, 'SUN': 0,
    'MONDAY': 1, 'TUESDAY': 2, 'WEDNESDAY': 3, 'THURSDAY': 4, 'FRIDAY': 5, 'SATURDAY': 6, 'SUNDAY': 0
  };

  if (s.includes('DAILY') && !s.includes('EXCEPT')) {
    days = allDays;
  } else {
    let detected: number[] = [];
    
    // Case A: IR Mask (M T W T F S S)
    const maskMatch = s.match(/[MTWFS][\s.]+[MTWFS][\s.]+[MTWFS][\s.]+[MTWFS][\s.]+[MTWFS][\s.]+[MTWFS][\s.]+[MTWFS]/);
    if (maskMatch) {
        const mask = maskMatch[0].replace(/\s+/g, '');
        const daysArr = [1, 2, 3, 4, 5, 6, 0]; // M-T-W-T-F-S-S
        for(let i=0; i<7; i++) if (mask[i] !== '.') detected.push(daysArr[i]);
    } else {
        Object.entries(dayMap).forEach(([name, val]) => {
          if (s.includes(name) && !detected.includes(val)) detected.push(val);
        });
    }

    if (s.includes('EXCEPT')) {
      const excluded: number[] = [];
      const parts = s.split('EXCEPT');
      if (parts[1]) {
        Object.entries(dayMap).forEach(([name, val]) => {
          if (parts[1].includes(name)) excluded.push(val);
        });
        if (excluded.length > 0) detected = allDays.filter(d => !excluded.includes(d));
      }
    }

    if (detected.length > 0) days = Array.from(new Set(detected)).sort();
  }

  const finalNumber = number || 'T' + Math.floor(10000 + Math.random() * 90000);
  const finalName = name.replace(/^[\s\-\/\\\|]+/, '').trim() || 'Imported Train';

  return {
    number: finalNumber,
    name: finalName,
    type: finalType,
    daysOfService: days, 
    stops: stops,
    sourceStation: stops[0]?.stationName || 'Source', 
    destinationStation: stops[stops.length - 1]?.stationName || 'Destination'
  };
}

