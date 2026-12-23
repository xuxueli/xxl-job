export interface ApiResponse<T = unknown> {
  code: number;
  msg?: string | null;
  data?: T;
}

export interface PageModel<T> {
  data: T[];
  total: number;
}

export interface MeInfo {
  authenticated: boolean;
  contextPath?: string;
  version?: string;
  serverI18n?: string;
  userId?: number | string;
  username?: string;
  isAdmin?: boolean;
  permissionGroupIds?: number[];
}

export interface XxlJobGroup {
  id: number;
  appname: string;
  name: string;
  addressType: number; // 0 = auto, 1 = manual
  addressList?: string | null;
  accessToken?: string | null;
  updateTime?: string | number | null;
  registryList?: string[] | null;
}

export interface XxlJobInfo {
  id: number;
  jobGroup: number;
  name: string;
  author: string;
  alarmEmail?: string | null;
  scheduleType: string;
  scheduleConf?: string | null;
  misfireStrategy: string;
  executorRouteStrategy: string;
  executorHandler?: string | null;
  executorParam?: string | null;
  executorBlockStrategy: string;
  executorTimeout: number;
  executorFailRetryCount: number;
  glueType: string;
  glueSource?: string | null;
  glueRemark?: string | null;
  glueUpdatetime?: string | number | null;
  childJobId?: string | null;
  triggerStatus: number; // 0 = stopped, 1 = running
  triggerLastTime: number;
  triggerNextTime: number;
  addTime?: string | number | null;
  updateTime?: string | number | null;
}

export interface XxlJobLogDTO {
  id: number;
  jobGroup: number;
  jobId: number;
  executorAddress?: string | null;
  executorHandler?: string | null;
  executorParam?: string | null;
  executorShardingParam?: string | null;
  executorFailRetryCount: number;
  triggerTime?: string | null;
  triggerCode: number;
  triggerMsg?: string | null;
  handleTime?: string | null;
  handleCode: number;
  handleMsg?: string | null;
  alarmStatus: number;
}

export interface XxlJobLogGlue {
  id: number;
  jobId: number;
  glueType: string;
  glueSource?: string | null;
  glueRemark?: string | null;
  addTime?: string | number | null;
  updateTime?: string | number | null;
}

export interface XxlJobUser {
  id: number;
  username: string;
  password?: string | null;
  token?: string | null;
  role: number; // 0 = normal, 1 = admin
  permission?: string | null;
}

export interface DashboardSummary {
  jobInfoCount: number;
  jobLogCount: number;
  jobLogSuccessCount: number;
  executorCount: number;
}

export interface RawEnumItem {
  name?: string;
  value?: string;
  code?: string;
  title?: string;
  label?: string;
  desc?: string;
}

export interface BootstrapData {
  jobGroups: XxlJobGroup[];
  allJobGroups?: XxlJobGroup[];
  dashboard: DashboardSummary;
  enums?: {
    scheduleTypes?: Array<string | RawEnumItem>;
    misfireStrategies?: Array<string | RawEnumItem>;
    routeStrategies?: Array<string | RawEnumItem>;
    blockStrategies?: Array<string | RawEnumItem>;
    glueTypes?: Array<string | RawEnumItem>;
  };
}

export interface ChartInfoData {
  triggerDayList: string[];
  triggerDayCountRunningList: number[];
  triggerDayCountSucList: number[];
  triggerDayCountFailList: number[];
  triggerCountRunningTotal: number;
  triggerCountSucTotal: number;
  triggerCountFailTotal: number;
}

export interface JobCodeData {
  jobInfo: XxlJobInfo;
  jobLogGlues: XxlJobLogGlue[];
}

export interface LogDetailData {
  log: XxlJobLogDTO;
  jobInfo?: XxlJobInfo | null;
}

export interface LogCatData {
  fromLineNum: number;
  toLineNum: number;
  logContent: string;
  isEnd?: boolean;
  end?: boolean;
}
