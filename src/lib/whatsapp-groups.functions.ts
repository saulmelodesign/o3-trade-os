import { createServerFn } from "@tanstack/react-start";
import type { GroupRow, SyncResult } from "./whatsapp-groups.server";
import { listGroupsImpl, syncGroupsFromZapiImpl } from "./whatsapp-groups.server";

export type { GroupRow, SyncResult } from "./whatsapp-groups.server";

// Sync groups via Z-API. Populates whatsapp_groups + whatsapp_group_participants
// and learns participant names into whatsapp_contact_aliases.
export const syncGroupsFromZapi = createServerFn({ method: "POST" }).handler(
  async (): Promise<SyncResult> => syncGroupsFromZapiImpl(),
);

export const syncGroupsFromWapi = syncGroupsFromZapi; // back-compat alias

export const listGroups = createServerFn({ method: "GET" }).handler(
  async (): Promise<GroupRow[]> => listGroupsImpl(),
);
