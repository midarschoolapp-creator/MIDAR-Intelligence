import { agents } from './agents';

export const supervisor = {
  supervise: async (query: string): Promise<string> => {
    return `query: ${query}` ;
  },
};
