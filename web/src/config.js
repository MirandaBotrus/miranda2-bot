// Если VITE_API_URL не задан — запросы идут на тот же origin, где открыта панель
export const API_URL = import.meta.env.VITE_API_URL || '';