export interface QueueItem {
  id: string;
  url: string;
  title: string;
  active: boolean;
}

export interface AppState {
  queue: QueueItem[];
  salary: number;
  isRunning: boolean;
  status: string;
}
