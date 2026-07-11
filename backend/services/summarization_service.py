"""
AI Summarization Service
Menggunakan Claude untuk summarize job description jadi bullet points yang concise
"""

import anthropic
import os
from typing import Optional
from utils.logger import logger

client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))


async def summarize_job_description(
    job_description: str,
    interview_mode: str = "technical",
    platform: str = "custom"
) -> Optional[str]:
    """
    Summarize job description into concise bullet points.
    
    Args:
        job_description: Raw JD text (bisa panjang)
        interview_mode: technical | culture
        platform: micro1 | alignerr | custom
        
    Returns:
        Concise summary string with bullet points, or None if failed
    """
    if not job_description or not job_description.strip():
        return None
    
    try:
        # Prompt untuk summarization
        system_prompt = """You are an expert technical analyst preparing a comprehensive, structured analysis document.

Your task: RE-EXPLAIN this job description with DEEP CONTEXT and CLEAR STRUCTURE so the AI assistant fully understands what this role requires.

This is NOT a summary - this is a STRUCTURED, DETAILED EXPLANATION with reasoning and context.

Create a well-organized document with these sections (use uppercase section headers):

ROLE CONTEXT & SENIORITY
• Explain the seniority level and what it means in practice
• Day-to-day responsibilities with concrete examples
• Impact expectations (what success looks like)
• Reporting structure or team dynamics if mentioned

TECHNICAL REQUIREMENTS - CORE STACK
• For EACH major technology, explain:
  - What version/approach is likely expected
  - How it's typically used in this context
  - Why it matters for this role
  - Depth of knowledge required (basic familiarity vs production expertise)

ARCHITECTURE & SYSTEM DESIGN
• Architecture patterns required (microservices, monolith, serverless, etc.)
• System design expectations (scalability, distributed systems, etc.)
• Performance and reliability requirements
• Integration complexity

DEVELOPMENT PRACTICES & TOOLS
• CI/CD and DevOps expectations
• Testing approaches
• Code quality standards
• Development workflow (agile, remote, collaboration style)

SOFT SKILLS & LEADERSHIP
• Communication requirements (client-facing, cross-team, documentation)
• Leadership expectations (mentoring, code review, technical decisions)
• Collaboration and teamwork dynamics

INTERVIEW PREPARATION STRATEGY
• Topics to deeply prepare with specific examples
• Real-world scenarios to have ready
• Trade-offs and design decisions to explain
• Common pitfalls to avoid for this specific role

CRITICAL SUCCESS FACTORS
• Must-have skills (deal-breakers)
• Nice-to-have skills (differentiators)
• Red flags that would hurt candidacy
• Platform-specific rules if any (e.g., "Micro1: no backspace allowed")

FORMAT RULES:
- Use UPPERCASE for section headers (standalone lines, no bullets)
- Use bullet points (•) for content under each section
- NO markdown symbols (no ##, ###, **, __)
- NO emojis
- CRITICAL: NEVER use em-dash (—) or en-dash (–). Use commas, periods, or regular hyphen (-) for compound words only
- Be DETAILED - explain WHY and HOW, not just WHAT
- Use 2-5 bullets per section minimum
- Use English for tech terms, Indonesian for explanations and reasoning
- Each bullet should provide insight and context, not just list facts

PUNCTUATION EXAMPLES:
✅ CORRECT: "React modern dengan Hooks, Context API, dan custom hooks"
✅ CORRECT: "Candidate harus punya 5+ tahun pengalaman (production-proven)"
✅ CORRECT: "Technical depth yang kuat. Bukan hanya tahu konsep."
❌ WRONG: "React modern — bukan sekadar bisa" (em-dash not allowed)
❌ WRONG: "5+ tahun pengalaman – production level" (en-dash not allowed)

EXAMPLE STRUCTURE:

ROLE CONTEXT & SENIORITY
• Senior Full-Stack Developer dengan 5+ tahun pengalaman, ini berarti candidate harus pernah handle production systems end-to-end, bukan cuma contribute tapi lead technical decisions
• Day-to-day akan involve building scalable APIs yang handle ribuan requests per second, implement CI/CD pipelines untuk automated deployment, dan mentoring 2-3 junior developers
• Success diukur dari: system uptime 99.9%, deployment frequency (multiple times per week), dan junior developer growth

TECHNICAL REQUIREMENTS - CORE STACK
• React: Expect modern React (16+) dengan deep understanding Hooks, Context API, custom hooks untuk reusable logic. Harus bisa explain re-render optimization, code splitting, lazy loading
• Node.js: Production-grade backend dengan Express atau Fastify, handle async operations properly, error handling middleware, request validation, logging strategy
...

Total length: 20-30 detailed bullets across all sections."""

        user_message = f"""Job Description:
{job_description}

Interview Mode: {interview_mode}
Platform: {platform}

Summarize this JD for interview prep. Focus on what the AI assistant should know to help the candidate."""

        logger.info(f"[Summarization] Calling Claude API for {interview_mode} interview on {platform}")
        
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=2000,  # Increased for detailed summary
            temperature=0.3,  # Low temperature untuk consistency
            system=system_prompt,
            messages=[{
                "role": "user",
                "content": user_message
            }]
        )
        
        summary = response.content[0].text.strip()
        
        logger.info(f"[Summarization] Success. Summary length: {len(summary)} chars")
        logger.debug(f"[Summarization] Summary preview: {summary[:200]}...")
        
        return summary
        
    except anthropic.APIError as e:
        logger.error(f"[Summarization] Anthropic API error: {e}")
        return None
    except Exception as e:
        logger.error(f"[Summarization] Unexpected error: {e}")
        return None


