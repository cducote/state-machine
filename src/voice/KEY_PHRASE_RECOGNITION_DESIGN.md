# Key Phrase Recognition System Design

## Executive Summary

This document describes a **state-aware key phrase recognition system** for the Animal voice assistant. The system extracts intent from natural language by identifying key variable phrases within sentences, using the state machine's valid next actions to narrow matches, and gracefully handling ambiguity through clarification prompts.

---

## 1. Architecture Overview

### 1.1 Current System Limitations

The existing `intentRouter.ts` uses:
- **Exact phrase matching**: "speed up" must match exactly
- **Fixed phrase lists**: Adding variations requires code changes
- **Order-dependent matching**: First match wins
- **No ambiguity handling**: Single intent returned, no clarification

### 1.2 Proposed Architecture

```
+------------------+     +--------------------+     +------------------+
|  STT Transcript  | --> | Phrase Tokenizer   | --> | Key Phrase       |
|  (raw text)      |     | (sentence slicing) |     | Extractor        |
+------------------+     +--------------------+     +------------------+
                                                            |
                                                            v
+------------------+     +--------------------+     +------------------+
| Clarification    | <-- | Ambiguity          | <-- | State-Aware      |
| Generator        |     | Resolver           |     | Matcher          |
+------------------+     +--------------------+     +------------------+
                                                            |
                                                            v
                                                   +------------------+
                                                   | Valid Next       |
                                                   | Actions (from    |
                                                   | state machine)   |
                                                   +------------------+
```

### 1.3 Component Responsibilities

| Component | Responsibility |
|-----------|----------------|
| **Phrase Tokenizer** | Splits sentence into semantic chunks, handles filler words |
| **Key Phrase Extractor** | Identifies action phrases and variable slots |
| **State-Aware Matcher** | Filters candidates by valid next actions from state machine |
| **Ambiguity Resolver** | Enforces guardrails, triggers clarification when needed |
| **Clarification Generator** | Produces natural language questions for disambiguation |

---

## 2. Key Phrase Patterns

### 2.1 Phrase Structure

Key phrases consist of:
- **Action Words**: Verbs/commands that indicate intent
- **Modifier Words**: Adjectives/adverbs that refine meaning
- **Variable Slots**: Placeholders for user-specific values (groove names, numbers)

```
Pattern: [MODIFIER?] [ACTION] [VARIABLE?] [MODIFIER?]

Examples:
- "play [groove A]"           -> ACTION + VARIABLE
- "speed up"                  -> ACTION + MODIFIER
- "replay the [first one]"   -> ACTION + VARIABLE
- "[faster] tempo"           -> MODIFIER + ACTION
```

### 2.2 Intent Categories and Key Phrases

#### Selection Intents
```typescript
const SELECTION_PATTERNS = {
  select_a: {
    keyPhrases: [
      { pattern: /\b(first|a)\b/i, weight: 1.0 },
      { pattern: /\b(go\s+with|pick|choose|select|want)\s+(the\s+)?(first|a)\b/i, weight: 1.5 },
      { pattern: /\bnumber\s+one\b/i, weight: 1.0 },
      { pattern: /\boption\s+a\b/i, weight: 1.2 },
    ],
    variableSlots: ['groove_id'],
    blockedBy: ['replay_a'], // Conflict resolution
  },
  select_b: { /* similar structure */ },
  select_c: { /* similar structure */ },
};
```

