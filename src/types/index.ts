export type Role = 'citizen' | 'volunteer';

export type IssueStatus =
  | 'OPEN'
  | 'CLAIMED'
  | 'IN_PROGRESS'
  | 'AWAITING_CITIZEN_CONFIRMATION'
  | 'RESOLVED'
  | 'DISPUTED'
  | 'REOPENED';

export type Urgency = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface Profile {
  id: string;
  full_name: string;
  role: Role;
  avatar_url?: string | null;
  preferred_radius_km?: number | null;
  preferred_lat?: number | null;
  preferred_lng?: number | null;
}

/** A row returned by public_issues, or an owner's own issues row. */
export interface Issue {
  id: string;
  issue_code: string;
  title: string;
  category: string;
  description: string;
  state: string;
  district: string;
  city: string;
  locality: string;
  address?: string | null;
  latitude: number;
  longitude: number;
  urgency: Urgency;
  status: IssueStatus;
  created_at: string;
  updated_at?: string;
  reporter_id?: string;
  original_photo_url: string | null;
  original_photo_path?: string;
  public_consent?: boolean;
  volunteer_count?: number;
}

export interface IssueEvidence {
  id: string;
  issue_id: string;
  file_path?: string;
  file_url: string;
  evidence_type: 'BEFORE' | 'AFTER';
  created_at: string;
}

export interface IssueVolunteer {
  id: string;
  issue_id?: string;
  volunteer_id?: string;
  joined_at: string;
  left_at?: string | null;
}

export interface IssueComment {
  id: string;
  issue_id?: string;
  body: string;
  created_at: string;
}

export interface VolunteerTask extends IssueVolunteer {
  issue_id: string;
  issues?: Issue | Issue[] | null;
}

export interface VolunteerBadge {
  id: string;
  volunteer_id: string;
  badge_code: 'FIRST_FIX' | 'HELPING_HAND' | 'COMMUNITY_CHAMPION';
  title: string;
  description: string;
  awarded_at: string;
}

export interface VolunteerCreditTransaction {
  id: string;
  issue_id: string;
  volunteer_id: string;
  credits: number;
  reason: string;
  created_at: string;
}
