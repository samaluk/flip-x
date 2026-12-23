type Row = Record<string, unknown> & { _id: string };

export type MemoryDatabase = ReturnType<typeof createMemoryDatabase>;

export function createMemoryDatabase() {
  const tables = new Map<string, Row[]>();
  let sequence = 0;

  const rows = (table: string) => {
    const existing = tables.get(table);
    if (existing) return existing;
    const created: Row[] = [];
    tables.set(table, created);
    return created;
  };

  const locate = (id: string) => {
    for (const [table, entries] of tables) {
      const index = entries.findIndex((row) => row._id === id);
      if (index !== -1) return { table, entries, index };
    }
    throw new Error(`No row ${id}`);
  };

  const withoutUndefined = (row: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined));

  return {
    rows,
    dump: () => Object.fromEntries([...tables].toSorted(([a], [b]) => (a < b ? -1 : 1))),
    db: {
      insert: async (table: string, value: Record<string, unknown>) => {
        sequence += 1;
        const _id = `${table}-${sequence}`;
        rows(table).push(structuredClone({ ...withoutUndefined(value), _id }));
        return _id;
      },
      patch: async (id: string, value: Record<string, unknown>) => {
        const { entries, index } = locate(id);
        entries[index] = structuredClone({
          ...withoutUndefined({ ...entries[index], ...value }),
          _id: id,
        });
      },
      delete: async (id: string) => {
        const { entries, index } = locate(id);
        entries.splice(index, 1);
      },
      query: (table: string) => ({
        withIndex: (
          _index: string,
          range: (query: { eq: (field: string, value: unknown) => unknown }) => unknown,
        ) => {
          const filters: Array<[string, unknown]> = [];
          const query = {
            eq: (field: string, value: unknown) => {
              filters.push([field, value]);
              return query;
            },
          };
          range(query);
          return {
            collect: async () =>
              rows(table)
                .filter((row) => filters.every(([field, value]) => row[field] === value))
                .map((row) => structuredClone(row)),
          };
        },
      }),
    },
  };
}
