import { fetch } from 'undofetch';

export const hdx = {
  fetch: async (url: string) => {
    const res = await fetch(url);
    return res.json();
  },
};
