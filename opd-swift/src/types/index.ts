export type UserRole = "admin" | "room_staff" | "reception";

export type VisitStatus = "waiting" | "current" | "done" | "no_show";

export interface PatientRead {
  id: number;
  name: string;
  phone: string;
  age: number | null;
  address: string | null;
}

export interface VisitRead {
  id: number;
  room_id: number;
  patient: PatientRead;
  status: VisitStatus;
  token_number: number;
  token_date: string;
  registered_at: string;
  updated_at: string;
}

export interface RoomQueueSummary {
  room_id: number;
  room_number: number;
  is_available: boolean;
  current_patient: VisitRead | null;
  waiting_patients: VisitRead[];
  completed_today: number;
}

export interface VisitRegistrationResponse {
  visit: VisitRead;
  is_existing_patient: boolean;
  recent_visits: VisitRead[];
}

export interface PatientHistoryResponse {
  patient: PatientRead | null;
  recent_visits: VisitRead[];
}
