import { z } from "zod";

export const COOKIE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
export const DEFAULT_COOKIE_TEXT = "Usamos cookies necessários para o site funcionar. Cookies de análise e de marketing só são ativados se você autorizar, e continuar navegando não significa aceitar. Saiba mais na nossa Política de Privacidade.";
export const DEFAULT_MARKETING_TEXT = "Quero receber comunicações da {nome da empresa} por e-mail, como conteúdos e novidades. Posso cancelar quando quiser.";
export const DEFAULT_INTEREST_TEXT = "Ao enviar, você concorda em receber comunicações da {empresa}. Você pode se descadastrar a qualquer momento.";
const policyUrl = z.union([z.literal(""), z.string().url().max(500).refine((s) => /^https?:\/\//i.test(s), "Use uma URL http ou https")]);
export const CookieConfig = z.object({
  enabled: z.boolean().default(false),
  type: z.enum(["consent", "informational"]).default("consent"),
  position: z.enum(["left", "right", "bottom"]).default("left"),
  theme: z.enum(["dark", "light"]).default("dark"),
  description: z.string().max(360).default(DEFAULT_COOKIE_TEXT),
  policyUrl: policyUrl.default(""),
  pages: z.enum(["all", "public"]).default("all"),
});
export const ProtectionConfig = z.object({
  enabled: z.boolean().default(false),
  legalBasis: z.enum(["consent", "legitimate_interest"]).default("consent"),
  required: z.boolean().default(false),
  consentText: z.string().min(1).max(600).default(DEFAULT_MARKETING_TEXT),
  interestText: z.string().min(1).max(600).default(DEFAULT_INTEREST_TEXT),
  privacyText: z.string().max(600).default("Seus dados serão usados para responder à sua solicitação, conforme nossa Política de Privacidade."),
});
export const PrivacySettings = z.object({ cookie_banner: CookieConfig, data_protection: ProtectionConfig });
export type PrivacyConfig = z.infer<typeof PrivacySettings>;
export type PublicPrivacyConfig = PrivacyConfig & { companyName: string };
export type CookieChoice = "accepted" | "rejected" | "pending" | "disabled";
export const ConversionPrivacy = z.object({
  cookies: z.enum(["accepted", "rejected", "pending", "disabled"]).default("pending"),
  marketingOptIn: z.boolean().nullable().default(null),
  text: z.string().max(1500).default(""),
  occurredAt: z.string().datetime().optional(),
});
export type ConversionPrivacyInput = z.infer<typeof ConversionPrivacy>;

/** Only explicitly whitelisted public settings; malformed stored settings fail closed. */
export function publicPrivacyConfig(settings: unknown, name = "empresa"): PublicPrivacyConfig {
  const s = settings && typeof settings === "object" ? settings as Record<string, unknown> : {};
  const cookie = CookieConfig.safeParse(s["cookie_banner"] ?? {});
  const protection = ProtectionConfig.safeParse(s["data_protection"] ?? {});
  return { companyName: name.slice(0, 120), cookie_banner: cookie.success ? cookie.data : { ...CookieConfig.parse({}), enabled: true }, data_protection: protection.success ? protection.data : ProtectionConfig.parse({}) };
}
export function trackingAllowed(config: PublicPrivacyConfig | null, choice: CookieChoice, gpc = false): boolean {
  if (!config || gpc || choice === "rejected") return false;
  return !config.cookie_banner.enabled || config.cookie_banner.type === "informational" || choice === "accepted";
}
export function marketingText(config: PublicPrivacyConfig): string {
  const p = config.data_protection;
  return (p.legalBasis === "consent" ? p.consentText : p.interestText).replace(/\{(?:nome da empresa|empresa)\}/g, config.companyName);
}
export function conversionEvidence(config: PublicPrivacyConfig, input: ConversionPrivacyInput | undefined, page: string, now = new Date().toISOString()) {
  const p = config.data_protection;
  const cookies = input?.cookies ?? (config.cookie_banner.enabled ? "pending" : "disabled");
  const basis = p.enabled ? p.legalBasis : null;
  const optIn = p.enabled && basis === "consent" ? input?.marketingOptIn === true : null;
  if (p.enabled && p.required && basis === "consent" && !optIn) throw new Error("Autorize as comunicações de marketing para enviar este formulário");
  // Server-owned wording wins over forged client text, except a pre-existing custom field.
  const text = p.enabled ? (input?.text || marketingText(config)).slice(0, 1500) : "";
  return { legal_basis: basis, marketing_opt_in: optIn, displayed_text: text, privacy_text: p.enabled ? p.privacyText : "", policy_url: config.cookie_banner.policyUrl, cookie_consent: cookies, occurred_at: now, page_url: page.slice(0, 500) };
}
export function safeNavigation(config: PublicPrivacyConfig, input: ConversionPrivacyInput | undefined, nav: { visitor?: string; utm?: Record<string, unknown>; referrer?: string | null; ref?: string | null }) {
  return trackingAllowed(config, input?.cookies ?? "pending") ? nav : {};
}