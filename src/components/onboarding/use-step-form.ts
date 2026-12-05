"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm, type DefaultValues, type FieldValues, type Resolver } from "react-hook-form";
import type { z } from "zod";

type Action<T> = (raw: T) => Promise<{ error: string } | undefined>;

/**
 * react-hook-form + the step's Zod schema. On submit the raw form values (the
 * text the user typed) go to the server action, which validates them again.
 */
export function useStepForm<S extends z.ZodType<unknown, FieldValues>>(
  schema: S,
  defaultValues: z.input<S>,
  action: Action<z.input<S>>,
) {
  const form = useForm<z.input<S>, unknown, z.output<S>>({
    resolver: zodResolver(schema as never) as unknown as Resolver<z.input<S>, unknown, z.output<S>>,
    defaultValues: defaultValues as DefaultValues<z.input<S>>,
    mode: "onTouched",
  });
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const onSubmit = form.handleSubmit(() =>
    startTransition(async () => {
      setError(null);
      const result = await action(form.getValues());
      if (result?.error) setError(result.error);
    }),
  );
  return { form, onSubmit, pending, error };
}
