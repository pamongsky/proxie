"""
Detection service untuk question type dan tone detection.

Features:
- Question type detection (MCQ, CODING, SHORT_ANSWER, ESSAY)
- Tone detection (academic, conversational, technical, professional)
- Multi-step: Pattern matching → Groq fallback → Claude fallback
"""

import re
import json
from typing import Optional
from utils.logger import logger
from services.groq_service import call_groq_with_fallback, is_groq_available


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# QUESTION TYPE DETECTION
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

def detect_question_type_from_text(text: str) -> dict:
    """
    Step 1: Pattern matching untuk detect question type dari text.
    Returns: {type, confidence, detected_elements, need_ai_fallback}
    """
    
    text_lower = text.lower()
    
    # MCQ indicators
    mcq_indicators = [
        r'\(?\s*○\s*\)?',              # Radio button symbol ○
        r'\(?\s*◯\s*\)?',              # Empty circle
        r'\(?\s*⚪\s*\)?',              # White circle
        r'\(\s*\)',                    # Text radio ( )
        r'\[\s*\]',                    # Checkbox [ ]
        r'choose\s+one',               # "Choose one"
        r'select\s+the\s+correct',     # "Select the correct"
        r'multiple\s+choice',          # "Multiple choice"
        r'which\s+of\s+the\s+following',  # "Which of the following"
        r'option\s+[abcd]',            # "Option A", "Option B"
        r'^[abcd]\)',                  # "A)", "B)", "C)", "D)"
        r'^[abcd]\.',                  # "A.", "B.", "C.", "D."
    ]
    
    mcq_score = 0
    mcq_elements = []
    
    for pattern in mcq_indicators:
        matches = re.findall(pattern, text_lower, re.MULTILINE)
        if matches:
            mcq_score += len(matches)
            mcq_elements.append(pattern)
    
    # CODING indicators
    coding_indicators = [
        r'def\s+\w+\s*\(',             # Python function
        r'function\s+\w+\s*\(',        # JavaScript function
        r'class\s+\w+\s*[:{]',         # Class definition
        r'import\s+\w+',               # Import statement
        r'return\s+',                  # Return statement
        r'//\s*',                      # C-style comment
        r'/\*\s*',                     # Block comment start
        r'console\.log',               # console.log
        r'print\s*\(',                 # print function
        r'^\s*\d+\s*\|',               # Line numbers (1 |, 2 |)
        r'public\s+static',            # Java keywords
        r'const\s+\w+\s*=',            # Const declaration
        r'let\s+\w+\s*=',              # Let declaration
        r'var\s+\w+\s*=',              # Var declaration
        r'=>\s*{',                     # Arrow function
        r'for\s*\(',                   # For loop
        r'while\s*\(',                 # While loop
        r'if\s*\(',                    # If statement
    ]
    
    coding_score = 0
    coding_elements = []
    
    for pattern in coding_indicators:
        matches = re.findall(pattern, text, re.MULTILINE)
        if matches:
            coding_score += len(matches)
            coding_elements.append(pattern)
    
    # SHORT_ANSWER indicators
    short_answer_indicators = [
        r'fill\s+in\s+the\s+blank',
        r'complete\s+the\s+sentence',
        r'answer\s+in\s+one\s+word',
        r'answer\s+briefly',
    ]
    
    short_answer_score = 0
    for pattern in short_answer_indicators:
        if re.search(pattern, text_lower):
            short_answer_score += 1
    
    # ESSAY indicators
    essay_indicators = [
        r'write\s+an\s+essay',
        r'write\s+about',
        r'explain\s+in\s+detail',
        r'discuss\s+the',
        r'analyze\s+the',
        r'compare\s+and\s+contrast',
        r'describe\s+how',
        r'\d+\s+words?',               # "200 words", "500 word"
        r'\d+\s+paragraphs?',          # "3 paragraphs"
    ]
    
    essay_score = 0
    for pattern in essay_indicators:
        if re.search(pattern, text_lower):
            essay_score += 1
    
    # Determine type based on scores
    scores = {
        'MCQ': mcq_score,
        'CODING': coding_score,
        'SHORT_ANSWER': short_answer_score,
        'ESSAY': essay_score,
    }
    
    total_score = sum(scores.values())
    
    if total_score == 0:
        return {
            'type': 'UNKNOWN',
            'confidence': 0.0,
            'detected_elements': [],
            'need_ai_fallback': True,
            'reasoning': 'No clear indicators found',
        }
    
    # Get type with highest score
    detected_type = max(scores, key=scores.get)
    type_score = scores[detected_type]
    confidence = type_score / total_score if total_score > 0 else 0.0
    
    # Get detected elements for this type
    if detected_type == 'MCQ':
        elements = mcq_elements
    elif detected_type == 'CODING':
        elements = coding_elements
    else:
        elements = []
    
    return {
        'type': detected_type,
        'confidence': confidence,
        'detected_elements': elements[:5],  # Limit to 5 elements
        'need_ai_fallback': confidence < 0.7,  # Need AI if confidence < 70%
        'reasoning': f'Pattern matching found {type_score} indicators for {detected_type}',
        'scores': scores,
    }


