import mongoose from "mongoose";

export type FakeTxn = {
  _id: string;
  userId: string;
  categoryId: string;
  type: "income" | "expense";
  amount: number;
  txnDate: string;
  note: string;
};

export type FakeCategory = { _id: string; userId: string; name: string; type: "income" | "expense"; color?: string };
export type FakeBudget = { _id: string; userId: string; categoryId: string; month: string; amount: number };

function idOf(value: unknown) {
  return value instanceof mongoose.Types.ObjectId ? value.toHexString() : String(value);
}

function matchDoc(doc: Record<string, unknown>, match: Record<string, unknown>) {
  for (const [key, rawCond] of Object.entries(match)) {
    const value = doc[key];
    if (rawCond instanceof mongoose.Types.ObjectId || rawCond instanceof RegExp || Array.isArray(rawCond) || (rawCond && typeof rawCond !== "object")) {
      if (idOf(value) !== idOf(rawCond)) return false;
      continue;
    }
    if (rawCond && typeof rawCond === "object") {
      const cond = rawCond as Record<string, unknown>;
      if ("$gte" in cond && String(value) < String(cond.$gte)) return false;
      if ("$lte" in cond && String(value) > String(cond.$lte)) return false;
      if ("$in" in cond && !(cond.$in as unknown[]).some((item) => idOf(value) === idOf(item))) return false;
      if ("$regex" in cond) {
        const re = new RegExp(String(cond.$regex), String(cond.$options ?? ""));
        if (!re.test(String(value ?? ""))) return false;
      }
      continue;
    }
    if (String(value) !== String(rawCond)) return false;
  }
  return true;
}

function resolvePath(doc: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[key];
    return undefined;
  }, doc);
}

function groupKeyValue(doc: Record<string, unknown>, key: unknown): unknown {
  if (typeof key === "string" && key.startsWith("$")) return resolvePath(doc, key.slice(1));
  if (key && typeof key === "object") {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(key as Record<string, unknown>)) {
      if (v && typeof v === "object" && "$substr" in (v as Record<string, unknown>)) {
        const [field, start, length] = (v as { $substr: [string, number, number] }).$substr;
        result[k] = String(resolvePath(doc, field.slice(1))).slice(start, start + length);
      } else {
        result[k] = groupKeyValue(doc, v);
      }
    }
    return result;
  }
  return key;
}

function groupIdKey(value: unknown): string {
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function fakeAggregate(rows: Array<Record<string, unknown>>, pipeline: Array<Record<string, unknown>>) {
  let docs = [...rows];
  for (const stage of pipeline) {
    if ("$match" in stage) {
      docs = docs.filter((doc) => matchDoc(doc, stage.$match as Record<string, unknown>));
    } else if ("$group" in stage) {
      const spec = stage.$group as Record<string, unknown>;
      const groups = new Map<string, Record<string, unknown>>();
      for (const doc of docs) {
        const key = groupKeyValue(doc, spec._id);
        const k = groupIdKey(key);
        const existing = groups.get(k) ?? { _id: key };
        for (const [field, acc] of Object.entries(spec)) {
          if (field === "_id") continue;
          const a = acc as Record<string, unknown>;
          const sumField = a.$sum as string;
          existing[field] = Number(existing[field] ?? 0) + Number(sumField.startsWith("$") ? resolvePath(doc, sumField.slice(1)) : sumField);
        }
        groups.set(k, existing);
      }
      docs = [...groups.values()];
    } else if ("$sort" in stage) {
      const sort = stage.$sort as Record<string, number>;
      docs.sort((a, b) => {
        for (const [path, dir] of Object.entries(sort)) {
          const av = resolvePath(a, path);
          const bv = resolvePath(b, path);
          if (av === bv) continue;
          return (av! > bv! ? 1 : -1) * (dir >= 0 ? 1 : -1);
        }
        return 0;
      });
    } else if ("$limit" in stage) {
      docs = docs.slice(0, Number(stage.$limit));
    }
  }
  return Promise.resolve(docs);
}

export function fakeFind(
  rows: Array<Record<string, unknown>>,
  query: Record<string, unknown>,
  categories: FakeCategory[],
) {
  const state = { rows: rows.filter((doc) => matchDoc(doc, query)), sort: null as Record<string, number> | null, limit: null as number | null, populate: false };
  const chain = {
    select() { return chain; },
    populate() { state.populate = true; return chain; },
    sort(spec: Record<string, number>) { state.sort = spec; return chain; },
    limit(n: number) { state.limit = n; return chain; },
    lean() {
      let result = [...state.rows];
      if (state.sort) {
        result.sort((a, b) => {
          for (const [path, dir] of Object.entries(state.sort!)) {
            const av = resolvePath(a, path);
            const bv = resolvePath(b, path);
            if (av === bv) continue;
            return (av! > bv! ? 1 : -1) * (dir >= 0 ? 1 : -1);
          }
          return 0;
        });
      }
      if (state.limit !== null) result = result.slice(0, state.limit);
      return Promise.resolve(result.map((doc) => {
        const copy = { ...doc };
        if (state.populate) {
          const cat = categories.find((c) => c._id === idOf(doc.categoryId));
          copy.categoryId = cat ? { _id: cat._id, name: cat.name, color: cat.color } : null;
        }
        return copy;
      }));
    },
  };
  return chain;
}
