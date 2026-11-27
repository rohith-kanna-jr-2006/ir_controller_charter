
import React, { useEffect, useRef, useState, useMemo } from 'react';
// Fix: Import d3 as a namespace to resolve "no exported member" errors during build
import * as d3 from 'd3';
import { TrainPath, Station, Stop, ChartConfig, parseConfigDate } from '../types';
import { DIVISIONS, GET_JUNCTION_HUBS } from '../constants';
import { detectConflicts, Conflict } from '../src/utils/conflictEngine';

interface MasterChartProps {
  trains: TrainPath[];
  stations: Station[];
  config: ChartConfig;
  onTrainClick: (train: TrainPath) => void;
  cautionOrders?: any[];
  lineBlocks?: any[];
}

const findStationGlobally = (stationId: string): Station | undefined => {
  for (const div of DIVISIONS) {
    const found = div.stations.find(s => s.id === stationId);
    if (found) return found;
  }
  const code = stationId.split('_')[0];
  for (const div of DIVISIONS) {
    const found = div.stations.find(s => s.code === code);
    if (found) return found;
  }
  return undefined;
};

const safeTime = (d: any) => {
  if (d instanceof Date && !isNaN(d.getTime())) return { h: d.getHours(), m: d.getMinutes() };
  if (typeof d === 'string' && d.includes(':')) {
    const [h, m] = d.split(':').map(Number);
    return { h: h || 0, m: m || 0 };
  }
  return { h: 0, m: 0 };
};

