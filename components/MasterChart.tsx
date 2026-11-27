
import React, { useEffect, useRef, useState, useMemo } from 'react';
// Fix: Import d3 as a namespace to resolve "no exported member" errors during build
import * as d3 from 'd3';
import { TrainPath, Station, ChartConfig, parseConfigDate } from '../types';
import { DIVISIONS, GET_JUNCTION_HUBS } from '../constants';
import { normalizeTime as normalizeTimeUtil } from '../src/utils/chartMath';

interface MasterChartProps {
  trains: TrainPath[];
  stations: Station[];
  config: ChartConfig;
  onTrainClick: (train: TrainPath) => void;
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

const MasterChart: React.FC<MasterChartProps> = ({ trains, stations, config, onTrainClick }) => {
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

    // Normalize a time to fall within the chart's day window.
    // Stops with day > 1 have times shifted forward by whole days;
    // subtract (dayOffset * 24h) so they map correctly onto the single-day X-axis.
    const normalizeTime = (d: Date): Date => {
      return normalizeTimeUtil(d, chartStart, CHART_DAY_MS);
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

    // Deduplicate trains by trainNumber to prevent drawing the same train twice
    const seenTrainNumbers = new Set<string>();
    const uniqueTrains = trains.filter(train => {
      const key = train.trainNumber;
      if (!key || seenTrainNumbers.has(key)) return false;
      seenTrainNumbers.add(key);
      return true;
    });

    const processedTrains = uniqueTrains.map(train => {
      const renderPoints: Array<{x: number, y: number, time: Date, sequence?: number}> = [];
      const stopsToUse = train.stops || (train as any).points || [];
      
      stopsToUse.forEach(p => {
        const station = stations.find(s => s.code === (findStationGlobally(p.stationId)?.code || p.stationId.split('_')[0]));
        if (station) {
          const pArr = p.arrivalTime instanceof Date ? p.arrivalTime : new Date(p.arrivalTime);
          const pDep = p.departureTime instanceof Date ? p.departureTime : new Date(p.departureTime);
          const nArr = normalizeTime(pArr);
          const nDep = normalizeTime(pDep);

          if (!isNaN(nArr.getTime())) {
            renderPoints.push({ x: xScale(nArr), y: yScale(station.km), time: nArr, sequence: p.sequence });
          }
          if (!isNaN(nDep.getTime())) {
            renderPoints.push({ x: xScale(nDep), y: yScale(station.km), time: nDep, sequence: p.sequence });
          }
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

    // Conflict detection (Overtakes and Crossings)
    const findIntersection = (p1: any, p2: any, p3: any, p4: any) => {
      const det = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
      if (Math.abs(det) < 0.01) return null;
      const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / det;
      const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / det;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
      }
      return null;
    };

    processedTrains.forEach(train => {
      const allPoints = train.renderPoints.filter(p => !isNaN(p.x));
      if (allPoints.length < 2) return;

      // BREAK LINE SEGMENTS (Avoid Connecting Across Boundaries or backwards jumps)
      const segments: any[][] = [];
      let currentSeg: any[] = [];

      allPoints.forEach((p, idx) => {
        if (idx > 0) {
          const prev = allPoints[idx - 1];
          // Detect Break: Large time gap or backward jump (though sorted)
          const dt = p.time.getTime() - prev.time.getTime();
          // Increase threshold to 24-48 hours to allow multi-day travel within one section
          if (dt < 0 || dt > 48 * 3600000) { 
            if (currentSeg.length >= 2) segments.push(currentSeg);
            currentSeg = [];
          }
        }
        currentSeg.push(p);
      });
      if (currentSeg.length >= 2) segments.push(currentSeg);

      segments.forEach(points => {
        // DRAW ONLY VISIBLE SEGMENTS
        const isVisible = points.some(p => p.x >= 0 && p.x <= innerWidth);
        if (!isVisible) return;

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

        // Highlight Halts
        for (let i = 0; i < points.length - 1; i++) {
          const p1 = points[i];
          const p2 = points[i+1];
          if (Math.abs(p1.y - p2.y) < 0.1 && Math.abs(p1.x - p2.x) > 1) {
            pathsLayer.append("line")
              .attr("x1", p1.x).attr("y1", p1.y).attr("x2", p2.x).attr("y2", p2.y)
              .attr("stroke", train.color || "#475569").attr("stroke-width", strokeWidth + 2)
              .attr("stroke-linecap", "round").attr("opacity", 0.9);
          }
        }
      });

      // Labels (Visible range only)
      const visiblePoints = allPoints.filter(p => p.x >= 0 && p.x <= innerWidth);
      if (visiblePoints.length < 1) return;

      const trainNumber = (train as any).trainNumber || train.number || train.id;
      const fullLabel = trainNumber;

      const drawLabelWithHalo = (p: any, anchor: string, isEnd: boolean) => {
        const offset = isEnd ? 18 : -12;
        const trainNumInt = parseInt(trainNumber.replace(/\D/g, '')) || 0;
        const altOffset = (trainNumInt % 2 === 0) ? offset : (offset * -1.5);
        const labelGroup = pathsLayer.append("g").attr("transform", `translate(${p.x}, ${p.y + altOffset})`);
        labelGroup.append("text").attr("text-anchor", anchor).attr("class", "font-black text-[10px]").attr("stroke", "white").attr("stroke-width", 3).attr("opacity", 0.8).text(fullLabel);
        labelGroup.append("text").attr("text-anchor", anchor).attr("class", "font-black text-[10px]").attr("fill", train.color || "#000").text(fullLabel);
      };

      if (visiblePoints.length > 0) {
        drawLabelWithHalo(visiblePoints[0], "start", false);
        if (visiblePoints.length > 1) {
          drawLabelWithHalo(visiblePoints[visiblePoints.length - 1], "end", true);
        }
      }
    });


    // STEP 6: IMPROVED INTERSECTION MARKS
    // Define Glow/Shadow Filter
    const defs = svg.select("defs").size() > 0 ? svg.select("defs") : svg.append("defs");
    defs.append("filter").attr("id", "marker-glow")
      .append("feGaussianBlur").attr("stdDeviation", "2").attr("result", "coloredBlur");

    for (let i = 0; i < processedTrains.length; i++) {
      for (let j = i + 1; j < processedTrains.length; j++) {
        const t1 = processedTrains[i];
        const t2 = processedTrains[j];
        for (let k = 0; k < t1.renderPoints.length - 1; k++) {
          for (let l = 0; l < t2.renderPoints.length - 1; l++) {
            const intersect = findIntersection(t1.renderPoints[k], t1.renderPoints[k+1], t2.renderPoints[l], t2.renderPoints[l+1]);
            if (intersect && intersect.x >= 0 && intersect.x <= innerWidth) {
              const dy1 = t1.renderPoints[k+1].y - t1.renderPoints[k].y;
              const dy2 = t2.renderPoints[l+1].y - t2.renderPoints[l].y;
              const isOvertake = (dy1 * dy2 > 0);
              
              const mGroup = markersLayer.append("g").attr("transform", `translate(${intersect.x}, ${intersect.y})`);

              if (isOvertake) {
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
            }
          }
        }
      }
    }

  }, [trains, stations, config, onTrainClick, dimensions, junctionCodes]);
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
