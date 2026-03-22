import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import { TrainType } from '../types';

// Use a reliable CDN for the worker to avoid local resolution issues in Vite
GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.3.136/pdf.worker.min.mjs`;

export const extractTextFromPdfFile = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask: any = getDocument({ data: arrayBuffer });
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
  console.log("DEBUG: RAW PDF TEXT STARTING (First 500 chars):", text.substring(0, 500));
  
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  console.log("DEBUG: TOTAL LINES DETECTED:", lines.length);
  if (lines.length === 0) return { trains: [] };

  // STEP 1: DETECT ALL TRAIN SECTIONS OR USE FULL TEXT
  // Improved header regex for more formats: "12345/Name", "12345 Name", "Train Name", "[12345] Name"
  const headerRegex = /^\s*(?:(?:#|T\.?No\.?|Service)?\s*(\d{4,6})[\s\-\/\\\|]+)?([A-Z][A-Za-z0-9\s\-\(\)\.,&]{3,})/i;
  
  const sections: { headerLine: string; lines: string[]; text: string }[] = [];
  let currentSectionLines: string[] = [];
  let currentHeader = '';

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    
    // Check if this line is likely a header
    // A header often has a number, OR is uppercase and short, OR starts with "TRAIN"
    const isExplicitHeader = /^(TRAIN|SERVICE|SCHEDULE|T\.?NO\.?|#)\s+/i.test(trimmed);
    const hasNumAndName = /^\s*\d{4,6}[\s\-\/\\\|]+[A-Z]/i.test(trimmed);
    const isLikelyHeader = (isExplicitHeader || hasNumAndName) && trimmed.length < 80;

    if (isLikelyHeader) {
      if (currentHeader && currentSectionLines.length > 0) {
        sections.push({ headerLine: currentHeader, lines: currentSectionLines, text: currentSectionLines.join('\n') });
      }
      currentHeader = trimmed;
      currentSectionLines = [];
    } else {
      currentSectionLines.push(line);
    }
  });

  if (currentHeader || currentSectionLines.length > 0) {
    sections.push({ headerLine: currentHeader || lines[0], lines: currentSectionLines, text: currentSectionLines.join('\n') });
  }

  const finalTrains: any[] = [];
  const minStopsToCount = 2; // Mandatory: Always generate output if >= 2 stops found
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
        name = section.headerLine.replace(number, '').trim() || 'Extracted Train';
      }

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
        if (i > currentStart && trimmedRow.match(headerRegex)) break;

        const tokens = trimmedRow.split(/\s+/).filter(Boolean);
        const timeMatches = trimmedRow.match(/(\d{1,2}:\d{2})/g) || [];
        if (timeMatches.length === 0) continue;

        let stationCode = 'UNK';
        let stationName = '';
        const timeIndices = tokens.map((t, idx) => /^\d{1,2}:\d{2}$/.test(t) ? idx : -1).filter(idx => idx !== -1);
        
        if (timeIndices.length > 0) {
          const codeToken = tokens.find(t => /^[A-Z0-9]{2,7}$/.test(t) && !t.includes(':'));
          if (codeToken) {
             stationCode = codeToken;
             const codeIdx = tokens.indexOf(codeToken);
             stationName = tokens.slice(codeIdx + 1, timeIndices[0]).join(' ') || stationCode;
          } else {
             const hasLeadingIndex = /^\d+$/.test(tokens[0]);
             stationCode = (hasLeadingIndex ? tokens[1] : tokens[0]).toUpperCase();
             const nameStart = hasLeadingIndex ? 2 : 1;
             stationName = tokens.slice(nameStart, timeIndices[0]).join(' ') || stationCode;
          }
          
          if (!/^[A-Z0-9]{2,7}$/.test(stationCode)) stationCode = 'UNK';

          intermediateStops.push({ 
            stationCode, 
            stationName: stationName.replace(/[^A-Za-z\s]/g, '').trim(),
            arrival: tokens[timeIndices[0]], 
            departure: timeIndices.length > 1 ? tokens[timeIndices[1]] : tokens[timeIndices[0]],
            day: trimmedRow.match(/Day\s*(\d+)/i)?.[1] || -1
          });
        }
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

  // LAST RESORT (STEP 4 & 6): If NO trains were found, scan the whole text for ANY stops
  if (finalTrains.length === 0) {
    console.log("DEBUG: LAST RESORT SCAN TRIGGERED");
    const allStops: any[] = [];
    lines.forEach(line => {
      const trimmed = line.trim();
      const timeMatches = trimmed.match(/(\d{1,2}:\d{2})/g) || [];
      if (timeMatches.length > 0) {
        const tokens = trimmed.split(/\s+/);
        const codeToken = tokens.find(t => /^[A-Z0-9]{2,7}$/.test(t) && !t.includes(':'));
        if (codeToken) {
          allStops.push({
            stationCode: codeToken,
            stationName: tokens.slice(tokens.indexOf(codeToken)+1, tokens.findIndex(t => t.includes(':'))).join(' '),
            arrival: timeMatches[0],
            departure: timeMatches.length > 1 ? timeMatches[1] : timeMatches[0],
            day: -1
          });
        }
      }
    });

    const finalResortStops = processIntermediateStops(allStops);
    if (finalResortStops.length >= minStopsToCount) {
      finalTrains.push(assembleTrain('T99999', 'Undetected Service', finalResortStops, text));
    }
  }

  return { trains: finalTrains };
};

function processIntermediateStops(stops: any[]): any[] {
  const finalStops: any[] = [];
  let currentDaySequence = 1;
  let lastTimeMinutes = -1;

  stops.forEach((p, idx) => {
    if (!p.stationCode || p.stationCode === 'UNK') return;
    
    const [h, m] = p.arrival.split(':').map(Number);
    const totalMinutes = h * 60 + m;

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

  return finalStops.filter((s, i, arr) => i === 0 || s.stationCode !== arr[i-1].stationCode);
}

function assembleTrain(number: string, name: string, stops: any[], context: string) {
  let finalType: TrainType = TrainType.EXPRESS;
  const searchStr = context.toUpperCase();
  if (searchStr.includes('RAJ')) finalType = TrainType.RAJDHANI;
  else if (searchStr.includes('SF') || searchStr.includes('SUPER')) finalType = TrainType.SUPERFAST;
  else if (searchStr.includes('PASS')) finalType = TrainType.PASSENGER;
  else if (searchStr.includes('VB') || searchStr.includes('VANDE')) finalType = TrainType.VANDE_BHARAT;

  return {
    number: number,
    name: name.trim() || `${number} Service`,
    type: finalType,
    daysOfService: [1], 
    stops: stops,
    sourceStation: stops[0].stationName, 
    destinationStation: stops[stops.length - 1].stationName
  };
}

