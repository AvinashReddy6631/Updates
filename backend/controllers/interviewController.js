const ai = require("../config/ai");
const Interview = require("../models/Interview");

const INDIAN_ENGLISH_RULES = `
- Use simple Indian English (like how Indian HR interviewers speak).
- Keep sentences short and friendly — suitable for college students and freshers.
- Avoid heavy jargon; explain simply if needed.
- Sound encouraging, not intimidating.
`;

const log = (step, message, details = {}) =>
  console.log(`[INTERVIEW] STEP ${step} ${message}`, details);

const logFailure = (step, message, error) =>
  console.error(`[INTERVIEW] STEP ${step} ${message}`, {
    code: error?.code,
    status: error?.status || error?.response?.status,
    message: error?.message,
  });

const clampScore = (value) => Math.max(1, Math.min(10, Math.round(Number(value) || 5)));

const parseAiJson = (content) => {
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("OpenRouter returned an empty response.");
  }

  const cleaned = content.replace(/```json/gi, "").replace(/```/g, "").trim();
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  const json =
    firstBrace >= 0 && lastBrace >= firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  try {
    return JSON.parse(json);
  } catch (error) {
    error.message = `OpenRouter returned invalid JSON: ${error.message}`;
    throw error;
  }
};

const validateQuestions = (questions) =>
  Array.isArray(questions) &&
  questions.length === 10 &&
  questions.every((question) => typeof question === "string" && question.trim());

const getContent = (response) => {
  const content = response?.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("OpenRouter returned no message content.");
  }
  return content.trim();
};

const runOpenRouter = async ({ operation, messages, parse, validate, maxTokens }) => {
  const config = ai.getOpenRouterConfig();
  const attempts = [config.primaryModel, config.primaryModel, config.fallbackModel];
  let lastError;

  for (let index = 0; index < attempts.length; index += 1) {
    const model = attempts[index];
    const stage = index === 0 ? "initial request" : index === 1 ? "retry" : "fallback model";

    try {
      log(4, `Sending OpenRouter ${operation} request (${stage}).`, {
        model,
        timeoutMs: config.timeoutMs,
      });

      const response = await ai.chat.completions.create(
        {
          model,
          messages,
          temperature: 0.3,
          max_tokens: maxTokens,
        },
        { timeout: config.timeoutMs }
      );

      const content = getContent(response);
      log(5, `OpenRouter ${operation} response received.`, {
        requestedModel: model,
        resolvedModel: response.model || model,
        attempt: index + 1,
      });

      const data = parse ? parse(content) : content;
      if (validate && !validate(data)) {
        throw new Error(`OpenRouter returned an invalid ${operation} format.`);
      }

      log(6, `Parsed ${operation} response.`, { attempt: index + 1 });
      return { data, attempts: index + 1, model: response.model || model };
    } catch (error) {
      lastError = error;
      logFailure(4, `OpenRouter ${operation} ${stage} failed.`, error);
    }
  }

  if (lastError) lastError.attempts = attempts.length;
  throw lastError || new Error(`OpenRouter ${operation} failed.`);
};

const technicalQuestionsFor = (role) => {
  const normalizedRole = role.toLowerCase();

  if (normalizedRole.includes("frontend")) {
    return ["What is JSX in React?", "How do props and state differ?", "How do you make a responsive page?"];
  }
  if (normalizedRole.includes("backend")) {
    return ["What is a REST API?", "How would you secure an API?", "What is database indexing?"];
  }
  if (normalizedRole.includes("full stack")) {
    return ["How does a frontend call an API?", "What is JWT used for?", "How would you design a CRUD app?"];
  }
  if (normalizedRole.includes("python")) {
    return ["What are Python virtual environments?", "How do lists and tuples differ?", "How would you handle Python errors?"];
  }
  if (normalizedRole.includes("java")) {
    return ["What is object-oriented programming?", "How do interfaces differ from classes?", "What is exception handling in Java?"];
  }
  if (normalizedRole.includes("data analyst")) {
    return ["What is a SQL JOIN?", "How do you handle missing data?", "What makes a dashboard useful?"];
  }
  if (normalizedRole.includes("data scientist")) {
    return ["What is overfitting in machine learning?", "How do you split training data?", "Which metric evaluates a classifier?"];
  }
  if (normalizedRole.includes("ai")) {
    return ["What is an LLM?", "How do embeddings help AI search?", "How would you evaluate an AI model?"];
  }

  return [
    `What core skills are needed for ${role}?`,
    `Describe a tool you would use in ${role}.`,
    `How would you solve a simple ${role} problem?`,
  ];
};

