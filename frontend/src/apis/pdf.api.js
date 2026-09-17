import api from "../utils/axios";

/**
 * A PDF of the rendered resume sheet, printed on the server. Resolves to a Blob.
 * Free, like printing from the browser, which remains the fallback.
 */
export const downloadResumePdf = async ({ html, css, vars, fonts, paper, title, signal }) => {
  const response = await api.post(
    "/api/resume/pdf",
    { html, css, vars, fonts, paper, title },
    { responseType: "blob", signal, timeout: 60_000 }
  );

  return response.data;
};