async def detect_question_type_with_groq(question_text: str) -> dict:
    """
    Step 2: Groq AI classification kalau pattern matching ga yakin.
    """
    
    if not is_groq_available():
        logger.warning("Groq not available for question type detection")
        return {
            'type': 'UNKNOWN',
            'confidence': 0.0,
            'error': 'Groq not configured',
        }
    
    try:
        system = """You are a question type classifier for interview/test platforms.

Classify the question into ONE of these types:
- MCQ: Multiple choice question with options (A, B, C, D) or radio buttons
- CODING: Programming/coding challenge requiring code implementation
- SHORT_ANSWER: Brief text answer (1-2 sentences, fill in blank, etc)
- ESSAY: Long-form written answer (paragraphs, detailed explanation)

Return ONLY valid JSON with this structure:
{
  "type": "MCQ" or "CODING" or "SHORT_ANSWER" or "ESSAY",
  "confidence": 0.0 to 1.0,
  "reasoning": "brief explanation why"
}"""

        user = f"""Classify this question:

"{question_text}"

Return JSON only."""

        response = await call_groq_with_fallback(
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            model="llama-3.3-70b-versatile",
            max_tokens=150,
            temperature=0.1,
            response_format={"type": "json_object"},
        )
        
        result = json.loads(response)
        logger.info(f"Groq classified question as: {result.get('type')} (confidence: {result.get('confidence')})")
        return result
        
    except Exception as e:
        logger.error(f"Groq question type detection failed: {e}")
        return {
            'type': 'UNKNOWN',
            'confidence': 0.0,
            'error': str(e),
        }


async def detect_question_type(question_text: str) -> dict:
    """
    Complete question type detection with fallback chain:
    1. Pattern matching (FREE)
    2. Groq classification (if confidence < 0.7)
    
    Returns: {type, confidence, method, reasoning}
    """
    
    # Step 1: Pattern matching
    pattern_result = detect_question_type_from_text(question_text)
    
    logger.debug(f"Pattern matching result: {pattern_result['type']} (confidence: {pattern_result['confidence']})")
    
    # If confidence is high enough, return immediately
    if not pattern_result['need_ai_fallback']:
        return {
            **pattern_result,
            'method': 'pattern_matching',
        }
    
    # Step 2: Groq fallback
    logger.info("Pattern matching confidence low, trying Groq fallback...")
    groq_result = await detect_question_type_with_groq(question_text)
    
    # If Groq succeeded, return Groq result
    if groq_result.get('type') != 'UNKNOWN':
        return {
            **groq_result,
            'method': 'groq_classification',
            'pattern_result': pattern_result,  # Keep pattern result for reference
        }
    
    # Fallback: Return pattern result even if confidence is low
    logger.warning("Groq fallback failed, using pattern matching result with low confidence")
    return {
        **pattern_result,
        'method': 'pattern_matching_fallback',
    }


# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
# TONE DETECTION
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

