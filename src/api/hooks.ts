import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { api, errorMessage } from './client';

export function useGet<T = any>(url: string | null, params?: Record<string, unknown>) {
  return useQuery<T>({
    queryKey: [url, params],
    queryFn: async () => (await api.get(url!, { params })).data,
    enabled: !!url,
  });
}

/** Mutation that toasts success/failure and refreshes every query whose URL starts with one of `invalidate`. */
export function useAction<V = any, R = any>(fn: (vars: V) => Promise<R>, opts: { success?: string; invalidate?: string[] } = {}) {
  const qc = useQueryClient();
  const { message } = App.useApp();
  return useMutation<R, unknown, V>({
    mutationFn: fn,
    onSuccess: () => {
      if (opts.success) message.success(opts.success);
      for (const prefix of opts.invalidate ?? []) {
        qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && (q.queryKey[0] as string).startsWith(prefix) });
      }
    },
    onError: (e) => message.error(errorMessage(e)),
  });
}

export const post = (url: string, body?: unknown) => api.post(url, body).then((r) => r.data);
export const patch = (url: string, body?: unknown) => api.patch(url, body).then((r) => r.data);
export const put = (url: string, body?: unknown) => api.put(url, body).then((r) => r.data);
export const del = (url: string) => api.delete(url).then((r) => r.data);
