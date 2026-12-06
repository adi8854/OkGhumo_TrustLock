export type OperatorId = "shanti_rishikesh" | "ayushman_pune";

export type ActivityId = "rafting" | "bungee" | "combo" | "court_hourly";

export interface ActivityConfig {
  id: ActivityId;
  name: string;
  price: number; // Online price (₹)
  walkInPrice: number; // Walk-in desk price (₹)
  slots: string[];
  capacity: number;
  minAge: number;
  minWeight?: number;
  maxWeight?: number;
  totalRafts?: number;
  availableGuides?: number;
  seatsPerRaft?: number;
}

export interface OperatorConfig {
  id: OperatorId;
  name: string;
  shortName: string;
  city: string;
  vertical: "adventure" | "sports";
  commissionRate: number; // e.g. 0.15 (15%) or 0.10 (10%)
  gstRate: number; // 0.18 (18% on commission)
  activities: Partial<Record<ActivityId, ActivityConfig>>;
  defaultActivityId: ActivityId;
  greetingLine: string;
  offTopicLine: string;
  haggleLabel: string;
}

export const OPERATORS: Record<OperatorId, OperatorConfig> = {
  shanti_rishikesh: {
    id: "shanti_rishikesh",
    name: "Shanti Adventures (Rishikesh)",
    shortName: "Shanti · Rishikesh",
    city: "Rishikesh",
    vertical: "adventure",
    commissionRate: 0.15,
    gstRate: 0.18,
    defaultActivityId: "rafting",
    greetingLine:
      "Namaste! River ready hai, raft ready hai—bas aapki date aur gang size batao.",
    offTopicLine:
      "Code aur shayari mere rapids ke bahar hai, boss. Aap bas rafting ya bungee ki date batao!",
    haggleLabel: "life jacket aur OkGhumo ka price",
    activities: {
      rafting: {
        id: "rafting",
        name: "River Rafting (16km)",
        price: 1000,
        walkInPrice: 1000,
        slots: ["09:00", "12:00", "15:00"],
        capacity: 16,
        minAge: 14,
        totalRafts: 2,
        availableGuides: 2,
        seatsPerRaft: 8,
      },
      bungee: {
        id: "bungee",
        name: "Bungee Jumping",
        price: 3500,
        walkInPrice: 3500,
        slots: ["10:00", "14:00"],
        capacity: 4,
        minAge: 18,
        minWeight: 40,
        maxWeight: 110,
      },
      combo: {
        id: "combo",
        name: "Rafting + Waterfall + Camp Combo",
        price: 2500,
        walkInPrice: 2500,
        slots: ["09:00"],
        capacity: 10,
        minAge: 14,
      },
    },
  },
  ayushman_pune: {
    id: "ayushman_pune",
    name: "Ayushman Badminton Court (Lohegaon, Pune)",
    shortName: "Ayushman · Pune",
    city: "Lohegaon, Pune",
    vertical: "sports",
    commissionRate: 0.10,
    gstRate: 0.18,
    defaultActivityId: "court_hourly",
    greetingLine:
      "Namaste! Courts 1–4 fresh hain Lohegaon mein—aapka slot time aur players batao.",
    offTopicLine:
      "Code aur shayari mere court ke bahar hai, boss. Aap bas badminton court ka hour batao!",
    haggleLabel: "wooden court aur OkGhumo ka price",
    activities: {
      court_hourly: {
        id: "court_hourly",
        name: "Court 1–4 Hourly Slot",
        price: 300,
        walkInPrice: 200,
        slots: ["07:00", "08:00", "18:00", "19:00", "20:00"],
        capacity: 4,
        minAge: 6,
      },
    },
  },
};

export function normalizeOperatorId(raw?: string | null): OperatorId {
  if (raw === "ayushman_pune") return "ayushman_pune";
  return "shanti_rishikesh";
}

export function getOperatorConfig(operatorId?: string | null): OperatorConfig {
  return OPERATORS[normalizeOperatorId(operatorId)];
}
