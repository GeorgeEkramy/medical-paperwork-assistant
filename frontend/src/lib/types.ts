/** The shapes the server answers with. */
export type Role = "admin" | "member";

export interface Session {
  access_token: string;
  username: string;
  role: Role;
  /** Sent once, when an account is made or its password reset. */
  recovery_code?: string | null;
}

export interface UserAccount {
  id: number;
  username: string;
  role: Role;
  active: boolean;
}

export interface AuditEvent {
  at: string;
  actor: string;
  action: string;
  detail: string;
  ip: string;
}

export interface DocumentSummary {
  id: number;
  title: string;
  kind: string;
  created_at: string;
}
export type DocumentView = DocumentSummary & { text: string };
export interface DocumentPage {
  items: DocumentSummary[];
  total: number;
}

export interface Measure {
  documents: number;
  recall: number;
  precision: number;
  f2: number;
  documents_fully_hidden: number;
  recall_by_label: Record<string, number>;
}
export interface Report {
  all: Measure;
  by_language: Record<string, Measure>;
  by_source: Record<string, Measure>;
}

/** What the finder measured, written by its training. */
export interface FinderModel {
  trained: string;
  base_model: string;
  thresholds: Record<"balanced" | "strict", number>;
  documents: Record<string, number>;
  results: Record<"test" | "taiwan", Record<"balanced" | "strict", Report>>;
}
