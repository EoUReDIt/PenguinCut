# Coding Conventions

## Common

- **Language**: Comments in Korean; variable/function names in English (camelCase or snake_case)
- **Business logic**: Lives only in the domain layer. No logic in routes/controllers
- **Error handling**: Every external call (HTTP, DB) must be wrapped in try-except/try-catch
- **Logging**: No print/console.log. Use a logger (Python: structlog, TS: pino)

---

## reportist-ai-gateway (TypeScript + Bun + Elysia)

### File/folder naming
```
PascalCase:  classes, interfaces, types (KeyRotator.ts, ILLMAdapter.ts)
camelCase:   functions, variables, files (keyRotator.ts is an instance file)
kebab-case:  route files (chat.ts, health.ts)
```

### Type rules
```typescript
// ✅ Declare explicit return types
async function rotateTolNextKey(pool: KeyPool): Promise<ApiKey> { ... }

// ❌ No any
function process(data: any) { ... }

// ✅ Use unknown, then a type guard
function process(data: unknown) {
  if (!isValidRequest(data)) throw new Error(...)
}
```

### Elysia rules
```typescript
// ✅ Declare types on every route
app.post('/v1/chat/completions', ({ body }) => ..., {
  body: t.Object({
    model: t.String(),
    messages: t.Array(...)
  })
})

// ❌ Never use body without a type
app.post('/v1/chat/completions', ({ body }) => ...)
```

### Lint/format
- Use **Biome** (replaces ESLint + Prettier)
- Config: see `biome.json` → [lint-config.md](./lint-config.md)

---

## reportist-analyzer (Python + FastAPI)

### File/folder naming
```
snake_case:  all files, functions, variables (screener_service.py, get_stock_list)
PascalCase:  classes (ScreenerService, Report)
UPPER_SNAKE: constants (MAX_AMOUNT_KRW, DAILY_LIMIT)
```

### Type rules
```python
# ✅ Use Pydantic models
class Report(BaseModel):
    ticker: str
    verdict: Literal["BUY", "SELL", "HOLD", "WATCH"]

# ✅ Type hints are required on function signatures
async def generate_report(ticker: str) -> Report:
    ...

# ❌ No unparameterized types such as Dict, List
def process(data: dict) -> list:
    ...
```

### FastAPI rules
```python
# ✅ Declare the response model
@router.post("/report/generate", response_model=Report)
async def generate(request: GenerateRequest):
    ...

# ✅ Inject dependencies with Depends
@router.get("/screener/run")
async def run(service: ScreenerService = Depends(get_screener_service)):
    ...
```

### Domain layer rules
```python
# ✅ A service contains domain logic only
class ReportService:
    async def generate(self, ticker: str) -> Report:
        metrics = await self._fetch_metrics(ticker)
        prompt = self.prompt_builder.build(metrics)
        llm_response = await self.ai_client.chat(prompt)
        return self._parse_response(llm_response, metrics)

# ❌ No business logic in routes
@router.post("/report/generate")
async def generate(request: GenerateRequest):
    # Do not make HTTP calls or parse here directly
    metrics = await httpx.get(...)  # ❌
    ...
```

### Lint/format
- Use **Ruff** (replaces Flake8 + Black + isort)
- Config: see `pyproject.toml` → [lint-config.md](./lint-config.md)
