export type Agent = string;
export type RouteResult = {
  agent: string;
  confidence: number;
  suggestions?: string[];
};