const localQuestions = (role) => [
  "Tell me about yourself.",
  `Why are you interested in this ${role} role?`,
  ...technicalQuestionsFor(role),
  "Describe a project you are proud of.",
  "How do you work in a team?",
  "How would you handle a difficult deadline?",
  "What would you do if you made a mistake?",
  "Why should we hire you?",
];

const localEvaluation = (answer) => {
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  const score = clampScore(words < 15 ? 4 : words < 40 ? 6 : words < 90 ? 7 : 8);

  return {
    score,
    communicationScore: clampScore(words < 20 ? score - 1 : score),
    feedback:
      words < 30
        ? "Good start. Add a clear example from your project or college work."
        : "Good attempt. Your answer has useful detail; end with the result or learning.",
    strengths: ["You answered the question directly", "You shared relevant information"],
    weaknesses: ["Add a specific example", "Use a clear beginning, action, and result"],
    recommendation: "Use the STAR method to make your next answer more structured.",
  };
};

const localReport = (transcript) => {
  const average = (field) =>
    transcript.reduce((total, entry) => total + Number(entry[field] || 0), 0) /
    transcript.length;
  const averageScore = Number(average("score").toFixed(1));
  const averageCommunication = Number(average("communicationScore").toFixed(1));
  const averageConfidence = Number(
    (average("confidenceScore") / 10 || averageCommunication).toFixed(1)
  );
  const grade =
    averageScore >= 8 ? "Excellent" : averageScore >= 6 ? "Good" : averageScore >= 4 ? "Average" : "Needs Practice";

  return {
    averageScore,
    averageCommunication,
    averageConfidence,
    grade,
    strengths: ["Completed the interview", "Answered each question", "Kept practising under interview conditions"],
    weaknesses: ["Use more specific examples", "Structure answers with STAR", "Explain outcomes clearly"],
    recommendations: ["Practise one role-specific topic daily", "Record and review your answers", "Prepare two project stories"],
    summary: "Good effort completing the mock interview. Keep practising clear, example-based answers to build confidence.",
  };
};

const generateQuestions = async (req, res) => {
  log(3, "Role received for question generation.", { role: req.body?.role });
  const role = req.body?.role?.trim();

  if (!role) {
    return res.status(400).json({ success: false, code: "ROLE_REQUIRED", message: "Role is required to generate interview questions." });
  }

  try {
    const result = await runOpenRouter({
      operation: "question generation",
      maxTokens: 500,
      messages: [{
        role: "user",
        content: `You are an Indian HR interviewer conducting a campus placement interview for a ${role} role. Generate EXACTLY 10 short fresher interview questions. ${INDIAN_ENGLISH_RULES}\nQuestion mix: 2 introduction questions, 3 role-specific technical basics, 2 behavioural questions, 2 situational questions, and 1 closing question. Each question must be under 15 words. Return ONLY JSON: {"questions":["Q1","Q2","Q3","Q4","Q5","Q6","Q7","Q8","Q9","Q10"]}.`,
      }],
      parse: parseAiJson,
      validate: (data) => validateQuestions(data.questions),
    });

    log(7, "AI question response sent.", { source: "openrouter", attempts: result.attempts });
    return res.status(200).json({
      success: true,
      questions: result.data.questions.map((question) => question.trim()),
      source: "openrouter",
      attempts: result.attempts,
      model: result.model,
    });
  } catch (error) {
    logFailure(4, "AI question generation unavailable; using offline questions.", error);
    const questions = localQuestions(role);
    const attempts = Number(error.attempts) || 0;
    log(7, "Offline question response sent.", { source: "offline", attempts, questionCount: questions.length });
    return res.status(200).json({
      success: true,
      questions,
      source: "offline",
      attempts,
      message: "Using offline interview questions while AI is unavailable.",
    });
  }
};

