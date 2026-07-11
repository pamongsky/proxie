"""
Typing pattern analysis service.
Analyzes keystroke data to compute personal typing profile.
"""

import statistics
from typing import List, Dict
from models.typing_profile import Keystroke, TrainingExerciseSubmit, TypingProfileComputed
from utils.logger import logger


def analyze_keystrokes(keystrokes: List[Keystroke]) -> Dict:
    """
    Analyze keystroke data to extract timing patterns.
    
    Returns:
        dict with keystroke_durations, pauses_between_keys, pauses_between_words
    """
    
    if len(keystrokes) < 5:
        raise ValueError("Need at least 5 keystrokes to analyze")
    
    keystroke_durations = []
    pauses_between_keys = []
    pauses_between_words = []
    
    for i, ks in enumerate(keystrokes):
        # Keystroke duration
        keystroke_durations.append(ks.duration)
        
        # Pause to next key
        if i < len(keystrokes) - 1:
            next_ks = keystrokes[i + 1]
            pause = next_ks.timestamp - (ks.timestamp + ks.duration)
            
            # Negative pause means overlap (typing very fast) - clamp to 0
            pause = max(0, pause)
            
            # Classify as word boundary or within-word
            if ks.key == ' ':
                # Pause after space = between words
                pauses_between_words.append(pause)
            else:
                # Normal inter-keystroke pause
                pauses_between_keys.append(pause)
    
    return {
        'keystroke_durations': keystroke_durations,
        'pauses_between_keys': pauses_between_keys,
        'pauses_between_words': pauses_between_words if pauses_between_words else [200],  # Default if no spaces
    }


def compute_wpm(text: str, duration_ms: int) -> float:
    """
    Compute Words Per Minute.
    Standard: 1 word = 5 characters.
    """
    if duration_ms <= 0:
        return 0.0
    
    char_count = len(text)
    word_count = char_count / 5.0  # Standard WPM calculation
    duration_minutes = duration_ms / 60000.0
    
    wpm = word_count / duration_minutes if duration_minutes > 0 else 0.0
    return round(wpm, 2)


def detect_typos(keystrokes: List[Keystroke]) -> Dict:
    """
    Detect typos by looking for backspace patterns.
    
    Returns:
        dict with typo_count, backspace_count, correction_delays
    """
    
    backspace_count = 0
    typo_count = 0
    correction_delays = []
    
    for i, ks in enumerate(keystrokes):
        if ks.key in ['Backspace', 'Delete']:
            backspace_count += 1
            
            # Look back to find when the typo was made
            if i > 0:
                prev_ks = keystrokes[i - 1]
                delay = ks.timestamp - (prev_ks.timestamp + prev_ks.duration)
                correction_delays.append(delay)
            
            # Assume each backspace = 1 typo (simplified)
            typo_count += 1
    
    return {
        'typo_count': typo_count,
        'backspace_count': backspace_count,
        'correction_delays': correction_delays if correction_delays else [200],  # Default
    }


def detect_burst_typing(pauses: List[int], threshold_ms: int = 300) -> bool:
    """
    Detect if user types in bursts (fast then pause) vs steady.
    
    Returns:
        True if burst typing detected (high variance in pauses)
    """
    
    if len(pauses) < 10:
        return False
    
    try:
        mean_pause = statistics.mean(pauses)
        stdev_pause = statistics.stdev(pauses)
        
        # Coefficient of variation > 0.5 = burst typing
        cv = stdev_pause / mean_pause if mean_pause > 0 else 0
        
        return cv > 0.5
    except statistics.StatisticsError:
        return False


