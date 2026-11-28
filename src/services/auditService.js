import api from "./api";

// GET /audit and GET /audit/export.csv, for the Auditor and the Administrator.
// Empty filters are left out so the backend does not see blank values.
const filled = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v != null));

export const auditService = {
  list: async (params, signal) => (await api.get("/audit", { params: filled(params), signal })).data,

  // Saves the matching entries as audit-log.csv. The request carries the sign-in token, so a plain
  // link would not work.
  downloadCsv: async (params) => {
    const response = await api.get("/audit/export.csv", {
      params: filled(params),
      responseType: "blob",
      headers: { Accept: "text/csv" },
    });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = "audit-log.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
