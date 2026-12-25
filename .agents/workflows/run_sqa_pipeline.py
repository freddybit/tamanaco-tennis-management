"""
Workflow de SQA Estático + Dinámico en Paralelo (Equipo 4).
Ejecuta análisis estático y pruebas dinámicas sobre BD aislada, devolviendo
un reporte consolidado con JSON Schema estricto.

Args esperados (opcionales):
  - spec_path: ruta relativa al spec.md con criterios Given/When/Then
  - base_branch: rama base para inspección de diff (default: "dev")
  - run_browser_e2e: booleano indicando si ejecutar pruebas UI E2E (default: False)
"""
import json

spec_path = args.get("spec_path", "docs/PROJECT_CONTEXT.md")
base_branch = args.get("base_branch", "dev")
run_browser_e2e = bool(args.get("run_browser_e2e", False))

SQA_SCHEMA = {
    "type": "object",
    "properties": {
        "track": {"type": "string", "enum": ["static", "dynamic"]},
        "status": {"type": "string", "enum": ["PASS", "FAIL"]},
        "passed_checks": {"type": "array", "items": {"type": "string"}},
        "defects": {"type": "array", "items": {"type": "string"}},
        "warnings": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["track", "status", "passed_checks", "defects", "warnings"],
}

static_prompt = (
    f"SQA Estático — Auditoría automatizada y de seguridad.\n"
    f"NO modifiques código de producción.\n"
    f"1. Ejecuta en api-tamanaco/: `node ./node_modules/@nestjs/cli/bin/nest.js build`.\n"
    f"2. Ejecuta desde la raíz: `node .agents/scripts/verify-schema-sync.js`.\n"
    f"3. Ejecuta en front-tamanaco/: `node ./node_modules/typescript/bin/tsc -p tsconfig.app.json --noEmit`.\n"
    f"4. Revisa `git diff {base_branch}..HEAD` buscando secretos hardcodeados, SQL sin parametrizar, "
    f"DTOs sin validación, o archivos .env incluidos por error.\n"
    f"5. Devuelve JSON estricto con track='static', status='PASS' solo si defects está vacío."
)

browser_clause = (
    "Incluye validación UI E2E de flujos críticos en navegador si los servidores pueden levantarse."
    if run_browser_e2e
    else "Omite pruebas E2E de navegador en esta corrida (enfócate en Unit + API E2E)."
)

dynamic_prompt = (
    f"SQA Dinámico — Pruebas Unitarias y API E2E sobre BD de pruebas aislada.\n"
    f"REGLA CRÍTICA: NUNCA ejecutes drop.sql contra api-tamanaco/.env (DATABASE_URL de dev).\n"
    f"1. Lee {spec_path} para mapear los criterios Given/When/Then.\n"
    f"2. Ejecuta pruebas unitarias en api-tamanaco/: `node ./node_modules/jest/bin/jest.js --passWithNoTests`.\n"
    f"3. Si DATABASE_URL_TEST o docker-compose.test.yml (puerto 5433) está disponible, inicializa la BD de pruebas "
    f"con `node .agents/scripts/init-test-db.js` y ejecuta API E2E (`jest --config ./test/jest-e2e.json`). "
    f"Si la BD de pruebas no está levantada, repórtalo en warnings o defects según corresponda al spec.\n"
    f"4. {browser_clause}\n"
    f"5. Devuelve JSON estricto con track='dynamic', status='PASS' solo si defects está vacío."
)

phase("Parallel SQA (Static + Dynamic)")


async def run_sqa(scope):
    tracks = [
        {"role": "SQA Static Auditor", "prompt": static_prompt, "model": "pro"},
        {"role": "SQA Dynamic Runner", "prompt": dynamic_prompt, "model": "flash"},
    ]
    results = await parallel(
        tracks,
        lambda t: agent(
            t["prompt"],
            schema=SQA_SCHEMA,
            role=t["role"],
            model=t["model"],
        ),
    )
    log("Tokens consumidos en SQA:", tokens_used(scope)["total_tokens"])
    return results


results = await with_budget(
    run_sqa,
    max_tokens=5_000_000,
    max_agents=2,
    max_seconds=480,
)

overall_pass = all(r["status"] == "PASS" for r in results)
summary = {
    "overall_status": "PASS" if overall_pass else "FAIL",
    "tracks": results,
}
log("Veredicto global de SQA:", summary["overall_status"])
print(json.dumps(summary, indent=2, ensure_ascii=False))
