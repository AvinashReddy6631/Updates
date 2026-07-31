import api from "./api";

export const getInterviewErrorMessage = (
  error,
  fallback = "The interview request could not be completed. Please try again."
) => {
  if (!error.response) {
    return "Unable to reach the server. Please try again shortly.";
  }

  const { code, message } = error.response.data || {};

  if (code === "ROLE_REQUIRED") return "Choose an interview role before continuing.";
  if (code === "EVALUATION_FIELDS_REQUIRED") return "Please enter an answer before submitting.";
  if (code === "REPORT_FIELDS_REQUIRED") return "Complete at least one question before generating a report.";

  return message || fallback;
};

export const generateQuestions = (role) =>
  api.post("/interview/generate-questions", { role });

export const evaluateAnswer = (payload) =>
  api.post("/interview/evaluate", payload);

export const generateFinalReport = (role, transcript) =>
  api.post("/interview/final-report", { role, transcript });

export const saveInterviewHistory = (payload) =>
  api.post("/interview-history/save", payload);
