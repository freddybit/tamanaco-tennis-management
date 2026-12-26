export interface AuthPlayerSummary {
  profileKey: number;
  firstName: string;
  firstLastname: string;
}

export interface AuthUser {
  profileKey: number;
  email: string;
  playerKey: number | null;
  displayName: string;
  roles: string[];
  permissions: string[];
  player: AuthPlayerSummary | null;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  expiresIn: string;
  user: AuthUser;
}
