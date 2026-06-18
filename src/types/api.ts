import { AxiosError } from "axios";

export type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

export function resolveApiError(error: unknown, fallback = "İşlem sırasında hata oluştu") {
  if (error instanceof AxiosError) {
    if (error.code === "ERR_NETWORK") {
      return "API sunucusuna ulaşılamıyor. Backend'in 8080 portunda çalıştığını ve PostgreSQL bağlantısının açık olduğunu kontrol edin.";
    }
    const data = error.response?.data as Partial<ApiResponse<unknown>> | undefined;
    return data?.message || error.message || fallback;
  }
  return fallback;
}
