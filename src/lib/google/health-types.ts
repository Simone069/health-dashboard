/**
 * Ausschnitt der Google Health API v4, übernommen aus dem offiziellen Discovery-Dokument
 * https://health.googleapis.com/$discovery/rest?version=v4 (Revision 20261217).
 * int64-Felder kommen in JSON als String.
 */
export type GDate = { year: number; month: number; day: number };
export type CivilDateTime = { date: GDate };
type Int64 = string;

export type SessionInterval = {
  startTime: string;
  endTime: string;
  startUtcOffset?: string;
  endUtcOffset?: string;
  civilStartTime?: CivilDateTime;
  civilEndTime?: CivilDateTime;
};

export type Exercise = {
  interval: SessionInterval;
  exerciseType: string;
  displayName?: string;
  /** Freitext, von Hand in der Google-Health-App erfasst */
  notes?: string;
  activeDuration?: string;
  exerciseMetadata?: { hasGps?: boolean; poolLengthMillimeters?: Int64 };
  metricsSummary?: {
    distanceMillimeters?: number;
    caloriesKcal?: number;
    averageHeartRateBeatsPerMinute?: Int64;
    steps?: Int64;
    elevationGainMillimeters?: number;
    activeZoneMinutes?: Int64;
    totalSwimLengths?: number;
    heartRateZoneDurations?: { lightTime?: string; moderateTime?: string; vigorousTime?: string; peakTime?: string };
  };
};

export type Sleep = {
  interval: SessionInterval;
  type?: "SLEEP_TYPE_UNSPECIFIED" | "CLASSIC" | "STAGES";
  metadata?: { mainSleep?: boolean; nap?: boolean; processed?: boolean };
  stages?: { type: string; startTime: string; endTime: string }[];
  summary?: {
    minutesAsleep?: Int64;
    minutesAwake?: Int64;
    minutesInSleepPeriod?: Int64;
    stagesSummary?: { type: string; minutes?: Int64; count?: Int64 }[];
  };
};

/** Antwortelement von dataPoints.list bzw. dataPoints:reconcile */
export type DataPoint = {
  dataPointName?: string;
  name?: string;
  exercise?: Exercise;
  sleep?: Sleep;
  height?: { heightMillimeters: Int64; sampleTime: { physicalTime: string } };
  heartRate?: { beatsPerMinute: Int64; sampleTime: { physicalTime: string } };
  dailyRestingHeartRate?: { date: GDate; beatsPerMinute: Int64 };
  dailyHeartRateVariability?: {
    date: GDate;
    averageHeartRateVariabilityMilliseconds?: number;
    deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds?: number;
  };
  dailyRespiratoryRate?: { date: GDate; breathsPerMinute: number };
  dailyOxygenSaturation?: { date: GDate; averagePercentage: number };
  dailySleepTemperatureDerivations?: { date: GDate; nightlyTemperatureCelsius: number; baselineTemperatureCelsius?: number };
  dailyVo2Max?: { date: GDate; vo2Max: number };
};

/** Element von dataPoints:dailyRollUp (civil*) und dataPoints:rollUp (start/endTime) */
export type RollupPoint = {
  civilStartTime?: CivilDateTime;
  startTime?: string;
  steps?: { countSum?: Int64 };
  distance?: { millimetersSum?: Int64 };
  totalCalories?: { kcalSum?: number };
  activeMinutes?: {
    activeMinutesRollupByActivityLevel?: { activityLevel: "LIGHT" | "MODERATE" | "VIGOROUS"; activeMinutesSum?: Int64 }[];
  };
  activeZoneMinutes?: { sumInFatBurnHeartZone?: Int64; sumInCardioHeartZone?: Int64; sumInPeakHeartZone?: Int64 };
  weight?: { weightGramsAvg?: number };
  heartRate?: { beatsPerMinuteAvg?: number; beatsPerMinuteMin?: number; beatsPerMinuteMax?: number };
};