#### Navigation Intents
```typescript
const NAVIGATION_PATTERNS = {
  tempo_up: {
    keyPhrases: [
      { pattern: /\b(speed|tempo)\s*(up|faster)\b/i, weight: 1.5 },
      { pattern: /\b(faster|quicker|pick\s+it\s+up)\b/i, weight: 1.0 },
      { pattern: /\bincrease\s+(the\s+)?tempo\b/i, weight: 1.3 },
    ],
    variableSlots: [],
    conflictsWith: ['bpm_up'], // May conflict in certain states
  },
  tempo_down: {
    keyPhrases: [
      { pattern: /\b(slow|tempo)\s*(down|slower)\b/i, weight: 1.5 },
      { pattern: /\b(slower|bring\s+it\s+down)\b/i, weight: 1.0 },
      { pattern: /\bdecrease\s+(the\s+)?tempo\b/i, weight: 1.3 },
    ],
    variableSlots: [],
    conflictsWith: ['bpm_down'],
  },
  bpm_up: {
    keyPhrases: [
      { pattern: /\bbpm\b.*\b(up|higher|increase|raise|more)\b/i, weight: 1.5 },
      { pattern: /\b(up|increase|raise|higher)\b.*\bbpm\b/i, weight: 1.5 },
      { pattern: /\b(bump|crank)\s+(up\s+)?(the\s+)?bpm\b/i, weight: 1.3 },
    ],
    variableSlots: [],
    conflictsWith: ['tempo_up'],
  },
  bpm_down: {
    keyPhrases: [
      { pattern: /\bbpm\b.*\b(down|lower|decrease|reduce|less)\b/i, weight: 1.5 },
      { pattern: /\b(down|decrease|lower|reduce)\b.*\bbpm\b/i, weight: 1.5 },
      { pattern: /\b(drop)\s+(the\s+)?bpm\b/i, weight: 1.3 },
    ],
    variableSlots: [],
    conflictsWith: ['tempo_down'],
  },
};
```

#### Session Intents
```typescript
const SESSION_PATTERNS = {
  new_session: {
    keyPhrases: [
      { pattern: /\b(new|start)\s+(a\s+)?(session|sesh)\b/i, weight: 1.5 },
      { pattern: /\blet'?s\s+(go|jam)\b/i, weight: 1.0 },
      { pattern: /\bbegin\b/i, weight: 0.8 },
    ],
    variableSlots: [],
    blockedBy: ['select_a', 'select_b', 'select_c'], // "let's go with A" is selection
  },
  barge_in: {
    keyPhrases: [
      { pattern: /\b(pause|hold\s+(on|up)|wait|stop)\b/i, weight: 1.2 },
      { pattern: /\binterrupt\b/i, weight: 1.0 },
    ],
    variableSlots: [],
    conflictsWith: ['stop'], // Context determines which
  },
  more_options: {
    keyPhrases: [
      { pattern: /\b(more|different|other)\s+(options|grooves|choices)\b/i, weight: 1.5 },
      { pattern: /\b(play|show)\s+more\s+like\s+(this|that)\b/i, weight: 1.5 },
      { pattern: /\b(try|find)\s+(again|more)\b/i, weight: 1.0 },
      { pattern: /\bsimilar\s+(grooves|beats)\b/i, weight: 1.2 },
    ],
    variableSlots: [],
  },
};
```

#### Replay Intents
```typescript
const REPLAY_PATTERNS = {
  replay_all: {
    keyPhrases: [
      { pattern: /\b(play|replay)\s+(them|all)\s+(again)?\b/i, weight: 1.5 },
      { pattern: /\bagain\b/i, weight: 0.8 },
      { pattern: /\bone\s+more\s+time\b/i, weight: 1.2 },
      { pattern: /\brepeat\b/i, weight: 0.8 },
    ],
    variableSlots: [],
    conflictsWith: ['replay_a', 'replay_b', 'replay_c'],
  },
  replay_a: {
    keyPhrases: [
      { pattern: /\b(play|replay)\s+(a|the\s+first(\s+one)?)\s+again\b/i, weight: 1.5 },
      { pattern: /\b(a|first(\s+one)?)\s+again\b/i, weight: 1.2 },
      { pattern: /\brepeat\s+(a|the\s+first)\b/i, weight: 1.3 },
    ],
    variableSlots: ['groove_id'],
    conflictsWith: ['select_a', 'replay_all'],
  },
  // replay_b, replay_c similar
};
```

#### Groove Request Pattern
```typescript
const GROOVE_REQUEST_PATTERN = {
  request_prompt: {
    keyPhrases: [
      { pattern: /\bplay\s+(a|me|some)\b/i, weight: 0.8 },
      { pattern: /\d{2,3}\s*bpm\b/i, weight: 1.5 },
      { pattern: /\b(hi[- ]?hat|ride|kick|snare)\b/i, weight: 1.2 },
      { pattern: /\b(rock|jazz|funk|blues|latin|metal)\b/i, weight: 1.0 },
      { pattern: /\b(verse|chorus|fill|intro|outro)\b/i, weight: 1.0 },
      { pattern: /\b(straight|swing|shuffle)\b/i, weight: 1.0 },
    ],
    variableSlots: ['bpm', 'power_hand', 'genre', 'part_type', 'play_style', 'time_sig'],
    minMatchScore: 2.0, // Must accumulate enough evidence
  },
};
```