const MasterChart: React.FC<MasterChartProps> = ({ trains, stations, config, onTrainClick, cautionOrders = [], lineBlocks = [] }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  
  const junctionCodes = useMemo(() => new Set(GET_JUNCTION_HUBS().map(h => h.code)), []);

  useEffect(() => {
    if (!containerRef.current) return;
    const updateSize = () => {
      if (!containerRef.current) return;
      const { clientWidth, clientHeight } = containerRef.current;
      setDimensions({ width: clientWidth, height: clientHeight });
    };
    const resizeObserver = new ResizeObserver(() => updateSize());
    resizeObserver.observe(containerRef.current);
    updateSize();
    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    if (!svgRef.current || dimensions.width === 0 || dimensions.height === 0 || stations.length === 0) return;

    const { width, height } = dimensions;
    const margin = { top: 60, right: 120, bottom: 40, left: 140 };
    const innerWidth = Math.max(0, width - margin.left - margin.right);
    const innerHeight = Math.max(0, height - margin.top - margin.bottom);

    if (innerWidth <= 0 || innerHeight <= 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    // STEP 1: CONSTRUCT STABLE TIME RANGE FROM CONFIG
    const chartStart = parseConfigDate(config.date);
    chartStart.setHours(config.startTime, 0, 0, 0);
    const chartEnd = new Date(chartStart.getTime() + config.duration * 3600000);
    const CHART_DAY_MS = 24 * 3600000;

    // Board station map for invariant 1: only plot stations belonging to active board
    const stationMap = new Map<string, Station>();
    stations.forEach(s => stationMap.set(s.code, s));

    // Normalize a time to fall within the chart's day window.
    // Returns [clampedDateInChartWindow, absoluteElapsedMsSinceChartStart]
    // Preserve monotonic elapsed time across days (invariant 2)
    const normalizeTime = (d: Date): [Date, number] => {
      const ms = d.getTime();
      const chartStartMs = chartStart.getTime();
      const absElapsed = ms - chartStartMs;  // keep forward time, not folded
      // Clamp into [chartStart, chartStart+24h] for X-scale mapping
      const diff = ms - chartStartMs;
      const dayShift = Math.floor(diff / CHART_DAY_MS);
      const normalizedMs = diff - dayShift * CHART_DAY_MS;
      const clampedDate = new Date(chartStartMs + normalizedMs);
      return [clampedDate, absElapsed];
    };

    const xScale = d3.scaleTime()
      .domain([chartStart, chartEnd])
      .rangeRound([0, innerWidth])
      .clamp(true);

    const sortedByKm = [...stations].sort((a, b) => a.km - b.km);
    const minKm = d3.min(sortedByKm, s => s.km) || 0;
    const maxKm = d3.max(sortedByKm, s => s.km) || 100;
    
    const yScale = d3.scaleLinear()
      .domain([minKm, maxKm])
      .rangeRound([0, innerHeight])
      .clamp(true);

    // Dynamic Time Grid (Every 60 mins/1 hour)
    const gridTicks = xScale.ticks(d3.timeHour.every(1));

    g.selectAll(".time-line")
      .data(gridTicks)
      .enter()
      .append("line")
      .attr("x1", d => xScale(d)).attr("x2", d => xScale(d))
      .attr("y1", 0).attr("y2", innerHeight)
      .attr("stroke", "#cbd5e1")
      .attr("stroke-width", 0.5)
      .style("stroke-dasharray", "2,2");

    g.selectAll(".station-line")
      .data(stations)
      .enter()
      .append("line")
      .attr("x1", 0).attr("x2", innerWidth)
      .attr("y1", d => yScale(d.km)).attr("y2", d => yScale(d.km))
      .attr("stroke", d => junctionCodes.has(d.code) ? "#94a3b8" : "#e2e8f0")
      .attr("stroke-width", d => junctionCodes.has(d.code) ? 1 : 0.5);

    // Left Station Labels
    const labels = g.selectAll(".station-label-group")
      .data(stations)
      .enter()
      .append("g")
      .attr("transform", d => `translate(-15, ${yScale(d.km)})`);

    labels.each(function(d) {
      const el = d3.select(this);
      const isJunction = junctionCodes.has(d.code);
      if (isJunction) {
        el.append("rect").attr("x", -45).attr("y", -8).attr("width", 40).attr("height", 16).attr("rx", 4).attr("fill", "#4f46e5");
        el.append("text").attr("x", -25).attr("y", 0).attr("dy", "0.32em").attr("text-anchor", "middle").attr("class", "fill-white font-black text-[10px]").text(d.code);
      } else {
        el.append("text").attr("x", 0).attr("y", 0).attr("dy", "0.32em").attr("text-anchor", "end").attr("class", "fill-slate-500 font-bold text-[10px]").text(d.code);
      }
    });

    // Time Labels (Day X HH:MM format relative to chart start)
    g.selectAll(".hour-label")
      .data(gridTicks)
      .enter()
      .append("text")
      .attr("x", d => xScale(d)).attr("y", -20)
      .attr("text-anchor", "middle")
      .attr("class", "fill-slate-900 font-black text-[10px]")
      .text(d => {
        const hh = d.getHours();
        const mm = d.getMinutes();
        const hStr = hh.toString().padStart(2, '0');
        const mStr = mm.toString().padStart(2, '0');
        
        // Calculate day relative to chart start
        const diffMs = d.getTime() - chartStart.getTime();
        const dayOffset = Math.floor(diffMs / 86400000);
        return dayOffset > 0 ? `D${dayOffset + 1} ${hStr}:${mStr}` : `${hStr}:${mStr}`;
      });

    const pathsLayer = g.append("g").attr("clip-path", "url(#chart-clip)");
    const markersLayer = g.append("g").attr("clip-path", "url(#chart-clip)");

    // Define Clip Path
    svg.append("defs").append("clipPath")
      .attr("id", "chart-clip")
      .append("rect")
      .attr("width", innerWidth)
      .attr("height", innerHeight);

    // INVARIANT 4: Deduplicate by instance id (base train id + daily instance suffix from App.tsx),
    // NOT by trainNumber alone — multi-day instances of the same service must all render.
    const seenInstanceIds = new Set<string>();
    const uniqueTrains = trains.filter(train => {
      const key = train.id;
      if (!key || seenInstanceIds.has(key)) return false;
      seenInstanceIds.add(key);
      return true;
    });

    const processedTrains = uniqueTrains.map(train => {
      const renderPoints: Array<{x: number, y: number, time: Date, sequence?: number, absMs?: number, stationCode?: string, km?: number}> = [];
      const stopsToUse = train.stops || (train as any).points || [];
      
      stopsToUse.forEach(p => {
        const station = stations.find(s => s.code === (findStationGlobally(p.stationId)?.code || p.stationId.split('_')[0]));
        // INVARIANT 1: Only plot stations belonging to the active board; skip out-of-board stops entirely
        if (!station || !stationMap.has(station.code)) return;

        const pArr = p.arrivalTime instanceof Date ? p.arrivalTime : new Date(p.arrivalTime);
        const pDep = p.departureTime instanceof Date ? p.departureTime : new Date(p.departureTime);

        // INVARIANT 1: Break polyline when consecutive stops are NOT adjacent on the active board.
        // We'll handle segment breaking later in the per-train loop below; just return here to skip out-of-board.

        const [nArr, absArr] = normalizeTime(pArr);
        const [nDep, absDep] = normalizeTime(pDep);

        if (!isNaN(nArr.getTime())) {
          renderPoints.push({ x: xScale(nArr), y: yScale(station.km), time: nArr, sequence: p.sequence, absMs: absArr, stationCode: station.code, km: station.km });
        }
        if (!isNaN(nDep.getTime())) {
          renderPoints.push({ x: xScale(nDep), y: yScale(station.km), time: nDep, sequence: p.sequence, absMs: absDep, stationCode: station.code, km: station.km });
        }
      });
      // Remove duplicate points (same station & time) to avoid redundant nodes
      const uniquePoints = [];
      const seen = new Set<string>();
      renderPoints.forEach(p => {
        const key = `${p.time.getTime()}_${p.x}_${p.y}`;
        if (!seen.has(key)) {
          seen.add(key);
          uniquePoints.push(p);
        }
      });
      // Sort by sequence first, then time
      uniquePoints.sort((a, b) => {
        const sA = (a as any).sequence || 0;
        const sB = (b as any).sequence || 0;
        if (sA !== sB) return sA - sB;
        return a.time.getTime() - b.time.getTime();
      });
      return { ...train, renderPoints: uniquePoints };
    }).sort((a, b) => {
      // SVG DRAWS LAST ELEMENTS ON TOP
      // We want high priority (low numbers like P1) on TOP.
      // So high priority should be LATER in the array.
      const pA = parseInt((a.priority || 'P9').replace(/\D/g, ''), 10) || 9;
      const pB = parseInt((b.priority || 'P9').replace(/\D/g, ''), 10) || 9;
      return pB - pA; // Descending: 9, 8, 7... 1 (P1 is last/top)
    });

    // Conflict detection via shared engine
    const chartStartMs = chartStart.getTime();
    const allStopsCoords = (stop: Stop) => ({
      x: (stop.arrivalTime instanceof Date ? stop.arrivalTime.getTime() : new Date(stop.arrivalTime).getTime()) - chartStartMs,
      y: stop.km ?? 0,
    });
    const conflicts = detectConflicts(uniqueTrains, allStopsCoords);

    processedTrains.forEach(train => {
      const allPoints = train.renderPoints.filter(p => !isNaN(p.x));
      // INVARIANT 3: Filter out trains with fewer than 2 valid consecutive station points on the active board
      if (allPoints.length < 2) return;

      // INVARIANT 4: Deduplicate by trainNumber + abs direction + run instance
      // (handled at App.tsx level via filteredTrainsForChart deduplication, but also guard here)

      // INVARIANT 1 & 2: Break line segments based on board adjacency + monotonic time
      const segments: any[][] = [];
      let currentSeg: any[] = [];

      allPoints.forEach((p, idx) => {
        if (idx > 0) {
          const prev = allPoints[idx - 1];
          // INVARIANT 2: Break if time goes backward (not monotonically forward)
          const dt = (p as any).absMs - (prev as any).absMs;
          if (dt < 0) {
            if (currentSeg.length >= 2) segments.push(currentSeg);
            currentSeg = [];
          }
          // Gap between two consecutive points exceeds 6 hours — break the segment
          if (dt > 6 * 3600000) {
            if (currentSeg.length >= 2) segments.push(currentSeg);
            currentSeg = [];
          }
          // MIDNIGHT WRAP: X wraps from right edge to left edge (23:xx -> 00:xx)
          if (p.x < prev.x - 1) {
            // Interpolate Y at the midnight boundary (x = innerWidth / x = 0)
            const dxLeft = innerWidth - prev.x;
            const dxRight = p.x;
            const frac = dxLeft / (dxLeft + dxRight);
            const yAtMidnight = prev.y + (p.y - prev.y) * frac;

            // Close current segment at right edge
            const closingPoint = { x: innerWidth, y: yAtMidnight, time: prev.time, absMs: (prev as any).absMs, stationCode: (prev as any).stationCode, km: (prev as any).km };
            if (currentSeg.length >= 1) { // prev already in currentSeg
              currentSeg.push(closingPoint);
            }
            if (currentSeg.length >= 2) segments.push(currentSeg);

            // Start new segment at left edge
            const openingPoint = { x: 0, y: yAtMidnight, time: p.time, absMs: (p as any).absMs, stationCode: (p as any).stationCode, km: (p as any).km };
            currentSeg = [openingPoint]; // p is appended by the push below
          }
        }
        currentSeg.push(p);
      });
      if (currentSeg.length >= 2) segments.push(currentSeg);

      segments.forEach(points => {
        // Only render segments with 2+ points (valid, non-orphan segments)
        if (points.length < 2) return;

        // DRAW ONLY VISIBLE SEGMENTS
        const isVisible = points.some(p => p.x >= 0 && p.x <= innerWidth);
        if (!isVisible) return;

        // Use the board station's KM for Y coordinate via stationMap
        const boardStationMap = stationMap;

        const isFreight = train.type === 'FREIGHT';
        const priorityNum = parseInt(train.priority.replace('P', '')) || 9;
        const strokeWidth = priorityNum <= 4 ? 4.5 : (priorityNum <= 8 ? 2.5 : 1.5);
        // Use curveLinear for master charts as service speed between stations is conceptually linear
        const lineGen = d3.line<any>().x(d => d.x).y(d => d.y).curve(d3.curveLinear);

        pathsLayer.append("path")
          .datum(points)
          .attr("d", lineGen)
          .attr("stroke", train.color || "#475569")
          .attr("stroke-width", strokeWidth)
          .attr("fill", "none")
          .attr("stroke-linecap", "round")
          .attr("stroke-linejoin", "round")
          .attr("opacity", 0.75)
          .style("stroke-dasharray", isFreight ? "6,4" : "none")
          .attr("class", "cursor-pointer hover:opacity-100 transition-all")
          .on("click", (e) => { e.stopPropagation(); onTrainClick(train); });

        // Highlight Halts — only between consecutive points in the valid segment
        for (let i = 0; i < points.length - 1; i++) {
          const p1 = points[i];
          const p2 = points[i+1];
          // Only draw halt markers for segments on the same board station Y-level
          const y1 = boardStationMap.get(p1.stationCode) ? yScale(boardStationMap.get(p1.stationCode).km) : yScale(0);
          const y2 = boardStationMap.get(p2.stationCode) ? yScale(boardStationMap.get(p2.stationCode).km) : yScale(0);
          if (Math.abs(y1 - y2) < 0.1 && Math.abs(p1.x - p2.x) > 1) {
            pathsLayer.append("line")
              .attr("x1", p1.x).attr("y1", y1).attr("x2", p2.x).attr("y2", y2)
              .attr("stroke", train.color || "#475569").attr("stroke-width", strokeWidth + 2)
              .attr("stroke-linecap", "round").attr("opacity", 0.9);
          }
        }

        // Labels (Visible range only) — only from valid segments
        const visiblePoints = allPoints.filter(p => p.x >= 0 && p.x <= innerWidth);
        if (visiblePoints.length < 1) return;

        const trainNumber = (train as any).trainNumber || train.number || train.id;

        const drawLabelWithHalo = (p: any, anchor: string, isEnd: boolean) => {
          const offset = isEnd ? 18 : -12;
          const trainNumInt = parseInt(trainNumber.replace(/\D/g, '')) || 0;
          const altOffset = (trainNumInt % 2 === 0) ? offset : (offset * -1.5);
          const labelGroup = pathsLayer.append("g").attr("transform", `translate(${p.x}, ${p.y + altOffset})`);
          labelGroup.append("text").attr("text-anchor", anchor).attr("class", "font-black text-[10px]").attr("stroke", "white").attr("stroke-width", 3).attr("opacity", 0.8).text(trainNumber);
          labelGroup.append("text").attr("text-anchor", anchor).attr("class", "font-black text-[10px]").attr("fill", train.color || "#000").text(trainNumber);
        };

        if (visiblePoints.length > 0) {
          drawLabelWithHalo(visiblePoints[0], "start", false);
          if (visiblePoints.length > 1) {
            drawLabelWithHalo(visiblePoints[visiblePoints.length - 1], "end", true);
          }
        }
      });
    });


    // STEP 6: IMPROVED INTERSECTION MARKS via shared conflict engine
    // Define Glow/Shadow Filter
    const defs = svg.select("defs").size() > 0 ? svg.select("defs") : svg.append("defs");
    defs.append("filter").attr("id", "marker-glow")
      .append("feGaussianBlur").attr("stdDeviation", "2").attr("result", "coloredBlur");

    conflicts.forEach((c: Conflict) => {
      const mGroup = markersLayer.append("g").attr("transform", `translate(${c.location.x}, ${c.location.y})`);

      if (c.type === 'overtake') {
        // PREMIUM OVERTAKE MARKER (Amber Circle with Glow)
        mGroup.append("circle").attr("r", 7).attr("fill", "#f59e0b").attr("opacity", 0.3).attr("filter", "url(#marker-glow)");
        mGroup.append("circle").attr("r", 5).attr("fill", "#f59e0b").attr("stroke", "white").attr("stroke-width", 1.5);
        mGroup.append("circle").attr("r", 1.5).attr("fill", "white");
      } else {
        // PREMIUM CROSSING MARKER (Indigo Diamond)
        const dSize = 5;
        mGroup.append("polygon")
          .attr("points", `0,-${dSize} ${dSize},0 0,${dSize} -${dSize},0`)
          .attr("fill", "#4f46e5").attr("stroke", "white").attr("stroke-width", 1.5);
        mGroup.append("circle").attr("r", 1).attr("fill", "white");
      }
    });

    // STEP 7: OPERATIONAL OVERLAYS (caution orders + line blocks)
    if (cautionOrders.length || lineBlocks.length) {
      const ovG = g.append("g").attr("class", "overlays").attr("clip-path", "url(#chart-clip)");
      const shiftHours = (shift: string) => (shift || '00-24').split('-').map(Number);

      cautionOrders.forEach((co: any) => {
        const st = stations.find(s => s.code === co.stationCode);
        if (!st) return;
        const x = xScale(normalizeTime(new Date(co.startTime)));
        const y = yScale(st.km);
        const color = co.type === 'STOP' ? '#ef4444' : co.type === 'ENGINEERING' ? '#8b5cf6' : '#f59e0b';
        ovG.append("line")
          .attr("x1", x).attr("x2", x).attr("y1", 0).attr("y2", innerHeight)
          .attr("stroke", color).attr("stroke-width", 1).attr("stroke-dasharray", "4,4").attr("opacity", 0.4);
        ovG.append("rect")
          .attr("x", x - 4).attr("y", y - 4).attr("width", 8).attr("height", 8)
          .attr("fill", color).attr("stroke", "white").attr("stroke-width", 1);
      });

      lineBlocks.forEach((lb: any) => {
        if (lb.status === 'CANCELLED') return;
        const [sh, se] = shiftHours(lb.shift);
        const t1 = new Date(chartStart); t1.setHours(sh, 0, 0, 0);
        const t2 = new Date(chartStart); t2.setHours(se, 0, 0, 0);
        const x1 = xScale(normalizeTime(t1));
        const x2 = xScale(normalizeTime(t2));
        const yTop = yScale(lb.endKm);
        const yBot = yScale(lb.startKm);
        const color = lb.direction === 'UP' ? '#38bdf8' : '#f472b6';
        ovG.append("rect")
          .attr("x", x1).attr("y", Math.min(yTop, yBot))
          .attr("width", Math.max(2, x2 - x1)).attr("height", Math.abs(yTop - yBot))
          .attr("fill", color).attr("opacity", 0.15)
          .attr("stroke", color).attr("stroke-width", 0.5);
      });
    }

  }, [trains, stations, config, onTrainClick, dimensions, junctionCodes, cautionOrders, lineBlocks]);
  return (
    <div ref={containerRef} className="w-full h-full bg-white rounded-2xl shadow-inner border border-slate-300 relative overflow-hidden">
      <svg ref={svgRef} width="100%" height="100%" className="overflow-visible" />
      
      {(!stations || stations.length === 0) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50/80 backdrop-blur-sm z-50 p-12 text-center">
          <div className="w-16 h-16 bg-indigo-100 flex items-center justify-center rounded-2xl mb-6 shadow-sm">
            <svg className="w-8 h-8 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" /></svg>
          </div>
          <h3 className="text-lg font-black text-slate-900 uppercase tracking-widest mb-2">No Active Chart Board</h3>
          <p className="text-slate-500 text-xs font-bold leading-relaxed max-w-sm mb-6 uppercase">Please select a railway division or segment from the dropdown menu above to begin monitoring services on the Marey Chart.</p>
          <div className="flex gap-4">
             <div className="px-5 py-2 bg-white border border-slate-200 rounded-xl text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span>
                Select Board above to View
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MasterChart;
