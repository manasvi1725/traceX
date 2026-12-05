# TraceX – AI-Powered Digital Evidence Intelligence Platform

A multi-page digital forensics web application combining a physical crime investigation bulletin board, vintage Windows 95/98 interface elements, and modern analytical workflows.

## Getting Started

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Implemented Modules

- **Landing Page (`/`)**: Interactive Crime Bulletin Board (`CASE #TRX-001`) with 9 evidence Polaroid/document cards, clickable red-string connections, floating investigation labels, How It Works (01–04), Core Features, Supported Evidence Types, and Retro Auth windows.
- **Role-Based Dashboards**:
  - **General User (`/user/*`)**: Overview, Multi-format Drag-and-Drop Evidence Upload, Searchable My Evidence Archive, Analysis History, Profile & Settings.
  - **Investigator (`/investigator/*`)**: Control Room Overview, Investigations Registry & Case Workspace (`/investigator/cases/:caseId`), Centralized Evidence Repository, Suspect Database with `"Do you recognize this person?"` manual identity verification, Interactive React Flow Knowledge Graph (`/investigator/knowledge-graph`), Correlation Engine (`/investigator/correlation`), and Investigation Insights & Gap Detection (`/investigator/insights`).