### 2.3 Variable Slot Extraction

Variables are extracted using typed patterns:

```typescript
interface VariableSlot {
  name: string;
  pattern: RegExp;
  extractor: (match: RegExpMatchArray) => any;
  validator?: (value: any) => boolean;
}

const VARIABLE_SLOTS: Record<string, VariableSlot> = {
  groove_id: {
    name: 'groove_id',
    pattern: /\b(a|b|c|first|second|third|one|two|three)\b/i,
    extractor: (match) => {
      const map: Record<string, string> = {
        'a': 'A', 'first': 'A', 'one': 'A',
        'b': 'B', 'second': 'B', 'two': 'B',
        'c': 'C', 'third': 'C', 'three': 'C',
      };
      return map[match[1].toLowerCase()];
    },
  },
  bpm: {
    name: 'bpm',
    pattern: /(\d{2,3})\s*(?:bpm)?/i,
    extractor: (match) => parseInt(match[1], 10),
    validator: (value) => value >= 40 && value <= 300,
  },
  // ... other slots
};
```

---

## 3. State-Aware Intent Matching Algorithm

### 3.1 Algorithm Overview

```typescript
interface MatchResult {
  intent: IntentType;
  score: number;
  matchedPhrases: string[];
  extractedVariables: Record<string, any>;
  validInState: boolean;
}

interface RecognitionResult {
  primaryIntent: MatchResult | null;
  alternateIntents: MatchResult[];
  requiresClarification: boolean;
  clarificationPrompt?: string;
  guardrailTriggered?: 'max_intents' | 'low_confidence';
}

function recognizeIntent(
  text: string,
  currentState: string,
  validNextActions: IntentType[]
): RecognitionResult {
  // Step 1: Tokenize and extract all potential key phrases
  const tokens = tokenizeSentence(text);

  // Step 2: Score all intent patterns against tokens
  const allMatches = scoreAllPatterns(tokens, text);

  // Step 3: Filter by state validity
  const validMatches = allMatches.filter(m =>
    validNextActions.includes(m.intent)
  );

  // Step 4: Apply conflict resolution rules
  const resolvedMatches = resolveConflicts(validMatches);

  // Step 5: Sort by score, apply guardrails
  return applyGuardrails(resolvedMatches);
}
```

### 3.2 Scoring Algorithm

```typescript
function scoreAllPatterns(
  tokens: string[],
  fullText: string
): MatchResult[] {
  const results: MatchResult[] = [];

  for (const [intent, config] of Object.entries(ALL_PATTERNS)) {
    let totalScore = 0;
    const matchedPhrases: string[] = [];

    for (const phrase of config.keyPhrases) {
      if (phrase.pattern.test(fullText)) {
        totalScore += phrase.weight;
        matchedPhrases.push(phrase.pattern.source);
      }
    }

    // Extract variables
    const extractedVariables: Record<string, any> = {};
    for (const slotName of config.variableSlots) {
      const slot = VARIABLE_SLOTS[slotName];
      const match = fullText.match(slot.pattern);
      if (match) {
        const value = slot.extractor(match);
        if (!slot.validator || slot.validator(value)) {
          extractedVariables[slotName] = value;
          totalScore += 0.5; // Bonus for variable extraction
        }
      }
    }

    // Check minimum score threshold
    const minScore = config.minMatchScore ?? 0.5;
    if (totalScore >= minScore) {
      results.push({
        intent: intent as IntentType,
        score: totalScore,
        matchedPhrases,
        extractedVariables,
        validInState: true, // Will be filtered later
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}
```

### 3.3 State Validity Filtering

The state machine provides valid next actions. We filter matches accordingly:

