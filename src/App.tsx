/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Plane, 
  Settings, 
  Layers, 
  Map as MapIcon, 
  AlertTriangle, 
  Wind, 
  Navigation,
  Activity,
  Maximize2,
  Minimize2,
  Info
} from "lucide-react";
import { cn } from "./lib/utils";

// --- Types ---

interface Point {
  x: number;
  y: number;
}

interface Waypoint extends Point {
  id: string;
  name: string;
}

interface Route {
  id: string;
  from: string;
  to: string;
}

interface Sector {
  id: string;
  name: string;
  points: Point[];
  labelPos: Point;
}

interface RestrictedZone {
  id: string;
  name: string;
  points: Point[];
  type: "prohibited" | "restricted";
}

interface Aircraft {
  id: string;
  callsign: string;
  pos: Point;
  heading: number;
  speed: number; // knots
  altitude: number; // feet
  targetAltitude: number;
  targetSpeed: number;
  route: string[]; // list of waypoint IDs
  currentLeg: number;
  vectorLength: number; // minutes
}

// --- Constants ---

const VIEW_SIZE = 1000;
const REFRESH_RATE = 2000; // 2 seconds update (realistic radar sweep)
const VECTOR_MINUTES = 2;

// --- Mock Data ---

const WAYPOINTS: Waypoint[] = [
  { id: "FIX1", name: "ALFA", x: 200, y: 200 },
  { id: "FIX2", name: "BRAVO", x: 500, y: 150 },
  { id: "FIX3", name: "CHARLIE", x: 800, y: 200 },
  { id: "FIX4", name: "DELTA", x: 150, y: 500 },
  { id: "FIX5", name: "ECHO", x: 500, y: 500 },
  { id: "FIX6", name: "FOXTROT", x: 850, y: 500 },
  { id: "FIX7", name: "GOLF", x: 200, y: 800 },
  { id: "FIX8", name: "HOTEL", x: 500, y: 850 },
  { id: "FIX9", name: "INDIA", x: 800, y: 800 },
];

const ROUTES: Route[] = [
  { id: "R1", from: "FIX1", to: "FIX2" },
  { id: "R2", from: "FIX2", to: "FIX3" },
  { id: "R3", from: "FIX1", to: "FIX4" },
  { id: "R4", from: "FIX4", to: "FIX7" },
  { id: "R5", from: "FIX2", to: "FIX5" },
  { id: "R6", from: "FIX5", to: "FIX8" },
  { id: "R7", from: "FIX3", to: "FIX6" },
  { id: "R8", from: "FIX6", to: "FIX9" },
  { id: "R9", from: "FIX4", to: "FIX5" },
  { id: "R10", from: "FIX5", to: "FIX6" },
];

const SECTORS: Sector[] = [
  { id: "NW", name: "NORTH-WEST", points: [{x:0,y:0}, {x:333,y:0}, {x:333,y:333}, {x:0,y:333}], labelPos: {x:166, y:50} },
  { id: "N", name: "NORTH", points: [{x:333,y:0}, {x:666,y:0}, {x:666,y:333}, {x:333,y:333}], labelPos: {x:500, y:50} },
  { id: "NE", name: "NORTH-EAST", points: [{x:666,y:0}, {x:1000,y:0}, {x:1000,y:333}, {x:666,y:333}], labelPos: {x:833, y:50} },
  { id: "W", name: "WEST", points: [{x:0,y:333}, {x:333,y:333}, {x:333,y:666}, {x:0,y:666}], labelPos: {x:166, y:383} },
  { id: "C", name: "CENTER", points: [{x:333,y:333}, {x:666,y:333}, {x:666,y:666}, {x:333,y:666}], labelPos: {x:500, y:383} },
  { id: "E", name: "EAST", points: [{x:666,y:333}, {x:1000,y:333}, {x:1000,y:666}, {x:666,y:666}], labelPos: {x:833, y:383} },
  { id: "SW", name: "SOUTH-WEST", points: [{x:0,y:666}, {x:333,y:666}, {x:333,y:1000}, {x:0,y:1000}], labelPos: {x:166, y:716} },
  { id: "S", name: "SOUTH", points: [{x:333,y:666}, {x:666,y:666}, {x:666,y:1000}, {x:333,y:1000}], labelPos: {x:500, y:716} },
  { id: "SE", name: "SOUTH-EAST", points: [{x:666,y:666}, {x:1000,y:666}, {x:1000,y:1000}, {x:666,y:1000}], labelPos: {x:833, y:716} },
];

