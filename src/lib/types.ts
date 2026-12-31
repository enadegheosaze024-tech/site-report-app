// -------------------------------------------------------------------
// Types
// -------------------------------------------------------------------
// Single source of truth for all TypeScript interfaces and types used
// across the app: domain entities, draft variants, and the Supabase
// Database interface. Kept here so components and hooks import from one
// place and stay compatible with strict TS (exactOptionalPropertyTypes).

// -------------------------------------------------------------------
// Domain Enums / Primitives
// -------------------------------------------------------------------
// Weather is the exact label set for daily reports:
// SUNNY | CLOUDY | WINDY | RAIN.
export type Weather = 'SUNNY' | 'CLOUDY' | 'WINDY' | 'RAIN';

// -------------------------------------------------------------------
// Daily Report Entities
// -------------------------------------------------------------------
// DailyReport is the core report record, saved to the daily_reports table.
// Sign-off fields (contractor_submitted_*, engineer_received_*) are stored
// per report as required by the sign-off rule.
export interface DailyReport {
  id: string;
  user_id: string;
  project_name: string;
  location: string;
  report_no: string;
  report_date: string;
  weather: Weather;
  remark: string | null;
  contractor_submitted_by: string | null;
  contractor_submitted_at: string | null;
  engineer_received_by: string | null;
  engineer_received_at: string | null;
  created_at: string;
  updated_at: string;
}

// MaterialDelivery: one material row attached to a report.
export interface MaterialDelivery {
  id: string;
  report_id: string;
  user_id: string;
  sort_order: number;
  material_name: string;
  unit: string;
  quantity: number;
}

// EquipmentEntry: one equipment row attached to a report. hts = numeric hours.
export interface EquipmentEntry {
  id: string;
  report_id: string;
  user_id: string;
  sort_order: number;
  equipment_id: string;
  category: string;
  unit_no: string;
  hts: number;
}

// StockpileEntry: one stockpile row attached to a report.
export interface StockpileEntry {
  id: string;
  report_id: string;
  user_id: string;
  sort_order: number;
  material_name: string;
  unit: string;
  quantity: number;
}

// WorkEntry: one work row attached to a report.
export interface WorkEntry {
  id: string;
  report_id: string;
  user_id: string;
  sort_order: number;
  item_no: number;
  work_description: string;
  unit: string;
  quantity: number;
}

// -------------------------------------------------------------------
// Private Ledger Entity
// -------------------------------------------------------------------
// LedgerEntry is completely separate from daily-report tables:
// zero foreign keys between ledger_entries and any daily-report table.
// It lives at its own /ledger route for ledger isolation.
export interface LedgerEntry {
  id: string;
  user_id: string;
  entry_date: string;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  description: string;
  amount: number;
  payment_method: string | null;
  reference_no: string | null;
  created_at: string;
  updated_at: string;
}

// -------------------------------------------------------------------
// Draft Types (Offline-First)
// -------------------------------------------------------------------
// Draft* types extend their domain counterparts with local_id and
// sync_status ('synced' | 'pending' | 'conflict') for IndexedDB
// offline draft persistence and background sync.
export interface DraftReport extends DailyReport {
  local_id: string;
  sync_status: 'synced' | 'pending' | 'conflict';
  last_synced_at: string | null;
  deliveries: DraftMaterialDelivery[];
  equipment: DraftEquipmentEntry[];
  stockpile: DraftStockpileEntry[];
  work: DraftWorkEntry[];
}

export interface DraftMaterialDelivery extends MaterialDelivery {
  local_id: string;
  sync_status: 'synced' | 'pending' | 'conflict';
}

export interface DraftEquipmentEntry extends EquipmentEntry {
  local_id: string;
  sync_status: 'synced' | 'pending' | 'conflict';
}

export interface DraftStockpileEntry extends StockpileEntry {
  local_id: string;
  sync_status: 'synced' | 'pending' | 'conflict';
}

export interface DraftWorkEntry extends WorkEntry {
  local_id: string;
  sync_status: 'synced' | 'pending' | 'conflict';
}

// -------------------------------------------------------------------
// Supabase Database Interface
// -------------------------------------------------------------------
// Typed Supabase Database interface. All tables live in 'public' with
// RLS (auth.uid() = user_id). ledger_entries has zero foreign keys to
// daily-report tables (isolation rule).
export interface Profile {
  id: string;
  role: 'user' | 'admin';
  is_active: boolean;
  created_at: string;
  updated_at: string;
  email?: string;
  email_confirmed_at?: string | null;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Profile>;
        Update: Partial<Profile>;
      };
      daily_reports: {
        Row: DailyReport;
        Insert: Partial<DailyReport>;
        Update: Partial<DailyReport>;
      };
      material_deliveries: {
        Row: MaterialDelivery;
        Insert: Partial<MaterialDelivery>;
        Update: Partial<MaterialDelivery>;
      };
      equipment_entries: {
        Row: EquipmentEntry;
        Insert: Partial<EquipmentEntry>;
        Update: Partial<EquipmentEntry>;
      };
      stockpile_entries: {
        Row: StockpileEntry;
        Insert: Partial<StockpileEntry>;
        Update: Partial<StockpileEntry>;
      };
      work_entries: {
        Row: WorkEntry;
        Insert: Partial<WorkEntry>;
        Update: Partial<WorkEntry>;
      };
      ledger_entries: {
        Row: LedgerEntry;
        Insert: Partial<LedgerEntry>;
        Update: Partial<LedgerEntry>;
      };
    };
  };
}
