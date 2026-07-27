import api from './api'

// All methods below call the genuine, backend-verified analyst endpoints and
// return the inner payload (make_success_response wraps data as { success, data }).
const payload = (response) => response.data?.data ?? response.data

export const analystService = {
  // --- Anomaly detection (deterministic range + Tukey IQR over recorded values) ---
  scanAnomalies: async () => payload(await api.post('/v1/analyst/anomalies/scan', {})),
  listAnomalies: async () => payload(await api.get('/v1/analyst/anomalies')),

  // --- Statistical analysis (SciPy) ---
  correlation: async (variable_a, variable_b) =>
    payload(await api.post('/v1/analyst/stats/correlation', { variable_a, variable_b })),
  distribution: async (metric) =>
    payload(await api.post('/v1/analyst/stats/distribution', { metric })),
  hypothesisTest: async ({ metric, group_a, group_b }) =>
    payload(await api.post('/v1/analyst/stats/hypothesis-test', {
      test_type: 'welch_t_test', metric, group_a, group_b,
    })),
  timeSeries: async (course_code) =>
    payload(await api.post('/v1/analyst/stats/time-series', course_code ? { course_code } : {})),
  cohortRetention: async () =>
    payload(await api.post('/v1/analyst/stats/cohort-retention', {})),

  // --- Population / retention analytics ---
  populationRetention: async () => payload(await api.get('/v1/analyst/population/retention')),

  // --- Data exploration (structured, safe query builder) ---
  runQuery: async ({ groupBy, metrics, filters }) =>
    payload(await api.post('/v1/analyst/query/execute', { groupBy, metrics, filters })),
  savedQueries: async () => payload(await api.get('/v1/analyst/query/saved')),
  saveQuery: async (definition) => payload(await api.post('/v1/analyst/query/save', definition)),
}

export default analystService
