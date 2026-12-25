"""
Workflow de Verificación Paralela Solo-Lectura (Equipo 3b).
Lanza en paralelo DB Verifier, Backend Verifier y Frontend Verifier usando
run_workflow, valida sus veredictos contra JSON Schema y acota costo con with_budget.

Args esperados (opcionales):
  - spec_path: ruta relativa al spec.md (ej. "docs/specs/SPEC-001-.../spec.md")
  - design_path: ruta relativa al design.md (ej. "docs/specs/SPEC-001-.../design.md")
  - base_branch: rama base para git diff (default: "dev")
"""
import json

spec_path = args.get("spec_path", "docs/PROJECT_CONTEXT.md")
design_path = args.get("design_path", "docs/PROJECT_CONTEXT.md")
base_branch = args.get("base_branch", "dev")

VERIFIER_SCHEMA = {
    "type": "object",
    "properties": {
        "verifier": {"type": "string", "enum": ["db", "backend", "frontend"]},
        "status": {"type": "string", "enum": ["PASS", "FAIL"]},
        "blocking_issues": {"type": "array", "items": {"type": "string"}},
        "warnings": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["verifier", "status", "blocking_issues", "warnings"],
}

verifiers = [
    {
        "key": "db",
        "role": "DB Verifier (Read-Only)",
        "prompt": (
            f"DB Verifier — Auditoría SOLO-LECTURA de sql/.\n"
            f"NO modifiques ningún archivo.\n"
            f"1. Lee sql/AGENTS.md, {design_path} y ejecuta `git diff {base_branch}..HEAD -- sql/` (en 1-2 llamadas).\n"
            f"2. Verifica: todas las tablas de create.sql existen en drop.sql; todas las FKs viven en alter.sql "
            f"con referencias y ON DELETE válidos; PKs simples en claves subrogadas; UNIQUE en pares asociativos y 1:1; "
            f"arcos CHECK (XOR) correctos; semillas consistentes.\n"
            f"3. Devuelve el JSON estricto con verifier='db', status='PASS' solo si blocking_issues está vacío."
        ),
    },
    {
        "key": "backend",
        "role": "Backend Verifier (Read-Only)",
        "prompt": (
            f"Backend Verifier — Auditoría SOLO-LECTURA de api-tamanaco/.\n"
            f"NO modifiques ningún archivo.\n"
            f"1. Lee api-tamanaco/AGENTS.md, docs/specs/DESIGN-BLOCK-1-players-backend.md y ejecuta `git diff {base_branch}..HEAD -- api-tamanaco/` (en 1-2 llamadas).\n"
            f"2. Ejecuta en api-tamanaco/: `node ./node_modules/@nestjs/cli/bin/nest.js build` y luego "
            f"`node .agents/scripts/verify-schema-sync.js` desde la raíz.\n"
            f"3. Audita: separación controller -> service -> repository -> entity, DTOs validados, "
            f"synchronize: false, transacciones y manejo de errores HTTP.\n"
            f"4. Devuelve el JSON estricto con verifier='backend', status='PASS' solo si blocking_issues está vacío."
        ),
    },
    {
        "key": "frontend",
        "role": "Frontend Verifier (Read-Only)",
        "prompt": (
            f"Frontend Verifier — Auditoría SOLO-LECTURA de front-tamanaco/.\n"
            f"NO modifiques ningún archivo.\n"
            f"1. Lee front-tamanaco/AGENTS.md, docs/specs/DESIGN-BLOCK-2-players-frontend.md y ejecuta `git diff {base_branch}..HEAD -- front-tamanaco/` (en 1-2 llamadas).\n"
            f"2. Ejecuta en front-tamanaco/: `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`.\n"
            f"3. Audita: alineación modelos TS <-> DTOs backend, standalone + signals, ausencia de imports de servidor "
            f"en código cliente, validaciones de formularios y cumplimiento de diseño UI.\n"
            f"4. Devuelve el JSON estricto con verifier='frontend', status='PASS' solo si blocking_issues está vacío."
        ),
    },
]

phase("Parallel Read-Only Verification (DB + Backend + Frontend)")


async def run_verifiers(scope):
    results = await parallel(
        verifiers,
        lambda v: agent(
            v["prompt"],
            schema=VERIFIER_SCHEMA,
            role=v["role"],
            model="pro",
        ),
    )
    log("Tokens consumidos en verificación:", tokens_used(scope)["total_tokens"])
    return results


results = await with_budget(
    run_verifiers,
    max_tokens=5_000_000,
    max_agents=3,
    max_seconds=420,
)

overall_pass = all(r["status"] == "PASS" for r in results)
summary = {
    "overall_status": "PASS" if overall_pass else "FAIL",
    "results": results,
}
log("Veredicto global de verificación:", summary["overall_status"])
print(json.dumps(summary, indent=2, ensure_ascii=False))
