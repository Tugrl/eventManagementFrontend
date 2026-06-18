export type LoginRequest = {
  email: string;
  password: string;
};

export type AuthUser = {
  id: number;
  fullName: string;
  email: string;
  role: "ADMIN" | "USER";
  companyId: number;
};

export type LoginPayload = {
  user: AuthUser;
};
