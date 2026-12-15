// Данные вашего проекта Supabase: Project Settings → API.
// Оба значения публичные (защита данных — в правилах доступа и входе по паролю).
// Оставьте пустыми, чтобы приложение работало только локально, без облака.
export const SUPABASE_URL: string = 'https://xxlziszjrwbvhwiezcha.supabase.co';
export const SUPABASE_ANON_KEY: string = 'sb_publishable_uSz1duB4UAEwmNC5x3FqAQ_Pk57pgH7';

export const CLOUD_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
