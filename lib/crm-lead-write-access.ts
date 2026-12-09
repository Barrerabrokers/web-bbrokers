import type postgres from "postgres";

export type CrmLeadWriteAccess = {
  actorId: string;
  includeAll: boolean;
  requireExisting: boolean;
};

export class CrmLeadWriteAccessError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

// Runs inside the same transaction as the write. Ownership cannot change between
// authorization and saving, including when an older form remains open after transfer.
export async function assertCrmLeadWriteAccess(
  tx: postgres.TransactionSql,
  access: CrmLeadWriteAccess,
  id: string,
  assignedAgentId: string | undefined,
  preserveOwner: boolean
) {
  const rows = await tx`SELECT assigned_agent_id FROM crm_leads WHERE id = ${id}::uuid FOR UPDATE`;
  const current = rows[0];
  if ((access.requireExisting && !current) ||
      (current && !access.includeAll && current.assigned_agent_id !== access.actorId)) {
    throw new CrmLeadWriteAccessError("No podés editar este contacto: ya no pertenece a tu cartera.", 403);
  }
  if (preserveOwner && current) return;
  if (!assignedAgentId) {
    if (!access.includeAll) {
      throw new CrmLeadWriteAccessError("Elegí un agente para transferir el contacto.", 400);
    }
    return;
  }
  // Unchanged owners need not be active; editing contact details is still allowed.
  if (current?.assigned_agent_id === assignedAgentId) return;
  const agents = await tx`SELECT id FROM agents WHERE id = ${assignedAgentId}::uuid
    AND active = true AND role IN ('admin', 'agent', 'marketing') FOR SHARE`;
  if (!agents.length) {
    throw new CrmLeadWriteAccessError("Elegí un agente activo para asignar el contacto.", 400);
  }
}
