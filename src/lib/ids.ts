import { z } from "zod";

/**
 * IDs do banco (8-4-4-4-12 hexadecimal). Não use z.string().uuid(): ele exige a versão/variante RFC 4122,
 * e IDs de empresa deste banco fora desse padrão viravam "Invalid UUID" (Privacidade, Automação).
 */
export const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const idSchema = z.string().regex(ID_RE, "ID inválido");
