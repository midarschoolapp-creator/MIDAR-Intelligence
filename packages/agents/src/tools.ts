import { agents } from './agents';

export const tools = {
  query_data: {
    name: 'qery_data',
    description: 'Query data from the database',
    input: { query: { type: 'string' } },
  },
  send_message: {
    name: 'send_message',
    description: 'Send a message',
    input: { message: { type: 'string' } },
  },
};