def detect_tone_from_keywords(question_text: str, context: str = "") -> dict:
    """
    Step 1: Keyword matching untuk detect tone.
    Returns: {tone, confidence, matched_keywords, need_ai_fallback}
    """
    
    combined_text = (question_text + " " + context).lower()
    
    # Tone keywords dictionary
    tone_keywords = {
        "academic": [
            "write about",
            "essay",
            "explain in detail",
            "analyze",
            "compare and contrast",
            "discuss",
            "formal",
            "academic",
            "thesis",
            "research",
            "evaluate",
            "critique",
        ],
        
        "conversational": [
            "tell me about",
            "how would you",
            "describe your",
            "in your own words",
            "share your experience",
            "talk about",
            "what do you think",
            "your opinion",
            "personally",
        ],
        
        "technical": [
            "implement",
            "code",
            "algorithm",
            "optimize",
            "debug",
            "architecture",
            "design pattern",
            "data structure",
            "complexity",
            "performance",
            "scalability",
        ],
        
        "professional": [
            "how do you handle",
            "what's your approach",
            "experience with",
            "worked on",
            "leadership",
            "teamwork",
            "conflict",
            "project management",
            "stakeholder",
        ]
    }
    
    # Score each tone
    scores = {tone: 0 for tone in tone_keywords}
    matched_keywords = {tone: [] for tone in tone_keywords}
    
    for tone, keywords in tone_keywords.items():
        for keyword in keywords:
            if keyword in combined_text:
                scores[tone] += 1
                matched_keywords[tone].append(keyword)
    
    total_matches = sum(scores.values())
    
    if total_matches == 0:
        return {
            'tone': 'UNKNOWN',
            'confidence': 0.0,
            'matched_keywords': {},
            'need_ai_fallback': True,
            'reasoning': 'No tone keywords found',
        }
    
    # Get tone with highest score
    detected_tone = max(scores, key=scores.get)
    tone_score = scores[detected_tone]
    confidence = tone_score / total_matches if total_matches > 0 else 0.0
    
    return {
        'tone': detected_tone,
        'confidence': confidence,
        'matched_keywords': matched_keywords[detected_tone],
        'need_ai_fallback': confidence < 0.7,
        'reasoning': f'Found {tone_score} keywords for {detected_tone} tone',
        'scores': scores,
    }


async def detect_tone_with_groq(question_text: str, context: str = "") -> dict:
    """
    Step 2: Groq AI classification untuk tone detection.
    """
    
    if not is_groq_available():
        logger.warning("Groq not available for tone detection")
        return {
            'tone': 'UNKNOWN',
            'confidence': 0.0,
            'error': 'Groq not configured',
        }
    
    try:
        system = """You are a tone classifier for interview/test questions.

Classify the appropriate tone for answering this question:
- academic: Formal, structured, academic writing style
- conversational: Casual, personal, friendly style
- technical: Precise, technical terminology, engineering mindset
- professional: Business professional, balanced formal/casual

Return ONLY valid JSON:
{
  "tone": "academic" or "conversational" or "technical" or "professional",
  "confidence": 0.0 to 1.0,
  "reasoning": "brief explanation"
}"""

        user_content = f"""Question: {question_text}"""
        if context:
            user_content += f"\n\nContext: {context}"
        user_content += "\n\nReturn JSON only."

        response = await call_groq_with_fallback(
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": user_content},
            ],
            model="llama-3.3-70b-versatile",
            max_tokens=150,
            temperature=0.1,
            response_format={"type": "json_object"},
        )
        
        result = json.loads(response)
        logger.info(f"Groq classified tone as: {result.get('tone')} (confidence: {result.get('confidence')})")
        return result
        
    except Exception as e:
        logger.error(f"Groq tone detection failed: {e}")
        return {
            'tone': 'UNKNOWN',
            'confidence': 0.0,
            'error': str(e),
        }


async def detect_tone(question_text: str, context: str = "") -> dict:
    """
    Complete tone detection with fallback chain:
    1. Keyword matching (FREE)
    2. Groq classification (if confidence < 0.7)
    
    Returns: {tone, confidence, method, reasoning}
    """
    
    # Step 1: Keyword matching
    keyword_result = detect_tone_from_keywords(question_text, context)
    
    logger.debug(f"Keyword matching result: {keyword_result['tone']} (confidence: {keyword_result['confidence']})")
    
    # If confidence is high enough, return immediately
    if not keyword_result['need_ai_fallback']:
        return {
            **keyword_result,
            'method': 'keyword_matching',
        }
    
    # Step 2: Groq fallback
    logger.info("Keyword matching confidence low, trying Groq fallback...")
    groq_result = await detect_tone_with_groq(question_text, context)
    
    # If Groq succeeded, return Groq result
    if groq_result.get('tone') != 'UNKNOWN':
        return {
            **groq_result,
            'method': 'groq_classification',
            'keyword_result': keyword_result,
        }
    
    # Fallback: Return keyword result even if confidence is low
    logger.warning("Groq fallback failed, using keyword matching result with low confidence")
    return {
        **keyword_result,
        'method': 'keyword_matching_fallback',
    }
