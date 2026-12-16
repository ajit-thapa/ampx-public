// ─── SHARED DOMAIN TYPES ──────────────────────────────────────

export interface SystemState {
  import_price?: number | null;
  feedin_price?: number | null;
  soc?: number | null;
  solar_kw?: number | null;
  grid_kw?: number | null;
  load_kw?: number | null;
  battery_kw?: number | null;
  mode?: string;
  renewables?: number | null;
  advisor_tips?: string[];
  advisor_updated_at?: string;
  neovolt_status?: string;
  sungrow_status?: string;
  source?: string;
  updated_at?: string;
  user_id?: string;
}

export interface Device {
  id: string;
  user_id?: string;
  name: string;
  type: string;
  protocol?: string;
  host?: string;
  port?: string | number;
  api_key?: string;
  enabled: boolean;
  status?: string;
  last_seen?: string;
  created_at?: string;
  updated_at?: string;
}

export interface Automation {
  id: string;
  user_id?: string;
  name: string;
  trigger_type: string;
  trigger_value?: number | null;
  action_device_id?: string;
  action_command?: string;
  enabled: boolean;
  fire_count?: number;
  last_fired?: string;
  sort_order?: number;
  devices?: { name: string; type: string } | null;
}

export interface Alert {
  id?: string;
  user_id?: string;
  level?: string;
  message: string;
  rule_name?: string;
  created_at?: string;
}

export interface Earning {
  id?: string;
  user_id?: string;
  date: string;
  earned_dollars?: number | string | null;
  cost_dollars?: number | string | null;
}

export interface PricePoint {
  id?: string;
  user_id?: string;
  recorded_at: string;
  import_price?: number | null;
  feedin_price?: number | null;
  renewables?: number | null;
}

export interface Settings {
  user_id?: string;
  retailer?: string;
  amber_api_key?: string;
  amber_site_id?: string;
  localvolts_key?: string;
  localvolts_nmi?: string;
  localvolts_partner_id?: string;
  aemo_region?: string;
  sungrow_host?: string;
  sungrow_port?: number;
  sungrow_slave?: number;
  neovolt_host?: string;
  neovolt_port?: number;
  neovolt_api_key?: string;
  poll_interval?: number;
  min_soc?: number;
  max_soc?: number;
  reserve_soc?: number;
  charge_below_import?: number;
  discharge_above_fit?: number;
  curtail_below_fit?: number;
  backend_url?: string;
  ntfy_topic?: string;
  webhook_url?: string;
  notify_email?: string;
  advisor_interval?: number;
  theme?: 'system' | 'light' | 'dark';
  [key: string]: unknown;
}

export interface Profile {
  id?: string;
  email?: string;
  full_name?: string;
  setup_completed?: boolean;
  retailer?: string;
  updated_at?: string;
}