const RESTRICTED_ZONES: RestrictedZone[] = [
  { id: "P1", name: "P-49 MILITARY", type: "prohibited", points: [{x:600,y:600}, {x:750,y:600}, {x:750,y:750}, {x:600,y:750}] },
  { id: "R1", name: "R-12 TRAINING", type: "restricted", points: [{x:100,y:100}, {x:250,y:100}, {x:200,y:250}] },
];

const INITIAL_AIRCRAFT: Aircraft[] = [
  { id: "AC1", callsign: "DLH452", pos: {x: 100, y: 100}, heading: 135, speed: 420, altitude: 34000, targetAltitude: 34000, targetSpeed: 420, route: ["FIX1", "FIX5", "FIX9"], currentLeg: 0, vectorLength: VECTOR_MINUTES },
  { id: "AC2", callsign: "BAW12", pos: {x: 900, y: 100}, heading: 225, speed: 450, altitude: 36000, targetAltitude: 36000, targetSpeed: 450, route: ["FIX3", "FIX2", "FIX1"], currentLeg: 0, vectorLength: VECTOR_MINUTES },
  { id: "AC3", callsign: "AFR09", pos: {x: 500, y: 900}, heading: 0, speed: 380, altitude: 32000, targetAltitude: 32000, targetSpeed: 380, route: ["FIX8", "FIX5", "FIX2"], currentLeg: 0, vectorLength: VECTOR_MINUTES },
  { id: "AC4", callsign: "UAE201", pos: {x: 100, y: 500}, heading: 90, speed: 430, altitude: 38000, targetAltitude: 38000, targetSpeed: 430, route: ["FIX4", "FIX5", "FIX6"], currentLeg: 0, vectorLength: VECTOR_MINUTES },
  { id: "AC5", callsign: "KLM11", pos: {x: 800, y: 800}, heading: 315, speed: 400, altitude: 30000, targetAltitude: 30000, targetSpeed: 400, route: ["FIX9", "FIX5", "FIX1"], currentLeg: 0, vectorLength: VECTOR_MINUTES },
];

// --- Components ---

const RadarBackground = () => (
  <div className="absolute inset-0 pointer-events-none overflow-hidden">
    {/* Radial Grids */}
    <div className="absolute inset-0 flex items-center justify-center opacity-10">
      {[200, 400, 600, 800].map((size) => (
        <div 
          key={size}
          className="absolute border border-cyan-500 rounded-full"
          style={{ width: size, height: size }}
        />
      ))}
      <div className="absolute w-px h-full bg-cyan-500/20" />
      <div className="absolute h-px w-full bg-cyan-500/20" />
    </div>
    {/* Scan Line Effect */}
    <motion.div 
      className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-500/5 to-transparent origin-center"
      animate={{ rotate: 360 }}
      transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
    />
  </div>
);

interface AircraftTargetProps {
  aircraft: Aircraft;
  isSelected: boolean;
  onClick: () => void;
  key?: string | number;
}

