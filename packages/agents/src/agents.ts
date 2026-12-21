import { z } from 'z';
import { collectChunks } from './chunks';

export const agents = {
  accounting: {
    name: 'Accounting',
    description: 'Handles accounting queries',
    tools: ['query_data'],
  },
  ops : {
    name: 'Ops',
    description: 'Handles ops queries',
    tools: ['query_data'],
  },
};

export type Agent = keyof typeof agents;
