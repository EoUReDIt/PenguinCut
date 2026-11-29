---
name: add-domain
description: Workflow that generates DDD-based frontend/backend architecture documents from a standardized template under docs/domain/{domain-name}/, based on the domain name and requirements the user specifies
---

# add-domain workflow

Defines a new domain and generates design documents aligned with domain-driven design (DDD) principles and the tech stack (React Native/Expo, Zustand, TanStack Query, Supabase, etc.) under `docs/domain/{domain-name}/`.

---

## 1. Core design principles

### A. Main domain building blocks
- **Entity**: an object with a unique identifier (ID) whose state changes over time
- **Value Object (VO)**: an immutable object defined by the combination of its attribute values, with no identifier
- **Aggregate**: a cluster of related objects and the boundary that guarantees consistency when data changes (accessed only through the root entity)
- **Domain Service**: handles business logic spanning multiple objects that doesn't naturally belong to a single entity/VO

### B. Three principles of domain responsibility
1. **Self-containment**: objects carry out their own business logic instead of having their state pulled out and processed externally
2. **Protect business rules**: guard against invalid state changes and validate invariants (e.g. block withdrawals when the balance is insufficient, validate minimum order quantity)
3. **Maintain cohesion**: keep data and the logic that manipulates it together in a single domain object

---

## 2. Workflow steps

### Step 1: Analyze the domain and define its scope
1. Understand the domain name and requirements given by the user.
2. Identify:
   - Core entities that need a unique identifier
   - Immutable value objects (VOs)
   - Transaction/consistency boundaries (aggregates)
   - Domain rules and validation logic
   - Related data sources, APIs, and UI screens

### Step 2: Prepare the document directory
- Path: `docs/domain/{domain-name}/` (e.g. `docs/domain/account/`, `docs/domain/order/`)
- Create the required documents as Markdown (`.md`) files in that folder.

### Step 3: Generate the standard set of domain documents
Select and write the files that fit the nature of the domain. (Default file list):

| File | Contents |
|---|---|
| `README.md` | Domain definition, DDD model (entities/VOs/aggregates/domain services), summary of business invariants |
| `feature.md` | Core business features and use cases the domain provides |
| `architecture.md` | Architecture diagram (Mermaid), data flow, interactions between components |
| `schema.md` | Database table structure, entity field specs, relationship diagram |
| `source-data.md` | Data sources (specs for source data such as the KIS API, Supabase, WebSockets) |
| `api.md` | Backend/external integration endpoints, request/response formats, error codes |
| `query.md` | Data query/filter conditions, caching key strategy, real-time stream subscription strategy |
| `client-state.md` | Server-synced state management (TanStack Query cache, refresh interval, invalidation strategy) |
| `server-state.md` | Client-local global state management (Zustand store, actions, derived state) |
| `custom-hook.md` | Interface design for hooks that encapsulate domain logic and state (`useDomain...`) |
| `screens.md` | Related screen paths, routing URLs (Expo Router), entry points within screens |

> *Note: domains that lack certain characteristics may merge some documents or skip unnecessary files as needed.*

### Step 4: Update the domain map in `docs/domain/README.md`
Register the newly created domain in the domain table in `docs/domain/README.md`:
- Domain name (with link)
- Status (current / experimental / planned, etc.)
- Related code paths
- One-line summary

### Step 5: Tell the user what was generated
Share the list of generated files and a summary of the domain model (entities, VOs, aggregates, invariants) with the user.
