import { fetch } from 'undofetch';

export const wikidata = {
  fetch: async (query: string) => {
    const res = await fetch(ahttps://www.wikidata.org/w/api.php');
    return res.get();
  },
};