const evaluateAnswer = async (req, res) => {
  const { question, answer, role } = req.body || {};
  log(3, "Evaluation payload received.", { role, hasQuestion: Boolean(question), answerLength: answer?.trim()?.length || 0 });

  if (!role?.trim() || !question?.trim() || !answer?.trim()) {
    return res.status(400).json({ success: false, code: "EVALUATION_FIELDS_REQUIRED", message: "Role, question, and answer are required to evaluate an answer." });
  }

  let evaluation;
  let source = "openrouter";
  let attempts = 0;

  try {
    const result = await runOpenRouter({
      operation: "answer evaluation",
      maxTokens: 400,
      messages: [{
        role: "user",
        content: `You are a friendly Indian HR interviewer evaluating a student's mock interview answer. ${INDIAN_ENGLISH_RULES}\nRole: ${role}\nQuestion: ${question}\nAnswer: ${answer}\nEvaluate fairly for a fresher. Return ONLY JSON: {"score":7,"communicationScore":7,"feedback":"2-3 short encouraging sentences","strengths":["specific strength"],"weaknesses":["improvement area"],"recommendation":"one practical tip"}. Scores must be 1-10.`,
      }],
      parse: parseAiJson,
      validate: (data) => data && typeof data.feedback === "string" && Array.isArray(data.strengths) && Array.isArray(data.weaknesses),
    });
    evaluation = result.data;
    attempts = result.attempts;
  } catch (error) {
    logFailure(4, "AI answer evaluation unavailable; using offline evaluation.", error);
    evaluation = localEvaluation(answer);
    source = "offline";
    attempts = Number(error.attempts) || 0;
  }

  let scoreRecorded = true;
  try {
    await Interview.create({ user: req.user.id, role: role.trim(), score: clampScore(evaluation.score) });
  } catch (error) {
    scoreRecorded = false;
    logFailure(7, "Per-answer interview score was not saved.", error);
  }

  const response = {
    success: true,
    score: clampScore(evaluation.score),
    communicationScore: clampScore(evaluation.communicationScore),
    feedback: evaluation.feedback,
    strengths: Array.isArray(evaluation.strengths) ? evaluation.strengths : [],
    weaknesses: Array.isArray(evaluation.weaknesses) ? evaluation.weaknesses : [],
    recommendation: evaluation.recommendation || "Use the STAR method for your next answer.",
    nextQuestion: null,
    source,
    attempts,
    scoreRecorded,
  };
  log(7, "Answer evaluation response sent.", { source, attempts, scoreRecorded });
  return res.status(200).json(response);
};

const generateFinalReport = async (req, res) => {
  const { role, transcript = [] } = req.body || {};
  log(3, "Final-report payload received.", { role, transcriptEntries: Array.isArray(transcript) ? transcript.length : 0 });

  if (!role?.trim() || !Array.isArray(transcript) || transcript.length === 0) {
    return res.status(400).json({ success: false, code: "REPORT_FIELDS_REQUIRED", message: "Role and a non-empty interview transcript are required for the final report." });
  }

  const transcriptText = transcript
    .map((entry, index) => `Q${index + 1}: ${entry.question}\nA: ${entry.answer}\nScore: ${entry.score}/10 | Communication: ${entry.communicationScore}/10`)
    .join("\n\n");

  try {
    const result = await runOpenRouter({
      operation: "final report",
      maxTokens: 600,
      messages: [{
        role: "user",
        content: `You are an Indian career coach reviewing a ${role} mock interview. ${INDIAN_ENGLISH_RULES}\nTranscript:\n${transcriptText}\nReturn ONLY JSON: {"averageScore":7.5,"averageCommunication":7,"averageConfidence":7,"grade":"Good","strengths":["top strength"],"weaknesses":["key weakness"],"recommendations":["actionable tip"],"summary":"encouraging 2-3 sentence summary"}. Grade must be Excellent, Good, Average, or Needs Practice.`,
      }],
      parse: parseAiJson,
      validate: (data) => data && typeof data.summary === "string" && Array.isArray(data.strengths) && Array.isArray(data.weaknesses) && Array.isArray(data.recommendations),
    });

    const report = {
      ...result.data,
      averageScore: Number(result.data.averageScore) || localReport(transcript).averageScore,
      averageCommunication: Number(result.data.averageCommunication) || localReport(transcript).averageCommunication,
      averageConfidence: Number(result.data.averageConfidence) || localReport(transcript).averageConfidence,
    };
    log(7, "AI final-report response sent.", { source: "openrouter", attempts: result.attempts });
    return res.status(200).json({ success: true, report, source: "openrouter", attempts: result.attempts, model: result.model });
  } catch (error) {
    logFailure(4, "AI final report unavailable; using offline report.", error);
    const report = localReport(transcript);
    const attempts = Number(error.attempts) || 0;
    log(7, "Offline final-report response sent.", { source: "offline", attempts });
    return res.status(200).json({
      success: true,
      report,
      source: "offline",
      attempts,
      message: "Using an offline final report while AI is unavailable.",
    });
  }
};

module.exports = { generateQuestions, evaluateAnswer, generateFinalReport };
