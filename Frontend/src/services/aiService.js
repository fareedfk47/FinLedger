import axiosInstance from "./axiosInstance";

export async function getAiInsights(question = "") {
  const response = await axiosInstance.post("/ai/insights", { question });
  return response.data;
}
