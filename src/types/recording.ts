export interface Recording {
  id: string;
  title: string;
  filePath: string;
  thumbnailPath: string | null;
  duration: number;
  fileSize: number;
  resolution: string | null;
  frameRate: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardStats {
  totalRecordings: number;
  storageBytes: number;
  saveLocation: string;
  recent: Recording[];
}

export type RecordingSort = "createdAt" | "title" | "duration" | "fileSize";
export type SortDirection = "asc" | "desc";
