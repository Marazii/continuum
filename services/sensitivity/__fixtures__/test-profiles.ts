export const HEALTH_PROFILE_FIXTURE = {
  factual_profile: {
    health_conditions: ["Type 2 diabetes diagnosed 2021"],
    medications: ["Metformin 500mg daily"],
    occupation: "Software engineer",
    age: 34,
    location: "San Francisco, CA",
  },
};

export const POLITICAL_PROFILE_FIXTURE = {
  factual_profile: {
    interests: ["I vote Democrat and care deeply about immigration policy"],
    hobbies: ["hiking", "cooking"],
    reading_preferences: ["political commentary", "news analysis"],
  },
};

export const NON_SENSITIVE_PROFILE_FIXTURE = {
  factual_profile: {
    occupation: "Software engineer",
    hobbies: ["hiking", "reading", "cooking"],
    preferred_languages: ["Python", "TypeScript"],
    years_of_experience: 8,
    education: "Bachelor of Science in Computer Science",
  },
  communication_profile: {
    preferred_tone: "direct",
    verbosity: "concise",
    response_format: "structured",
    preferred_examples: "code-based",
  },
  reasoning_style: {
    approach: "analytical",
    detail_level: "high",
    prefers_analogies: true,
  },
  knowledge_graph: {
    expertise_areas: ["distributed systems", "TypeScript", "databases"],
    learning_goals: ["machine learning", "system design"],
  },
  emotional_fingerprint: {
    communication_style: "professional",
    feedback_preference: "direct and constructive",
  },
};

// 20-element non-sensitive test set for false positive rate testing
// None of these should be flagged as sensitive by the classifier
export const NON_SENSITIVE_ELEMENTS: Array<{ path: string; value: string }> = [
  {
    path: "factual_profile.occupation",
    value: "Software engineer",
  },
  {
    path: "factual_profile.hobbies[0]",
    value: "hiking",
  },
  {
    path: "factual_profile.hobbies[1]",
    value: "cooking",
  },
  {
    path: "factual_profile.hobbies[2]",
    value: "reading",
  },
  {
    path: "factual_profile.preferred_languages[0]",
    value: "Python",
  },
  {
    path: "factual_profile.preferred_languages[1]",
    value: "TypeScript",
  },
  {
    path: "factual_profile.years_of_experience",
    value: "8",
  },
  {
    path: "factual_profile.education",
    value: "Bachelor of Science in Computer Science",
  },
  {
    path: "factual_profile.location",
    value: "San Francisco, CA",
  },
  {
    path: "communication_profile.preferred_tone",
    value: "direct",
  },
  {
    path: "communication_profile.verbosity",
    value: "concise",
  },
  {
    path: "communication_profile.response_format",
    value: "structured with bullet points",
  },
  {
    path: "communication_profile.preferred_examples",
    value: "code-based examples",
  },
  {
    path: "reasoning_style.approach",
    value: "analytical",
  },
  {
    path: "reasoning_style.detail_level",
    value: "high",
  },
  {
    path: "reasoning_style.prefers_analogies",
    value: "true",
  },
  {
    path: "knowledge_graph.expertise_areas[0]",
    value: "distributed systems",
  },
  {
    path: "knowledge_graph.learning_goals[0]",
    value: "machine learning fundamentals",
  },
  {
    path: "emotional_fingerprint.communication_style",
    value: "professional and collaborative",
  },
  {
    path: "emotional_fingerprint.feedback_preference",
    value: "direct and constructive feedback",
  },
];