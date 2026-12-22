import type {
  ApiResponse,
  BootstrapData,
  ChartInfoData,
  JobCodeData,
  LogCatData,
  LogDetailData,
  MeInfo,
  PageModel,
  XxlJobGroup,
  XxlJobInfo,
  XxlJobLogDTO,
  XxlJobUser,
} from '../types/api';

let runtimeContextPath = inferContextPath();
let onUnauthorizedCallback: (() => void) | null = null;

export function inferContextPath(): string {
  if (typeof window === 'undefined') return '';
  const pathname = window.location.pathname;
  const idx = pathname.indexOf('/v2');
  if (idx > 0) {
    return pathname.slice(0, idx).replace(/\/+$/, '');
  }
  return '';
}

export function getContextPath(): string {
  return runtimeContextPath;
}

export function setContextPath(path?: string | null): void {
  if (typeof path === 'string') {
    runtimeContextPath = path.replace(/\/+$/, '');
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export function buildUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${runtimeContextPath}${normalized}`;
}

export class ApiError extends Error {
  code: number;

  constructor(message: string, code = 500) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

async function parseJsonResponse<T>(
  response: Response,
  options?: { suppressAuthRedirect?: boolean },
): Promise<ApiResponse<T>> {
  const redirectedToLogin =
    response.redirected &&
    (response.url.includes('/auth/login') || response.url.includes('/v2/login'));

  if (response.status === 401 || redirectedToLogin) {
    if (!options?.suppressAuthRedirect) {
      onUnauthorizedCallback?.();
    }
    throw new ApiError('Unauthenticated', 501);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const text = await response.text();
    if (text.includes('/auth/doLogin') || text.includes('<!DOCTYPE') || text.includes('<html')) {
      if (!options?.suppressAuthRedirect) {
        onUnauthorizedCallback?.();
      }
      throw new ApiError('Session expired', 501);
    }
    throw new ApiError(`Unexpected response (${response.status})`, response.status);
  }

  const json = (await response.json()) as ApiResponse<T>;
  if (json.code === 501) {
    if (!options?.suppressAuthRedirect) {
      onUnauthorizedCallback?.();
    }
    throw new ApiError(json.msg || 'Unauthenticated', 501);
  }
  return json;
}

function toFormBody(
  params: Record<string, string | number | boolean | null | undefined | Array<string | number>>,
): URLSearchParams {
  const body = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null) continue;
    if (Array.isArray(val)) {
      for (const item of val) {
        body.append(key, String(item));
      }
    } else {
      body.append(key, String(val));
    }
  }
  return body;
}

export async function apiGet<T>(
  path: string,
  params?: Record<string, string | number | undefined | null>,
  options?: { suppressAuthRedirect?: boolean },
): Promise<T> {
  const url = new URL(buildUrl(path), window.location.origin);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  const res = await fetch(url.toString(), {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  const payload = await parseJsonResponse<T>(res, options);
  if (payload.code !== 200) {
    throw new ApiError(payload.msg || 'Request failed', payload.code);
  }
  return payload.data as T;
}

export async function apiPostForm<T = string | null>(
  path: string,
  params: Record<
    string,
    string | number | boolean | null | undefined | Array<string | number>
  > = {},
  options?: { suppressAuthRedirect?: boolean },
): Promise<T> {
  const res = await fetch(buildUrl(path), {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: toFormBody(params).toString(),
  });
  const payload = await parseJsonResponse<T>(res, options);
  if (payload.code !== 200) {
    throw new ApiError(payload.msg || 'Request failed', payload.code);
  }
  return payload.data as T;
}

// ---------- Auth & V2 Bootstrap APIs ----------

export async function fetchMe(): Promise<MeInfo> {
  const res = await fetch(buildUrl('/v2/api/me'), {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  if (!res.ok) {
    return { authenticated: false, contextPath: runtimeContextPath };
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return { authenticated: false, contextPath: runtimeContextPath };
  }
  const json = (await res.json()) as ApiResponse<MeInfo>;
  if (json.code !== 200 || !json.data) {
    return { authenticated: false, contextPath: runtimeContextPath };
  }
  if (typeof json.data.contextPath === 'string') {
    setContextPath(json.data.contextPath);
  }
  return json.data;
}

export async function loginApi(
  userName: string,
  password: string,
  remember: boolean,
): Promise<void> {
  await apiPostForm(
    '/auth/doLogin',
    {
      userName,
      password,
      ifRemember: remember ? 'on' : '',
    },
    { suppressAuthRedirect: true },
  );
}

export async function logoutApi(): Promise<void> {
  await apiPostForm('/auth/logout', {}, { suppressAuthRedirect: true });
}

export async function updatePasswordApi(oldPassword: string, password: string): Promise<void> {
  await apiPostForm('/auth/updatePwd', { oldPassword, password });
}

export function fetchBootstrap(): Promise<BootstrapData> {
  return apiGet<BootstrapData>('/v2/api/bootstrap');
}

export function fetchChartInfo(startDate: string, endDate: string): Promise<ChartInfoData> {
  return apiGet<ChartInfoData>('/chartInfo', { startDate, endDate });
}

export function fetchJobsByGroup(jobGroup: number): Promise<XxlJobInfo[]> {
  return apiGet<XxlJobInfo[]>('/v2/api/jobs-by-group', { jobGroup });
}

export function fetchJobCode(jobId: number): Promise<JobCodeData> {
  return apiGet<JobCodeData>('/v2/api/jobcode', { jobId });
}

export function fetchLogDetail(id: number): Promise<LogDetailData> {
  return apiGet<LogDetailData>('/v2/api/log-detail', { id });
}

// ---------- Jobs APIs ----------

export interface JobPageParams {
  offset: number;
  pagesize: number;
  jobGroup: number;
  triggerStatus: number;
  name: string;
  executorHandler: string;
  author: string;
}

export function fetchJobsPage(params: JobPageParams): Promise<PageModel<XxlJobInfo>> {
  return apiPostForm<PageModel<XxlJobInfo>>('/jobinfo/pageList', { ...params });
}

export interface JobMutationPayload {
  id?: number;
  jobGroup: number;
  name: string;
  author: string;
  alarmEmail?: string;
  scheduleType: string;
  scheduleConf?: string;
  misfireStrategy: string;
  executorRouteStrategy: string;
  executorHandler?: string;
  executorParam?: string;
  executorBlockStrategy: string;
  executorTimeout?: number;
  executorFailRetryCount?: number;
  glueType: string;
  glueSource?: string;
  glueRemark?: string;
  childJobId?: string;
}

export function createJob(payload: JobMutationPayload): Promise<string> {
  return apiPostForm<string>('/jobinfo/insert', {
    jobGroup: payload.jobGroup,
    name: payload.name,
    author: payload.author,
    alarmEmail: payload.alarmEmail ?? '',
    scheduleType: payload.scheduleType,
    scheduleConf: payload.scheduleConf ?? '',
    misfireStrategy: payload.misfireStrategy,
    executorRouteStrategy: payload.executorRouteStrategy,
    executorHandler: payload.executorHandler ?? '',
    executorParam: payload.executorParam ?? '',
    executorBlockStrategy: payload.executorBlockStrategy,
    executorTimeout: payload.executorTimeout ?? 0,
    executorFailRetryCount: payload.executorFailRetryCount ?? 0,
    glueType: payload.glueType,
    glueSource: payload.glueSource ?? '',
    glueRemark: payload.glueRemark ?? 'GLUE code initialization',
    childJobId: payload.childJobId ?? '',
  });
}

export function updateJob(payload: JobMutationPayload): Promise<string> {
  return apiPostForm<string>('/jobinfo/update', {
    id: payload.id,
    jobGroup: payload.jobGroup,
    name: payload.name,
    author: payload.author,
    alarmEmail: payload.alarmEmail ?? '',
    scheduleType: payload.scheduleType,
    scheduleConf: payload.scheduleConf ?? '',
    misfireStrategy: payload.misfireStrategy,
    executorRouteStrategy: payload.executorRouteStrategy,
    executorHandler: payload.executorHandler ?? '',
    executorParam: payload.executorParam ?? '',
    executorBlockStrategy: payload.executorBlockStrategy,
    executorTimeout: payload.executorTimeout ?? 0,
    executorFailRetryCount: payload.executorFailRetryCount ?? 0,
    glueType: payload.glueType,
    childJobId: payload.childJobId ?? '',
  });
}

export function deleteJob(id: number): Promise<string> {
  return apiPostForm<string>('/jobinfo/delete', { 'ids[]': [id] });
}

export function startJob(id: number): Promise<string> {
  return apiPostForm<string>('/jobinfo/start', { 'ids[]': [id] });
}

export function stopJob(id: number): Promise<string> {
  return apiPostForm<string>('/jobinfo/stop', { 'ids[]': [id] });
}

export function triggerJob(
  id: number,
  executorParam: string,
  addressList: string,
): Promise<string> {
  return apiPostForm<string>('/jobinfo/trigger', { id, executorParam, addressList });
}

export function fetchNextTriggerTimes(
  scheduleType: string,
  scheduleConf: string,
): Promise<string[]> {
  return apiPostForm<string[]>('/jobinfo/nextTriggerTime', { scheduleType, scheduleConf });
}

export function saveJobCode(id: number, glueSource: string, glueRemark: string): Promise<string> {
  return apiPostForm<string>('/jobcode/save', { id, glueSource, glueRemark });
}

// ---------- Logs APIs ----------

export interface LogPageParams {
  offset: number;
  pagesize: number;
  jobGroup: number;
  jobId: number;
  logStatus: number;
  filterTime: string;
}

export function fetchLogsPage(params: LogPageParams): Promise<PageModel<XxlJobLogDTO>> {
  return apiPostForm<PageModel<XxlJobLogDTO>>('/joblog/pageList', { ...params });
}

export function fetchLogDetailCat(logId: number, fromLineNum: number): Promise<LogCatData> {
  return apiPostForm<LogCatData>('/joblog/logDetailCat', { logId, fromLineNum });
}

export function killLog(id: number): Promise<string> {
  return apiPostForm<string>('/joblog/logKill', { id });
}

export function clearLogs(jobGroup: number, jobId: number, type: number): Promise<string> {
  return apiPostForm<string>('/joblog/clearLog', { jobGroup, jobId, type });
}

// ---------- Executors (JobGroup) APIs ----------

export interface ExecutorPageParams {
  offset: number;
  pagesize: number;
  appname: string;
  name: string;
}

export function fetchExecutorsPage(params: ExecutorPageParams): Promise<PageModel<XxlJobGroup>> {
  return apiPostForm<PageModel<XxlJobGroup>>('/jobgroup/pageList', { ...params });
}

export interface ExecutorMutationPayload {
  id?: number;
  appname: string;
  name: string;
  addressType: number;
  addressList?: string;
  accessToken?: string;
}

export function createExecutor(payload: ExecutorMutationPayload): Promise<string> {
  return apiPostForm<string>('/jobgroup/insert', {
    appname: payload.appname,
    name: payload.name,
    addressType: payload.addressType,
    addressList: payload.addressList ?? '',
    accessToken: payload.accessToken ?? '',
  });
}

export function updateExecutor(payload: ExecutorMutationPayload): Promise<string> {
  return apiPostForm<string>('/jobgroup/update', {
    id: payload.id,
    appname: payload.appname,
    name: payload.name,
    addressType: payload.addressType,
    addressList: payload.addressList ?? '',
    accessToken: payload.accessToken ?? '',
  });
}

export function deleteExecutor(id: number): Promise<string> {
  return apiPostForm<string>('/jobgroup/delete', { 'ids[]': [id] });
}

export function loadExecutorById(id: number): Promise<XxlJobGroup> {
  return apiPostForm<XxlJobGroup>('/jobgroup/loadById', { id });
}

// ---------- Users APIs ----------

export interface UserPageParams {
  offset: number;
  pagesize: number;
  username: string;
  role: number;
}

export function fetchUsersPage(params: UserPageParams): Promise<PageModel<XxlJobUser>> {
  return apiPostForm<PageModel<XxlJobUser>>('/user/pageList', { ...params });
}

export interface UserMutationPayload {
  id?: number;
  username: string;
  password?: string;
  role: number;
  permission?: string;
}

export function createUser(payload: UserMutationPayload): Promise<string> {
  return apiPostForm<string>('/user/insert', {
    username: payload.username,
    password: payload.password ?? '',
    role: payload.role,
    permission: payload.permission ?? '',
  });
}

export function updateUser(payload: UserMutationPayload): Promise<string> {
  return apiPostForm<string>('/user/update', {
    id: payload.id,
    username: payload.username,
    password: payload.password ?? '',
    role: payload.role,
    permission: payload.permission ?? '',
  });
}

export function deleteUser(id: number): Promise<string> {
  return apiPostForm<string>('/user/delete', { 'ids[]': [id] });
}
