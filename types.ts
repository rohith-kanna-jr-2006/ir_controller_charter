
export enum TrainType {
  ARME_ART = 'ARME_ART',
  VVIP_SPECIAL = 'VVIP_SPECIAL',
  SUBURBAN = 'SUBURBAN',
  VANDE_BHARAT = 'VANDE_BHARAT',
  RAJDHANI = 'RAJDHANI',
  SHATABDI = 'SHATABDI',
  DURONTO = 'DURONTO',
  TEJAS = 'TEJAS',
  GATIMAAN = 'GATIMAAN',
  GARIB_RATH = 'GARIB_RATH',
  JAN_SHATABDI = 'JAN_SHATABDI',
  SAMPARK_KRANTI = 'SAMPARK_KRANTI',
  HUMSAFAR = 'HUMSAFAR',
  DOUBLE_DECKER = 'DOUBLE_DECKER',
  UDAY = 'UDAY',
  SUPERFAST = 'SUPERFAST',
  EXPRESS = 'EXPRESS',
  INTERCITY = 'INTERCITY',
  MILITARY_SPECIAL = 'MILITARY_SPECIAL',
  PASSENGER = 'PASSENGER',
  MEMU_DEMU = 'MEMU_DEMU',
  ANTYODAYA = 'ANTYODAYA',
  MIXED = 'MIXED',
  MILITARY_STORES = 'MILITARY_STORES',
  FREIGHT = 'FREIGHT'
}

export interface Station {
  id: string;
  name: string;
  code: string;
  km: number;
  section?: string;
}

export interface Stop {
  stationCode: string;
  stationName: string;
  arrival: string; // HH:MM
  departure: string; // HH:MM
  day: number; // 1, 2, 3...
  sequence: number; // Order of stops
  // Internal fields for calculations
  stationId: string; 
  arrivalTime: Date;
  departureTime: Date;
  km?: number;
}

export interface TrainPath {
  id: string; // Keep for internal tracking if needed, but trainNumber is unique
  trainNumber: string;
  trainName: string;
  type: string; // Express / Passenger / Goods
  priority: string; // P1–P9
  direction?: 'UP' | 'DOWN';
  daysOfService: number[]; // 0–6 for Sun–Sat
  stops: Stop[];
  color?: string; // Optional, for UI
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Division {
  id: string;
  name: string;
  zoneId: string;
  boards: string[];
  stations: Station[];
}

export interface Zone {
  id: string;
  name: string;
  code: string;
  headquarters: string;
  divisions: string[];
}

export interface ChartConfig {
  zone: string;
  division: string;
  board: string;
  date: string;
  shift: 'NIGHT' | 'MORNING' | 'AFTERNOON' | 'EVENING' | 'ALL_DAY';
  startTime: number;
  duration: number;
}

export const parseConfigDate = (dateStr: string): Date => {
  if (!dateStr) return new Date();
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    }
    if (parts[2].length === 4) {
      return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
    }
  }
  return new Date(dateStr);
};
