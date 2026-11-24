import fs from "node:fs";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
 CREATE SCHEMA auth; CREATE SCHEMA storage;
 CREATE TYPE public.tenant_role AS ENUM('admin','gestor','vendedor','atendente');
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
 CREATE TABLE tenants(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
 CREATE TABLE memberships(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid REFERENCES tenants(id),user_id uuid,role tenant_role,status text DEFAULT 'active',UNIQUE(tenant_id,user_id));
 CREATE TABLE companies(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid REFERENCES tenants(id),UNIQUE(tenant_id,id));
 CREATE TABLE contacts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid REFERENCES tenants(id),UNIQUE(tenant_id,id));
 CREATE TABLE deals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid REFERENCES tenants(id),amount numeric NOT NULL DEFAULT 0,company_id uuid,primary_contact_id uuid,UNIQUE(tenant_id,id));
 CREATE TABLE tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid,title text,assignee_id uuid,deal_id uuid,contact_id uuid,due_at timestamptz,done boolean DEFAULT false,created_at timestamptz DEFAULT now());
 CREATE TABLE notes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid,body text,author_id uuid,deal_id uuid,contact_id uuid,created_at timestamptz DEFAULT now());
 CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 CREATE TABLE storage.objects(bucket_id text,name text);
 CREATE FUNCTION public.is_tenant_member(_tenant uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM memberships WHERE tenant_id=_tenant AND user_id=auth.uid() AND status='active') $$;
 CREATE FUNCTION public.is_seller(_tenant uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM memberships WHERE tenant_id=_tenant AND user_id=auth.uid() AND role='vendedor' AND status='active') $$;
 CREATE FUNCTION public.has_tenant_role(_tenant uuid,_roles tenant_role[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM memberships WHERE tenant_id=_tenant AND user_id=auth.uid() AND role=ANY(_roles) AND status='active') $$;
 ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
 CREATE POLICY base_tasks ON tasks TO authenticated USING(is_tenant_member(tenant_id)) WITH CHECK(is_tenant_member(tenant_id));
 CREATE POLICY base_notes ON notes TO authenticated USING(is_tenant_member(tenant_id)) WITH CHECK(is_tenant_member(tenant_id));
 GRANT USAGE ON SCHEMA public,auth TO authenticated;GRANT SELECT,INSERT,UPDATE,DELETE ON tasks,notes TO authenticated;GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
`);
const t = "10000000-0000-4000-8000-000000000001",
  t2 = "10000000-0000-4000-8000-000000000002",
  admin = "20000000-0000-4000-8000-000000000001",
  seller = "20000000-0000-4000-8000-000000000002",
  staff = "20000000-0000-4000-8000-000000000003",
  other = "20000000-0000-4000-8000-000000000004",
  company = "30000000-0000-4000-8000-000000000001",
  company2 = "30000000-0000-4000-8000-000000000002";
await db.query(`INSERT INTO tenants(id) VALUES($1),($2)`, [t, t2]);
await db.query(
  `INSERT INTO memberships(tenant_id,user_id,role) VALUES($1,$2,'admin'),($1,$3,'vendedor'),($1,$4,'atendente'),($5,$6,'admin')`,
  [t, admin, seller, staff, t2, other],
);
await db.query(`INSERT INTO companies(id,tenant_id) VALUES($1,$2),($3,$4)`, [
  company,
  t,
  company2,
  t2,
]);
await db.exec(fs.readFileSync("drizzle/migrations/0019_operations_and_report_nulls.sql", "utf8"));
let checks = 0;
const ok = (v, label) => {
  assert(v, label);
  checks++;
  console.log("PASS", label);
};
const login = async (uid) => {
  await db.exec("RESET ROLE");
  await db.query(`SELECT set_config('test.uid',$1,false)`, [uid]);
  await db.exec("SET ROLE authenticated");
};
await login(admin);
const d = (
  await db.query(`SELECT * FROM process_definitions WHERE tenant_id=$1 AND kind='compliance'`, [t])
).rows[0];
ok(!!d, "Migration and default stages compile");
const command = async (action, input, definition = d.id, tenant = t) =>
  (
    await db.query("SELECT public.process_command($1,$2,$3,$4::jsonb) AS result", [
      tenant,
      definition,
      action,
      JSON.stringify(input),
    ])
  ).rows[0].result;
const rejects = async (fn, rx, label) => {
  await assert.rejects(fn, rx);
  checks++;
  console.log("PASS", label);
};
await command("field", { key: "cnpj", label: "CNPJ", type: "text", required_create: true });
await command("field", {
  key: "valor",
  label: "Valor",
  type: "money",
  required_stages: ["analise"],
  validation: { min: 0 },
});
await command("field", {
  key: "confirmado",
  label: "Confirmado",
  type: "boolean",
  required_stages: ["analise"],
});
const doc = await command("field", {
  key: "contrato",
  label: "Contrato",
  type: "document",
  required_stages: ["aprovado"],
});
await command("field", { key: "tipo", label: "Tipo", type: "select", options: ["PJ", "PF"] });
await command("field", {
  key: "detalhe",
  label: "Detalhe",
  type: "text",
  required_stages: ["analise"],
  validation: { when: { key: "tipo", equals: "PJ" } },
});
const request = crypto.randomUUID();
await rejects(
  () => command("create", { request_key: request, title: "Teste", company_id: company }),
  /obrigatórios/,
  "Required on create enforced at database",
);
let c = await command("create", {
  request_key: request,
  title: "Teste",
  company_id: company,
  values: { cnpj: "123" },
});
ok(
  (
    await command("create", {
      request_key: request,
      title: "Teste",
      company_id: company,
      values: { cnpj: "123" },
    })
  ).id === c.id,
  "Duplicate request is idempotent",
);
await rejects(
  () =>
    command("save", {
      id: c.id,
      version: c.version,
      stage_key: "analise",
      values: { cnpj: "123" },
    }),
  /Pendências/,
  "Required stage fields block transition",
);
c = await command("save", {
  id: c.id,
  version: c.version,
  stage_key: "analise",
  values: { cnpj: "123", valor: 0, confirmado: false },
});
ok(
  c.values.valor === 0 && c.values.confirmado === false,
  "Zero and false are present; absent conditional field ignored",
);
await rejects(
  () => command("save", { id: c.id, version: c.version - 1, values: c.values }),
  /alterado/,
  "Stale concurrent update rejected",
);
await rejects(
  () =>
    command("save", { id: c.id, version: c.version, values: { ...c.values, tipo: "inventado" } }),
  /opção inválida/,
  "Selection options validated",
);
await rejects(
  () => command("save", { id: c.id, version: c.version, values: { ...c.values, valor: -1 } }),
  /limites/,
  "Numeric bounds validated",
);
c = await command("save", {
  id: c.id,
  version: c.version,
  stage_key: "analise_final",
  values: c.values,
});
ok(c.stage_key === "analise_final", "Saving another open stage preserves values");
// Conditional requirement is checked on entry into the configured stage.
if (
  (await db.query("SELECT version FROM process_cases WHERE id=$1", [c.id])).rows[0].version !==
  c.version
) {
  c = (await db.query("SELECT * FROM process_cases WHERE id=$1", [c.id])).rows[0];
}
await rejects(
  () =>
    command("save", {
      id: c.id,
      version: c.version,
      stage_key: "analise",
      values: { ...c.values, tipo: "PJ" },
    }),
  /Pendências/,
  "Conditional field required when matching condition",
);
const task = await command("task", {
  id: c.id,
  title: "Revisar cadastro",
  required_stages: ["aprovado"],
});
c = (await db.query("SELECT * FROM process_cases WHERE id=$1", [c.id])).rows[0];
await rejects(
  () => command("save", { id: c.id, version: c.version, stage_key: "aprovado", values: c.values }),
  /Contrato.*Tarefa|Tarefa.*Contrato/,
  "Documents and unfinished tasks block approval",
);
await command("task", { id: c.id, task_id: task.id, done: true });
await db.exec("RESET ROLE");
await db.query("INSERT INTO storage.objects(bucket_id,name) VALUES($1,$2)", [
  "process-documents",
  `${t}/${c.id}/test.pdf`,
]);
await login(admin);
await command("document", {
  id: c.id,
  field_id: doc.id,
  name: "test.pdf",
  mime: "application/pdf",
  size: 20,
  storage_path: `${t}/${c.id}/test.pdf`,
});
c = (await db.query("SELECT * FROM process_cases WHERE id=$1", [c.id])).rows[0];
await rejects(
  () =>
    command("save", {
      id: c.id,
      version: c.version,
      stage_key: "analise",
      values: { ...c.values, tipo: "PJ" },
    }),
  /Pendências/,
  "Conditional stage requirement remains enforced",
);
c = await command("save", {
  id: c.id,
  version: c.version,
  stage_key: "aprovado",
  values: c.values,
});
ok(c.status === "approved", "Authorized human can approve after requirements");
await rejects(
  () => command("save", { id: c.id, version: c.version, values: c.values }),
  /Reabra/,
  "Approved record is immutable until reopened",
);
await command("note", { id: c.id, body: "Contexto da revisão" });
ok(
  (await db.query("SELECT count(*)::int n FROM process_events WHERE case_id=$1", [c.id])).rows[0]
    .n >= 5,
  "Notes, documents, tasks and stage history recorded",
);
await rejects(
  () =>
    command("create", {
      request_key: crypto.randomUUID(),
      title: "Outro tenant",
      company_id: company2,
      values: { cnpj: "123" },
    }),
  /foreign key/,
  "Cross-tenant CRM relation rejected",
);
await login(seller);
ok(
  (await db.query("SELECT * FROM process_cases")).rows.length === 0,
  "Seller cannot read operational cases",
);
await rejects(
  () => command("note", { id: c.id, body: "x" }),
  /permissão/,
  "Seller cannot mutate through RPC",
);
await login(staff);
ok(
  (await db.query("SELECT * FROM process_cases")).rows.length === 0,
  "Staff without explicit access cannot read",
);
await login(admin);
await command("grant", { user_id: staff, enabled: true, can_edit: true, can_decide: false });
await login(staff);
ok(
  (await db.query("SELECT * FROM process_cases")).rows.length === 1,
  "Explicit process access permits reading only its cases",
);
await rejects(
  () => command("save", { id: c.id, version: c.version, stage_key: "novo", values: c.values }),
  /revisores/,
  "Non-reviewer cannot reopen approval",
);
await rejects(
  () =>
    db.query("UPDATE tasks SET done=false WHERE id=$1 RETURNING id", [task.id]).then((r) => {
      if (r.rows.length === 0) throw new Error("blocked");
    }),
  /blocked/,
  "Direct CRM task update cannot bypass process audit",
);
await login(other);
ok(
  (await db.query("SELECT * FROM process_cases")).rows.length === 0,
  "Other tenant cannot read cases",
);
await rejects(
  () => command("note", { id: c.id, body: "x" }),
  /permissão/,
  "Other tenant cannot mutate cases",
);
await login(admin);
await rejects(
  () =>
    command("create", {
      request_key: crypto.randomUUID(),
      title: "Atribuição inválida",
      company_id: company,
      owner_id: seller,
      values: { cnpj: "123" },
    }),
  /Responsável/,
  "Seller cannot be assigned an inaccessible operation",
);
await rejects(
  () =>
    command("field", { key: "arquivo", label: "Arquivo", type: "document", required_create: true }),
  /check constraint/,
  "Documents cannot be required before a case exists",
);
await rejects(
  () =>
    command("stages", {
      stages: [d.stages.at(-2), ...d.stages.filter((s) => s !== d.stages.at(-2))],
    }),
  /primeira etapa/,
  "Terminal stage cannot become case creation stage",
);
await rejects(
  () => command("stages", { stages: d.stages.slice(1) }),
  /preservadas/,
  "Existing stage history cannot be deleted",
);
await command("field", { key: "email", label: "E-mail", type: "email" });
await command("field", { key: "data", label: "Data", type: "date" });
let draft = await command("create", {
  request_key: crypto.randomUUID(),
  title: "Validações",
  company_id: company,
  values: { cnpj: "123" },
});
await rejects(
  () =>
    command("save", {
      id: draft.id,
      version: draft.version,
      values: { cnpj: "123", email: "invalido" },
    }),
  /e-mail inválido/,
  "Email format enforced in database",
);
await rejects(
  () =>
    command("save", {
      id: draft.id,
      version: draft.version,
      values: { cnpj: "123", data: "2026-02-30" },
    }),
  /date|data inválida/,
  "Nonexistent date rejected in database",
);
await rejects(
  () =>
    command("save", {
      id: draft.id,
      version: draft.version,
      values: { cnpj: "123", contrato: "arquivo.pdf" },
    }),
  /upload/,
  "A text value cannot satisfy document requirement",
);
await rejects(
  () =>
    command("document", {
      id: draft.id,
      field_id: doc.id,
      name: "fake.pdf",
      mime: "application/pdf",
      size: 20,
      storage_path: t + "/" + draft.id + "/fake.pdf",
    }),
  /não encontrado/,
  "Missing private object cannot be registered as a document",
);
draft = await command("save", {
  id: draft.id,
  version: draft.version,
  values: { cnpj: "123", tipo: "PJ" },
});
await rejects(
  async () =>
    command("field", {
      key: "tipo",
      id: (
        await db.query("SELECT id FROM process_fields WHERE definition_id=$1 AND key='tipo'", [
          d.id,
        ])
      ).rows[0].id,
      label: "Tipo",
      type: "select",
      options: ["PF"],
    }),
  /Preserve/,
  "Options in historical cases are preserved",
);
await login(staff);
await rejects(
  () => command("field", { key: "invasao", label: "Sem autorização", type: "text" }),
  /permissão/,
  "Staff cannot change configuration or requirements",
);
await rejects(
  () => db.query("SELECT validate_process_values($1,$2::jsonb)", [d.id, "{}"]),
  /permission denied/,
  "Internal validator is not callable by authenticated users",
);
await login(admin);
await db.exec("RESET ROLE");
const newTenant = crypto.randomUUID();
await db.query("INSERT INTO tenants(id) VALUES($1)", [newTenant]);
ok(
  (
    await db.query("SELECT count(*)::int n FROM process_definitions WHERE tenant_id=$1", [
      newTenant,
    ])
  ).rows[0].n === 3,
  "New tenants receive all three empty process definitions",
);
await db.query("INSERT INTO deals(tenant_id,amount) VALUES($1,NULL),($1,0)", [t]);
ok(
  (await db.query("SELECT count(*)::int n FROM deals WHERE tenant_id=$1 AND amount IS NULL", [t]))
    .rows[0].n === 1,
  "Unknown deal value is stored separately from zero",
);
await login(admin);
const historicField=await command('field',{key:'historico',label:'Histórico preservado',type:'text'});
draft=await command('save',{id:draft.id,version:draft.version,values:{...draft.values,historico:'valor anterior'}});
await command('field',{id:historicField.id,key:'historico',label:'Histórico preservado',type:'text',archived:true,validation:{maxLength:2}});
draft=await command('save',{id:draft.id,version:draft.version,values:draft.values});
ok(draft.values.historico==='valor anterior','Archived values remain usable and unchanged after stricter configuration');
await rejects(()=>command('save',{id:draft.id,version:draft.version,values:{...draft.values,historico:'novo'}}),/preservado/,'Archived fields cannot be silently rewritten');
await db.close();
console.log(`Database checks passed: ${checks}`);