```typescript
// Current valid states from animalMachine.ts
const INTENT_VALID_STATES: Record<IntentType, string[]> = {
  wake: ['idleArmed'],
  new_session: ['idleArmed', 'idleListening', 'sessionActive.*'],
  stop: ['*'], // Always valid
  barge_in: ['sessionActive.auditioning', 'sessionActive.jamming', 'sessionActive.replayingOne'],
  select_a: ['sessionActive.auditioning', 'sessionActive.unsureSelection', 'sessionActive.replayingOne', 'sessionActive.feedback'],
  tempo_up: ['sessionActive.jamming', 'sessionActive.feedback'],
  tempo_down: ['sessionActive.jamming', 'sessionActive.feedback'],
  bpm_up: ['sessionActive.unsureSelection', 'sessionActive.feedback'],
  bpm_down: ['sessionActive.unsureSelection', 'sessionActive.feedback'],
  more_options: ['sessionActive.feedback', 'sessionActive.unsureSelection'],
  replay_all: ['sessionActive.unsureSelection'],
  replay_a: ['sessionActive.unsureSelection'],
  // ... etc
};

function getValidNextActions(currentState: string): IntentType[] {
  return Object.entries(INTENT_VALID_STATES)
    .filter(([_, validStates]) =>
      validStates.includes('*') ||
      validStates.some(s => currentState.startsWith(s) || s.endsWith('.*') && currentState.startsWith(s.slice(0, -2)))
    )
    .map(([intent]) => intent as IntentType);
}
```

### 3.4 Conflict Resolution

Some intents naturally conflict. Resolution uses context:

```typescript
interface ConflictRule {
  intents: [IntentType, IntentType];
  resolver: (state: string, text: string, scores: [number, number]) => IntentType | 'clarify';
}

const CONFLICT_RULES: ConflictRule[] = [
  {
    // "let's go" vs "let's go with A"
    intents: ['new_session', 'select_a'],
    resolver: (state, text, scores) => {
      if (/\bwith\b/i.test(text)) return 'select_a';
      if (state.includes('auditioning') || state.includes('unsureSelection')) return 'select_a';
      return 'new_session';
    },
  },
  {
    // "speed up" vs "up the bpm"
    intents: ['tempo_up', 'bpm_up'],
    resolver: (state, text, scores) => {
      if (/\bbpm\b/i.test(text)) return 'bpm_up';
      if (state.includes('jamming')) return 'tempo_up';
      if (state.includes('feedback') || state.includes('unsureSelection')) {
        // Both valid - ask for clarification
        return 'clarify';
      }
      return scores[0] >= scores[1] ? 'tempo_up' : 'bpm_up';
    },
  },
  {
    // "replay" vs "replay A"
    intents: ['replay_all', 'replay_a'],
    resolver: (state, text, scores) => {
      if (/\b(a|first)\b/i.test(text)) return 'replay_a';
      return 'replay_all';
    },
  },
  {
    // "again" could be replay_all or replay specific
    intents: ['replay_all', 'select_a'],
    resolver: (state, text, scores) => {
      if (/\bagain\b/i.test(text) && !/\b(a|b|c|first|second|third)\b/i.test(text)) {
        return 'replay_all';
      }
      return 'clarify';
    },
  },
];
```

---

## 4. Clarification Flow

### 4.1 Guardrail Implementation

```typescript
interface GuardrailConfig {
  maxMatchingIntents: 2;
  minConfidenceGap: 0.3; // Score difference required to avoid clarification
  logWarningsAt: 3; // Log warning when this many intents match
}

function applyGuardrails(
  matches: MatchResult[],
  config: GuardrailConfig = DEFAULT_CONFIG
): RecognitionResult {
  const topMatches = matches.slice(0, 5); // Consider top 5

  // Case 1: No matches
  if (topMatches.length === 0) {
    return {
      primaryIntent: null,
      alternateIntents: [],
      requiresClarification: false,
    };
  }

  // Case 2: Single clear winner
  if (topMatches.length === 1 ||
      (topMatches[0].score - topMatches[1].score) >= config.minConfidenceGap) {
    return {
      primaryIntent: topMatches[0],
      alternateIntents: topMatches.slice(1),
      requiresClarification: false,
    };
  }

  // Case 3: Two competing intents - trigger clarification
  if (topMatches.length === 2 ||
      (topMatches[2]?.score ?? 0) < topMatches[1].score - config.minConfidenceGap) {
    return {
      primaryIntent: null,
      alternateIntents: topMatches.slice(0, 2),
      requiresClarification: true,
      clarificationPrompt: generateClarificationPrompt(topMatches[0], topMatches[1]),
    };
  }

  // Case 4: Three or more competing intents - log warning, use fallback
  console.warn('[KeyPhraseRecognition] Guardrail triggered: 3+ matching intents', {
    intents: topMatches.slice(0, 3).map(m => m.intent),
    scores: topMatches.slice(0, 3).map(m => m.score),
  });

  return {
    primaryIntent: null,
    alternateIntents: topMatches.slice(0, 3),
    requiresClarification: true,
    clarificationPrompt: generateFallbackClarification(topMatches[0]),
    guardrailTriggered: 'max_intents',
  };
}
```

