-- Closers em paralelo: o mesmo horário pode ter reuniões de closers diferentes.
-- A trava de horário passa a valer por responsável (owner_membership_id); sem responsável continua valendo para a empresa toda.
DROP INDEX IF EXISTS public.appointments_slot_uniq;
CREATE UNIQUE INDEX IF NOT EXISTS appointments_slot_owner_uniq
  ON public.appointments (tenant_id, coalesce(owner_membership_id, '00000000-0000-0000-0000-000000000000'::uuid), starts_at)
  WHERE status IN ('reserva', 'confirmado', 'solicitado');
