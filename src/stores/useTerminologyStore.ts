import { create } from "zustand";
import { persist } from "zustand/middleware";

import type { TermEntry } from "@/lib/terminology/types";
import { mergeTerms, normalizeTermEntry } from "@/lib/terminology/utils";

export type AddTermResult = "added" | "updated" | "invalid";

const DEFAULT_TERMS: TermEntry[] = [{ id: "term-wuxia", source: "Wuxia", target: "武侠" }];

type TerminologyState = {
  terms: TermEntry[];
};

type TerminologyActions = {
  addTerm: (source: string, target: string) => AddTermResult;
  updateTerm: (id: string, source: string, target: string) => AddTermResult;
  removeTerm: (id: string) => void;
  importTerms: (incoming: TermEntry[], mode: "merge" | "replace") => void;
  clearTerms: () => void;
};

export type TerminologyStore = TerminologyState & TerminologyActions;

export const useTerminologyStore = create<TerminologyStore>()(
  persist(
    (set, get) => ({
      terms: DEFAULT_TERMS,

      addTerm: (source, target) => {
        const entry = normalizeTermEntry(source, target);
        if (!entry) return "invalid";

        const key = entry.source.toLowerCase();
        const existing = get().terms.find((term) => term.source.toLowerCase() === key);
        if (existing) {
          set({
            terms: get().terms.map((term) =>
              term.id === existing.id ? { ...term, target: entry.target } : term,
            ),
          });
          return "updated";
        }

        set({ terms: [...get().terms, entry] });
        return "added";
      },

      updateTerm: (id, source, target) => {
        const entry = normalizeTermEntry(source, target, id);
        if (!entry) return "invalid";

        const duplicate = get().terms.find(
          (term) => term.id !== id && term.source.toLowerCase() === entry.source.toLowerCase(),
        );
        if (duplicate) return "invalid";

        set({
          terms: get().terms.map((term) => (term.id === id ? entry : term)),
        });
        return "updated";
      },

      removeTerm: (id) => {
        set({ terms: get().terms.filter((term) => term.id !== id) });
      },

      importTerms: (incoming, mode) => {
        if (mode === "replace") {
          set({ terms: mergeTerms([], incoming) });
          return;
        }
        set({ terms: mergeTerms(get().terms, incoming) });
      },

      clearTerms: () => set({ terms: [] }),
    }),
    {
      name: "audiodoc-terminology",
      partialize: (state) => ({ terms: state.terms }),
    },
  ),
);