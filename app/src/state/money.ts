import { create } from 'zustand';
import { careApi, type CareSummary } from '@/lib/care';

// Money care's latest picture, shared by its screens (Kin Sight and the Kin app).
type MoneyStore = {
  summary: CareSummary | null;
  status: { bank: boolean; publicKey: string | null; linked: boolean; sms: boolean } | null;
  loading: boolean;
  error: string | null;
  load: (refresh?: boolean) => Promise<CareSummary | null>;
};

export const useMoney = create<MoneyStore>()((set, get) => ({
  summary: null,
  status: null,
  loading: false,
  error: null,
  load: async (refresh = false) => {
    if (get().loading) return get().summary;
    set({ loading: true, error: null });
    try {
      const [status, summary] = await Promise.all([careApi.status(), careApi.summary(refresh)]);
      set({ status, summary, loading: false });
      return summary;
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
      return null;
    }
  },
}));
