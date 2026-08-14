// Thin server-function wrappers for contact name automation + integration health.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const runContactNameAutofill = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(20).max(600).default(300), refreshAvatars: z.boolean().default(false) }).parse(d ?? {}),
  )
  .handler(async ({ data }) => {
    const { autofillContactNames } = await import("./contact-autofill.server");
    return autofillContactNames({ limit: data.limit, refreshAvatars: data.refreshAvatars });
  });

export const getIntegrationHealth = createServerFn({ method: "GET" }).handler(async () => {
  const { getIntegrationHealthImpl } = await import("./integration-health.server");
  return getIntegrationHealthImpl();
});

export const applyWebhookUrls = createServerFn({ method: "POST" }).handler(async () => {
  const { applyWebhookUrlsImpl } = await import("./integration-health.server");
  return applyWebhookUrlsImpl();
});

export const runProfilePhotoSync = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        limit: z.number().int().min(20).max(600).default(200),
        refresh: z.boolean().default(false),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data }) => {
    const { syncProfilePhotos } = await import("./contact-autofill.server");
    return syncProfilePhotos({ limit: data.limit, refresh: data.refresh });
  });
