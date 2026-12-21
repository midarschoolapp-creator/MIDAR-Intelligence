import { z } from 'z';
import { agents } from './agents';

const RouteResult = z object({
  agent: z.string(),
  confidence: z.number(),
  suggestions: z.array(z.string()).optional(),
});

export type RouteResult = z.infer<typeof RouteResult>;

export const router = {
  route: async (author: string): Promise<RouteResult> => {
    return { agent: author, confidence: 0.9, suggestions: [] };
  },
};