const AircraftTarget = ({ aircraft, isSelected, onClick }: AircraftTargetProps) => {
  const vector = useMemo(() => {
    const angleRad = (aircraft.heading - 90) * (Math.PI / 180);
    // Speed in knots to pixels per minute (approximate scaling)
    const pixelsPerMinute = aircraft.speed / 10; 
    const length = pixelsPerMinute * aircraft.vectorLength;
    return {
      x: aircraft.pos.x + Math.cos(angleRad) * length,
      y: aircraft.pos.y + Math.sin(angleRad) * length,
    };
  }, [aircraft]);

  return (
    <g 
      className={cn("cursor-pointer group", isSelected ? "z-50" : "z-10")}
      onClick={onClick}
    >
      {/* Trajectory Vector */}
      <line 
        x1={aircraft.pos.x} 
        y1={aircraft.pos.y} 
        x2={vector.x} 
        y2={vector.y} 
        className={cn("stroke-cyan-400/50 stroke-1", isSelected && "stroke-cyan-400 stroke-2")}
        strokeDasharray="4 2"
      />
      
      {/* Target Symbol */}
      <motion.circle 
        cx={aircraft.pos.x} 
        cy={aircraft.pos.y} 
        r={isSelected ? 6 : 4} 
        className={cn(
          "fill-none stroke-2 transition-colors",
          isSelected ? "stroke-white" : "stroke-cyan-400"
        )}
        animate={{ 
          scale: isSelected ? [1, 1.2, 1] : [1, 1.1, 1],
          opacity: isSelected ? 1 : [0.5, 1, 0.5]
        }}
        transition={{ 
          repeat: Infinity, 
          duration: isSelected ? 2 : 4,
          ease: "easeInOut"
        }}
      />
      
      {/* Label Block */}
      <g transform={`translate(${aircraft.pos.x + 10}, ${aircraft.pos.y - 10})`}>
        <rect 
          x={0} y={-15} width={70} height={45} 
          className={cn(
            "fill-black/80 stroke-1 transition-colors",
            isSelected ? "stroke-white" : "stroke-cyan-900"
          )} 
        />
        <text x={5} y={0} className="fill-white font-mono text-[10px] font-bold">
          {aircraft.callsign}
        </text>
        <text x={5} y={12} className="fill-cyan-400 font-mono text-[9px]">
          {Math.floor(aircraft.altitude / 100)} {aircraft.speed}
        </text>
        <text x={5} y={24} className="fill-cyan-600 font-mono text-[8px]">
          HDG {Math.floor(aircraft.heading).toString().padStart(3, '0')}°
        </text>
      </g>
    </g>
  );
};

