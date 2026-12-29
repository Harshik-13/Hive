export { api, setAuthToken, getAuthToken } from './api';
export { submitScan } from './scanService';
export type { ScanResult, ScanSuccessData, ScanErrorData, ScanErrorCode, ScanActionHint } from './scanService';
export {
  categoriesApi, studentsApi, sessionsApi, activityLogsApi,
  notificationsApi, sessionsStatsApi, dashboardApi, facultyApi, profileApi,
} from './apiService';
export type {
  DataResponse, PaginatedDataResponse, SessionWithDetails,
  NotificationItem, SessionStats, DashboardStats, FacultyMember,
} from './apiService';
