'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { type FieldErrors, useForm, type UseFormRegister } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  PRIORITY_SORT_FIELDS,
  RETENTION_STATUSES,
} from '@/features/customer-retention/api/retention.contract';
import {
  PRIORITY_SORT_LABELS,
  RETENTION_STATUS_LABELS,
} from '@/features/customer-retention/model/labels';
import type { RetentionFilters as Filters } from '@/features/customer-retention/model/query';
import { buildRetentionHref } from '@/features/customer-retention/model/urls';
import {
  ALL_STATUSES,
  type RetentionFiltersForm,
  retentionFiltersSchema,
  toRetentionFilters,
  toRetentionFormValues,
} from '@/features/customer-retention/validation/filters-schema';
import { MODEL_KEYS } from '@/features/prediction-models/api/contract';
import { resolveModelIdentity } from '@/features/prediction-models/model/model-identity';
import { fieldA11y, FilterField } from '@/features/reservations/components/FilterField';
import { pageSizeOptions } from '@/features/reservations/validation/filters-schema';
import { RETENTION_PATH } from '@/lib/routes';

type FormOutput = ReturnType<typeof retentionFiltersSchema.parse>;

/**
 * Filtros de «Retención de clientes»: modelo, sede, estado de gestión, orden y tamaño de página.
 * No hay fechas: la ventana de 72 horas la define el backend. Al aplicar se navega a una URL
 * canónica y el cursor se descarta (está ligado a los filtros anteriores).
 */
export function RetentionFilters({ initial }: { initial: Filters }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const form = useForm<RetentionFiltersForm, unknown, FormOutput>({
    resolver: zodResolver(retentionFiltersSchema),
    defaultValues: toRetentionFormValues(initial),
  });
  const navigate = (href: string) => startTransition(() => router.push(href));
  const onSubmit = form.handleSubmit((values) =>
    navigate(buildRetentionHref(toRetentionFilters(values))),
  );

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Filtros de clientes prioritarios"
      aria-busy={pending}
      className="mb-5 rounded-xl border bg-card p-4 shadow-surface sm:p-5"
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-[repeat(6,minmax(0,1fr))_auto] lg:items-start">
        <RetentionFilterFields
          register={form.register}
          errors={form.formState.errors}
          pageSizes={pageSizeOptions(initial.limit)}
        />
        <div className="col-span-2 flex md:col-span-3 lg:col-span-1 lg:pt-[19px]">
          <Button type="submit" disabled={pending} className="w-full lg:w-auto">
            {pending ? 'Aplicando…' : 'Aplicar filtros'}
          </Button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Citas de las próximas 72 horas en horario de Lima. Cambiar el modelo consulta sus propias
          estimaciones.
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => navigate(RETENTION_PATH)}
          className="-mr-2"
        >
          Restablecer
        </Button>
      </div>
    </form>
  );
}

function RetentionFilterFields({
  register,
  errors,
  pageSizes,
}: {
  register: UseFormRegister<RetentionFiltersForm>;
  errors: FieldErrors<RetentionFiltersForm>;
  pageSizes: number[];
}) {
  return (
    <>
      <FilterField id="ret-model" label="Modelo">
        <NativeSelect id="ret-model" className="w-full" {...register('modelKey')}>
          {MODEL_KEYS.map((key) => (
            <NativeSelectOption key={key} value={key}>
              {resolveModelIdentity(key).label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FilterField>
      <FilterField id="ret-clinic" label="Sede" error={errors.clinicId?.message}>
        <Input
          inputMode="numeric"
          placeholder="Todas las sedes"
          autoComplete="off"
          {...fieldA11y('ret-clinic', errors.clinicId?.message)}
          {...register('clinicId')}
        />
      </FilterField>
      <FilterField id="ret-status" label="Estado de gestión">
        <NativeSelect id="ret-status" className="w-full" {...register('retentionStatus')}>
          <NativeSelectOption value={ALL_STATUSES}>Todos</NativeSelectOption>
          {RETENTION_STATUSES.map((status) => (
            <NativeSelectOption key={status} value={status}>
              {RETENTION_STATUS_LABELS[status]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FilterField>
      <FilterField id="ret-sort" label="Ordenar por">
        <NativeSelect id="ret-sort" className="w-full" {...register('sort')}>
          {PRIORITY_SORT_FIELDS.map((field) => (
            <NativeSelectOption key={field} value={field}>
              {PRIORITY_SORT_LABELS[field]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FilterField>
      <FilterField id="ret-direction" label="Dirección">
        <NativeSelect id="ret-direction" className="w-full" {...register('direction')}>
          <NativeSelectOption value="asc">Ascendente</NativeSelectOption>
          <NativeSelectOption value="desc">Descendente</NativeSelectOption>
        </NativeSelect>
      </FilterField>
      <FilterField id="ret-limit" label="Por página">
        <NativeSelect id="ret-limit" className="w-full" {...register('limit')}>
          {pageSizes.map((size) => (
            <NativeSelectOption key={size} value={String(size)}>
              {size}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FilterField>
    </>
  );
}