### 4.2 Clarification Prompt Generation

```typescript
const INTENT_DESCRIPTIONS: Record<IntentType, string> = {
  tempo_up: 'speed up the tempo',
  bpm_up: 'search for faster grooves',
  select_a: 'select groove A',
  replay_a: 'replay groove A',
  replay_all: 'replay all grooves',
  new_session: 'start a new session',
  more_options: 'see more options',
  barge_in: 'pause the playback',
  // ... etc
};

function generateClarificationPrompt(
  intentA: MatchResult,
  intentB: MatchResult
): string {
  const descA = INTENT_DESCRIPTIONS[intentA.intent];
  const descB = INTENT_DESCRIPTIONS[intentB.intent];

  return `It sounds like you want to ${descA}, or do you want to ${descB}?`;
}

function generateFallbackClarification(topIntent: MatchResult): string {
  const desc = INTENT_DESCRIPTIONS[topIntent.intent];
  return `I know this is going to sound crazy, but do you mean ${desc}?`;
}
```

### 4.3 Clarification State Handling

```typescript
// New state for handling clarification
const clarificationState = {
  awaitingClarification: {
    entry: ['logEntry', 'speakClarificationPrompt'],
    on: {
      CLARIFY_RESPONSE: [
        {
          guard: 'confirmedFirstOption',
          target: 'processIntent',
          actions: ['setConfirmedIntent'],
        },
        {
          guard: 'confirmedSecondOption',
          target: 'processIntent',
          actions: ['setAlternateIntent'],
        },
        {
          // User said something else - re-process
          target: 'recognizingIntent',
        },
      ],
    },
  },
};

// Confirmation detection
const CONFIRMATION_PATTERNS = {
  first: /\b(yes|first|the\s+first|option\s+one|that\s+one)\b/i,
  second: /\b(no|second|the\s+second|option\s+two|the\s+other)\b/i,
};
```

---

## 5. Example Scenarios

### Scenario 1: Clear Intent

**User says:** "Speed up the tempo"
**State:** `sessionActive.jamming`

| Intent | Score | Valid in State |
|--------|-------|----------------|
| tempo_up | 2.5 | Yes |
| bpm_up | 0.0 | No (not in jamming) |

**Result:** `tempo_up` (clear winner)

---

### Scenario 2: State-Resolved Ambiguity

**User says:** "Go faster"
**State:** `sessionActive.feedback`

| Intent | Score | Valid in State |
|--------|-------|----------------|
| tempo_up | 1.0 | Yes |
| bpm_up | 1.0 | Yes |

**Result:** Clarification triggered
**Prompt:** "It sounds like you want to speed up the tempo, or do you want to search for faster grooves?"

---

### Scenario 3: Keyword-Resolved Ambiguity

**User says:** "Bump up the BPM"
**State:** `sessionActive.feedback`

| Intent | Score | Valid in State |
|--------|-------|----------------|
| bpm_up | 2.5 | Yes |
| tempo_up | 0.5 | Yes |

**Result:** `bpm_up` (keyword "BPM" resolved it)

---

### Scenario 4: Selection vs Session Collision

**User says:** "Let's go with the first one"
**State:** `sessionActive.unsureSelection`

| Intent | Score | Valid in State |
|--------|-------|----------------|
| select_a | 2.5 | Yes |
| new_session | 1.0 | Yes |

**Conflict resolution:** "with" keyword + state = `select_a`
**Result:** `select_a`

---

### Scenario 5: Three-Way Ambiguity (Guardrail)

**User says:** "Play again"
**State:** `sessionActive.unsureSelection`

| Intent | Score | Valid in State |
|--------|-------|----------------|
| replay_all | 1.2 | Yes |
| replay_a | 0.9 | Yes |
| more_options | 0.8 | Yes |

**Result:** Guardrail triggered (3+ intents)
**Log:** Warning logged with intent details
**Prompt:** "I know this is going to sound crazy, but do you mean replay all grooves?"

---

### Scenario 6: Variable Extraction

**User says:** "Play a funky rock beat at 120 BPM on the hi-hats"
**State:** `sessionActive.waitingForRequest`

