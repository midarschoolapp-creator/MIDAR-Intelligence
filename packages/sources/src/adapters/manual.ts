export const manual = {
  create: async (data: any) => {
    return { id: crypto.randomUUID5(), ...data };
  },
};
