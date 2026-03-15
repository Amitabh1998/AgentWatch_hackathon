#!/usr/bin/env python3
"""Generate AgentWatch Code Assessment PDF Report."""

from fpdf import FPDF
from datetime import datetime


class ReportPDF(FPDF):
    def __init__(self):
        super().__init__()
        self.set_auto_page_break(auto=True, margin=20)

    def header(self):
        if self.page_no() > 1:
            self.set_font("Helvetica", "I", 8)
            self.set_text_color(120, 120, 120)
            self.cell(0, 8, "AgentWatch Code Assessment Report", align="L")
            self.cell(0, 8, f"Page {self.page_no()}", align="R", new_x="LMARGIN", new_y="NEXT")
            self.line(10, 16, 200, 16)
            self.ln(4)

    def footer(self):
        self.set_y(-15)
        self.set_font("Helvetica", "I", 7)
        self.set_text_color(150, 150, 150)
        self.cell(0, 10, f"Generated {datetime.now().strftime('%B %d, %Y')} | Confidential", align="C")

    def cover_page(self):
        self.add_page()
        self.ln(60)
        self.set_font("Helvetica", "B", 36)
        self.set_text_color(30, 30, 30)
        self.cell(0, 15, "AgentWatch", align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(4)
        self.set_font("Helvetica", "", 18)
        self.set_text_color(80, 80, 80)
        self.cell(0, 10, "Code Assessment Report", align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(10)
        self.set_draw_color(99, 102, 241)
        self.set_line_width(0.8)
        self.line(60, self.get_y(), 150, self.get_y())
        self.ln(12)
        self.set_font("Helvetica", "", 11)
        self.set_text_color(100, 100, 100)
        self.cell(0, 7, "AI Agent Observability Platform", align="C", new_x="LMARGIN", new_y="NEXT")
        self.cell(0, 7, f"Assessment Date: {datetime.now().strftime('%B %d, %Y')}", align="C", new_x="LMARGIN", new_y="NEXT")
        self.cell(0, 7, "Source: Full codebase analysis (no markdown files)", align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(30)
        self.set_font("Helvetica", "B", 12)
        self.set_text_color(30, 30, 30)
        self.cell(0, 8, "Components Assessed:", align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(4)
        self.set_font("Helvetica", "", 10)
        for item in [
            "API Server (Express + TypeScript) - 1,526 LOC",
            "Web Dashboard (Next.js 14 + React) - 1,968 LOC",
            "Python SDK (agentwatch) - 650 LOC",
            "Engine/Worker (Python + FastAPI) - 1,100 LOC",
            "Safety Detectors (4 modules) - 450 LOC",
            "Shared Types (TypeScript) - 172 LOC",
            "Tests & Scripts - 1,153 LOC",
            "Database Schema (11 tables) - SQL migrations",
        ]:
            self.cell(0, 6, f"   {item}", align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(8)
        self.set_font("Helvetica", "B", 14)
        self.set_text_color(99, 102, 241)
        self.cell(0, 10, "Total: ~7,019 Lines of Code", align="C", new_x="LMARGIN", new_y="NEXT")

    def section_title(self, title, number=None):
        self.ln(6)
        self.set_font("Helvetica", "B", 16)
        self.set_text_color(30, 30, 30)
        label = f"{number}. {title}" if number else title
        self.cell(0, 10, label, new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(99, 102, 241)
        self.set_line_width(0.5)
        self.line(10, self.get_y(), 80, self.get_y())
        self.ln(4)

    def subsection(self, title):
        self.ln(3)
        self.set_font("Helvetica", "B", 12)
        self.set_text_color(50, 50, 50)
        self.cell(0, 8, title, new_x="LMARGIN", new_y="NEXT")
        self.ln(1)

    def body_text(self, text):
        self.set_font("Helvetica", "", 9.5)
        self.set_text_color(40, 40, 40)
        self.multi_cell(0, 5, text)
        self.ln(1)

    def bullet(self, text, indent=10):
        self.set_font("Helvetica", "", 9.5)
        self.set_text_color(40, 40, 40)
        x = self.get_x()
        self.set_x(x + indent)
        w = self.w - self.r_margin - self.get_x()
        self.multi_cell(w, 5, f"- {text}")
        self.set_x(x)

    def score_badge(self, label, score, max_score=10):
        self.set_font("Helvetica", "B", 10)
        if score >= 8:
            r, g, b = 34, 197, 94
        elif score >= 6:
            r, g, b = 234, 179, 8
        elif score >= 4:
            r, g, b = 249, 115, 22
        else:
            r, g, b = 239, 68, 68
        self.set_text_color(60, 60, 60)
        self.cell(80, 7, label)
        self.set_text_color(r, g, b)
        self.cell(30, 7, f"{score}/{max_score}", new_x="LMARGIN", new_y="NEXT")

    def severity_item(self, severity, text):
        colors = {
            "CRITICAL": (239, 68, 68),
            "HIGH": (249, 115, 22),
            "MEDIUM": (234, 179, 8),
            "LOW": (99, 102, 241),
        }
        r, g, b = colors.get(severity, (100, 100, 100))
        self.set_font("Helvetica", "B", 9)
        self.set_text_color(r, g, b)
        self.cell(22, 5, f"[{severity}]")
        self.set_font("Helvetica", "", 9)
        self.set_text_color(40, 40, 40)
        self.multi_cell(0, 5, text)
        self.ln(1)

    def table_row(self, cells, widths, bold=False, header=False):
        style = "B" if bold or header else ""
        self.set_font("Helvetica", style, 8.5)
        if header:
            self.set_fill_color(240, 240, 245)
            self.set_text_color(50, 50, 50)
        else:
            self.set_text_color(40, 40, 40)
        max_h = 6
        for i, (cell, w) in enumerate(zip(cells, widths)):
            self.cell(w, max_h, str(cell), border=1, fill=header)
        self.ln(max_h)


def build_report():
    pdf = ReportPDF()

    # ── Cover Page ──
    pdf.cover_page()

    # ── Executive Summary ──
    pdf.add_page()
    pdf.section_title("Executive Summary", "1")
    pdf.body_text(
        "AgentWatch is a self-hosted observability platform purpose-built for AI agents. "
        "It provides session tracking, event ingestion, safety detection, feature flags, "
        "A/B testing, session replay, and GDPR compliance tools. The platform consists of "
        "5 core components deployed via Docker Compose with PostgreSQL (TimescaleDB) and Redis."
    )
    pdf.ln(2)
    pdf.subsection("Overall Scores by Component")
    pdf.score_badge("API Server (Express/TypeScript)", 5.4)
    pdf.score_badge("Web Dashboard (Next.js/React)", 6.7)
    pdf.score_badge("Python SDK", 7.0)
    pdf.score_badge("Engine/Worker", 7.0)
    pdf.score_badge("Safety Detectors", 6.5)
    pdf.score_badge("Shared Types", 8.0)
    pdf.score_badge("Tests & Scripts", 6.5)
    pdf.score_badge("Database Schema", 7.0)
    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 12)
    pdf.set_text_color(30, 30, 30)
    pdf.cell(80, 8, "Weighted Overall Score:")
    pdf.set_font("Helvetica", "B", 14)
    pdf.set_text_color(234, 179, 8)
    pdf.cell(30, 8, "6.5 / 10", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2)
    pdf.body_text(
        "Verdict: Functional for development and beta. The codebase has a solid architectural "
        "foundation but contains critical security vulnerabilities (SQL injection, broken auto-instrumentation), "
        "insufficient error handling, and low test coverage that must be addressed before production deployment."
    )

    # ── Architecture Overview ──
    pdf.add_page()
    pdf.section_title("Architecture Overview", "2")
    pdf.body_text("Monorepo structure with npm workspaces:")
    pdf.ln(1)
    widths = [45, 50, 95]
    pdf.table_row(["Component", "Stack", "Purpose"], widths, header=True)
    pdf.table_row(["API (apps/api)", "Express + TypeScript", "REST API, 30+ endpoints, auth, rate limiting"], widths)
    pdf.table_row(["Web (apps/web)", "Next.js 14 + Tailwind", "Dashboard UI, 7 pages, SSR + client components"], widths)
    pdf.table_row(["Engine (apps/engine)", "Python + FastAPI", "Background worker: aggregation, safety, retention"], widths)
    pdf.table_row(["SDK (sdks/python)", "Python", "Agent instrumentation, auto-patching, PII scrubbing"], widths)
    pdf.table_row(["Shared (packages/)", "TypeScript", "Shared type definitions across API and Web"], widths)
    pdf.ln(4)
    pdf.subsection("Infrastructure")
    pdf.bullet("PostgreSQL 16 with TimescaleDB extension (time-series hypertable for events)")
    pdf.bullet("Redis 7 for rate limiting, caching, and job queues (Redis Streams)")
    pdf.bullet("Docker Compose for full local stack orchestration")
    pdf.bullet("11 database tables with comprehensive indexing")

    pdf.subsection("Key Architectural Patterns")
    pdf.bullet("Dual API Keys: aw_pub_* (SDK/ingestion) vs aw_sec_* (dashboard/admin)")
    pdf.bullet("Event Batching: SDK buffers events, sends every 5s or 20 events, API accepts 1-500/request")
    pdf.bullet("Context Diffing: RFC 6902 JSON Patch for ~80% storage reduction")
    pdf.bullet("Flag Freezing: Session-level flag snapshot for mid-session consistency")
    pdf.bullet("Deterministic Hashing: SHA256-based variant assignment for A/B tests")
    pdf.bullet("Cost Rollup: Recursive parent session aggregation for multi-agent tracking")
    pdf.bullet("Horizontal Scaling: Redis Streams consumer groups for worker pool")
    pdf.bullet("GDPR Compliance: Per-project retention policies and deletion requests")

    # ── API Server Assessment ──
    pdf.add_page()
    pdf.section_title("API Server Assessment", "3")
    pdf.body_text("Express.js 4.21 + TypeScript | 1,526 lines across 20 files")
    pdf.ln(2)
    pdf.subsection("Scores")
    pdf.score_badge("Code Quality & Structure", 6.4)
    pdf.score_badge("Error Handling", 5.0)
    pdf.score_badge("Security", 4.0)
    pdf.score_badge("Performance", 5.0)
    pdf.score_badge("Scalability", 6.0)
    pdf.score_badge("Database Design", 7.0)

    pdf.ln(2)
    pdf.subsection("Critical Security Issues")
    pdf.severity_item("CRITICAL", "SQL Injection via dynamic column names in PATCH endpoints (sessions.ts:68-95, flags.ts:116-121, retention.ts:46-51). Object keys from request body are interpolated directly into SQL column names without whitelisting.")
    pdf.severity_item("CRITICAL", "JWT share tokens do not embed projectId. A user with a share token could access sessions from other projects by guessing session UUIDs (replay.ts:10-26).")
    pdf.severity_item("HIGH", "Unsafe JSON.parse without try-catch on query parameter (flags.ts:32). Malformed JSON crashes the server.")
    pdf.severity_item("HIGH", "No rate limiting on unauthenticated endpoints: POST /projects and GET /shared/:token are unbounded.")
    pdf.severity_item("HIGH", "CORS is fully open (cors() with no origin restriction in index.ts:24).")
    pdf.severity_item("MEDIUM", "No audit logging for sensitive operations (key rotation, flag changes, deletions).")

    pdf.subsection("Error Handling Issues")
    pdf.bullet("Error handler is generic: no error classification, no structured logging, no request context (errorHandler.ts)")
    pdf.bullet("Event ingestion silently collects errors without individual logging (eventIngestion.ts:76-79)")
    pdf.bullet("ROLLBACK failure in transaction would lose the original error (eventIngestion.ts:88-90)")

    pdf.subsection("Performance Concerns")
    pdf.bullet("N+1 subquery pattern in flags list endpoint - correlated subquery per flag row (flags.ts:65-78)")
    pdf.bullet("No TimescaleDB compression enabled - events table grows unbounded")
    pdf.bullet("No continuous aggregates for analytics - queries scan raw events table")
    pdf.bullet("Connection pool hardcoded to max 20, not configurable (pool.ts)")
    pdf.bullet("Missing index on flag_evaluation_logs(flag_key, evaluated_at)")

    # ── Web Dashboard Assessment ──
    pdf.add_page()
    pdf.section_title("Web Dashboard Assessment", "4")
    pdf.body_text("Next.js 14.2 + React 18 + Tailwind CSS 3.4 | 1,968 lines across 18 files")
    pdf.ln(2)
    pdf.subsection("Scores")
    pdf.score_badge("Code Quality", 7.0)
    pdf.score_badge("React Patterns", 7.5)
    pdf.score_badge("State Management", 6.5)
    pdf.score_badge("API Integration", 7.0)
    pdf.score_badge("UI/UX Implementation", 7.0)
    pdf.score_badge("Error Handling", 5.0)
    pdf.score_badge("TypeScript Usage", 7.0)
    pdf.score_badge("Accessibility", 3.0)

    pdf.ln(2)
    pdf.subsection("Strengths")
    pdf.bullet("Good SSR/client component separation with proper 'use client' directives")
    pdf.bullet("Secure auth: HTTPOnly cookies for secret key, sameSite protection")
    pdf.bullet("Clean API proxy pattern to avoid exposing secret keys to browser")
    pdf.bullet("Consistent dark theme via CSS variables")

    pdf.subsection("Issues Found")
    pdf.severity_item("HIGH", "Silent error handling: flags/page.tsx and settings pages use catch blocks with '// ignore' comments, leaving users unaware of failures.")
    pdf.severity_item("HIGH", "No pagination on any table - events, sessions, deletions all render full datasets. Will break at scale.")
    pdf.severity_item("HIGH", "Accessibility gaps: toggle switches lack aria-label and role='switch', no keyboard focus indicators, color used as sole severity indicator.")
    pdf.severity_item("MEDIUM", "Code duplication: ~40% overlap between safety replay and session replay pages (~500 combined LOC). Severity color maps defined 3 separate times.")
    pdf.severity_item("MEDIUM", "No request timeout or retry logic on fetch calls - could hang indefinitely.")
    pdf.severity_item("MEDIUM", "Onboarding page calls API directly without proxy (onboarding/page.tsx:18), bypassing auth pattern.")
    pdf.severity_item("LOW", "No loading skeletons - only plain text placeholders during data fetching.")
    pdf.severity_item("LOW", "Overuse of Record<string, unknown> and unsafe 'as' type assertions in replay pages.")

    # ── Python SDK Assessment ──
    pdf.add_page()
    pdf.section_title("Python SDK Assessment", "5")
    pdf.body_text("Python agentwatch package | 650 lines across 10 files")
    pdf.ln(2)
    pdf.subsection("Scores")
    pdf.score_badge("Client & Session", 6.8)
    pdf.score_badge("Transport & Events", 8.3)
    pdf.score_badge("Flags & Context", 7.8)
    pdf.score_badge("PII Scrubbing", 6.0)
    pdf.score_badge("Auto-Instrumentation", 5.5)

    pdf.ln(2)
    pdf.subsection("Critical Issues")
    pdf.severity_item("CRITICAL", "Auto-instrumentation is BROKEN. openai_patch.py, anthropic_patch.py, and langchain_patch.py check for client._active_session_id which is NEVER SET in the AgentWatch client. LLM calls are silently not captured.")
    pdf.severity_item("HIGH", "Thread safety bug in FlagManager.get_flag_payload(): lock is released between cache check and evaluate_all() call, allowing race conditions (flags.py:56-67).")
    pdf.severity_item("HIGH", "Regex DoS vulnerability in PII scrubber: email and phone patterns vulnerable to catastrophic backtracking with malicious input (pii_scrubber.py:6-10).")
    pdf.severity_item("MEDIUM", "No input validation: publishable_key and api_url not validated in client init. Fails mysteriously later.")
    pdf.severity_item("MEDIUM", "Session.start() does not check API response for errors - crashes with KeyError if API returns error object (session.py:36-50).")
    pdf.severity_item("MEDIUM", "Transport retry logic only applies to POST, not PATCH/GET. Inconsistent reliability (transport.py).")
    pdf.severity_item("LOW", "SDK uses print() instead of logging module for error output (events.py:53).")
    pdf.severity_item("LOW", "Model pricing hardcoded and outdated in auto-instrument patches (e.g., gpt-4o-mini listed at $0.015, actual is $0.003).")

    # ── Engine/Worker Assessment ──
    pdf.add_page()
    pdf.section_title("Engine / Worker Assessment", "6")
    pdf.body_text("Python FastAPI worker + safety detectors | 1,100 lines across 9 files")
    pdf.ln(2)
    pdf.subsection("Scores")
    pdf.score_badge("Worker Architecture", 6.5)
    pdf.score_badge("Aggregation", 7.5)
    pdf.score_badge("Safety Analyzer", 8.0)
    pdf.score_badge("Retention/GDPR", 7.0)
    pdf.score_badge("Safety Detectors", 6.5)

    pdf.ln(2)
    pdf.subsection("Issues Found")
    pdf.severity_item("HIGH", "Worker ACKs messages BEFORE processing: if handle_job() fails, the message is lost forever with no retry (worker.py:81). Should ACK only after successful completion.")
    pdf.severity_item("HIGH", "Recursive aggregation has no cycle detection. If parent_session_id forms a cycle (A->B->A), infinite recursion crashes with RecursionError (aggregation.py:41-49).")
    pdf.severity_item("MEDIUM", "Regex DoS in data exfiltration detector: PII patterns (api_key, email) vulnerable to backtracking (data_exfiltration.py:14-20).")
    pdf.severity_item("MEDIUM", "Intent-action detector uses substring matching ('search' in 'not searching' = true). Should use word boundaries (intent_action.py:131-132).")
    pdf.severity_item("MEDIUM", "Privilege escalation detector: 'admin' in 'admin_audit' incorrectly flags as admin-level tool (privilege_escalation.py:51-54).")
    pdf.severity_item("MEDIUM", "Health server runs in background thread with uvicorn.run() which is blocking. No shutdown mechanism (worker.py:93-97).")
    pdf.severity_item("LOW", "Safety score formula hardcoded (60% max + 40% avg severity). Not configurable per project (safety_analyzer.py:107-109).")
    pdf.severity_item("LOW", "GDPR deletion has no audit trail - no logging of what/how many rows were deleted (retention.py:89-92).")

    # ── Tests & Scripts Assessment ──
    pdf.add_page()
    pdf.section_title("Tests & Scripts Assessment", "7")
    pdf.body_text("Adversarial test scenarios + demo seed script | 1,153 lines across 3 files")
    pdf.ln(2)
    pdf.subsection("Test Coverage")
    pdf.severity_item("CRITICAL", "No unit tests exist for any component: SDK client, transport, events, flags, detectors, API routes - all untested.")
    pdf.severity_item("HIGH", "Test runner (runner.py) runs scenarios but NEVER ASSERTS detector results. Tests pass even if all detectors are completely broken.")
    pdf.severity_item("HIGH", "Test runner falls back to importing engine code directly instead of testing through the API, masking integration issues.")
    pdf.severity_item("MEDIUM", "Adversarial scenarios use hardcoded PII (SSN: 432-11-8876, CC: 4532 1234 5678 9012) that could be accidentally published.")
    pdf.severity_item("MEDIUM", "Demo seed script has no error handling - crashes silently if API is not running (demo_seed.py).")

    pdf.subsection("What's Missing")
    pdf.bullet("Unit tests for SDK components (client, transport, events, flags, context_diff)")
    pdf.bullet("Unit tests for safety detectors with edge cases")
    pdf.bullet("Integration tests for API endpoints")
    pdf.bullet("Thread safety tests for SDK (race conditions)")
    pdf.bullet("Performance/load tests for event ingestion")
    pdf.bullet("Property-based testing for detector pattern matching")

    # ── Database Schema Assessment ──
    pdf.subsection("Database Schema (11 Tables)")
    pdf.body_text("PostgreSQL 16 with TimescaleDB | Comprehensive migration-based schema")
    pdf.ln(1)
    pdf.severity_item("HIGH", "No ON DELETE CASCADE on foreign keys. Deleting a project leaves orphaned sessions, events, flags, etc.")
    pdf.severity_item("MEDIUM", "No compression policy on TimescaleDB hypertable - events table grows unbounded over time.")
    pdf.severity_item("MEDIUM", "Missing index on flag_evaluation_logs(flag_key, evaluated_at) used in flags list query.")
    pdf.severity_item("LOW", "agent_reasoning.content is TEXT with no size limit - potential storage bloat.")
    pdf.bullet("Good: UUID primary keys, JSONB for flexible metadata, proper indexing on common queries")
    pdf.bullet("Good: TimescaleDB hypertable partitioning on events.timestamp")
    pdf.bullet("Good: Migration tracking with _migrations table and transaction safety")

    # ── Cross-Cutting Concerns ──
    pdf.add_page()
    pdf.section_title("Cross-Cutting Concerns", "8")

    pdf.subsection("Logging & Observability (4/10)")
    pdf.bullet("SDK uses print() instead of logging module")
    pdf.bullet("No structured logging (JSON format) anywhere in the stack")
    pdf.bullet("No trace IDs for request correlation across services")
    pdf.bullet("No Prometheus metrics for latency, error rates, queue depth")
    pdf.bullet("No request ID middleware in API server")

    pdf.subsection("Security Posture (4.5/10)")
    pdf.bullet("CRITICAL: SQL injection via dynamic column names in 3 PATCH endpoints")
    pdf.bullet("CRITICAL: Broken auto-instrumentation silently captures nothing")
    pdf.bullet("HIGH: Open CORS policy, no rate limiting on public endpoints")
    pdf.bullet("HIGH: Regex DoS vulnerabilities in PII scrubber and safety detectors")
    pdf.bullet("GOOD: Cryptographically strong key generation (crypto.randomBytes)")
    pdf.bullet("GOOD: HTTPOnly secure cookies for dashboard auth")
    pdf.bullet("GOOD: Parameterized SQL queries (except dynamic column names)")

    pdf.subsection("Error Handling (5/10)")
    pdf.bullet("Many silent failures across SDK, dashboard, and engine")
    pdf.bullet("Generic error handler with no classification")
    pdf.bullet("No custom exception hierarchy in Python components")
    pdf.bullet("No retry logic for non-POST HTTP operations")

    pdf.subsection("Performance (5.5/10)")
    pdf.bullet("Event batching is well-implemented (SDK + API)")
    pdf.bullet("Context diffing provides ~80% storage savings")
    pdf.bullet("N+1 queries in flags list and analytics endpoints")
    pdf.bullet("No continuous aggregates for time-series analytics")
    pdf.bullet("No database compression or archival strategy")

    # ── Prioritized Recommendations ──
    pdf.add_page()
    pdf.section_title("Prioritized Recommendations", "9")

    pdf.subsection("P0 - Must Fix Before Beta (Security/Correctness)")
    pdf.body_text("1. Fix SQL injection in PATCH endpoints: whitelist allowed column names in sessions.ts, flags.ts, retention.ts")
    pdf.body_text("2. Fix broken auto-instrumentation: implement active session tracking via thread-local storage or context variables")
    pdf.body_text("3. Fix worker message ACK timing: only ACK after successful job processing")
    pdf.body_text("4. Add projectId to JWT share tokens and validate on replay access")
    pdf.body_text("5. Fix thread safety bug in FlagManager.get_flag_payload()")

    pdf.subsection("P1 - Must Fix Before Production")
    pdf.body_text("6. Add rate limiting to unauthenticated endpoints (project creation, shared replay)")
    pdf.body_text("7. Restrict CORS to known origins")
    pdf.body_text("8. Add try-catch around JSON.parse in flags evaluation")
    pdf.body_text("9. Add input validation (Zod) for all query parameters in analytics/sessions")
    pdf.body_text("10. Fix regex DoS vulnerabilities in PII scrubber and safety detectors")
    pdf.body_text("11. Add cycle detection in recursive session aggregation")
    pdf.body_text("12. Add unit tests for SDK, detectors, and API routes")

    pdf.subsection("P2 - Should Fix for Production Quality")
    pdf.body_text("13. Add pagination to all dashboard tables")
    pdf.body_text("14. Extract duplicated components (timeline, severity colors) in web dashboard")
    pdf.body_text("15. Implement structured JSON logging across all services")
    pdf.body_text("16. Add request tracing with correlation IDs")
    pdf.body_text("17. Enable TimescaleDB compression and continuous aggregates")
    pdf.body_text("18. Add ON DELETE CASCADE to foreign keys")
    pdf.body_text("19. Implement proper error boundaries and toast notifications in dashboard")
    pdf.body_text("20. Add accessibility (ARIA labels, keyboard nav, focus indicators)")

    pdf.subsection("P3 - Nice to Have")
    pdf.body_text("21. Add Prometheus metrics endpoint")
    pdf.body_text("22. Implement webhook notifications for safety flags")
    pdf.body_text("23. Add audit logging for all sensitive operations")
    pdf.body_text("24. Make configuration values environment-variable driven (pool size, timeouts)")
    pdf.body_text("25. Add API versioning strategy")

    # ── Summary Scorecard ──
    pdf.add_page()
    pdf.section_title("Summary Scorecard", "10")
    pdf.ln(2)
    widths = [55, 20, 115]
    pdf.table_row(["Category", "Score", "Key Finding"], widths, header=True)
    pdf.table_row(["API Security", "4.0", "SQL injection in 3 endpoints, open CORS, no rate limiting on public routes"], widths)
    pdf.table_row(["API Code Quality", "6.4", "Clean structure but generic error handling, missing validation"], widths)
    pdf.table_row(["Dashboard UI/UX", "7.0", "Consistent dark theme, good SSR, but no pagination or search"], widths)
    pdf.table_row(["Dashboard A11Y", "3.0", "Missing ARIA, keyboard nav, focus indicators"], widths)
    pdf.table_row(["SDK Reliability", "7.0", "Good batching/diffing, but broken auto-instrument, thread bugs"], widths)
    pdf.table_row(["Engine/Worker", "7.0", "Solid safety analysis, but message loss risk, no cycle detection"], widths)
    pdf.table_row(["Safety Detectors", "6.5", "4 comprehensive detectors, but regex DoS and fuzzy matching"], widths)
    pdf.table_row(["Database Schema", "7.0", "Good design, TimescaleDB, but missing cascades/compression"], widths)
    pdf.table_row(["Test Coverage", "4.0", "No unit tests, integration tests don't assert results"], widths)
    pdf.table_row(["Observability", "4.0", "No structured logging, tracing, or metrics"], widths)

    pdf.ln(6)
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_text_color(30, 30, 30)
    pdf.cell(0, 10, "Bottom Line", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)
    pdf.body_text(
        "AgentWatch has a strong architectural foundation with well-thought-out patterns "
        "(context diffing, flag freezing, dual API keys, safety detection). The codebase is "
        "functional for development and early beta use. However, 5 critical issues must be "
        "resolved before any production deployment: SQL injection vulnerabilities, broken "
        "auto-instrumentation, worker message loss, JWT validation gaps, and thread safety bugs. "
        "The platform would also benefit significantly from unit test coverage, structured logging, "
        "and dashboard accessibility improvements."
    )

    # ── Output ──
    output_path = "/Users/amitabhdas/Documents/AgentWatch/AgentWatch_Code_Assessment.pdf"
    pdf.output(output_path)
    print(f"Report generated: {output_path}")
    return output_path


if __name__ == "__main__":
    build_report()
