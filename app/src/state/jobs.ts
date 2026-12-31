import { create } from 'zustand';
import { jobsApi, type Application, type JobProfile, type Match } from '@/lib/jobs';

// The job helper's latest picture, shared by its screens (Kin Sight and the Kin app).
type JobsStore = {
  ready: boolean | null;
  profile: JobProfile | null;
  matches: Match[];
  apps: Application[];
  loading: boolean;
  /** Why the last load failed, for saying out loud. */
  error: unknown;
  load: () => Promise<void>;
  setApp: (a: Application) => void;
};

export const useJobs = create<JobsStore>()((set, get) => ({
  ready: null,
  profile: null,
  matches: [],
  apps: [],
  loading: false,
  error: null,
  load: async () => {
    if (get().loading) return;
    set({ loading: true });
    try {
      const [st, profile, m, a] = await Promise.all([jobsApi.status(), jobsApi.profile(), jobsApi.matches(), jobsApi.apps()]);
      set({ ready: st.search, profile, matches: m.matches, apps: a.apps, loading: false, error: null });
    } catch (error) {
      set({ loading: false, error });
    }
  },
  setApp: (a) => set({ apps: [a, ...get().apps.filter((x) => x.id !== a.id)] }),
}));