def compute_typing_profile(exercises: List[TrainingExerciseSubmit]) -> TypingProfileComputed:
    """
    Compute final typing profile from all training exercises.
    
    Args:
        exercises: List of completed training exercises (ideally 10)
    
    Returns:
        TypingProfileComputed with all metrics
    """
    
    if not exercises:
        raise ValueError("Need at least 1 training exercise")
    
    logger.info(f"Computing typing profile from {len(exercises)} exercises")
    
    # Aggregate all keystrokes
    all_keystroke_durations = []
    all_pauses_between_keys = []
    all_pauses_between_words = []
    all_correction_delays = []
    
    total_keystrokes = 0
    total_typos = 0
    total_backspaces = 0
    
    wpm_values = []
    
    for exercise in exercises:
        # WPM
        wpm_values.append(exercise.wpm)
        
        # Analyze keystrokes
        analysis = analyze_keystrokes(exercise.keystrokes)
        all_keystroke_durations.extend(analysis['keystroke_durations'])
        all_pauses_between_keys.extend(analysis['pauses_between_keys'])
        all_pauses_between_words.extend(analysis['pauses_between_words'])
        
        # Typos
        typo_analysis = detect_typos(exercise.keystrokes)
        total_typos += typo_analysis['typo_count']
        total_backspaces += typo_analysis['backspace_count']
        all_correction_delays.extend(typo_analysis['correction_delays'])
        
        total_keystrokes += len(exercise.keystrokes)
    
    # Compute averages
    avg_wpm = round(statistics.mean(wpm_values), 2) if wpm_values else 40.0
    
    avg_keystroke_duration = round(statistics.mean(all_keystroke_durations)) if all_keystroke_durations else 50
    
    avg_pause_between_keys = round(statistics.mean(all_pauses_between_keys)) if all_pauses_between_keys else 100
    
    avg_pause_between_words = round(statistics.mean(all_pauses_between_words)) if all_pauses_between_words else 250
    
    # Error metrics
    typo_rate = round(total_typos / total_keystrokes, 4) if total_keystrokes > 0 else 0.0
    
    backspace_frequency = round(total_backspaces / total_keystrokes, 4) if total_keystrokes > 0 else 0.0
    
    avg_correction_delay = round(statistics.mean(all_correction_delays)) if all_correction_delays else 200
    
    # Variance (coefficient of variation)
    try:
        stdev_pause = statistics.stdev(all_pauses_between_keys) if len(all_pauses_between_keys) > 1 else 0
        mean_pause = statistics.mean(all_pauses_between_keys) if all_pauses_between_keys else 1
        variance = round(stdev_pause / mean_pause, 4) if mean_pause > 0 else 0.15
        # Clamp variance to reasonable range
        variance = max(0.05, min(0.40, variance))
    except statistics.StatisticsError:
        variance = 0.15  # Default 15% variance
    
    # Burst typing detection
    burst_typing = detect_burst_typing(all_pauses_between_keys)
    
    logger.info(f"Profile computed: WPM={avg_wpm}, typo_rate={typo_rate}, variance={variance}")
    
    return TypingProfileComputed(
        wpm=avg_wpm,
        avg_keystroke_duration=avg_keystroke_duration,
        avg_pause_between_keys=avg_pause_between_keys,
        avg_pause_between_words=avg_pause_between_words,
        typo_rate=typo_rate,
        backspace_frequency=backspace_frequency,
        correction_delay=avg_correction_delay,
        variance=variance,
        burst_typing=burst_typing,
    )


def validate_exercise_data(exercise: TrainingExerciseSubmit) -> bool:
    """
    Validate exercise data before processing.
    
    Returns:
        True if valid, raises ValueError if invalid
    """
    
    if not exercise.keystrokes:
        raise ValueError("Exercise must have keystrokes")
    
    if len(exercise.keystrokes) < 10:
        raise ValueError("Exercise must have at least 10 keystrokes")
    
    if exercise.wpm <= 0:
        raise ValueError("WPM must be positive")
    
    if exercise.duration <= 0:
        raise ValueError("Duration must be positive")
    
    if not (0.0 <= exercise.accuracy <= 1.0):
        raise ValueError("Accuracy must be between 0 and 1")
    
    # Check timestamp order
    for i in range(len(exercise.keystrokes) - 1):
        if exercise.keystrokes[i].timestamp > exercise.keystrokes[i + 1].timestamp:
            raise ValueError("Keystrokes must be in chronological order")
    
    return True