| Pattern | Match | Score |
|---------|-------|-------|
| "play" + "beat" | Yes | 1.0 |
| "120 BPM" | Yes | 1.5 |
| "hi-hats" | Yes | 1.2 |
| "rock" | Yes | 1.0 |
| "funky" | Yes | 1.0 |

**Extracted Variables:**
- bpm: 120
- power_hand: "Hi-Hat Closed"
- genre: "Funk"

**Result:** `request_prompt` with variables

---

## 6. Implementation Roadmap

### Phase 1: Core Recognition Engine
- [ ] Implement `KeyPhraseExtractor` class
- [ ] Define all pattern configurations
- [ ] Build scoring algorithm
- [ ] Add unit tests for each intent

### Phase 2: State-Aware Filtering
- [ ] Integrate with state machine's valid actions
- [ ] Implement conflict resolution rules
- [ ] Add state transition tests

### Phase 3: Clarification Flow
- [ ] Implement guardrails
- [ ] Add clarification state to machine
- [ ] Build confirmation detection
- [ ] Add logging infrastructure

### Phase 4: Production Hardening
- [ ] Performance optimization (pattern caching)
- [ ] Fuzzy matching for STT errors
- [ ] Telemetry for unrecognized phrases
- [ ] A/B testing framework

---

## 7. Logging and Monitoring

### 7.1 Guardrail Logging

```typescript
interface GuardrailLog {
  timestamp: number;
  utterance: string;
  currentState: string;
  matchingIntents: Array<{
    intent: IntentType;
    score: number;
  }>;
  guardrailType: 'two_intents' | 'three_plus_intents' | 'low_confidence';
  clarificationPrompt: string;
  resolution?: IntentType; // After user responds
}

function logGuardrailTrigger(log: GuardrailLog): void {
  console.warn('[KeyPhraseRecognition] Guardrail triggered:', {
    utterance: log.utterance,
    state: log.currentState,
    intents: log.matchingIntents,
    type: log.guardrailType,
  });

  // Send to analytics (if available)
  analytics?.track('voice_guardrail_triggered', log);
}
```

### 7.2 Recognition Metrics

Track for continuous improvement:
- Recognition rate (% of utterances successfully mapped)
- Clarification rate (% requiring disambiguation)
- Guardrail trigger rate (by state)
- Most common unrecognized phrases
- Intent confusion matrix

---

## 8. File Structure

```
src/voice/
  intentRouter.ts           # (existing) - to be replaced/enhanced
  keyPhraseRecognition/
    index.ts               # Main entry point
    patterns.ts            # All pattern definitions
    scorer.ts              # Scoring algorithm
    conflictResolver.ts    # Conflict resolution rules
    clarification.ts       # Clarification generation
    stateFilter.ts         # State-aware filtering
    types.ts               # TypeScript interfaces
    __tests__/
      patterns.test.ts
      scorer.test.ts
      integration.test.ts
```

---

## 9. API Contract

### Input
```typescript
interface RecognizeInput {
  text: string;                    // STT transcript
  currentState: StateValue;        // From state machine
  context?: AnimalContext;         // Optional context for advanced matching
}
```

### Output
```typescript
interface RecognizeOutput {
  intent: IntentType | null;                    // Primary recognized intent
  confidence: 'high' | 'medium' | 'low';        // Confidence level
  extractedVariables: Record<string, any>;      // Extracted variable values
  requiresClarification: boolean;               // Should we ask?
  clarificationPrompt?: string;                 // Question to ask
  alternateIntents?: IntentType[];              // Other possibilities
  debug?: {                                     // For development
    allMatches: MatchResult[];
    appliedRules: string[];
  };
}
```

---

## 10. Migration Strategy

1. **Parallel Running**: Run new system alongside existing, log differences
2. **Shadow Mode**: New system makes decisions, but existing system executes
3. **Gradual Rollout**: Enable for specific states first
4. **Full Migration**: Replace existing router entirely

---

## Appendix A: Complete Pattern Reference

See `/src/voice/keyPhraseRecognition/patterns.ts` for the full pattern definitions once implemented.

## Appendix B: State Machine Valid Actions Reference

See `/src/machine/types.ts` and the `INTENT_VALID_STATES` map in `/src/voice/intentRouter.ts` for the current state validity definitions.
