import axios from "axios";
import { ApiOriginConfigurationError, getApiOrigin } from "./api-origin";

const axiosInstance = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000, // таймаут 10 секунд
});

axiosInstance.interceptors.request.use((config) => {
  if (typeof window === "undefined") {
    config.baseURL = `${getApiOrigin()}/api`;
  }
  return config;
});

// Response interceptor — централизованная обработка ошибок
axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    // Можно добавить глобальный лог ошибок
    console.error(
      JSON.stringify({
        event: "api_request_failed",
        status: error.response?.status,
        code: error.code,
        ...(error instanceof ApiOriginConfigurationError && {
          message: error.message,
        }),
      }),
    );
    return Promise.reject(error);
  },
);

export default axiosInstance;
