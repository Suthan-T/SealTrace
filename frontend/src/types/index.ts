export type OrgRole =
  | "MANUFACTURER"
  | "EXPORTER"
  | "LOGISTICS_PARTNER"
  | "CUSTOMS_AUTHORITY"
  | "IMPORTER"
  | "DISTRIBUTOR";

export type ShipmentStatus =
  | "CREATED"
  | "IN_CUSTODY"
  | "PENDING_HANDOVER"
  | "FLAGGED"
  | "DELIVERED";

export type TransferStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";

export type InspectionResult =
  | "PASS"
  | "QUANTITY_MISMATCH"
  | "SEAL_MISMATCH"
  | "FAIL"
  | "FLAGGED";

export interface Organization {
  id: string;
  name: string;
  code: string;
  org_type: OrgRole;
  country: string;
  city?: string | null;
  is_verified: boolean;
  created_at: string;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  role: OrgRole;
  is_active: boolean;
  organization: Organization;
  last_login_at?: string | null;
  created_at: string;
}

export interface RegisterRequest {
  full_name: string;
  email: string;
  password: string;
  role: OrgRole;
  organization_name: string;
  organization_code: string;
  organization_country: string;
  organization_city?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: UserProfile;
}

export interface Shipment {
  id: string;
  shipment_code: string;
  public_token: string;
  product_name: string;
  product_description?: string | null;
  category: string;
  quantity: number;
  weight_kg: number;
  origin: string;
  destination: string;
  seal_id: string;
  status: ShipmentStatus;
  origin_org: Organization;
  current_custodian_org: Organization;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CreateShipmentRequest {
  product_name: string;
  product_description?: string;
  category: string;
  quantity: number;
  weight_kg: number;
  origin: string;
  destination: string;
  seal_id: string;
}

export interface CustodyTransfer {
  id: string;
  shipment_id: string;
  from_org: Organization;
  to_org: Organization;
  initiated_by_user_id: string;
  responded_by_user_id?: string | null;
  status: TransferStatus;
  handover_location?: string | null;
  seal_id?: string | null;
  initiation_notes?: string | null;
  response_notes?: string | null;
  created_at: string;
  responded_at?: string | null;
}

export interface TransferRequestCreate {
  to_org_id: string;
  handover_location?: string;
  seal_id?: string;
  initiation_notes?: string;
}

export interface TransferDecision {
  expected_version?: number;
  response_notes?: string;
}

export interface Inspection {
  id: string;
  shipment_id: string;
  inspector_org: Organization;
  inspector_user_id: string;
  expected_quantity: number;
  observed_quantity: number;
  expected_seal: string;
  observed_seal: string;
  result: InspectionResult;
  notes?: string | null;
  inspected_at: string;
}

export interface InspectionCreate {
  observed_quantity: number;
  observed_seal: string;
  notes?: string;
}

export interface AuditEvent {
  id: string;
  shipment_id: string;
  shipment_code?: string;
  sequence_number: number;
  event_type: string;
  actor_user_id: string;
  actor_org_id: string;
  actor_role: OrgRole;
  event_timestamp: string;
  payload: Record<string, unknown>;
  previous_hash: string;
  event_hash: string;
}

export interface IntegrityReport {
  shipment_id: string;
  shipment_code: string;
  is_valid: boolean;
  total_events_checked: number;
  first_invalid_event_id?: string | null;
  first_invalid_sequence?: number | null;
  expected_hash?: string | null;
  stored_hash?: string | null;
  reason?: string | null;
  verified_at: string;
}

export interface DashboardSummary {
  total_shipments: number;
  active_shipments: number;
  delivered_shipments: number;
  pending_transfers: number;
  flagged_shipments: number;
  shipments_by_status: { status: ShipmentStatus; label: string; count: number }[];
  custody_by_role: { role: string; count: number }[];
  recent_events: AuditEvent[];
}

export interface PublicCustodyStep {
  sequence_number: number;
  event_type: string;
  actor_role: OrgRole;
  event_timestamp: string;
  event_hash_short: string;
}

export type VerificationStatus = "VERIFIED" | "WARNING" | "INVALID";

export interface PublicInspectionRecord {
  result: InspectionResult;
  expected_quantity: number;
  observed_quantity: number;
  expected_seal: string;
  observed_seal: string;
  inspector_role: OrgRole;
  inspected_at: string;
}

export interface PublicVerificationResult {
  verification_status: VerificationStatus;
  verification_message: string;
  disclaimer: string;
  shipment_code: string;
  product_name: string;
  category: string;
  quantity: number;
  weight_kg: number;
  origin: string;
  destination: string;
  seal_id: string;
  status: ShipmentStatus;
  current_custodian_name: string;
  current_custodian_role: OrgRole;
  current_custodian_country: string;
  integrity: IntegrityReport;
  latest_inspection_result?: InspectionResult | null;
  inspections: PublicInspectionRecord[];
  custody_history: PublicCustodyStep[];
}
