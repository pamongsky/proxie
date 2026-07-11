"""
Detection API router untuk question type dan tone detection.
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from services.detection_service import detect_question_type, detect_tone
from utils.logger import logger


router = APIRouter()


class DetectQuestionTypeRequest(BaseModel):
    question_text: str
    

class DetectToneRequest(BaseModel):
    question_text: str
    context: Optional[str] = ""


@router.post("/detect-question-type")
async def api_detect_question_type(body: DetectQuestionTypeRequest):
    """
    Detect question type from text.
    
    Returns:
    - type: MCQ, CODING, SHORT_ANSWER, or ESSAY
    - confidence: 0.0 to 1.0
    - method: pattern_matching or groq_classification
    - reasoning: why this type was chosen
    """
    
    try:
        if not body.question_text or not body.question_text.strip():
            raise HTTPException(status_code=400, detail="question_text cannot be empty")
        
        result = await detect_question_type(body.question_text)
        
        return {
            "success": True,
            **result,
        }
        
    except Exception as e:
        logger.error(f"Question type detection error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/detect-tone")
async def api_detect_tone(body: DetectToneRequest):
    """
    Detect appropriate tone for answering the question.
    
    Returns:
    - tone: academic, conversational, technical, or professional
    - confidence: 0.0 to 1.0
    - method: keyword_matching or groq_classification
    - reasoning: why this tone was chosen
    """
    
    try:
        if not body.question_text or not body.question_text.strip():
            raise HTTPException(status_code=400, detail="question_text cannot be empty")
        
        result = await detect_tone(body.question_text, body.context or "")
        
        return {
            "success": True,
            **result,
        }
        
    except Exception as e:
        logger.error(f"Tone detection error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/analyze-question")
async def api_analyze_question(body: DetectQuestionTypeRequest):
    """
    Complete question analysis: type + tone detection in one call.
    
    Returns both question type and recommended tone.
    """
    
    try:
        if not body.question_text or not body.question_text.strip():
            raise HTTPException(status_code=400, detail="question_text cannot be empty")
        
        # Run both detections in parallel
        import asyncio
        
        type_result, tone_result = await asyncio.gather(
            detect_question_type(body.question_text),
            detect_tone(body.question_text, ""),
            return_exceptions=True,
        )
        
        # Handle exceptions
        if isinstance(type_result, Exception):
            logger.error(f"Question type detection failed: {type_result}")
            type_result = {
                'type': 'UNKNOWN',
                'confidence': 0.0,
                'error': str(type_result),
            }
        
        if isinstance(tone_result, Exception):
            logger.error(f"Tone detection failed: {tone_result}")
            tone_result = {
                'tone': 'UNKNOWN',
                'confidence': 0.0,
                'error': str(tone_result),
            }
        
        return {
            "success": True,
            "question_type": type_result,
            "tone": tone_result,
            "recommendation": generate_recommendation(type_result, tone_result),
        }
        
    except Exception as e:
        logger.error(f"Question analysis error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def generate_recommendation(type_result: dict, tone_result: dict) -> dict:
    """
    Generate actionable recommendation based on detection results.
    """
    
    question_type = type_result.get('type', 'UNKNOWN')
    tone = tone_result.get('tone', 'UNKNOWN')
    
    recommendations = {
        'MCQ': {
            'action': 'show_answer_only',
            'auto_type_allowed': False,
            'warning': 'MCQ detected - Manual selection required. AI cannot auto-select options.',
            'ui_mode': 'mcq_explanation',
        },
        'CODING': {
            'action': 'auto_type_allowed',
            'auto_type_allowed': True,
            'warning': None,
            'ui_mode': 'code_editor',
        },
        'SHORT_ANSWER': {
            'action': 'auto_type_allowed',
            'auto_type_allowed': True,
            'warning': None,
            'ui_mode': 'text_input',
        },
        'ESSAY': {
            'action': 'auto_type_allowed',
            'auto_type_allowed': True,
            'warning': 'Long answer - Will take time to type',
            'ui_mode': 'textarea',
        },
        'UNKNOWN': {
            'action': 'manual_review',
            'auto_type_allowed': False,
            'warning': 'Question type unclear - Manual review recommended',
            'ui_mode': 'default',
        },
    }
    
    rec = recommendations.get(question_type, recommendations['UNKNOWN'])
    
    return {
        **rec,
        'suggested_tone': tone,
        'confidence_note': get_confidence_note(type_result, tone_result),
    }


def get_confidence_note(type_result: dict, tone_result: dict) -> str:
    """
    Generate confidence note for user.
    """
    
    type_confidence = type_result.get('confidence', 0.0)
    tone_confidence = tone_result.get('confidence', 0.0)
    
    if type_confidence >= 0.9 and tone_confidence >= 0.9:
        return "High confidence - Detection is reliable"
    elif type_confidence >= 0.7 and tone_confidence >= 0.7:
        return "Good confidence - Detection is likely accurate"
    elif type_confidence >= 0.5 and tone_confidence >= 0.5:
        return "Moderate confidence - Please verify the results"
    else:
        return "Low confidence - Manual review recommended"