export default function App() {
  const [aircrafts, setAircrafts] = useState<Aircraft[]>(INITIAL_AIRCRAFT);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showSectors, setShowSectors] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showWaypoints, setShowWaypoints] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  // Simulation Loop
  useEffect(() => {
    if (isPaused) return;

    const interval = setInterval(() => {
      setAircrafts(prev => prev.map(ac => {
        // Find current target waypoint
        const targetWaypointId = ac.route[ac.currentLeg];
        const target = WAYPOINTS.find(w => w.id === targetWaypointId);
        
        if (!target) return ac;

        // Calculate direction to target
        const dx = target.x - ac.pos.x;
        const dy = target.y - ac.pos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        // If close to waypoint, move to next leg
        let nextLeg = ac.currentLeg;
        if (dist < 10) {
          nextLeg = (ac.currentLeg + 1) % ac.route.length;
        }

        // Calculate heading to target
        const targetHeading = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360;
        
        // Smooth heading turn (max 3 degrees per update)
        let newHeading = ac.heading;
        const diff = (targetHeading - ac.heading + 540) % 360 - 180;
        if (Math.abs(diff) > 1) {
          newHeading = (ac.heading + Math.sign(diff) * 3 + 360) % 360;
        }

        // Move aircraft
        const speedPx = ac.speed / 100; // Scale speed for visualization
        const angleRad = (newHeading - 90) * (Math.PI / 180);
        const newX = ac.pos.x + Math.cos(angleRad) * speedPx;
        const newY = ac.pos.y + Math.sin(angleRad) * speedPx;

        return {
          ...ac,
          pos: { x: newX, y: newY },
          heading: newHeading,
          currentLeg: nextLeg
        };
      }));
    }, REFRESH_RATE / 10); // Faster internal loop for smooth movement

    return () => clearInterval(interval);
  }, [isPaused]);

  const selectedAircraft = useMemo(() => 
    aircrafts.find(a => a.id === selectedId), 
  [aircrafts, selectedId]);

  return (
    <div className="flex h-screen w-full bg-neutral-950 text-cyan-500 overflow-hidden font-sans selection:bg-cyan-500/30">
      {/* Sidebar Controls */}
      <div className="w-80 border-r border-cyan-900/50 bg-black/40 backdrop-blur-xl flex flex-col z-50">
        <div className="p-6 border-b border-cyan-900/50 flex items-center gap-3">
          <div className="p-2 bg-cyan-500/10 rounded-lg border border-cyan-500/20">
            <Navigation className="w-6 h-6 text-cyan-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">SKYGUARD ATM</h1>
            <p className="text-[10px] text-cyan-700 font-mono uppercase tracking-widest">Sector Control v4.2</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {/* Active Aircraft List */}
          <section>
            <div className="flex items-center justify-between mb-3 px-2">
              <h2 className="text-xs font-bold text-cyan-700 uppercase tracking-wider flex items-center gap-2">
                <Plane className="w-3 h-3" /> Active Traffic
              </h2>
              <span className="text-[10px] bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                {aircrafts.length} TARGETS
              </span>
            </div>
            <div className="space-y-1">
              {aircrafts.map(ac => (
                <button
                  key={ac.id}
                  onClick={() => setSelectedId(ac.id)}
                  className={cn(
                    "w-full text-left px-3 py-2 rounded-md transition-all flex items-center justify-between group",
                    selectedId === ac.id 
                      ? "bg-cyan-500/20 border border-cyan-500/40" 
                      : "hover:bg-white/5 border border-transparent"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      "w-1.5 h-1.5 rounded-full",
                      selectedId === ac.id ? "bg-white animate-pulse" : "bg-cyan-500"
                    )} />
                    <div>
                      <div className="text-sm font-mono font-bold text-white">{ac.callsign}</div>
                      <div className="text-[10px] text-cyan-600">FL{Math.floor(ac.altitude/100)} • {ac.speed}KT</div>
                    </div>
                  </div>
                  <Activity className={cn(
                    "w-4 h-4 transition-opacity",
                    selectedId === ac.id ? "opacity-100" : "opacity-0 group-hover:opacity-30"
                  )} />
                </button>
              ))}
            </div>
          </section>

          {/* View Layers */}
          <section>
            <h2 className="text-xs font-bold text-cyan-700 uppercase tracking-wider mb-3 px-2 flex items-center gap-2">
              <Layers className="w-3 h-3" /> Map Layers
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button 
                onClick={() => setShowSectors(!showSectors)}
                className={cn(
                  "p-2 rounded border text-[10px] font-bold flex items-center gap-2 transition-all",
                  showSectors ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-400" : "bg-transparent border-white/10 text-white/40"
                )}
              >
                <MapIcon className="w-3 h-3" /> SECTORS
              </button>
              <button 
                onClick={() => setShowRoutes(!showRoutes)}
                className={cn(
                  "p-2 rounded border text-[10px] font-bold flex items-center gap-2 transition-all",
                  showRoutes ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-400" : "bg-transparent border-white/10 text-white/40"
                )}
              >
                <Wind className="w-3 h-3" /> ROUTES
              </button>
              <button 
                onClick={() => setShowWaypoints(!showWaypoints)}
                className={cn(
                  "p-2 rounded border text-[10px] font-bold flex items-center gap-2 transition-all",
                  showWaypoints ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-400" : "bg-transparent border-white/10 text-white/40"
                )}
              >
                <Navigation className="w-3 h-3" /> WAYPOINTS
              </button>
              <button 
                onClick={() => setIsPaused(!isPaused)}
                className={cn(
                  "p-2 rounded border text-[10px] font-bold flex items-center gap-2 transition-all",
                  !isPaused ? "bg-green-500/10 border-green-500/30 text-green-400" : "bg-red-500/10 border-red-500/30 text-red-400"
                )}
              >
                <Activity className="w-3 h-3" /> {isPaused ? "RESUME" : "LIVE SCAN"}
              </button>
            </div>
          </section>
        </div>

        {/* Selected Aircraft Detail */}
        <AnimatePresence>
          {selectedAircraft && (
            <motion.div 
              initial={{ y: 100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 100, opacity: 0 }}
              className="p-6 bg-cyan-950/40 border-t border-cyan-500/30"
            >
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-2xl font-mono font-black text-white">{selectedAircraft.callsign}</h3>
                  <p className="text-[10px] text-cyan-400 tracking-widest">B787-9 • EN ROUTE</p>
                </div>
                <button onClick={() => setSelectedId(null)} className="text-cyan-700 hover:text-white">
                  <Minimize2 className="w-4 h-4" />
                </button>
              </div>
              
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="space-y-1">
                  <p className="text-[9px] text-cyan-700 uppercase font-bold">Altitude</p>
                  <p className="text-lg font-mono text-white">{selectedAircraft.altitude.toLocaleString()} FT</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] text-cyan-700 uppercase font-bold">Ground Speed</p>
                  <p className="text-lg font-mono text-white">{selectedAircraft.speed} KT</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] text-cyan-700 uppercase font-bold">Heading</p>
                  <p className="text-lg font-mono text-white">{Math.floor(selectedAircraft.heading).toString().padStart(3, '0')}°</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] text-cyan-700 uppercase font-bold">Squawk</p>
                  <p className="text-lg font-mono text-white">4521</p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[9px] text-cyan-700 uppercase font-bold">Flight Path</p>
                <div className="flex items-center gap-2 overflow-x-auto pb-2">
                  {selectedAircraft.route.map((fix, i) => (
                    <React.Fragment key={fix}>
                      <span className={cn(
                        "text-[10px] font-mono px-2 py-1 rounded border",
                        i === selectedAircraft.currentLeg ? "bg-cyan-500 text-black border-cyan-500" : "border-cyan-900 text-cyan-600"
                      )}>
                        {fix}
                      </span>
                      {i < selectedAircraft.route.length - 1 && <span className="text-cyan-900">→</span>}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Radar View */}
      <div className="flex-1 relative bg-black overflow-hidden cursor-crosshair">
        <RadarBackground />
        
        <svg 
          viewBox={`0 0 ${VIEW_SIZE} ${VIEW_SIZE}`} 
          className="absolute inset-0 w-full h-full"
          preserveAspectRatio="xMidYMid meet"
        >
          {/* Sectors */}
          {showSectors && (
            <g className="sectors">
              {SECTORS.map(sector => (
                <g key={sector.id}>
                  <polygon 
                    points={sector.points.map(p => `${p.x},${p.y}`).join(" ")}
                    className="fill-none stroke-cyan-500/20 stroke-[2]"
                  />
                  <text 
                    x={sector.labelPos.x} 
                    y={sector.labelPos.y} 
                    className="fill-cyan-500/30 font-mono text-[14px] font-black tracking-tighter uppercase"
                    textAnchor="middle"
                  >
                    {sector.name}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Restricted Zones */}
          <g className="restricted">
            {RESTRICTED_ZONES.map(zone => (
              <g key={zone.id}>
                <polygon 
                  points={zone.points.map(p => `${p.x},${p.y}`).join(" ")}
                  className={cn(
                    "stroke-2",
                    zone.type === "prohibited" ? "fill-red-500/10 stroke-red-500/40" : "fill-orange-500/10 stroke-orange-500/40"
                  )}
                  strokeDasharray="5 5"
                />
                <text 
                  x={zone.points[0].x} 
                  y={zone.points[0].y - 5} 
                  className={cn(
                    "text-[10px] font-bold uppercase",
                    zone.type === "prohibited" ? "fill-red-500" : "fill-orange-500"
                  )}
                >
                  {zone.name}
                </text>
              </g>
            ))}
          </g>

          {/* Routes */}
          {showRoutes && (
            <g className="routes">
              {ROUTES.map(route => {
                const from = WAYPOINTS.find(w => w.id === route.from)!;
                const to = WAYPOINTS.find(w => w.id === route.to)!;
                return (
                  <line 
                    key={route.id}
                    x1={from.x} y1={from.y} x2={to.x} y2={to.y}
                    className="stroke-cyan-900/20 stroke-1"
                  />
                );
              })}
            </g>
          )}

          {/* Waypoints */}
          {showWaypoints && (
            <g className="waypoints">
              {WAYPOINTS.map(wp => (
                <g key={wp.id} transform={`translate(${wp.x}, ${wp.y})`}>
                  <path 
                    d="M-4,-4 L4,4 M-4,4 L4,-4" 
                    className="stroke-cyan-800 stroke-1" 
                  />
                  <text 
                    y={15} 
                    className="fill-cyan-800 font-mono text-[9px] font-bold" 
                    textAnchor="middle"
                  >
                    {wp.name}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* Aircraft */}
          <g className="aircraft">
            {aircrafts.map(ac => (
              <AircraftTarget 
                key={ac.id} 
                aircraft={ac} 
                isSelected={selectedId === ac.id}
                onClick={() => setSelectedId(ac.id)}
              />
            ))}
          </g>
        </svg>

        {/* HUD Overlays */}
        <div className="absolute top-6 right-6 flex flex-col gap-4 items-end pointer-events-none">
          <div className="bg-black/60 backdrop-blur-md border border-cyan-900/50 p-4 rounded-lg flex flex-col items-end">
            <div className="text-[10px] text-cyan-700 font-bold uppercase tracking-widest mb-1">System Time</div>
            <div className="text-2xl font-mono font-black text-white">
              {new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div className="text-[10px] text-cyan-500 font-mono mt-1">UTC +00:00</div>
          </div>

          <div className="bg-black/60 backdrop-blur-md border border-cyan-900/50 p-4 rounded-lg flex flex-col items-end">
            <div className="text-[10px] text-cyan-700 font-bold uppercase tracking-widest mb-1">Local Weather</div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-lg font-mono text-white">280/12KT</div>
                <div className="text-[10px] text-cyan-500 font-mono">VIS 10KM+ • CAVOK</div>
              </div>
              <Wind className="w-6 h-6 text-cyan-400" />
            </div>
          </div>
        </div>

        {/* Bottom Status Bar */}
        <div className="absolute bottom-6 left-6 right-6 flex justify-between items-end pointer-events-none">
          <div className="bg-black/60 backdrop-blur-md border border-cyan-900/50 p-3 rounded-lg flex gap-6">
            <div className="flex flex-col">
              <span className="text-[8px] text-cyan-700 font-bold uppercase">Radar Range</span>
              <span className="text-xs font-mono text-white">120 NM</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[8px] text-cyan-700 font-bold uppercase">Center Coord</span>
              <span className="text-xs font-mono text-white">N 52° 22' E 013° 29'</span>
            </div>
            <div className="flex flex-col">
              <span className="text-[8px] text-cyan-700 font-bold uppercase">Transponder</span>
              <span className="text-xs font-mono text-white">MODE S / ADS-B</span>
            </div>
          </div>

          <div className="flex gap-2 pointer-events-auto">
            <button className="p-2 bg-black/60 border border-cyan-900/50 rounded-lg text-cyan-500 hover:bg-cyan-500/10 transition-colors">
              <Settings className="w-5 h-5" />
            </button>
            <button className="p-2 bg-black/60 border border-cyan-900/50 rounded-lg text-cyan-500 hover:bg-cyan-500/10 transition-colors">
              <Maximize2 className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Warning Indicator (Simulated) */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <AnimatePresence>
            {aircrafts.some(a => a.altitude < 5000) && (
              <motion.div 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.8, opacity: 0 }}
                className="bg-red-500/20 border border-red-500/50 backdrop-blur-md px-6 py-3 rounded-full flex items-center gap-3"
              >
                <AlertTriangle className="w-5 h-5 text-red-500 animate-pulse" />
                <span className="text-xs font-bold text-red-500 uppercase tracking-widest">Low Altitude Alert</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
