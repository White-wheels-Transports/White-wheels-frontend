'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { SettingsEditor } from '@/components/admin/SettingsEditor';
import { extractApiError } from '@/lib/api/client';
import { getSetting, listSettings, updateSetting, type SettingKey } from '@/lib/api/operations';
import { listStates } from '@/lib/api/pricing';
import { useAuthStore } from '@/store/auth';

const GROUPS: { key: SettingKey; label: string; description: string }[] = [
  { key: 'booking', label: 'Bookings', description: 'Choose where customers can travel from and set booking limits.' },
  { key: 'pricing', label: 'Prices & busy periods', description: 'Manage customer charges, operating costs and seasonal pricing.' },
  { key: 'payments', label: 'Payment options', description: 'Set deposits, payment methods and provider order.' },
  { key: 'refunds', label: 'Refunds', description: 'Choose refund amounts and charges that are not refunded.' },
  { key: 'permissions', label: 'Staff access', description: 'Choose which back-office tasks each role can perform.' },
];

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const role = useAuthStore((state) => state.user?.role);
  const isAdmin = role === 'admin';
  const settings = useQuery({ queryKey: ['admin-settings'], queryFn: listSettings });
  const states = useQuery({ queryKey: ['nigerian-states'], queryFn: listStates });
  const [selected, setSelected] = useState<SettingKey>('booking');
  const [drafts, setDrafts] = useState<Partial<Record<SettingKey, Record<string, unknown>>>>({});
  const selectedSetting = useQuery({
    queryKey: ['admin-setting', selected],
    queryFn: () => getSetting(selected),
    enabled: !settings.isPending && !settings.isError,
  });
  const current = selectedSetting.data ?? settings.data?.find((item) => item.key === selected);
  const draft = drafts[selected] ?? current?.value;

  const save = useMutation({
    mutationFn: ({ key, value }: { key: SettingKey; value: Record<string, unknown> }) => updateSetting(key, value),
    onSuccess: (saved, variables) => {
      const label = GROUPS.find((item) => item.key === variables.key)?.label ?? 'Settings';
      toast.success(`${label} saved`);
      setDrafts((existing) => ({ ...existing, [variables.key]: saved.value }));
      queryClient.setQueryData(['admin-setting', variables.key], saved);
      void queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-setting', variables.key] });
    },
    onError: (error) => toast.error(extractApiError(error)),
  });

  const isDirty = Boolean(current && draft && JSON.stringify(current.value) !== JSON.stringify(draft));
  const updateDraft = (value: Record<string, unknown>) => {
    setDrafts((existing) => ({ ...existing, [selected]: value }));
  };
  const group = GROUPS.find((item) => item.key === selected)!;

  function submit() {
    if (!draft || !isDirty) return;
    save.mutate({ key: selected, value: draft });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="rounded-3xl border border-border bg-surface p-6 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-gold">Your business settings</p>
        <h1 className="mt-2 text-3xl font-black text-white">Platform settings</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-400">
          Adjust how bookings, prices, payments and refunds work. Each section uses everyday terms, and changes are recorded for accountability.
        </p>
      </section>

      <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        <nav aria-label="Settings groups" className="h-fit space-y-1 rounded-2xl border border-border bg-surface p-3">
          {GROUPS.filter((item) => item.key !== 'permissions' || isAdmin).map((item) => (
            <button
              type="button"
              key={item.key}
              onClick={() => setSelected(item.key)}
              aria-current={selected === item.key ? 'true' : undefined}
              className={`w-full rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${
                selected === item.key ? 'bg-gold/10 text-gold' : 'text-gray-400 hover:bg-surface-raised hover:text-white'
              }`}
            >
              {item.label}
              <span className="mt-1 block text-xs font-normal text-gray-500">{item.description}</span>
            </button>
          ))}
        </nav>

        <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">{group.label}</h2>
              <p className="mt-1 text-sm text-gray-400">{group.description}</p>
            </div>
            {current && (
              <span className="rounded-full border border-border px-3 py-1 text-xs text-gray-500">
                {current.updatedAt ? `Last updated ${new Date(current.updatedAt).toLocaleString('en-NG')}` : 'Using default settings'}
              </span>
            )}
          </div>

          {settings.isPending ? (
            <div role="status" aria-label="Loading settings" className="mt-5 space-y-5">
              {[3, 6].map((fields) => (
                <div key={fields} className="rounded-2xl border border-border p-5">
                  <div className="h-4 w-48 animate-pulse rounded bg-surface-raised" />
                  <div className="mt-2.5 h-3 w-80 max-w-full animate-pulse rounded bg-surface-raised/70" />
                  <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: fields }).map((_, i) => (
                      <div key={i} className="space-y-2">
                        <div className="h-3 w-32 animate-pulse rounded bg-surface-raised" />
                        <div className="h-11 animate-pulse rounded-lg bg-surface-raised/60" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : settings.isError ? (
            <div role="alert" className="mt-5 rounded-xl border border-red-400/20 p-5 text-sm text-red-200">
              Settings couldn&apos;t be loaded: {extractApiError(settings.error)}
              <button type="button" onClick={() => void settings.refetch()} className="ml-3 text-gold underline">Retry</button>
            </div>
          ) : (
            <>
              {selectedSetting.isError && <p role="alert" className="mt-4 text-sm text-red-200">This group could not be loaded: {extractApiError(selectedSetting.error)}</p>}
              {selected === 'permissions' && (
                <div className="mt-5 flex gap-2 rounded-xl border border-orange-300/20 bg-orange-300/5 p-4 text-xs leading-5 text-orange-100">
                  <ShieldAlert size={16} className="mt-0.5 shrink-0" />
                  These choices control what staff can do. Admin access to this page is protected so you cannot accidentally lock admins out.
                </div>
              )}
              {draft ? (
                <div className="mt-5">
                  <SettingsEditor
                    settingKey={selected}
                    value={draft}
                    states={states.data ?? []}
                    statesLoading={states.isPending}
                    statesError={states.isError ? extractApiError(states.error) : undefined}
                    onRetryStates={() => void states.refetch()}
                    onChange={updateDraft}
                  />
                </div>
              ) : (
                <div role="alert" className="mt-5 rounded-xl border border-border p-5 text-sm text-gray-300">
                  This section&apos;s settings are not available yet. Try refreshing the page.
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-gray-500">
                  {isDirty ? 'You have unsaved changes.' : 'No unsaved changes. Updates are recorded in the activity log.'}
                  {selected === 'pricing' && ' Amounts are entered in naira.'}
                </p>
                <button type="button" onClick={submit} disabled={save.isPending || !isDirty} className="inline-flex items-center gap-2 rounded-xl bg-gold px-5 py-3 text-sm font-bold text-black disabled:opacity-50">
                  <Save size={15} /> {save.isPending ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
