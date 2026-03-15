export interface Project {
  id: string;
  name: string;
  publishable_key: string;
  secret_key: string;
  created_at: string;
}

export interface CreateProjectRequest {
  name: string;
}

export interface CreateProjectResponse {
  id: string;
  name: string;
  publishable_key: string;
  secret_key: string;
  created_at: string;
}
