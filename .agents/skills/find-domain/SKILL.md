---
name: find-domain
description: Workflow that explores the project codebase to discover concepts that can be isolated/extracted as independent domains from a DDD perspective, verifies them, and hands them off to the add-domain workflow
---

# find-domain workflow

A workflow that systematically analyzes the current project's (`financial-app`) codebase (`core/`, `features/`, `components/`, `lib/`, `app/`, `supabase/`, etc.),
discovers potential domains that have not yet been formally specified or need to be separated, and, after user confirmation, registers their documents with `add-domain`.

---

## 1. Domain identification criteria

Treat an area as a domain candidate if you can answer **"yes"** to these questions:

1. **Does it have an identifiable lifecycle and state?** (whether an entity exists)
   - e.g. Order, Execution, Account, Notification, WatchItem
2. **Does it have its own business invariants and validation rules?**
   - e.g. margin calculation, tick-size validation, P&L calculation, daily limit checks
3. **Does it have its own source data or external integration API?**
   - e.g. KIS real-time WebSocket execution notices, Supabase user settings/portfolio tables
4. **Is it reused independently of a specific screen, or does it have independent state (Zustand/React Query)?**
5. **Is its boundary clearly distinct from the domains already specified in `docs/domain/`?**

---

## 2. Workflow steps

### Step 1: Survey the project and scan the code
1. **Scan the code directories**:
   - `core/`: core algorithms, pure business logic, state machines
   - `features/`: business logic, use cases, feature modules
   - `lib/`: shared utilities, API clients, configuration managers
   - `app/`: routing screen structure (Expo Router)
   - `supabase/`: DB schema and migration definitions
2. **Check the existing domain map**:
   - Read `docs/domain/README.md` and check for overlap with already registered domains (model, trend, slope, grid, trading, autopilot, ranking, etc.)

### Step 2: Derive domain candidates and assess DDD fit
For each discovered candidate, summarize:
- **Candidate domain name**: (e.g. `account`, `ticker-stream` (real-time quotes), `notification`)
- **Main building blocks**:
  - Entity
  - Value Object
  - Aggregate
  - Domain Service
- **Responsibilities and invariants**:
  - Self-containment and state protection rules
- **Related code locations**:
  - Source files and functions, store locations

### Step 3: Report to the user and get a selection/approval
Present the analyzed candidate list and the reasons for recommending each:
```markdown
### 🔍 Discovered domain candidates
1. [Candidate 1 name]: description and evidence
2. [Candidate 2 name]: description and evidence

-> Which domain would you like to register with `add-domain`?
```

### Step 4: Run the `add-domain` workflow
For the domain the user approved or selected, immediately trigger the `add-domain` workflow to write the `docs/domain/{domain-name}/` document set.