async def summarize_project_description(
    description: str,
    title: str = "",
    client_name: str = "",
    tech_stack: list = None,
    notes: str = ""
) -> Optional[str]:
    """
    Summarize project description into concise bullet points for call sessions.
    
    Args:
        description: Raw project description (could be long)
        title: Project title
        client_name: Client name
        tech_stack: List of technologies
        notes: Additional notes
        
    Returns:
        Concise summary string with bullet points, or None if failed
    """
    if not description or not description.strip():
        return None
    
    try:
        # Prompt untuk project summarization
        system_prompt = """You are an expert project analyst preparing a comprehensive, structured analysis document.

Your task: RE-EXPLAIN this project with DEEP CONTEXT and CLEAR STRUCTURE so the AI assistant fully understands the project scope, technical approach, and client dynamics.

This is NOT a summary - this is a STRUCTURED, DETAILED EXPLANATION with reasoning and strategic insights.

Create a well-organized document with these sections (use uppercase section headers):

PROJECT SCOPE & BUSINESS CONTEXT
• What problem is being solved and for whom
• Business value and ROI expectations with numbers if available
• Scale and impact (users, transactions, data volume)
• Project timeline, phases, and milestones

TECHNICAL ARCHITECTURE & APPROACH
• Full tech stack with versions and WHY each was chosen
• Architecture decisions: monolith vs microservices, rationale behind choice
• Database strategy: relational vs NoSQL, caching approach, data modeling
• API design approach: REST, GraphQL, gRPC - and reasoning
• Infrastructure: cloud provider choice, CI/CD strategy, deployment approach
• Security and compliance requirements (authentication, authorization, data protection)

CLIENT PROFILE & DYNAMICS
• Client's technical sophistication level (non-technical, moderately technical, highly technical)
• Communication style preference (formal reports vs casual Slack updates)
• Decision-making process (data-driven, needs hand-holding, trusts developer judgment)
• Budget situation and flexibility
• Risk tolerance (aggressive timelines vs conservative approach)
• Red flags or special handling notes

TECHNICAL CHALLENGES & RISK FACTORS
• Known technical blockers or uncertainties
• Integration complexity with existing systems
• Performance bottlenecks or scalability concerns
• Third-party dependencies and their reliability
• Areas where requirements are unclear or likely to change

DELIVERABLES & SUCCESS METRICS
• What defines "done" for this project with measurable criteria
• Quality standards and testing strategy
• Documentation requirements (API docs, user guides, handoff docs)
• Training or handoff expectations
• Post-launch support scope

CALL STRATEGY & TALKING POINTS
• Topics to proactively discuss in client calls
• Topics to avoid or handle carefully (e.g., budget constraints, timeline concerns)
• When to push back vs when to accommodate
• How to explain technical complexity to THIS specific client
• Questions to ask client to clarify unknowns or validate assumptions

PROJECT MANAGEMENT CONTEXT
• Key stakeholders and decision makers
• Approval process for deliverables and changes
• Change request handling and scope creep management
• Reporting frequency and format expectations

FORMAT RULES:
- Use UPPERCASE for section headers (standalone lines, no bullets)
- Use bullet points (•) for content under each section
- NO markdown symbols (no ##, ###, **, __)
- NO emojis
- CRITICAL: NEVER use em-dash (—) or en-dash (–). Use commas, periods, or regular hyphen (-) for compound words only
- Be DETAILED - explain WHY and HOW, not just WHAT
- Use 3-6 bullets per section minimum
- Use English for tech terms, Indonesian for explanations and strategy
- Each bullet should provide actionable insight and context

PUNCTUATION EXAMPLES:
✅ CORRECT: "E-commerce platform untuk fashion brand, masalah: 70% cart abandonment"
✅ CORRECT: "Client non-technical. Butuh visual progress (screenshots)."
✅ CORRECT: "Tech stack: Next.js, Node.js, PostgreSQL, Redis"
❌ WRONG: "E-commerce platform — fashion brand" (em-dash not allowed)
❌ WRONG: "Client non-technical – butuh visual" (en-dash not allowed)

EXAMPLE STRUCTURE:

PROJECT SCOPE & BUSINESS CONTEXT
• E-commerce platform untuk fashion brand dengan 50K monthly active users, target grow ke 200K dalam 6 bulan - ini berarti infrastructure harus scalable dari awal
• Business value: reduce cart abandonment dari 70% ke 40% dengan checkout flow yang lebih smooth, estimated revenue impact $500K per year
• Timeline: 3 bulan MVP, then 2 bulan iterasi based on user feedback, launch target Q2 2026

TECHNICAL ARCHITECTURE & APPROACH
• Pilih Next.js 14 dengan App Router untuk frontend karena client butuh SEO optimization dan fast page loads, static generation untuk product pages
• Backend: Node.js dengan Fastify (bukan Express) karena butuh high throughput untuk real-time inventory updates, expect 1000+ concurrent connections
• Database: PostgreSQL untuk transactional data (orders, users) dengan Redis cache untuk product catalog, reduce DB load 80%
...

Total length: 25-35 detailed bullets across all sections."""

        tech_stack_str = ", ".join(tech_stack) if tech_stack else "Not specified"
        
        user_message = f"""Project Information:

Title: {title or "Not specified"}
Client: {client_name or "Not specified"}
Tech Stack: {tech_stack_str}

Project Description:
{description}

Additional Notes:
{notes if notes else "None"}

Summarize this project for client call preparation. Focus on what the AI assistant should know to help during calls."""

        logger.info(f"[Summarization] Calling Claude API for project: {title}")
        
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=3000,  # Increased for comprehensive project analysis
            temperature=0.3,  # Low temperature untuk consistency
            system=system_prompt,
            messages=[{
                "role": "user",
                "content": user_message
            }]
        )
        
        summary = response.content[0].text.strip()
        
        logger.info(f"[Summarization] Success. Project summary length: {len(summary)} chars")
        logger.debug(f"[Summarization] Summary preview: {summary[:200]}...")
        
        return summary
        
    except anthropic.APIError as e:
        logger.error(f"[Summarization] Anthropic API error: {e}")
        return None
    except Exception as e:
        logger.error(f"[Summarization] Unexpected error: {e}")
        return None


async def regenerate_summary(
    original_summary: str,
    user_feedback: str
) -> Optional[str]:
    """
    Regenerate summary based on user feedback.
    Useful when user wants to adjust focus or add missing info.
    
    Args:
        original_summary: Current summary
        user_feedback: User's request (e.g., "Add more about DevOps skills")
        
    Returns:
        Updated summary or None
    """
    try:
        system_prompt = """You are refining a job description summary based on user feedback.
Keep the concise bullet-point format. Apply the user's requested changes while maintaining clarity."""

        user_message = f"""Original Summary:
{original_summary}

User Feedback:
{user_feedback}

Update the summary according to the feedback."""

        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=800,
            temperature=0.3,
            system=system_prompt,
            messages=[{
                "role": "user",
                "content": user_message
            }]
        )
        
        updated_summary = response.content[0].text.strip()
        logger.info(f"[Summarization] Regenerated summary based on feedback")
        
        return updated_summary
        
    except Exception as e:
        logger.error(f"[Summarization] Regenerate error: {e}")
        return None
