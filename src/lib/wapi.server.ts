// Optional W-API fallback client. Server-only — never import from client code.
// Docs: https://docs.w-api.app/

const BASE = "https://api.w-api.app/v1";

function creds() {
  const id = process.env.WAPI_INSTANCE_ID;
  const token = process.env.WAPI_TOKEN;
  if (!id || !token) throw new Error("WAPI_INSTANCE_ID / WAPI_TOKEN ausentes");
  return { id, token };
}

function withInstance(path: string) {
  const { id } = creds();
  const p = path.startsWith("/") ? path : `/${path}`;
  const sep = p.includes("?") ? "&" : "?";
  return `${BASE}${p}${sep}instanceId=${encodeURIComponent(id)}`;
}

async function req<T = unknown>(path: string): Promise<{ ok: boolean; status: number; data: T | null; raw: string }> {
  const { token } = creds();
  const res = await fetch(withInstance(path), {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  const raw = await res.text();
  let data: T | null = null;
  try {
    data = raw ? (JSON.parse(raw) as T) : null;
  } catch {
    // keep raw
  }
  return { ok: res.ok, status: res.status, data, raw };
}

export type WApiParticipant = {
  phone?: string;
  phoneNumber?: string;
  id?: string;
  number?: string;
  lid?: string;
  senderLid?: string;
  name?: string;
  short?: string;
  pushName?: string;
  pushname?: string;
  notify?: string;
  notifyName?: string;
  vname?: string;
  profilePicture?: string;
  profilePictureUrl?: string;
  imgUrl?: string;
  imageUrl?: string;
};

export async function getWapiGroupParticipants(groupId: string) {
  return req<WApiParticipant[] | { data?: WApiParticipant[]; participants?: WApiParticipant[] }>(
    `/group/get-Participants?groupId=${encodeURIComponent(groupId)}`,
  );
}

export async function getWapiGroupMetadata(groupId: string) {
  return req<{ participants?: WApiParticipant[]; data?: { participants?: WApiParticipant[] } }>(
    `/group/group-metadata?groupId=${encodeURIComponent(groupId)}`,
  );
}
